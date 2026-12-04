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

type RawStatement = {
  bind(...values: unknown[]): RawStatement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results?: T[] }>
  run(): Promise<unknown>
}
type RawDatabase = { prepare(query: string): RawStatement; batch(statements: RawStatement[]): Promise<unknown[]> }
function rawDatabase() {
  const value = (env as unknown as { DB?: RawDatabase }).DB
  if (!value) throw new Error("Database is not configured.")
  return value
}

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
          if (action === "arcade-tournaments") {
            const rows = await rawDatabase().prepare("SELECT t.id,t.title,t.description,t.game,t.entry_fee AS entryFee,t.prize_pool AS prizePool,t.starts_at AS startsAt,t.ends_at AS endsAt,t.status,t.created_at AS createdAt,(SELECT COUNT(*) FROM eth_arcade_tournament_entries e WHERE e.tournament_id=t.id) AS participants FROM eth_arcade_tournaments t ORDER BY t.starts_at DESC LIMIT 50").all<Record<string, unknown>>();
            return json({ tournaments: rows.results ?? [] });
          }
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
            title?: string;
            description?: string;
            game?: string;
            entryFee?: number | string;
            prizePool?: number | string;
            startsAt?: number | string;
            endsAt?: number | string;
            tournamentId?: string;
          };
          if (body.action === "arcade-tournament-create") {
            const title = String(body.title ?? "").trim().slice(0, 60);
            const description = String(body.description ?? "").trim().slice(0, 300);
            const game = String(body.game ?? "");
            const entryFee = Number(body.entryFee ?? 0);
            const prizePool = Number(body.prizePool ?? 0);
            const startsAt = Number(body.startsAt);
            const endsAt = Number(body.endsAt);
            const now = Date.now();
            if (title.length < 3 || !["mines","coinflip","dice","slots","crash"].includes(game) ||
                !Number.isSafeInteger(entryFee) || entryFee < 0 || entryFee > 10000 ||
                !Number.isSafeInteger(prizePool) || prizePool < 0 || prizePool > 1000000 ||
                !Number.isFinite(startsAt) || !Number.isFinite(endsAt) || startsAt < now - 60000 ||
                endsAt <= startsAt || endsAt - startsAt > 30 * 86400000) {
              return json({ error: "Enter a valid title, game, prize pool, entry fee, and tournament window (up to 30 days)." }, 400);
            }
            const id = crypto.randomUUID();
            const status = startsAt > now ? "scheduled" : "active";
            const raw = rawDatabase();
            await raw.batch([
              raw.prepare("INSERT INTO eth_arcade_tournaments (id,title,description,game,entry_fee,prize_pool,starts_at,ends_at,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").bind(id,title,description,game,entryFee,prizePool,startsAt,endsAt,status,actor,now),
              raw.prepare("INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),actor,"arcade.tournament.create",JSON.stringify({tournamentId:id,title,game,entryFee,prizePool,startsAt,endsAt}),now),
            ]);
            return json({ ok: true, tournament: { id,title,description,game,entryFee,prizePool,startsAt,endsAt,status,participants:0 } });
          }
          if (body.action === "arcade-tournament-close") {
            const id = String(body.tournamentId ?? "");
            if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Choose a valid tournament." }, 400);
            const raw = rawDatabase();
            const tournament = await raw.prepare("SELECT id,title,prize_pool AS prizePool,status FROM eth_arcade_tournaments WHERE id=?").bind(id).first<{id:string;title:string;prizePool:number;status:string}>();
            if (!tournament) return json({ error: "Tournament not found." }, 404);
            if (["completed","cancelled"].includes(tournament.status)) return json({ error: "This tournament has already ended." }, 409);
            const entries = await raw.prepare("SELECT account_id AS accountId,score FROM eth_arcade_tournament_entries WHERE tournament_id=? ORDER BY score DESC,joined_at ASC LIMIT 3").bind(id).all<{accountId:string;score:number}>();
            const winners = entries.results ?? [];
            const shares = winners.length === 1 ? [1] : winners.length === 2 ? [0.7,0.3] : [0.6,0.3,0.1];
            // Unique completion marker lets every payout statement prove this request won the close race.
            const now = Date.now() + crypto.getRandomValues(new Uint16Array(1))[0] % 1000;
            const payouts = winners.map((winner,index)=>({accountId:winner.accountId,score:winner.score,prize:Math.floor(Number(tournament.prizePool)*shares[index])})).filter(item=>item.prize>0);
            const marker = "completed_at=?";
            const statements: RawStatement[] = [
              raw.prepare("UPDATE eth_arcade_tournaments SET status='completed',completed_at=? WHERE id=? AND status NOT IN ('completed','cancelled')").bind(now,id),
              raw.prepare("INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM eth_arcade_tournaments WHERE id=? AND status='completed' AND completed_at=?)").bind(crypto.randomUUID(),actor,"arcade.tournament.close",JSON.stringify({tournamentId:id,winners:payouts}),now,id,now),
            ];
            for (const payout of payouts) {
              statements.push(raw.prepare("UPDATE eth_arcade_wallets SET balance=balance+?,updated_at=? WHERE account_id=? AND EXISTS (SELECT 1 FROM eth_arcade_tournaments WHERE id=? AND status='completed' AND completed_at=?)").bind(payout.prize,now,payout.accountId,id,now));
              statements.push(raw.prepare("INSERT INTO eth_arcade_transactions (id,account_id,amount,kind,note,created_at) SELECT ?,?,?, 'tournament_prize',?,? WHERE EXISTS (SELECT 1 FROM eth_arcade_tournaments WHERE id=? AND status='completed' AND completed_at=?)").bind(crypto.randomUUID(),payout.accountId,payout.prize,"Tournament prize · "+tournament.title,now,id,now));
            }
            await raw.batch(statements);
            const closed = await raw.prepare("SELECT 1 AS ok FROM eth_arcade_tournaments WHERE id=? AND status='completed' AND completed_at=?").bind(id,now).first<{ok:number}>();
            if (!closed) return json({ error: "This tournament was already closed by another request." }, 409);
            return json({ ok: true, winners: payouts });
          }
          if (body.action === "arcade-grant") {
            const username = String(body.username ?? "").trim().replace(/^@/, "").toLowerCase();
            const amount = Number(body.amount);
            if (!/^[a-z0-9_]{2,24}$/.test(username) || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000)
              return json({ error: "Enter a valid username and an amount from 1 to 1,000,000 credits." }, 400);
            const [target] = await db.select({ id: accounts.id, username: accounts.username, displayName: accounts.displayName })
              .from(accounts).where(sql`lower(${accounts.username}) = ${username}`).limit(1);
            if (!target) return json({ error: "No ETH member was found with that username." }, 404);
            const grantId = crypto.randomUUID();
            const now = Date.now();
            // Record the grant, wallet credit, transaction, and audit entry atomically.
            await rawDatabase().batch([
              rawDatabase().prepare("INSERT INTO eth_arcade_grants (id,account_id,amount,granted_by,created_at) VALUES (?,?,?,?,?)").bind(grantId,target.id,amount,actor,now),
              rawDatabase().prepare("INSERT INTO eth_owner_audit_log (id,actor,action,details,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),actor,"arcade.credits.grant",JSON.stringify({accountId:target.id,username:target.username,amount}),now),
              rawDatabase().prepare("INSERT INTO eth_arcade_wallets (account_id,balance,updated_at) VALUES (?,?,?) ON CONFLICT(account_id) DO UPDATE SET balance=eth_arcade_wallets.balance+excluded.balance-10000,updated_at=excluded.updated_at").bind(target.id,10000+amount,now),
              rawDatabase().prepare("INSERT INTO eth_arcade_transactions (id,account_id,amount,kind,note,created_at) VALUES (?,?,?,'admin_grant',?,?)").bind(crypto.randomUUID(),target.id,amount,"Owner credit grant",now),
            ]);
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
