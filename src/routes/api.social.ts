import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { allowRateLimitedAction, currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = {
  bind(...values: (string | number | null)[]): Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results?: T[] }>
  run(): Promise<unknown>
}
type Database = { prepare(query: string): Statement; batch(statements: Statement[]): Promise<unknown[]> }
function database() {
  const db = (env as unknown as { DB?: Database }).DB
  if (!db) throw new Error('Database is not configured.')
  return db
}
type MemberRow = { id: string; username: string; displayName: string; avatarUrl: string | null; accent: string; visibility: string }
async function memberForAccount(accountId: string) {
  return database().prepare(`
    SELECT a.id, ep.username, ep.display_name AS displayName,
           ep.avatar_url AS avatarUrl, ep.accent, ep.visibility
    FROM accounts a
    JOIN profiles p ON p.account_id = a.id
    JOIN eth_profiles ep ON ep.id = p.id
    WHERE a.id = ? AND a.account_status = 'active' AND ep.account_state = 'active'
    LIMIT 1
  `).bind(accountId).first<MemberRow>()
}
async function ownedSocialMedia(accountId: string, assetId: string | null, category = 'social') {
  if (!assetId) return true
  if (!/^[0-9a-f-]{36}$/i.test(assetId)) return false
  const mediaFilter = category === 'social_message' ? "(content_type LIKE 'image/%' OR content_type LIKE 'audio/%' OR content_type LIKE 'video/%')" : category === 'social_post' ? "(content_type LIKE 'image/%' OR content_type LIKE 'video/%')" : "content_type LIKE 'image/%'"
  const asset = await database().prepare(
    'SELECT id FROM media_assets WHERE id = ? AND owner_account_id = ? AND category = ? AND ' + mediaFilter + ' LIMIT 1'
  ).bind(assetId, accountId, category).first<{ id: string }>()
  return !!asset
}
async function isBlocked(first: string, second: string) {
  return !!(await database().prepare(
    'SELECT 1 AS found FROM eth_social_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1'
  ).bind(first, second, second, first).first<{ found: number }>())
}

async function isBlockedAnyInGroup(targetId: string, conversationId: string) {
  return !!(await database().prepare(`
    SELECT 1 AS found FROM eth_social_participants sp JOIN eth_social_blocks b
      ON (b.blocker_id = sp.account_id AND b.blocked_id = ?)
      OR (b.blocker_id = ? AND b.blocked_id = sp.account_id)
    WHERE sp.conversation_id = ? LIMIT 1
  `).bind(targetId, targetId, conversationId).first<{ found: number }>())
}

async function visiblePost(postId: string, viewerId: string) {
  return !!(await database().prepare(`
    SELECT p.id FROM eth_social_posts p
    JOIN accounts a ON a.id = p.account_id
    JOIN profiles pr ON pr.account_id = a.id
    JOIN eth_profiles ep ON ep.id = pr.id
    WHERE p.id = ? AND a.account_status = 'active' AND ep.account_state = 'active'
      AND (a.id = ? OR ep.visibility IN ('public','unlisted'))
      AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b
        WHERE (b.blocker_id = ? AND b.blocked_id = a.id)
           OR (b.blocker_id = a.id AND b.blocked_id = ?))
    LIMIT 1
  `).bind(postId, viewerId, viewerId, viewerId).first<{ id: string }>());
}

