-- Additive Discord identity, presence cache, global music and owner audit tables.
CREATE TABLE "discord_identities" (
  "profile_id" uuid PRIMARY KEY REFERENCES "profiles"("id") ON DELETE CASCADE,
  "discord_id" text NOT NULL UNIQUE,
  "username" text NOT NULL, "global_name" text, "discriminator" text, "avatar_hash" text, "avatar_url" text,
  "verified" boolean NOT NULL DEFAULT false, "verification_method" text NOT NULL DEFAULT 'owner_manual',
  "linked_at" timestamptz NOT NULL DEFAULT now(), "last_synced_at" timestamptz,
  "presence_status" text NOT NULL DEFAULT 'unknown' CHECK ("presence_status" IN ('online', 'idle', 'dnd', 'offline', 'unknown')),
  "activities" jsonb NOT NULL DEFAULT '[]'::jsonb, "presence_updated_at" timestamptz
);
CREATE INDEX "discord_identities_status_idx" ON "discord_identities" ("presence_status");
CREATE TABLE "global_music_settings" (
  "id" integer PRIMARY KEY DEFAULT 1 CHECK ("id" = 1), "enabled" boolean NOT NULL DEFAULT false,
  "asset_key" text, "asset_url" text, "volume" integer NOT NULL DEFAULT 25 CHECK ("volume" BETWEEN 0 AND 100),
  "autoplay" boolean NOT NULL DEFAULT false, "updated_at" timestamptz NOT NULL DEFAULT now(), "updated_by" text
);
CREATE TABLE "global_music_assets" (
  "id" text PRIMARY KEY, "file_name" text NOT NULL, "content_type" text NOT NULL, "data" bytea NOT NULL, "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "owner_audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "actor" text NOT NULL, "action" text NOT NULL,
  "target_profile_id" uuid REFERENCES "profiles"("id") ON DELETE SET NULL, "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "owner_audit_log_created_idx" ON "owner_audit_log" ("created_at");
