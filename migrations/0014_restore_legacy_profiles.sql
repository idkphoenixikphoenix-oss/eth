-- Restore legacy profiles and profile views into the ETH directory.
-- Original legacy records are intentionally retained.
-- Safe to rerun: existing profile IDs and view keys are not overwritten.

INSERT OR IGNORE INTO eth_profiles (
  id,
  username,
  display_name,
  title,
  bio,
  status,
  location,
  accent,
  layout,
  background_url,
  category,
  skills,
  badges,
  featured,
  customization,
  music_enabled,
  music_url,
  music_volume,
  visibility,
  account_state,
  joined_at,
  updated_at
)
SELECT
  p.id,
  p.username,
  COALESCE(NULLIF(p.display_name, ''), p.username),
  NULLIF(p.title, ''),
  COALESCE(NULLIF(p.description, ''), p.bio, ''),
  NULLIF(p.status, ''),
  NULLIF(p.location, ''),
  COALESCE(NULLIF(p.accent, ''), '#758DEB'),
  COALESCE(NULLIF(p.layout, ''), 'default'),
  NULLIF(p.background_url, ''),
  NULL,
  '[]',
  COALESCE((
    SELECT json_group_array(ordered_badges.badge_id)
    FROM (
      SELECT pb.badge_id
      FROM profile_badges pb
      WHERE pb.profile_id = p.id
        AND pb.visible = 1
      ORDER BY pb.sort_order
    ) AS ordered_badges
  ), '[]'),
  COALESCE(p.featured, 0),
  COALESCE(NULLIF(p.customization, ''), '{}'),
  0,
  NULL,
  25,
  COALESCE(p.visibility, 'draft'),
  COALESCE(NULLIF(a.account_status, ''), 'active'),
  COALESCE(unixepoch(NULLIF(p.created_at, '')) * 1000, unixepoch('now') * 1000),
  COALESCE(unixepoch(NULLIF(p.updated_at, '')) * 1000, unixepoch('now') * 1000)
FROM profiles p
LEFT JOIN accounts a
  ON a.id = COALESCE(p.account_id, p.user_id);

-- Preserve every unique historical view. Missing created_at values use
-- midnight UTC on the original visit_date as a deterministic fallback.
INSERT INTO eth_profile_views (
  profile_id,
  visitor_hash,
  visit_date,
  created_at
)
SELECT
  pv.profile_id,
  pv.visitor_hash,
  pv.visit_date,
  COALESCE(
    unixepoch(NULLIF(pv.created_at, '')) * 1000,
    unixepoch(pv.visit_date) * 1000,
    unixepoch('now') * 1000
  )
FROM profile_views pv
INNER JOIN eth_profiles ep
  ON ep.id = pv.profile_id
ON CONFLICT(profile_id, visitor_hash, visit_date) DO NOTHING;
