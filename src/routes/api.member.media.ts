import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { currentAccount } from "@/lib/server/auth";
import {
  isPrimaryOwnerEmail,
  json,
  originAllowed,
  verifyOwner,
} from "@/lib/server/discord-admin";

type D1Statement = {
  bind(...values: (string | number | null)[]): D1Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
};
type D1Database = { prepare(query: string): D1Statement };
type R2Bucket = {
  put(
    key: string,
    value: ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  delete(key: string): Promise<unknown>;
};

const allowedTypes = new Map([
  [
    "image/png",
    {
      extension: "png",
      signature: (b: Uint8Array) =>
        b.length >= 8 &&
        [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v),
    },
  ],
  [
    "image/jpeg",
    {
      extension: "jpg",
      signature: (b: Uint8Array) =>
        b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255,
    },
  ],
  [
    "image/webp",
    {
      extension: "webp",
      signature: (b: Uint8Array) =>
        b.length >= 12 &&
        String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...b.slice(8, 12)) === "WEBP",
    },
  ],
  [
    "image/gif",
    {
      extension: "gif",
      signature: (b: Uint8Array) =>
        b.length >= 6 &&
        ["GIF87a", "GIF89a"].includes(String.fromCharCode(...b.slice(0, 6))),
    },
  ],
  [
    "image/avif",
    {
      extension: "avif",
      signature: (b: Uint8Array) =>
        b.length >= 12 &&
        String.fromCharCode(...b.slice(4, 12)).includes("ftypavif"),
    },
  ],
]);

const allowedAudioTypes = new Map([
  [
    "audio/mpeg",
    {
      extension: "mp3",
      signature: (b: Uint8Array) =>
        b.length >= 3 &&
        ((b[0] === 73 && b[1] === 68 && b[2] === 51) ||
          (b[0] === 255 && (b[1] & 0xe0) === 0xe0)),
    },
  ],
  [
    "audio/mp4",
    {
      extension: "m4a",
      signature: (b: Uint8Array) =>
        b.length >= 12 && String.fromCharCode(...b.slice(4, 8)) === "ftyp",
    },
  ],
  [
    "audio/x-m4a",
    {
      extension: "m4a",
      signature: (b: Uint8Array) =>
        b.length >= 12 && String.fromCharCode(...b.slice(4, 8)) === "ftyp",
    },
  ],
  [
    "audio/wav",
    {
      extension: "wav",
      signature: (b: Uint8Array) =>
        b.length >= 12 &&
        String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...b.slice(8, 12)) === "WAVE",
    },
  ],
  [
    "audio/x-wav",
    {
      extension: "wav",
      signature: (b: Uint8Array) =>
        b.length >= 12 &&
        String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...b.slice(8, 12)) === "WAVE",
    },
  ],
  [
    "audio/ogg",
    {
      extension: "ogg",
      signature: (b: Uint8Array) =>
        b.length >= 4 && String.fromCharCode(...b.slice(0, 4)) === "OggS",
    },
  ],
  [
    "audio/aac",
    {
      extension: "aac",
      signature: (b: Uint8Array) =>
        b.length >= 2 && b[0] === 255 && (b[1] & 0xf6) === 0xf0,
    },
  ],
  [
    "audio/flac",
    {
      extension: "flac",
      signature: (b: Uint8Array) =>
        b.length >= 4 && String.fromCharCode(...b.slice(0, 4)) === "fLaC",
    },
  ],
  [
    "audio/webm",
    {
      extension: "webm",
      signature: (b: Uint8Array) =>
        b.length >= 4 &&
        b[0] === 0x1a &&
        b[1] === 0x45 &&
        b[2] === 0xdf &&
        b[3] === 0xa3,
    },
  ],
]);

const allowedVideoTypes = new Map([
  ["video/mp4", { extension: "mp4", signature: (b: Uint8Array) => b.length >= 12 && String.fromCharCode(...b.slice(4, 8)) === "ftyp" }],
  ["video/webm", { extension: "webm", signature: (b: Uint8Array) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 }],
]);

const uuid = () => crypto.randomUUID();

