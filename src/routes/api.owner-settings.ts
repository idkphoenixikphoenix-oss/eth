import { createFileRoute } from "@tanstack/react-router";
import { desc, eq, sql } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { db } from "../../db";
import {
  accounts,
  arcadeGrants,
  commentReports,
  mediaAssets,
  ownerAuditLog,
  platformSettings,
  profileComments,
  profileReactions,
  profileViews,
  profiles,
  projects,
} from "../../db/schema";
import {
  isPrimaryOwnerEmail,
  json,
  originAllowed,
  verifyOwner,
} from "@/lib/server/discord-admin";

const allowedKeys = new Set([
  "homepage",
  "entrance",
  "appearance",
  "templates",
  "effects",
  "cursor",
  "sounds",
  "discovery",
  "comments",
  "reactions",
  "integrations",
  "settings",
  "arcade",
]);

export const Route = createFileRoute("/api/owner-settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const actor = await verifyOwner(request);
        if (!actor || !isPrimaryOwnerEmail(actor))
          return json(
            { error: "Only a primary owner can access platform controls." },
            403,
          );
        const url = new URL(request.url);
        const action = url.searchParams.get("action") ?? "settings";
        try {
          if (action === "settings") {
            const rows = await db.select().from(platformSettings);
            return json({
              settings: Object.fromEntries(
                rows.map((row) => [row.key, row.value]),
              ),
            });
          }
          if (action === "integration-status") {
            // Report presence only. Never return secret values to the browser.
            const runtime = env as unknown as Record<string, unknown>;
            const configured = (key: string) => {
              const value =
                runtime[key] ??
                (typeof process !== "undefined" ? process.env[key] : undefined);
              return typeof value === "string" && value.trim().length > 0;
            };
            return json({
              integrations: {
                ownerAllowlist:
                  configured("ETH_OWNER_EMAILS") || configured("OWNER_EMAILS"),
                localOwnerSessionAuth:
                  (runtime.ETH_LOCAL_OWNER_SESSION_AUTH ??
                    (typeof process !== "undefined"
                      ? process.env.ETH_LOCAL_OWNER_SESSION_AUTH
                      : undefined)) === "true",
                discordBotToken: configured("DISCORD_BOT_TOKEN"),
                discordGuildId: configured("DISCORD_GUILD_ID"),
                gatewayIngestSecret: configured("ETH_GATEWAY_INGEST_SECRET"),
                gatewayIngestUrl: configured("ETH_GATEWAY_INGEST_URL"),
                r2Bucket: Boolean(runtime.MUSIC_BUCKET),
              },
              checkedAt: new Date().toISOString(),
            });
          }
          if (action === "arcade-grants") {
            const rows = await db.select({
              id: arcadeGrants.id,
              username: accounts.username,
              displayName: accounts.displayName,
              amount: arcadeGrants.amount,
              grantedBy: arcadeGrants.grantedBy,
              createdAt: arcadeGrants.createdAt,
            }).from(arcadeGrants).innerJoin(accounts, eq(arcadeGrants.accountId, accounts.id))
              .orderBy(desc(arcadeGrants.createdAt)).limit(100);
            return json({ grants: rows });
          }
          if (action === "audit") {
            const rows = await db
              .select()
              .from(ownerAuditLog)
              .orderBy(desc(ownerAuditLog.createdAt))
              .limit(100);
            return json({ entries: rows });
          }
          if (action === "analytics") {
            const [members, published, views, reactions, projectsCount, daily] =
              await Promise.all([
                db.select({ value: sql<number>`count(*)` }).from(profiles),
                db
                  .select({ value: sql<number>`count(*)` })
                  .from(profiles)
                  .where(eq(profiles.visibility, "public")),
                db.select({ value: sql<number>`count(*)` }).from(profileViews),
                db
                  .select({ value: sql<number>`count(*)` })
                  .from(profileReactions),
                db.select({ value: sql<number>`count(*)` }).from(projects),
                db
                  .select({
                    day: profileViews.visitDate,
                    value: sql<number>`count(*)`,
                  })
                  .from(profileViews)
                  .groupBy(profileViews.visitDate)
                  .orderBy(desc(profileViews.visitDate))
                  .limit(14),
              ]);
            return json({
              stats: {
                members: members[0]?.value ?? 0,
                published: published[0]?.value ?? 0,
                views: views[0]?.value ?? 0,
                reactions: reactions[0]?.value ?? 0,
                projects: projectsCount[0]?.value ?? 0,
              },
              daily: daily.reverse(),
            });
          }
          if (action === "reactions") {
            const rows = await db
              .select({
                kind: profileReactions.kind,
                total: sql<number>`count(*)`,
              })
              .from(profileReactions)
              .groupBy(profileReactions.kind);
            return json({ reactions: rows });
          }
          if (action === "comments") {
            const rows = await db
              .select({
                id: profileComments.id,
                body: profileComments.body,
                status: profileComments.status,
                createdAt: profileComments.createdAt,
                profileUsername: profiles.username,
                authorName: accounts.displayName,
                authorUsername: accounts.username,
                reports: sql<number>`count(${commentReports.id})`,
              })
              .from(profileComments)
              .innerJoin(profiles, eq(profileComments.profileId, profiles.id))
              .innerJoin(accounts, eq(profileComments.authorId, accounts.id))
              .leftJoin(
                commentReports,
                eq(commentReports.commentId, profileComments.id),
              )
              .groupBy(
                profileComments.id,
                profiles.username,
                accounts.displayName,
                accounts.username,
              )
              .orderBy(desc(profileComments.createdAt))
              .limit(200);
            return json({ available: true, comments: rows });
          }
          if (action === "media") {
            const assets = await db
              .select({
                id: mediaAssets.id,
                fileName: mediaAssets.fileName,
                contentType: mediaAssets.contentType,
                bytes: mediaAssets.bytes,
                kind: mediaAssets.kind,
                createdAt: mediaAssets.createdAt,
              })
              .from(mediaAssets)
              .orderBy(desc(mediaAssets.createdAt))
              .limit(200);
            return json({ available: true, assets });
          }
          return json({ error: "Unknown action." }, 400);
        } catch {
          return json({ error: "Could not load owner data." }, 500);
        }
      },
      POST: async ({ request }) => {
        if (!originAllowed(request))
          return json({ error: "Origin rejected" }, 403);
        const actor = await verifyOwner(request);
        if (!actor || !isPrimaryOwnerEmail(actor))
          return json(
            { error: "Only a primary owner can change platform controls." },
            403,
          );
        try {
          const contentType = request.headers.get("content-type") ?? "";
          if (contentType.includes("multipart/form-data")) {
            const [integration] = await db
              .select({ value: platformSettings.value })
              .from(platformSettings)
              .where(eq(platformSettings.key, "integrations"))
              .limit(1);
            if (integration?.value.mediaEnabled === false)
              return json(
                { error: "R2 media uploads are disabled in Integrations." },
                403,
              );
            const form = await request.formData();
            const file = form.get("file");
            const accepted = new Set([
              "image/png",
              "image/jpeg",
              "image/webp",
              "image/gif",
              "audio/mpeg",
              "audio/ogg",
              "audio/wav",
              "audio/mp4",
              "video/mp4",
              "video/webm",
            ]);
            if (
              !(file instanceof File) ||
              file.size < 1 ||
              file.size > 25 * 1024 * 1024 ||
              !accepted.has(file.type)
            ) {
              return json(
                {
                  error:
                    "Choose a supported image, audio, or video file no larger than 25 MB.",
                },
                400,
              );
            }
            const header = new Uint8Array(
              await file.slice(0, 16).arrayBuffer(),
            );
            const ascii = (start: number, length: number) =>
              String.fromCharCode(...header.slice(start, start + length));
            const matches =
              file.type === "image/png"
                ? header.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10"
                : file.type === "image/jpeg"
                  ? header[0] === 0xff &&
                    header[1] === 0xd8 &&
                    header[2] === 0xff
                  : file.type === "image/gif"
                    ? ["GIF87a", "GIF89a"].includes(ascii(0, 6))
                    : file.type === "image/webp"
                      ? ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP"
                      : file.type === "audio/mpeg"
                        ? ascii(0, 3) === "ID3" ||
                          (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)
                        : file.type === "audio/ogg"
                          ? ascii(0, 4) === "OggS"
                          : file.type === "audio/wav"
                            ? ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE"
                            : file.type === "audio/mp4" ||
                                file.type === "video/mp4"
                              ? ascii(4, 4) === "ftyp"
                              : file.type === "video/webm"
                                ? header[0] === 0x1a &&
                                  header[1] === 0x45 &&
                                  header[2] === 0xdf &&
                                  header[3] === 0xa3
                                : false;
            if (!matches)
              return json(
                {
                  error:
                    "The file contents do not match the selected media type.",
                },
                400,
              );
            const bucket = (
              env as unknown as {
                MUSIC_BUCKET?: {
                  put: (
                    key: string,
                    value: ReadableStream<Uint8Array>,
                    options?: { httpMetadata?: { contentType?: string } },
                  ) => Promise<unknown>;
                  delete: (key: string) => Promise<void>;
                };
              }
            ).MUSIC_BUCKET;
            if (!bucket)
              return json(
                {
                  error:
                    "Cloudflare R2 binding MUSIC_BUCKET is not configured.",
                },
                503,
              );
            const id = crypto.randomUUID();
            const safeName =
              file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 160) ||
              "upload";
            const objectKey = `media/${id}`;
            const kind = file.type.startsWith("image/")
              ? "image"
              : file.type.startsWith("audio/")
                ? "audio"
                : "video";
            await bucket.put(objectKey, file.stream(), {
              httpMetadata: { contentType: file.type },
            });
            try {
              await db.batch([
                db.insert(mediaAssets).values({
                  id,
                  fileName: safeName,
                  contentType: file.type,
                  objectKey,
                  bytes: file.size,
                  kind,
                  createdBy: actor,
                }),
                db.insert(ownerAuditLog).values({
                  actor,
                  action: "media.upload",
                  details: {
                    assetId: id,
                    fileName: safeName,
                    bytes: file.size,
                    kind,
                  },
                }),
              ]);
            } catch (error) {
              await bucket.delete(objectKey).catch(() => undefined);
              throw error;
            }
            return json({
              ok: true,
              asset: {
                id,
                fileName: safeName,
                contentType: file.type,
                bytes: file.size,
                kind,
                url: `/api/music/${id}`,
              },
            });
          }
          const body = (await request.json()) as {
            key?: string;
            value?: unknown;
            action?: string;
            id?: string;
            status?: string;
            username?: string;
            amount?: number | string;
          };
          if (body.action === "arcade-grant") {
            const username = String(body.username ?? "").trim().replace(/^@/, "").toLowerCase();
            const amount = Number(body.amount);
            if (!/^[a-z0-9_]{2,24}$/.test(username) || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000)
              return json({ error: "Enter a valid username and an amount from 1 to 1,000,000 credits." }, 400);
            const [target] = await db.select({ id: accounts.id, username: accounts.username, displayName: accounts.displayName })
              .from(accounts).where(sql`lower(${accounts.username}) = ${username}`).limit(1);
            if (!target) return json({ error: "No ETH member was found with that username." }, 404);
            const grantId = crypto.randomUUID();
            await db.batch([
              db.insert(arcadeGrants).values({ id: grantId, accountId: target.id, amount, grantedBy: actor }),
              db.insert(ownerAuditLog).values({ actor, action: "arcade.credits.grant", details: { accountId: target.id, username: target.username, amount } }),
            ]);
            const rawDb = (env as unknown as { DB?: { prepare(query: string): { bind(...values: unknown[]): { run(): Promise<unknown> } } } }).DB;
            if (!rawDb) return json({ error: "Database wallet binding is unavailable." }, 503);
            await rawDb.prepare("INSERT INTO eth_arcade_wallets (account_id,balance,updated_at) VALUES (?,?,?) ON CONFLICT(account_id) DO UPDATE SET balance=eth_arcade_wallets.balance+excluded.balance-10000,updated_at=excluded.updated_at").bind(target.id,10000+amount,Date.now()).run();
            await rawDb.prepare("INSERT INTO eth_arcade_transactions (id,account_id,amount,kind,note,created_at) VALUES (?,?,?,'admin_grant',?,?)").bind(crypto.randomUUID(),target.id,amount,"Owner credit grant",Date.now()).run();
            return json({ ok: true, member: { username: target.username, displayName: target.displayName }, amount });
          }
          if (body.action === "comment-moderate") {
            const id = String(body.id ?? "");
            const status = String(body.status ?? "");
            if (
              !/^[0-9a-f-]{36}$/i.test(id) ||
              !["approved", "hidden", "removed"].includes(status)
            )
              return json({ error: "Invalid moderation action." }, 400);
            const [comment] = await db
              .select({ id: profileComments.id })
              .from(profileComments)
              .where(eq(profileComments.id, id))
              .limit(1);
            if (!comment) return json({ error: "Comment not found." }, 404);
            await db
              .update(profileComments)
              .set({ status, updatedAt: new Date() })
              .where(eq(profileComments.id, id));
            await db.insert(ownerAuditLog).values({
              actor,
              action: `comment.${status}`,
              details: { commentId: id },
            });
            return json({ ok: true });
          }
          if (body.action === "media-delete") {
            const id = String(body.id ?? "");
            if (!/^[0-9a-f-]{36}$/i.test(id))
              return json({ error: "Invalid media asset." }, 400);
            const [asset] = await db
              .select()
              .from(mediaAssets)
              .where(eq(mediaAssets.id, id))
              .limit(1);
            if (!asset) return json({ error: "Media asset not found." }, 404);
            const bucket = (
              env as unknown as {
                MUSIC_BUCKET?: { delete: (key: string) => Promise<void> };
              }
            ).MUSIC_BUCKET;
            if (!bucket)
              return json(
                {
                  error:
                    "Cloudflare R2 binding MUSIC_BUCKET is not configured.",
                },
                503,
              );
            await bucket.delete(asset.objectKey);
            await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
            await db.insert(ownerAuditLog).values({
              actor,
              action: "media.delete",
              details: { assetId: id, fileName: asset.fileName },
            });
            return json({ ok: true });
          }
          const key = String(body.key ?? "");
          if (!allowedKeys.has(key))
            return json({ error: "Unknown settings section." }, 400);
          if (
            !body.value ||
            typeof body.value !== "object" ||
            Array.isArray(body.value)
          )
            return json({ error: "Settings must be an object." }, 400);
          const value = JSON.parse(JSON.stringify(body.value)) as Record<
            string,
            unknown
          >;
          if (JSON.stringify(value).length > 24000)
            return json({ error: "Settings are too large." }, 413);
          await db
            .insert(platformSettings)
            .values({ key, value, updatedBy: actor })
            .onConflictDoUpdate({
              target: platformSettings.key,
              set: { value, updatedAt: new Date(), updatedBy: actor },
            });
          await db.insert(ownerAuditLog).values({
            actor,
            action: `platform_settings.${key}.update`,
            details: { keys: Object.keys(value) },
          });
          return json({ ok: true, key });
        } catch {
          return json({ error: "Could not save these settings." }, 500);
        }
      },
    },
  },
});
