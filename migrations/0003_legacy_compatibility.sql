-- Additive compatibility migration.
-- Preserve legacy columns and existing records.

-- Preserve existing legacy accounts and password hashes.
INSERT OR IGNORE INTO accounts
  (id,email,username,display_name,password_hash,role,account_status,created_at,updated_at)
SELECT id,email,username,username,password_hash,role,state,created_at,created_at
FROM users;

-- Profiles
ALTER TABLE profiles ADD COLUMN account_id TEXT;
ALTER TABLE profiles ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN picture_url TEXT;
ALTER TABLE profiles ADD COLUMN banner_url TEXT;
ALTER TABLE profiles ADD COLUMN customization TEXT NOT NULL DEFAULT '{}';

UPDATE profiles
SET account_id = user_id,
    description = COALESCE(bio, ''),
    picture_url = avatar_url;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_account_id
ON profiles(account_id)
WHERE account_id IS NOT NULL;

-- Badges
ALTER TABLE badges ADD COLUMN variant TEXT NOT NULL DEFAULT 'custom';
ALTER TABLE badges ADD COLUMN icon_key TEXT;
ALTER TABLE badges ADD COLUMN visible INTEGER NOT NULL DEFAULT 1;
ALTER TABLE badges ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';

UPDATE badges
SET icon_key = image_key,
    visible = active,
    updated_at = created_at;

-- Profile badge assignments
ALTER TABLE profile_badges ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profile_badges ADD COLUMN visible INTEGER NOT NULL DEFAULT 1;

-- Social links
ALTER TABLE social_links ADD COLUMN label TEXT NOT NULL DEFAULT '';

UPDATE social_links SET label = title;

-- Projects
ALTER TABLE projects ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN thumbnail_key TEXT;
ALTER TABLE projects ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';

UPDATE projects
SET description = COALESCE(summary, ''),
    thumbnail_key = NULLIF(image_url, ''),
    visibility = 'public';

-- Media assets
ALTER TABLE media_assets ADD COLUMN owner_account_id TEXT;
ALTER TABLE media_assets ADD COLUMN profile_id TEXT;
ALTER TABLE media_assets ADD COLUMN key TEXT;
ALTER TABLE media_assets ADD COLUMN public_url TEXT;
ALTER TABLE media_assets ADD COLUMN byte_size INTEGER;
ALTER TABLE media_assets ADD COLUMN category TEXT NOT NULL DEFAULT 'profile';

UPDATE media_assets
SET owner_account_id = owner_id,
    key = object_key,
    byte_size = size,
    profile_id = (
      SELECT p.id
      FROM profiles p
      WHERE p.user_id = media_assets.owner_id
      LIMIT 1
    );

CREATE UNIQUE INDEX IF NOT EXISTS idx_media_assets_key
ON media_assets(key)
WHERE key IS NOT NULL;

-- Invitations
ALTER TABLE invitations ADD COLUMN recipient_email TEXT;
ALTER TABLE invitations ADD COLUMN revoked_at TEXT;

UPDATE invitations
SET revoked_at = CASE
  WHEN revoked = 1 THEN created_at
  ELSE NULL
END;

-- Audit logs
ALTER TABLE audit_logs ADD COLUMN actor_account_id TEXT;
ALTER TABLE audit_logs ADD COLUMN target_type TEXT;

UPDATE audit_logs
SET actor_account_id = actor_id;

-- Profile view timestamps
ALTER TABLE profile_views ADD COLUMN created_at TEXT NOT NULL DEFAULT '';

UPDATE profile_views
SET created_at = visit_date;
