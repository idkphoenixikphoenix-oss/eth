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
  const asset = await database().prepare(
    "SELECT id FROM media_assets WHERE id = ? AND owner_account_id = ? AND category = ? AND content_type LIKE 'image/%' LIMIT 1"
  ).bind(assetId, accountId, category).first<{ id: string }>()
  return !!asset
}
async function isBlocked(first: string, second: string) {
  return !!(await database().prepare(
    'SELECT 1 AS found FROM eth_social_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1'
  ).bind(first, second, second, first).first<{ found: number }>())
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
                     s.expires_at AS expiresAt, a.id AS accountId, ep.username,
                     ep.display_name AS displayName, ep.avatar_url AS avatarUrl, ep.accent,
                     (SELECT COUNT(*) FROM eth_social_story_views v WHERE v.story_id = s.id) AS views,
                     EXISTS(SELECT 1 FROM eth_social_story_views v WHERE v.story_id = s.id AND v.viewer_id = ?) AS viewed
              FROM eth_social_stories s
              JOIN accounts a ON a.id = s.account_id
              JOIN profiles p ON p.account_id = a.id
              JOIN eth_profiles ep ON ep.id = p.id
              WHERE s.expires_at > ? AND ep.account_state = 'active'
                AND ep.visibility IN ('public','unlisted')
                AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id = ? AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = ?))
              ORDER BY s.created_at DESC LIMIT 100
            `).bind(account.id, now, account.id, account.id).all<Record<string, unknown>>(),
            db.prepare(`
              SELECT p.id, p.body, p.media_asset_id AS mediaAssetId, p.created_at AS createdAt,
                     a.id AS accountId, ep.username, ep.display_name AS displayName,
                     ep.avatar_url AS avatarUrl, ep.accent,
                     (SELECT COUNT(*) FROM eth_social_post_reactions r WHERE r.post_id = p.id) AS likes,
                     (SELECT COUNT(*) FROM eth_social_comments c WHERE c.post_id = p.id) AS comments,
                     EXISTS(SELECT 1 FROM eth_social_post_reactions r WHERE r.post_id = p.id AND r.account_id = ?) AS liked
              FROM eth_social_posts p
              JOIN accounts a ON a.id = p.account_id
              JOIN profiles pr ON pr.account_id = a.id
              JOIN eth_profiles ep ON ep.id = pr.id
              WHERE a.account_status = 'active' AND ep.account_state = 'active'
                AND ep.visibility IN ('public','unlisted')
                AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id = ? AND b.blocked_id = a.id) OR (b.blocker_id = a.id AND b.blocked_id = ?))
              ORDER BY p.created_at DESC LIMIT 60
            `).bind(account.id, account.id, account.id).all<Record<string, unknown>>(),
            db.prepare(`
              SELECT c.id AS conversationId, c.updated_at AS updatedAt,
                     other.id AS accountId, ep.username, ep.display_name AS displayName,
                     ep.avatar_url AS avatarUrl, ep.accent,
                     m.body AS lastMessage, m.media_asset_id AS lastMediaAssetId,
                     m.created_at AS lastMessageAt, m.sender_id AS lastSenderId,
                     (SELECT COUNT(*) FROM eth_social_messages unread
                       WHERE unread.conversation_id = c.id AND unread.sender_id <> ?
                         AND unread.created_at > COALESCE(mine.last_read_at, 0)
                         AND unread.deleted_at IS NULL) AS unread
              FROM eth_social_participants mine
              JOIN eth_social_conversations c ON c.id = mine.conversation_id
              JOIN eth_social_participants theirs ON theirs.conversation_id = c.id AND theirs.account_id <> mine.account_id
              JOIN accounts other ON other.id = theirs.account_id
              JOIN profiles pr ON pr.account_id = other.id
              JOIN eth_profiles ep ON ep.id = pr.id
              LEFT JOIN eth_social_messages m ON m.id = (
                SELECT lm.id FROM eth_social_messages lm
                WHERE lm.conversation_id = c.id AND lm.deleted_at IS NULL
                ORDER BY lm.created_at DESC LIMIT 1
              )
              WHERE mine.account_id = ? AND mine.archived_at IS NULL
                AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id = ? AND b.blocked_id = other.id) OR (b.blocker_id = other.id AND b.blocked_id = ?))
              ORDER BY COALESCE(m.created_at, c.updated_at) DESC LIMIT 50
            `).bind(account.id, account.id, account.id, account.id).all<Record<string, unknown>>(),
            db.prepare('SELECT profile_id FROM eth_profile_follows WHERE follower_id = ?').bind(account.id).all<{ profile_id: string }>(),
          ])
          return json({ me, stories: stories.results ?? [], posts: posts.results ?? [], inbox: inbox.results ?? [], followingCount: following.results?.length ?? 0 })
        }
        if (view === 'messages') {
          const conversationId = new URL(request.url).searchParams.get('conversationId') || ''
          if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return json({ error: 'Choose a conversation.' }, 400)
          const participant = await db.prepare('SELECT 1 AS found FROM eth_social_participants WHERE conversation_id = ? AND account_id = ? AND archived_at IS NULL').bind(conversationId, account.id).first<{ found: number }>()
          if (!participant) return json({ error: 'Conversation not found.' }, 404)
          const other = await db.prepare(`
            SELECT a.id, ep.username, ep.display_name AS displayName, ep.avatar_url AS avatarUrl, ep.accent
            FROM eth_social_participants sp JOIN accounts a ON a.id = sp.account_id
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE sp.conversation_id = ? AND sp.account_id <> ? LIMIT 1
          `).bind(conversationId, account.id).first<Record<string, unknown>>()
          if (!other || await isBlocked(account.id, String(other.id))) return json({ error: 'This conversation is unavailable.' }, 403)
          const messages = await db.prepare(`
            SELECT m.id, m.body, m.media_asset_id AS mediaAssetId, m.created_at AS createdAt,
                   m.sender_id AS senderId, a.username AS senderUsername,
                   m.sender_id = ? AS mine
            FROM eth_social_messages m JOIN accounts a ON a.id = m.sender_id
            WHERE m.conversation_id = ? AND m.deleted_at IS NULL
            ORDER BY m.created_at DESC LIMIT 100
          `).bind(account.id, conversationId).all<Record<string, unknown>>()
          await db.prepare('UPDATE eth_social_participants SET last_read_at = ? WHERE conversation_id = ? AND account_id = ?').bind(now, conversationId, account.id).run()
          return json({ conversationId, other, messages: (messages.results ?? []).reverse() })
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
        if (!(await allowRateLimitedAction('social:' + action, account.id, action === 'send_message' ? 60 : 30, 60 * 60 * 1000)))
          return json({ error: 'You are doing that too quickly. Try again later.' }, 429)

        if (action === 'start_conversation') {
          const username = String(body.username ?? '').trim().replace(/^@/, '').toLowerCase()
          if (!/^[a-z0-9_]{2,20}$/.test(username)) return json({ error: 'Enter a valid member username.' }, 400)
          const target = await db.prepare(`
            SELECT a.id, ep.username FROM accounts a
            JOIN profiles p ON p.account_id = a.id JOIN eth_profiles ep ON ep.id = p.id
            WHERE lower(ep.username) = ? AND a.account_status = 'active'
              AND ep.account_state = 'active' AND ep.visibility IN ('public','unlisted') LIMIT 1
          `).bind(username).first<{ id: string; username: string }>()
          if (!target) return json({ error: 'That member could not be found.' }, 404)
          if (target.id === account.id) return json({ error: 'You cannot message yourself.' }, 400)
          if (await isBlocked(account.id, target.id)) return json({ error: 'This member is unavailable.' }, 403)
          const existing = await db.prepare(`
            SELECT c.id FROM eth_social_conversations c
            JOIN eth_social_participants a ON a.conversation_id = c.id AND a.account_id = ?
            JOIN eth_social_participants b ON b.conversation_id = c.id AND b.account_id = ?
            WHERE (SELECT COUNT(*) FROM eth_social_participants x WHERE x.conversation_id = c.id) = 2
            LIMIT 1
          `).bind(account.id, target.id).first<{ id: string }>()
          if (existing) return json({ ok: true, conversationId: existing.id })
          const id = crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_conversations (id, created_by, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(id, account.id, now, now).run()
          await db.batch([
            db.prepare('INSERT INTO eth_social_participants (conversation_id, account_id, last_read_at) VALUES (?, ?, ?)').bind(id, account.id, now),
            db.prepare('INSERT INTO eth_social_participants (conversation_id, account_id) VALUES (?, ?)').bind(id, target.id),
          ])
          return json({ ok: true, conversationId: id })
        }
        if (action === 'send_message') {
          const conversationId = String(body.conversationId ?? '')
          const text = typeof body.body === 'string' ? body.body.trim() : ''
          const mediaId = typeof body.mediaAssetId === 'string' ? body.mediaAssetId : null
          if (!/^[0-9a-f-]{36}$/i.test(conversationId) || (!text && !mediaId) || text.length > 2000)
            return json({ error: 'Write a message or attach an image. Messages are limited to 2,000 characters.' }, 400)
          if (mediaId && !(await ownedSocialMedia(account.id, mediaId, 'social_message'))) return json({ error: 'That image is not available.' }, 400)
          const other = await db.prepare('SELECT account_id FROM eth_social_participants WHERE conversation_id = ? AND account_id <> ? LIMIT 1').bind(conversationId, account.id).first<{ account_id: string }>()
          const mine = await db.prepare('SELECT 1 AS found FROM eth_social_participants WHERE conversation_id = ? AND account_id = ? AND archived_at IS NULL').bind(conversationId, account.id).first<{ found: number }>()
          if (!other || !mine || await isBlocked(account.id, other.account_id)) return json({ error: 'Conversation not found.' }, 404)
          const id = crypto.randomUUID()
          await db.prepare('INSERT INTO eth_social_messages (id, conversation_id, sender_id, body, media_asset_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, conversationId, account.id, text, mediaId, now).run()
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
            await db.prepare('INSERT INTO eth_social_stories (id, account_id, media_asset_id, caption, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, account.id, mediaId, text, now, now + 24 * 60 * 60 * 1000).run()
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
              AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b
                WHERE (b.blocker_id = ? AND b.blocked_id = a.id)
                   OR (b.blocker_id = a.id AND b.blocked_id = ?))
            LIMIT 1
          `).bind(storyId, now, account.id, account.id, account.id).first<{ account_id: string }>()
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
