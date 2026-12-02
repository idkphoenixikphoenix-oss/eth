CREATE TABLE "collection_members" (
	"collection_id" uuid,
	"profile_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "collection_members_pkey" PRIMARY KEY("collection_id","profile_id")
);
--> statement-breakpoint
CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_reactions" (
	"profile_id" uuid,
	"member_id" text,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_reactions_pkey" PRIMARY KEY("profile_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "profile_views" (
	"profile_id" uuid,
	"visitor_hash" text,
	"visit_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_views_pkey" PRIMARY KEY("profile_id","visitor_hash","visit_date")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"username" text NOT NULL,
	"display_name" text NOT NULL,
	"title" text,
	"bio" text DEFAULT '' NOT NULL,
	"status" text,
	"location" text,
	"accent" text DEFAULT '#758DEB' NOT NULL,
	"layout" text DEFAULT 'default' NOT NULL,
	"background_url" text,
	"category" text,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"badges" text[] DEFAULT '{}'::text[] NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"visibility" text DEFAULT 'draft' NOT NULL,
	"account_state" text DEFAULT 'active' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"profile_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"category" text DEFAULT 'Other' NOT NULL,
	"status" text DEFAULT 'Active' NOT NULL,
	"technologies" text[] DEFAULT '{}'::text[] NOT NULL,
	"image_url" text,
	"url" text,
	"repo" text,
	"featured" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"profile_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "profiles_username_lower_idx" ON "profiles" (lower("username"));--> statement-breakpoint
CREATE INDEX "profiles_listing_idx" ON "profiles" ("visibility","account_state","joined_at");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_profile_slug_idx" ON "projects" ("profile_id","slug");--> statement-breakpoint
CREATE INDEX "projects_featured_idx" ON "projects" ("featured");--> statement-breakpoint
CREATE INDEX "social_links_profile_idx" ON "social_links" ("profile_id","sort_order");--> statement-breakpoint
ALTER TABLE "collection_members" ADD CONSTRAINT "collection_members_collection_id_collections_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "collection_members" ADD CONSTRAINT "collection_members_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "profile_reactions" ADD CONSTRAINT "profile_reactions_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "profile_views" ADD CONSTRAINT "profile_views_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "social_links" ADD CONSTRAINT "social_links_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;