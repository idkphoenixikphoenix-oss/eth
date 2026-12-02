ALTER TABLE "global_music_assets" ADD COLUMN "object_key" text;
ALTER TABLE "global_music_assets" ALTER COLUMN "data" DROP NOT NULL;
