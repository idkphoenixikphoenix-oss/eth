-- Restore legacy uploaded profile images through the validated media endpoint.
ALTER TABLE eth_profiles ADD COLUMN avatar_url TEXT;
ALTER TABLE eth_profiles ADD COLUMN banner_url TEXT;

UPDATE eth_profiles
SET avatar_url = (
  SELECT CASE
    WHEN COALESCE(NULLIF(p.picture_url, ''), NULLIF(p.avatar_url, '')) LIKE '/media/%'
    THEN (
      SELECT '/api/media/' || m.id
      FROM media_assets m
      WHERE m.object_key = replace(substr(COALESCE(NULLIF(p.picture_url, ''), NULLIF(p.avatar_url, '')), 8), '%2F', '/')
        AND m.category = 'avatar'
      LIMIT 1
    )
    ELSE COALESCE(NULLIF(p.picture_url, ''), NULLIF(p.avatar_url, ''))
  END
  FROM profiles p
  WHERE p.id = eth_profiles.id
)
WHERE EXISTS (SELECT 1 FROM profiles p WHERE p.id = eth_profiles.id);

UPDATE eth_profiles
SET banner_url = (
  SELECT CASE
    WHEN p.banner_url LIKE '/media/%'
    THEN (
      SELECT '/api/media/' || m.id
      FROM media_assets m
      WHERE m.object_key = replace(substr(p.banner_url, 8), '%2F', '/')
        AND m.category = 'banner'
      LIMIT 1
    )
    ELSE NULLIF(p.banner_url, '')
  END
  FROM profiles p
  WHERE p.id = eth_profiles.id
)
WHERE EXISTS (SELECT 1 FROM profiles p WHERE p.id = eth_profiles.id);

-- Existing background_url values were copied during the profile restore.
-- Convert legacy /media paths to validated media IDs as well.
UPDATE eth_profiles
SET background_url = (
  SELECT CASE
    WHEN p.background_url LIKE '/media/%'
    THEN (
      SELECT '/api/media/' || m.id
      FROM media_assets m
      WHERE m.object_key = replace(substr(p.background_url, 8), '%2F', '/')
        AND m.category = 'background'
      LIMIT 1
    )
    ELSE p.background_url
  END
  FROM profiles p
  WHERE p.id = eth_profiles.id
)
WHERE EXISTS (
  SELECT 1 FROM profiles p
  WHERE p.id = eth_profiles.id AND p.background_url LIKE '/media/%'
);
