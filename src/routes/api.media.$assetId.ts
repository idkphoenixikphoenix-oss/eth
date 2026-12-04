import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { currentAccount } from "@/lib/server/auth";

type LegacyMediaDatabase = {
  prepare(query: string): {
    bind(...values: string[]): {
      first<T>(): Promise<T | null>;
    };
  };
};

type MediaBucket = {
  get(key: string): Promise<{
    body: ReadableStream<Uint8Array>;
    httpMetadata?: { contentType?: string };
    httpEtag?: string;
  } | null>;
};

export const Route = createFileRoute("/api/media/$assetId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        // Only UUID media IDs are accepted. Object keys are never supplied by the client.
        if (
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            params.assetId,
          )
        ) {
          return new Response("Not found", { status: 404 });
        }

        const database = (env as unknown as { DB?: LegacyMediaDatabase }).DB;
        if (!database)
          return new Response("Media database is unavailable", { status: 503 });

        const asset = await database
          .prepare(
            "SELECT key AS object_key, content_type, category FROM media_assets WHERE id = ? AND category IN ('avatar', 'banner', 'background', 'badge', 'project', 'music', 'social', 'social_message', 'gallery') LIMIT 1",
          )
          .bind(params.assetId)
          .first<{
            object_key: string;
            content_type: string;
            category: string;
          }>();

        if (asset?.category === "social_message") {
          const account = await currentAccount(request);
          if (!account) return new Response("Not found", { status: 404 });
          const access = await database.prepare(
            `SELECT 1 AS allowed FROM eth_social_messages m
             JOIN eth_social_participants p ON p.conversation_id = m.conversation_id
             WHERE m.media_asset_id = ? AND p.account_id = ? AND m.deleted_at IS NULL
               AND NOT EXISTS (SELECT 1 FROM eth_social_blocks b
                 WHERE (b.blocker_id = ? AND b.blocked_id IN
                   (SELECT account_id FROM eth_social_participants WHERE conversation_id = m.conversation_id))
                    OR (b.blocked_id = ? AND b.blocker_id IN
                   (SELECT account_id FROM eth_social_participants WHERE conversation_id = m.conversation_id)))
             LIMIT 1`
          ).bind(params.assetId, account.id, account.id, account.id).first<{ allowed: number }>();
          if (!access) return new Response("Not found", { status: 404 });
        }

        const validImage =
          !!asset &&
          asset.category !== "music" &&
          /^image\/(png|jpeg|webp|gif|avif)$/i.test(asset.content_type);
        const validAudio =
          !!asset &&
          asset.category === "music" &&
          /^audio\/(mpeg|mp4|x-m4a|wav|x-wav|ogg|aac|flac|webm)$/i.test(
            asset.content_type,
          );
        if (!asset || (!validImage && !validAudio)) {
          return new Response("Not found", { status: 404 });
        }

        const bucket = (env as unknown as { MUSIC_BUCKET?: MediaBucket })
          .MUSIC_BUCKET;
        if (!bucket)
          return new Response("Media storage is unavailable", { status: 503 });

        const object = await bucket.get(asset.object_key);
        if (!object) return new Response("Not found", { status: 404 });

        return new Response(object.body, {
          headers: {
            "content-type":
              object.httpMetadata?.contentType ?? asset.content_type,
            "content-disposition": "inline",
            "cache-control": asset.category === "social_message" ? "private, no-store" : "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
            ...(object.httpEtag ? { etag: object.httpEtag } : {}),
          },
        });
      },
    },
  },
});