export const Route = createFileRoute("/api/member/media")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!originAllowed(request))
          return json({ error: "Invalid request origin." }, 403);

        try {
          const form = await request.formData();
          const file = form.get("file");
          const category = String(form.get("category") ?? "");

          if (!(file instanceof File))
            return json({ error: "Choose a file to upload." }, 400);
          if (
            ![
              "avatar",
              "banner",
              "background",
              "badge",
              "project",
              "music",
              "social",
              "social_message",\n              "gallery",
            ].includes(category)
          ) {
            return json({ error: "Unsupported image category." }, 400);
          }

          let ownerAccountId: string | null = null;
          let ownerUserId: string | null = null;
          let profileId: string | null = null;

          const database = (env as unknown as { DB?: D1Database }).DB;
          if (!database)
            return json({ error: "Database is unavailable." }, 503);

          if (category === "badge") {
            const actor = await verifyOwner(request);
            if (!actor || !isPrimaryOwnerEmail(actor)) {
              return json(
                { error: "Only a primary owner can upload badge images." },
                403,
              );
            }

            const owner = await database
              .prepare(
                `SELECT u.id AS user_id, a.id AS account_id, p.id AS profile_id
                 FROM users u
                 JOIN accounts a ON a.id = u.id
                 LEFT JOIN profiles p ON p.account_id = a.id
                 WHERE lower(u.email) = lower(?) AND lower(a.email) = lower(?)
                 LIMIT 1`,
              )
              .bind(actor, actor)
              .first<{
                user_id: string;
                account_id: string;
                profile_id: string | null;
              }>();

            if (!owner)
              return json(
                { error: "Owner media identity is unavailable." },
                500,
              );

            ownerUserId = owner.user_id;
            ownerAccountId = owner.account_id;
            profileId = owner.profile_id;
          } else {
            const account = await currentAccount(request);
            if (!account)
              return json(
                { error: "Please sign in before uploading profile images." },
                401,
              );
            ownerAccountId = account.id;

            const owned = await database
              .prepare(
                "SELECT id, user_id FROM profiles WHERE account_id = ? LIMIT 1",
              )
              .bind(account.id)
              .first<{ id: string; user_id: string }>();
            if (!owned)
              return json(
                { error: "No profile is linked to this account." },
                404,
              );
            ownerUserId = owned.user_id;
            profileId = owned.id;
          }

          const isMusic = category === "music";
          const maxBytes = isMusic
            ? 15 * 1024 * 1024
            : category === "avatar"
              ? 5 * 1024 * 1024
              : 10 * 1024 * 1024;
          if (file.size < 1 || file.size > maxBytes) {
            return json(
              {
                error: `File must be smaller than ${Math.round(maxBytes / 1024 / 1024)} MB.`,
              },
              400,
            );
          }
          const mime = file.type.toLowerCase();
          const isMessageAudio = category === 'social_message' && mime.startsWith('audio/')
          const isMessageVideo = (category === 'social_message' || category === 'social_post') && mime.startsWith('video/')
          const format = isMusic || isMessageAudio
            ? allowedAudioTypes.get(mime)
            : isMessageVideo ? allowedVideoTypes.get(mime) : allowedTypes.get(mime);
          if (!format)
            return json(
              {
                error: isMusic || isMessageAudio
                  ? "Use MP3, M4A, AAC, WAV, OGG, FLAC, or WebM audio."
                  : isMessageVideo ? "Use an MP4 or WebM video." : "Use a PNG, JPG, WebP, GIF, or AVIF image.",
              },
              400,
            );
          const bytes = await file.arrayBuffer();
          const signature = new Uint8Array(bytes);
          if (!format.signature(signature))
            return json(
              { error: "The file contents do not match its file type." },
              400,
            );
          const runtime = env as unknown as {
            DB?: D1Database;
            MUSIC_BUCKET?: R2Bucket;
          };
          if (!runtime.DB || !runtime.MUSIC_BUCKET) {
            return json({ error: "File storage is not configured." }, 503);
          }

          const id = uuid();
          const objectKey = `profiles/${profileId ?? "owner"}/${category}/${id}.${format.extension}`;

          await runtime.MUSIC_BUCKET.put(objectKey, bytes, {
            httpMetadata: { contentType: mime },
          });

          const filename =
            (file.name || `upload.${format.extension}`)
              .replaceAll("/", "_")
              .replaceAll("\\", "_")
              .slice(0, 255) || `upload.${format.extension}`;

          try {
            await runtime.DB.prepare(
              `
              INSERT INTO media_assets
                (id, owner_id, object_key, filename, content_type, size,
                 owner_account_id, profile_id, key, public_url, byte_size, category)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
            `,
            )
              .bind(
                id,
                ownerUserId,
                objectKey,
                filename,
                mime,
                file.size,
                ownerAccountId,
                profileId,
                objectKey,
                file.size,
                category,
              )
              .run();
          } catch (error) {
            await runtime.MUSIC_BUCKET.delete(objectKey).catch(() => undefined);
            throw error;
          }

          return json({ ok: true, url: `/api/media/${id}`, id });
        } catch (error) {
          console.error("Profile media upload failed:", error);
          return json({ error: "Could not upload this file." }, 500);
        }
      },
    },
  },
});