export const Route = createFileRoute('/api/social')({
  server: { handlers: {
    GET: async ({ request }) => {
      try {
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to use ETH Social.' }, 401)
        const db = database()
        const view = new URL(request.url).searchParams.get('view') || 'home'
        const me = await memberForAccount(account.id)
        if (!me) return json({ error: 'Your ETH profile is not ready.' }, 404)
        const now = Date.now()
        if (view === 'home') {
          await db.prepare('DELETE FROM eth_social_stories WHERE expires_at <= ?').bind(now).run()
          const [stories, posts, inbox, following] = await Promise.all([
            db.prepare(`
              SELECT s.id, s.caption, s.media_asset_id AS mediaAssetId, s.created_at AS createdAt,
                     s.expires_at AS expiresAt, s.audience, a.id AS accountId, ep.username,
                     ep.display_name AS displayName, ep.avatar_url AS avatarUrl, ep.accent,
                     (SELECT COUNT(*) FROM eth_social_story_views v WHERE v.story_id = s.id) AS views,
                     EXISTS(SELECT 1 FROM eth_social_story_views v WHERE v.story_id = s.id AND v.viewer_id = ?) AS viewed
              FROM eth_social_stories s
              JOIN accounts a ON a.id = s.account_id
              JOIN profiles p ON p.account_id = a.id
              JOIN eth_profiles ep ON ep.id = p.id
              WHERE s.expires_at > ? AND ep.account_state = 'active'
                AND ep.visibility IN ('public','unlisted')
                AND (s.audience = 'public' OR s.account_id = ? OR EXISTS(SELECT 1 FROM eth_social_close_friends cf WHERE cf.account_id = s.account_id AND cf.friend_id = ?))
                AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id = ? AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = ?))
              ORDER BY s.created_at DESC LIMIT 100
            `).bind(account.id, now, account.id, account.id, account.id, account.id).all<Record<string, unknown>>(),
            db.prepare(`
              SELECT p.id, p.body, p.media_asset_id AS mediaAssetId, ma.content_type AS mediaContentType, p.created_at AS createdAt,
                     a.id AS accountId, ep.username, ep.display_name AS displayName,
                     ep.avatar_url AS avatarUrl, ep.accent,
                     (SELECT COUNT(*) FROM eth_social_post_reactions r WHERE r.post_id = p.id) AS likes,
                     (SELECT COUNT(*) FROM eth_social_comments c WHERE c.post_id = p.id) AS comments,
                     (SELECT COUNT(*) FROM eth_social_reposts rr WHERE rr.post_id = p.id) AS reposts,
                     EXISTS(SELECT 1 FROM eth_social_bookmarks b WHERE b.post_id = p.id AND b.account_id = ?) AS bookmarked,
                     EXISTS(SELECT 1 FROM eth_social_reposts mine WHERE mine.post_id = p.id AND mine.account_id = ?) AS reposted,
                     EXISTS(SELECT 1 FROM eth_social_post_reactions r WHERE r.post_id = p.id AND r.account_id = ?) AS liked
              FROM eth_social_posts p
              LEFT JOIN media_assets ma ON ma.id = p.media_asset_id
              JOIN accounts a ON a.id = p.account_id
              JOIN profiles pr ON pr.account_id = a.id
              JOIN eth_profiles ep ON ep.id = pr.id
              WHERE a.account_status = 'active' AND ep.account_state = 'active'
                AND ep.visibility IN ('public','unlisted')
                AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id = ? AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = ?))
              ORDER BY p.created_at DESC LIMIT 60
            `).bind(account.id, account.id, account.id, account.id, account.id).all<Record<string, unknown>>(),
            db.prepare(`
              SELECT c.id AS conversationId, c.title, c.title IS NOT NULL AS isGroup, c.avatar_asset_id AS groupAvatarAssetId,
                     (SELECT COUNT(*) FROM eth_social_participants cp WHERE cp.conversation_id = c.id) AS participantCount,
                     c.updated_at AS updatedAt, other.id AS accountId,
                     COALESCE(ep.username, '') AS username,
                     COALESCE(c.title, ep.display_name, 'Group chat') AS displayName,
                     CASE WHEN c.avatar_asset_id IS NOT NULL THEN '/api/media/' || c.avatar_asset_id ELSE ep.avatar_url END AS avatarUrl,
                     COALESCE(ep.accent, '#758DEB') AS accent,
                     m.body AS lastMessage, m.media_asset_id AS lastMediaAssetId,
                     m.created_at AS lastMessageAt, m.sender_id AS lastSenderId,
                     mr.status AS requestStatus, mr.sender_id AS requestSenderId, mr.recipient_id AS requestRecipientId,
                     (SELECT COUNT(*) FROM eth_social_messages unread
                       WHERE unread.conversation_id = c.id AND unread.sender_id <> ?
                         AND unread.created_at > COALESCE(mine.last_read_at, 0)
                         AND unread.deleted_at IS NULL) AS unread,
                     mine.pinned_at AS pinnedAt, mine.muted_until AS mutedUntil
              FROM eth_social_participants mine
              JOIN eth_social_conversations c ON c.id = mine.conversation_id
              LEFT JOIN eth_social_message_requests mr ON mr.conversation_id = c.id
              LEFT JOIN accounts other ON other.id = (
                SELECT sp.account_id FROM eth_social_participants sp
                WHERE sp.conversation_id = c.id AND sp.account_id <> mine.account_id
                ORDER BY sp.rowid LIMIT 1
              )
              LEFT JOIN profiles pr ON pr.account_id = other.id
              LEFT JOIN eth_profiles ep ON ep.id = pr.id
              LEFT JOIN eth_social_messages m ON m.id = (
                SELECT lm.id FROM eth_social_messages lm
                WHERE lm.conversation_id = c.id AND lm.deleted_at IS NULL
                ORDER BY lm.created_at DESC LIMIT 1
              )
              WHERE mine.account_id = ? AND mine.archived_at IS NULL
                AND NOT EXISTS(
                  SELECT 1 FROM eth_social_blocks b
                  JOIN eth_social_participants blocked ON blocked.conversation_id = c.id
                  WHERE blocked.account_id <> mine.account_id
                    AND ((b.blocker_id = mine.account_id AND b.blocked_id = blocked.account_id)
                      OR (b.blocker_id = blocked.account_id AND b.blocked_id = mine.account_id))
                )
              ORDER BY CASE WHEN mine.pinned_at IS NULL THEN 1 ELSE 0 END,
                       mine.pinned_at DESC, COALESCE(m.created_at, c.updated_at) DESC LIMIT 50
            `).bind(account.id, account.id).all<Record<string, unknown>>(),
            db.prepare('SELECT profile_id FROM eth_profile_follows WHERE follower_id = ?').bind(account.id).all<{ profile_id: string }>(),
          ])
          return json({ me, stories: stories.results ?? [], posts: posts.results ?? [], inbox: inbox.results ?? [], followingCount: following.results?.length ?? 0 })
        }
        if (view === 'messages') {
          const conversationId = new URL(request.url).searchParams.get('conversationId') || ''
          if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return json({ error: 'Choose a conversation.' }, 400)
          const participant = await db.prepare('SELECT 1 AS found FROM eth_social_participants WHERE conversation_id = ? AND account_id = ? AND archived_at IS NULL').bind(conversationId, account.id).first<{ found: number }>()
          if (!participant) return json({ error: 'Conversation not found.' }, 404)
          const conversationInfo = await db.prepare(`
            SELECT c.title, c.title IS NOT NULL AS isGroup, c.description, c.avatar_asset_id AS avatarAssetId,
                   (SELECT COUNT(*) FROM eth_social_participants cp WHERE cp.conversation_id = c.id) AS participantCount,
                   mine.role, mine.muted_until AS mutedUntil,
                   mr.status AS requestStatus, mr.sender_id AS requestSenderId, mr.recipient_id AS requestRecipientId
            FROM eth_social_conversations c
            JOIN eth_social_participants mine ON mine.conversation_id = c.id AND mine.account_id = ?
            LEFT JOIN eth_social_message_requests mr ON mr.conversation_id = c.id
            WHERE c.id = ? LIMIT 1
          `).bind(account.id, conversationId).first<Record<string, unknown>>()
          if (!conversationInfo) return json({ error: 'This conversation is unavailable.' }, 404)
          const blocked = await db.prepare(`
            SELECT 1 AS found FROM eth_social_participants sp
            JOIN eth_social_blocks b ON
              (b.blocker_id = ? AND b.blocked_id = sp.account_id)
              OR (b.blocker_id = sp.account_id AND b.blocked_id = ?)
            WHERE sp.conversation_id = ? AND sp.account_id <> ? LIMIT 1
          `).bind(account.id, account.id, conversationId, account.id).first<{ found: number }>()
          if (blocked) return json({ error: 'This conversation is unavailable.' }, 403)
          const participants = await db.prepare(`
            SELECT a.id, ep.username, ep.display_name AS displayName, ep.avatar_url AS avatarUrl,
                   ep.accent, sp.role, sp.joined_at AS joinedAt, sp.typing_until AS typingUntil
            FROM eth_social_participants sp JOIN accounts a ON a.id = sp.account_id
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE sp.conversation_id = ? ORDER BY CASE WHEN sp.role = 'admin' THEN 0 ELSE 1 END, sp.joined_at
          `).bind(conversationId).all<Record<string, unknown>>()
          const messages = await db.prepare(`
            SELECT m.id, m.body, m.media_asset_id AS mediaAssetId, ma.content_type AS mediaContentType, m.created_at AS createdAt,
                   m.sender_id AS senderId, ep.username AS senderUsername,
                   ep.display_name AS senderDisplayName, ep.avatar_url AS senderAvatarUrl,
                   m.sender_id = ? AS mine, m.edited_at AS editedAt, m.parent_id AS parentId,
                   m.pinned_at AS pinnedAt, m.forwarded_from_id AS forwardedFromId,
                   (SELECT COUNT(*) FROM eth_social_participants readers WHERE readers.conversation_id = m.conversation_id AND readers.account_id <> m.sender_id AND readers.last_read_at >= m.created_at) AS readByCount,
                   (SELECT mr.reaction FROM eth_social_message_reactions mr WHERE mr.message_id = m.id AND mr.account_id = ?) AS myReaction
            FROM eth_social_messages m LEFT JOIN media_assets ma ON ma.id = m.media_asset_id JOIN accounts a ON a.id = m.sender_id
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE m.conversation_id = ? AND m.deleted_at IS NULL
            ORDER BY m.created_at DESC LIMIT 100
          `).bind(account.id, account.id, conversationId).all<Record<string, unknown>>()
          await db.prepare('UPDATE eth_social_participants SET last_read_at = ?, typing_until = NULL WHERE conversation_id = ? AND account_id = ?').bind(now, conversationId, account.id).run()
          return json({ conversationId, conversation: conversationInfo, participants: participants.results ?? [], messages: (messages.results ?? []).reverse() })
        }
        if (view === 'comments') {
          const postId = new URL(request.url).searchParams.get('postId') || ''
          if (!(await visiblePost(postId, account.id))) return json({ error: 'Post not found.' }, 404)
          const rows = await db.prepare(`
            SELECT c.id, c.body, c.created_at AS createdAt, a.username,
                   ep.display_name AS displayName, ep.avatar_url AS avatarUrl
            FROM eth_social_comments c JOIN accounts a ON a.id = c.account_id
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE c.post_id = ? ORDER BY c.created_at ASC LIMIT 100
          `).bind(postId).all<Record<string, unknown>>()
          return json({ comments: rows.results ?? [] })
        }
        return json({ error: 'Unknown Social view.' }, 400)
      } catch (error) {
        console.error('ETH Social load failed:', error)
        return json({ error: 'Could not load ETH Social.' }, 500)
      }
    },
    POST: async ({ request }) => {
      try {
        if (!originAllowed(request)) return json({ error: 'Invalid request origin.' }, 403)
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to use ETH Social.' }, 401)
        const db = database()
        const body = await request.json() as Record<string, unknown>
        const action = String(body.action ?? '')
        const now = Date.now()
        if (!(await allowRateLimitedAction('social:' + action, account.id, action === 'typing' ? 60 : action === 'send_message' ? 60 : 30, action === 'typing' ? 60 * 1000 : 60 * 60 * 1000)))
          return json({ error: 'You are doing that too quickly. Try again later.' }, 429)

        if (action === 'create_group') {
          const title = typeof body.title === 'string' ? body.title.trim().slice(0, 50) : ''
          const rawMembers = Array.isArray(body.usernames) ? body.usernames : []
          const usernames = [...new Set(rawMembers.map(value => String(value).trim().replace(/^@/, '').toLowerCase()).filter(value => /^[a-z0-9_]{2,20}$/.test(value)))].slice(0, 19)
          if (title.length < 2 || usernames.length < 2) return json({ error: 'Add a group name and at least two other members.' }, 400)
          const members = await db.prepare(`
            SELECT a.id, ep.id AS profileId, ep.username FROM accounts a
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE lower(ep.username) IN (${usernames.map(() => '?').join(',')})
              AND a.account_status = 'active' AND ep.account_state = 'active'
              AND ep.visibility IN ('public','unlisted')
          `).bind(...usernames).all<{ id: string; profileId: string; username: string }>()
          const found = members.results ?? []
          if (found.length !== usernames.length) return json({ error: 'One or more usernames could not be found or cannot receive messages.' }, 404)
          for (const member of found) if (member.id === account.id || await isBlocked(account.id, member.id)) return json({ error: 'One of those members is unavailable.' }, 403)
          const senderProfile = await db.prepare('SELECT ep.id AS profileId FROM profiles p JOIN eth_profiles ep ON ep.id = p.id WHERE p.account_id = ? LIMIT 1').bind(account.id).first<{profileId:string}>()
          for (const member of found) {
            const pref = await db.prepare('SELECT preferences FROM eth_user_preferences WHERE account_id = ?').bind(member.id).first<{preferences:string}>()
            let policy = 'everyone'
            try { policy = JSON.parse(pref?.preferences ?? '{}').privacy?.allowMessagesFrom ?? 'everyone' } catch { policy = 'everyone' }
            if (policy === 'nobody') return json({error:'One of those members is not accepting message requests.'},403)
            if (policy === 'following') {
              const follows = senderProfile ? await db.prepare('SELECT 1 AS found FROM eth_profile_follows WHERE follower_id=? AND profile_id=? LIMIT 1').bind(member.id,senderProfile.profileId).first<{found:number}>() : null
              if (!follows) return json({error:'One of those members only accepts messages from people they follow.'},403)
            }
          }
          for (let i = 0; i < found.length; i++) for (let j = i + 1; j < found.length; j++) if (await isBlocked(found[i].id, found[j].id)) return json({ error: 'Those members cannot be placed in the same group.' }, 403)
          const id = crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_conversations (id, created_by, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, account.id, title, now, now).run()
          await db.batch([
            db.prepare("INSERT INTO eth_social_participants (conversation_id, account_id, last_read_at, role, joined_at) VALUES (?, ?, ?, 'admin', ?)").bind(id, account.id, now, now),
            ...found.map(member => db.prepare("INSERT INTO eth_social_participants (conversation_id, account_id, role, joined_at) VALUES (?, ?, 'member', ?)").bind(id, member.id, now)),
          ])
          return json({ ok: true, conversationId: id })
        }
        if (action === 'start_conversation') {
          const username = String(body.username ?? '').trim().replace(/^@/, '').toLowerCase()
          if (!/^[a-z0-9_]{2,20}$/.test(username)) return json({ error: 'Enter a valid member username.' }, 400)
          const target = await db.prepare(`
            SELECT a.id, ep.id AS profileId, ep.username FROM accounts a
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE lower(ep.username) = ? AND a.account_status = 'active'
              AND ep.account_state = 'active' AND ep.visibility IN ('public','unlisted') LIMIT 1
          `).bind(username).first<{ id: string; profileId: string; username: string }>()
          if (!target) return json({ error: 'That member could not be found.' }, 404)
          if (target.id === account.id) return json({ error: 'You cannot message yourself.' }, 400)
          if (await isBlocked(account.id, target.id)) return json({ error: 'This member is unavailable.' }, 403)
          const preferences = await db.prepare('SELECT preferences FROM eth_user_preferences WHERE account_id = ?').bind(target.id).first<{ preferences: string }>()
          let messagePolicy = 'everyone'
          let requestRequired = false
          try { messagePolicy = JSON.parse(preferences?.preferences ?? '{}').privacy?.allowMessagesFrom ?? 'everyone' } catch { messagePolicy = 'everyone' }
          if (messagePolicy === 'nobody') return json({ error: 'This member is not accepting message requests.' }, 403)
          if (messagePolicy === 'following') {
            const senderProfile = await db.prepare('SELECT ep.id AS profileId FROM profiles p JOIN eth_profiles ep ON ep.id = p.id WHERE p.account_id = ? LIMIT 1').bind(account.id).first<{ profileId: string }>()
            const follows = senderProfile ? await db.prepare('SELECT 1 AS found FROM eth_profile_follows WHERE follower_id = ? AND profile_id = ? LIMIT 1').bind(target.id, senderProfile.profileId).first<{ found: number }>() : null
            if (!follows) requestRequired = true
          }
          const existing = await db.prepare(`
            SELECT c.id FROM eth_social_conversations c
            JOIN eth_social_participants a ON a.conversation_id = c.id AND a.account_id = ?
            JOIN eth_social_participants b ON b.conversation_id = c.id AND b.account_id = ?
            WHERE c.title IS NULL AND (SELECT COUNT(*) FROM eth_social_participants x WHERE x.conversation_id = c.id) = 2
              AND NOT EXISTS(SELECT 1 FROM eth_social_message_requests mr WHERE mr.conversation_id=c.id AND mr.status='declined')
            LIMIT 1
          `).bind(account.id, target.id).first<{ id: string }>()
          if (existing) {
            await db.prepare('UPDATE eth_social_participants SET archived_at = NULL WHERE conversation_id = ? AND account_id = ?').bind(existing.id, account.id).run()
            const pending = await db.prepare('SELECT status FROM eth_social_message_requests WHERE conversation_id=?').bind(existing.id).first<{status:string}>()
            return json({ ok: true, conversationId: existing.id, request: pending?.status === 'pending' })
          }
          const id = crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_conversations (id, created_by, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(id, account.id, now, now).run()
          await db.batch([
            db.prepare('INSERT INTO eth_social_participants (conversation_id, account_id, last_read_at) VALUES (?, ?, ?)').bind(id, account.id, now),
            db.prepare('INSERT INTO eth_social_participants (conversation_id, account_id) VALUES (?, ?)').bind(id, target.id),
          ])
          if (requestRequired) await db.prepare("INSERT INTO eth_social_message_requests (conversation_id,sender_id,recipient_id,status,created_at,updated_at) VALUES (?,?,?,'pending',?,?)").bind(id,account.id,target.id,now,now).run()
          return json({ ok: true, conversationId: id, request: requestRequired })
        }
        if (action === 'add_group_member') {
          const conversationId = String(body.conversationId ?? '')
          const username = String(body.username ?? '').trim().replace(/^@/, '').toLowerCase()
          const group = await db.prepare(`SELECT c.created_by, mine.role FROM eth_social_conversations c JOIN eth_social_participants mine ON mine.conversation_id = c.id AND mine.account_id = ? WHERE c.id = ? AND c.title IS NOT NULL LIMIT 1`).bind(account.id, conversationId).first<{ created_by: string; role: string }>()
          if (!group || (group.created_by !== account.id && group.role !== 'admin')) return json({ error: 'Only group admins can add members.' }, 403)
          const target = await db.prepare(`SELECT a.id FROM accounts a JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id WHERE lower(ep.username) = ? AND a.account_status = 'active' AND ep.account_state = 'active' AND ep.visibility IN ('public','unlisted') LIMIT 1`).bind(username).first<{ id: string }>()
          if (!target || target.id === account.id || await isBlocked(account.id, target.id) || await isBlockedAnyInGroup(target.id, conversationId)) return json({ error: 'Member not found or unavailable.' }, 404)
          const count = await db.prepare('SELECT COUNT(*) AS total FROM eth_social_participants WHERE conversation_id = ?').bind(conversationId).first<{ total: number }>()
          if ((count?.total ?? 0) >= 50) return json({ error: 'Groups are limited to 50 members.' }, 400)
          await db.prepare("INSERT OR IGNORE INTO eth_social_participants (conversation_id, account_id, role, joined_at) VALUES (?, ?, 'member', ?)").bind(conversationId, target.id, now).run()
          await db.prepare('UPDATE eth_social_conversations SET updated_at = ? WHERE id = ?').bind(now, conversationId).run()
          return json({ ok: true })
        }
        if (action === 'rename_group') {
          const conversationId = String(body.conversationId ?? '')
          const title = typeof body.title === 'string' ? body.title.trim().slice(0, 50) : ''
          const group = await db.prepare(`SELECT c.created_by, mine.role FROM eth_social_conversations c JOIN eth_social_participants mine ON mine.conversation_id = c.id AND mine.account_id = ? WHERE c.id = ? AND c.title IS NOT NULL LIMIT 1`).bind(account.id, conversationId).first<{ created_by: string; role: string }>()
          if (!group || (group.created_by !== account.id && group.role !== 'admin')) return json({ error: 'Only group admins can rename this group.' }, 403)
          if (title.length < 2) return json({ error: 'Group names must be at least 2 characters.' }, 400)
          await db.prepare('UPDATE eth_social_conversations SET title = ?, updated_at = ? WHERE id = ?').bind(title, now, conversationId).run()
          return json({ ok: true })
        }
        if (action === 'leave_group' || action === 'remove_group_member') {
          const conversationId = String(body.conversationId ?? '')
          const group = await db.prepare(`SELECT c.created_by, mine.role FROM eth_social_conversations c JOIN eth_social_participants mine ON mine.conversation_id = c.id AND mine.account_id = ? WHERE c.id = ? AND c.title IS NOT NULL LIMIT 1`).bind(account.id, conversationId).first<{ created_by: string; role: string }>()
          if (!group) return json({ error: 'Group not found.' }, 404)
          const targetId = action === 'leave_group' ? account.id : String(body.accountId ?? '')
          if (action === 'remove_group_member' && group.created_by !== account.id && group.role !== 'admin') return json({ error: 'Only group admins can remove members.' }, 403)
          if (action === 'remove_group_member' && targetId === group.created_by) return json({ error: 'The group creator cannot be removed.' }, 400)
          await db.prepare('DELETE FROM eth_social_participants WHERE conversation_id = ? AND account_id = ?').bind(conversationId, targetId).run()
          if (targetId === group.created_by) {
            const next = await db.prepare('SELECT account_id FROM eth_social_participants WHERE conversation_id = ? ORDER BY joined_at, rowid LIMIT 1').bind(conversationId).first<{ account_id: string }>()
            if (next) await db.prepare("UPDATE eth_social_participants SET role = 'admin' WHERE conversation_id = ? AND account_id = ?").bind(conversationId, next.account_id).run()
          }
          const remaining = await db.prepare('SELECT COUNT(*) AS total FROM eth_social_participants WHERE conversation_id = ?').bind(conversationId).first<{ total: number }>()
          if (!remaining?.total) await db.prepare('DELETE FROM eth_social_conversations WHERE id = ?').bind(conversationId).run()
          return json({ ok: true })
        }
        if (action === 'pin_conversation' || action === 'mute_conversation' || action === 'archive_conversation') {
          const conversationId = String(body.conversationId ?? '')
          const mine = await db.prepare('SELECT 1 AS found FROM eth_social_participants WHERE conversation_id = ? AND account_id = ?').bind(conversationId, account.id).first<{ found: number }>()
          if (!mine) return json({ error: 'Conversation not found.' }, 404)
          if (action === 'pin_conversation') await db.prepare('UPDATE eth_social_participants SET pinned_at = CASE WHEN pinned_at IS NULL THEN ? ELSE NULL END WHERE conversation_id = ? AND account_id = ?').bind(now, conversationId, account.id).run()
          if (action === 'mute_conversation') await db.prepare('UPDATE eth_social_participants SET muted_until = CASE WHEN muted_until > ? THEN NULL ELSE ? END WHERE conversation_id = ? AND account_id = ?').bind(now, now + 7 * 24 * 60 * 60 * 1000, conversationId, account.id).run()
          if (action === 'archive_conversation') await db.prepare('UPDATE eth_social_participants SET archived_at = ? WHERE conversation_id = ? AND account_id = ?').bind(now, conversationId, account.id).run()
          return json({ ok: true })
        }
        if (action === 'edit_message' || action === 'delete_message') {
          const messageId = String(body.messageId ?? '')
          const text = typeof body.body === 'string' ? body.body.trim() : ''
          if (action === 'edit_message' && (!text || text.length > 2000)) return json({ error: 'Messages must be 1–2,000 characters.' }, 400)
          const owned = await db.prepare('SELECT conversation_id FROM eth_social_messages WHERE id = ? AND sender_id = ? AND deleted_at IS NULL').bind(messageId, account.id).first<{ conversation_id: string }>()
          if (!owned) return json({ error: 'Message not found.' }, 404)
          if (action === 'edit_message') await db.prepare('UPDATE eth_social_messages SET body = ?, edited_at = ? WHERE id = ? AND sender_id = ?').bind(text, now, messageId, account.id).run()
          else await db.prepare("UPDATE eth_social_messages SET body = '', media_asset_id = NULL, deleted_at = ? WHERE id = ? AND sender_id = ?").bind(now, messageId, account.id).run()
          await db.prepare('UPDATE eth_social_conversations SET updated_at = ? WHERE id = ?').bind(now, owned.conversation_id).run()
          return json({ ok: true })
        }
        if (action === 'react_message') {
          const messageId = String(body.messageId ?? '')
          const reaction = String(body.reaction ?? '❤️')
          if (!['❤️','😂','🔥','👍','😮','😭'].includes(reaction)) return json({ error: 'Unsupported reaction.' }, 400)
          const message = await db.prepare('SELECT m.conversation_id FROM eth_social_messages m JOIN eth_social_participants p ON p.conversation_id = m.conversation_id WHERE m.id = ? AND p.account_id = ? AND m.deleted_at IS NULL LIMIT 1').bind(messageId, account.id).first<{ conversation_id: string }>()
          if (!message) return json({ error: 'Message not found.' }, 404)
          const current = await db.prepare('SELECT reaction FROM eth_social_message_reactions WHERE message_id = ? AND account_id = ?').bind(messageId, account.id).first<{ reaction: string }>()
          if (current?.reaction === reaction) await db.prepare('DELETE FROM eth_social_message_reactions WHERE message_id = ? AND account_id = ?').bind(messageId, account.id).run()
          else await db.prepare('INSERT INTO eth_social_message_reactions (message_id, account_id, reaction, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(message_id, account_id) DO UPDATE SET reaction = excluded.reaction, created_at = excluded.created_at').bind(messageId, account.id, reaction, now).run()
          return json({ ok: true })
        }
        if (action === 'accept_message_request' || action === 'decline_message_request') {
          const conversationId=String(body.conversationId ?? '')
          const request=await db.prepare("SELECT recipient_id AS recipientId FROM eth_social_message_requests WHERE conversation_id=? AND status='pending'").bind(conversationId).first<{recipientId:string}>()
          if(!request||request.recipientId!==account.id)return json({error:'Message request not found.'},404)
          if(action==='accept_message_request') await db.prepare("UPDATE eth_social_message_requests SET status='accepted',updated_at=? WHERE conversation_id=?").bind(now,conversationId).run()
          else {
            await db.prepare("UPDATE eth_social_message_requests SET status='declined',updated_at=? WHERE conversation_id=?").bind(now,conversationId).run()
            await db.prepare('UPDATE eth_social_participants SET archived_at=? WHERE conversation_id=? AND account_id=?').bind(now,conversationId,account.id).run()
          }
          return json({ok:true})
        }
        if (action === 'pin_message') {
          const messageId = String(body.messageId ?? '')
          const target = await db.prepare('SELECT m.conversation_id,c.title,p.role FROM eth_social_messages m JOIN eth_social_conversations c ON c.id=m.conversation_id JOIN eth_social_participants p ON p.conversation_id=c.id AND p.account_id=? WHERE m.id=? AND m.deleted_at IS NULL').bind(account.id,messageId).first<{conversation_id:string;title:string|null;role:string}>()
          if (!target) return json({error:'Message not found.'},404)
          if (target.title && !['owner','admin','moderator'].includes(target.role)) return json({error:'Only community moderators can pin group messages.'},403)
          const current = await db.prepare('SELECT pinned_at FROM eth_social_messages WHERE id=?').bind(messageId).first<{pinned_at:number|null}>()
          await db.prepare('UPDATE eth_social_messages SET pinned_at=? WHERE id=?').bind(current?.pinned_at ? null : now,messageId).run()
          return json({ok:true,pinned:!current?.pinned_at})
        }
        if (action === 'forward_message') {
          const messageId=String(body.messageId ?? ''), targetConversationId=String(body.targetConversationId ?? '')
          const source=await db.prepare('SELECT m.body,m.media_asset_id AS mediaAssetId FROM eth_social_messages m JOIN eth_social_participants p ON p.conversation_id=m.conversation_id AND p.account_id=? WHERE m.id=? AND m.deleted_at IS NULL').bind(account.id,messageId).first<{body:string;mediaAssetId:string|null}>()
          const target=await db.prepare('SELECT 1 AS found FROM eth_social_participants WHERE conversation_id=? AND account_id=? AND archived_at IS NULL').bind(targetConversationId,account.id).first<{found:number}>()
          if(!source||!target||(!source.body&&!source.mediaAssetId))return json({error:'Message or destination unavailable.'},404)
          const id=crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_messages (id,conversation_id,sender_id,body,media_asset_id,forwarded_from_id,created_at) VALUES (?,?,?,?,?,?,?)').bind(id,targetConversationId,account.id,source.body,source.mediaAssetId,messageId,now).run()
          await db.prepare('UPDATE eth_social_conversations SET updated_at=? WHERE id=?').bind(now,targetConversationId).run()
          return json({ok:true,id})
        }
        if (action === 'typing') {
          const conversationId = String(body.conversationId ?? '')
          await db.prepare('UPDATE eth_social_participants SET typing_until = ? WHERE conversation_id = ? AND account_id = ?').bind(now + 6000, conversationId, account.id).run()
          return json({ ok: true })
        }
        if (action === 'send_message') {
          const conversationId = String(body.conversationId ?? '')
          const text = typeof body.body === 'string' ? body.body.trim() : ''
          const mediaId = typeof body.mediaAssetId === 'string' ? body.mediaAssetId : null
          const parentId = typeof body.parentId === 'string' ? body.parentId : null
          if (!/^[0-9a-f-]{36}$/i.test(conversationId) || (!text && !mediaId) || text.length > 2000)
            return json({ error: 'Write a message or attach an image. Messages are limited to 2,000 characters.' }, 400)
          if (mediaId && !(await ownedSocialMedia(account.id, mediaId, 'social_message'))) return json({ error: 'That image is not available.' }, 400)
          const mine = await db.prepare('SELECT 1 AS found FROM eth_social_participants WHERE conversation_id = ? AND account_id = ? AND archived_at IS NULL').bind(conversationId, account.id).first<{ found: number }>()
          const blocked = await db.prepare(`
            SELECT 1 AS found FROM eth_social_participants sp JOIN eth_social_blocks b
              ON (b.blocker_id = ? AND b.blocked_id = sp.account_id)
              OR (b.blocker_id = sp.account_id AND b.blocked_id = ?)
            WHERE sp.conversation_id = ? AND sp.account_id <> ? LIMIT 1
          `).bind(account.id, account.id, conversationId, account.id).first<{ found: number }>()
          if (!mine || blocked) return json({ error: 'Conversation not found.' }, 404)
          const request = await db.prepare("SELECT sender_id AS senderId,recipient_id AS recipientId,status FROM eth_social_message_requests WHERE conversation_id=?").bind(conversationId).first<{senderId:string;recipientId:string;status:string}>()
          if (request?.status === 'declined') return json({error:'This message request was declined.'},403)
          if (request?.status === 'pending') {
            if (account.id === request.recipientId) return json({error:'Accept this message request before replying.'},403)
            const sent = await db.prepare('SELECT COUNT(*) AS total FROM eth_social_messages WHERE conversation_id=? AND sender_id=? AND deleted_at IS NULL').bind(conversationId,account.id).first<{total:number}>()
            if ((sent?.total ?? 0) >= 1) return json({error:'Your first message is sent. Wait for the member to accept your request.'},403)
          }
          if (parentId && !await db.prepare('SELECT id FROM eth_social_messages WHERE id = ? AND conversation_id = ? AND deleted_at IS NULL').bind(parentId, conversationId).first<{id:string}>()) return json({ error: 'Reply target not found.' }, 404)
          const id = crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_messages (id, conversation_id, sender_id, body, media_asset_id, parent_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, conversationId, account.id, text, mediaId, parentId, now).run()
          await db.prepare('UPDATE eth_social_conversations SET updated_at = ? WHERE id = ?').bind(now, conversationId).run()
          return json({ ok: true, id, createdAt: now })
        }
        if (action === 'create_story' || action === 'create_post') {
          const text = typeof body.body === 'string' ? body.body.trim() : ''
          const mediaId = typeof body.mediaAssetId === 'string' ? body.mediaAssetId : null
          const max = action === 'create_story' ? 180 : 2000
          if (text.length > max || (!text && !mediaId)) return json({ error: 'Add an image or text before posting.' }, 400)
          if (mediaId && !(await ownedSocialMedia(account.id, mediaId))) return json({ error: 'That image is not available.' }, 400)
          if (action === 'create_story' && !mediaId) return json({ error: 'Stories need an image.' }, 400)
          const id = crypto.randomUUID()
          if (action === 'create_story') {
            const audience = body.audience === 'close_friends' ? 'close_friends' : 'public'
            await db.prepare('INSERT INTO eth_social_stories (id, account_id, media_asset_id, caption, created_at, expires_at, audience) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, account.id, mediaId, text, now, now + 24 * 60 * 60 * 1000, audience).run()
          } else {
            await db.prepare('INSERT INTO eth_social_posts (id, account_id, body, media_asset_id, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, account.id, text, mediaId, now).run()
          }
          return json({ ok: true, id })
        }
        if (action === 'react') {
          const postId = String(body.postId ?? '')
          const reaction = String(body.reaction ?? 'like')
          if (!['like', 'love', 'fire'].includes(reaction)) return json({ error: 'Unsupported reaction.' }, 400)
          if (!(await visiblePost(postId, account.id))) return json({ error: 'Post not found.' }, 404)
          const current = await db.prepare('SELECT reaction FROM eth_social_post_reactions WHERE post_id = ? AND account_id = ?').bind(postId, account.id).first<{ reaction: string }>()
          if (current?.reaction === reaction) await db.prepare('DELETE FROM eth_social_post_reactions WHERE post_id = ? AND account_id = ?').bind(postId, account.id).run()
          else await db.prepare('INSERT INTO eth_social_post_reactions (post_id, account_id, reaction, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(post_id, account_id) DO UPDATE SET reaction = excluded.reaction, created_at = excluded.created_at').bind(postId, account.id, reaction, now).run()
          return json({ ok: true, reaction: current?.reaction === reaction ? null : reaction })
        }
        if (action === 'comment') {
          const postId = String(body.postId ?? '')
          const text = typeof body.body === 'string' ? body.body.trim() : ''
          if (!text || text.length > 500) return json({ error: 'Comments must be 1–500 characters.' }, 400)
          if (!(await visiblePost(postId, account.id))) return json({ error: 'Post not found.' }, 404)
          const id = crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_comments (id, post_id, account_id, body, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, postId, account.id, text, now).run()
          return json({ ok: true, id })
        }
        if (action === 'view_story') {
          const storyId = String(body.storyId ?? '')
          const story = await db.prepare(`
            SELECT s.account_id FROM eth_social_stories s
            JOIN accounts a ON a.id = s.account_id
            JOIN profiles p ON p.account_id = a.id
            JOIN eth_profiles ep ON ep.id = p.id
            WHERE s.id = ? AND s.expires_at > ? AND a.account_status = 'active'
              AND ep.account_state = 'active' AND (a.id = ? OR ep.visibility IN ('public','unlisted'))
              AND (s.audience = 'public' OR a.id = ? OR EXISTS(SELECT 1 FROM eth_social_close_friends cf WHERE cf.account_id = s.account_id AND cf.friend_id = ?))
              AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b
                WHERE (b.blocker_id = ? AND b.blocked_id = a.id)
                   OR (b.blocker_id = a.id AND b.blocked_id = ?))
            LIMIT 1
          `).bind(storyId, now, account.id, account.id, account.id, account.id, account.id).first<{ account_id: string }>()
          if (!story) return json({ error: 'Story unavailable.' }, 404)
          if (story.account_id !== account.id) await db.prepare('INSERT OR IGNORE INTO eth_social_story_views (story_id, viewer_id, viewed_at) VALUES (?, ?, ?)').bind(storyId, account.id, now).run()
          return json({ ok: true })
        }
        if (action === 'block') {
          const username = String(body.username ?? '').trim().replace(/^@/, '').toLowerCase()
          const target = await db.prepare('SELECT a.id FROM accounts a JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id WHERE lower(ep.username) = ? LIMIT 1').bind(username).first<{ id: string }>()
          if (!target || target.id === account.id) return json({ error: 'Member not found.' }, 404)
          await db.prepare('INSERT OR IGNORE INTO eth_social_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)').bind(account.id, target.id, now).run()
          return json({ ok: true })
        }
        if (action === 'unblock') {
          const username = String(body.username ?? '').trim().replace(/^@/, '').toLowerCase()
          await db.prepare('DELETE FROM eth_social_blocks WHERE blocker_id = ? AND blocked_id = (SELECT a.id FROM accounts a JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id WHERE lower(ep.username) = ? LIMIT 1)').bind(account.id, username).run()
          return json({ ok: true })
        }
        if (action === 'mark_read') {
          const conversationId = String(body.conversationId ?? '')
          await db.prepare('UPDATE eth_social_participants SET last_read_at = ? WHERE conversation_id = ? AND account_id = ?').bind(now, conversationId, account.id).run()
          return json({ ok: true })
        }
        return json({ error: 'Unknown Social action.' }, 400)
      } catch (error) {
        console.error('ETH Social action failed:', error)
        return json({ error: 'Could not complete that Social action.' }, 500)
      }
    },
  } },
})
