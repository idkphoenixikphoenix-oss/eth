ALTER TABLE "profiles" ADD COLUMN "customization" jsonb DEFAULT '{}'::jsonb NOT NULL;
