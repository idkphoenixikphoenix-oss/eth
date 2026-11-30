CREATE TABLE IF NOT EXISTS "delegated_admins" (
  "email" text PRIMARY KEY NOT NULL,
  "role" text NOT NULL DEFAULT 'admin',
  "permissions" jsonb NOT NULL DEFAULT '["dashboard","members","profiles","discord","music"]'::jsonb,
  "granted_by" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
