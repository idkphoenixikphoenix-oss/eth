import { env } from 'cloudflare:workers'
import { createFileRoute } from '@tanstack/react-router'
import { allowRateLimitedAction, currentAccount } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null>; all<T>(): Promise<{ results?: T[] }>; run(): Promise<unknown> }
type Database = { prepare(query: string): Statement; batch(statements: Statement[]): Promise<unknown[]> }
function database() { const db = (env as unknown as { DB?: Database }).DB; if (!db) throw new Error('Database is not configured.'); return db }
const defaults = {
  privacy: { profileVisibility: 'public', allowMessagesFrom: 'everyone', showActivity: true, showOnline: true, showProfileViews: true, showFollowers: true },
  notifications: { follows: true, messages: true, comments: true, mentions: true, reactions: true, community: true, stories: true, product: true },
  profile: { statusText: '', statusEmoji: '', statusExpiresAt: null as number | null, theme: 'default', accent: '#758DEB', layout: 'default', widgets: ['about','projects','skills','experience','socials','gallery','guestbook','achievements','music','activity','statistics','highlights'] },
}
function parseJson(value: string | null | undefined, fallback: unknown) { try { return value ? JSON.parse(value) : fallback } catch { return fallback } }
function safePreferences(raw: unknown) {
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const privacy = value.privacy && typeof value.privacy === 'object' ? value.privacy as Record<string, unknown> : {}
  const notifications = value.notifications && typeof value.notifications === 'object' ? value.notifications as Record<string, unknown> : {}
  const profile = value.profile && typeof value.profile === 'object' ? value.profile as Record<string, unknown> : {}
  const bool = (v: unknown, fallback: boolean) => typeof v === 'boolean' ? v : fallback
  const choice = (v: unknown, allowed: string[], fallback: string) => typeof v === 'string' && allowed.includes(v) ? v : fallback
  const accent = typeof profile.accent === 'string' && /^#[0-9a-f]{6}$/i.test(profile.accent) ? profile.accent : defaults.profile.accent
  const widgets = Array.isArray(profile.widgets) ? [...new Set(profile.widgets.filter((x): x is string => typeof x === 'string' && ['about','projects','skills','experience','socials','gallery','guestbook','achievements','music','activity','statistics','highlights'].includes(x)))] : defaults.profile.widgets
  return {
    privacy: { profileVisibility: choice(privacy.profileVisibility, ['public','unlisted','private'], 'public'), allowMessagesFrom: choice(privacy.allowMessagesFrom, ['everyone','following','nobody'], 'everyone'), showActivity: bool(privacy.showActivity, true), showOnline: bool(privacy.showOnline, true), showProfileViews: bool(privacy.showProfileViews, true), showFollowers: bool(privacy.showFollowers, true) },
    notifications: Object.fromEntries(Object.entries(defaults.notifications).map(([key, fallback]) => [key, bool(notifications[key], fallback)])),
    profile: { statusText: typeof profile.statusText === 'string' ? profile.statusText.trim().slice(0,80) : '', statusEmoji: typeof profile.statusEmoji === 'string' ? profile.statusEmoji.slice(0,8) : '', statusExpiresAt: typeof profile.statusExpiresAt === 'number' && Number.isFinite(profile.statusExpiresAt) ? profile.statusExpiresAt : null, theme: choice(profile.theme, ['default','midnight','mono','glass','terminal','soft'], 'default'), accent, layout: choice(profile.layout, ['default','portfolio','minimal'], 'default'), widgets },
  }
}
async function visiblePost(postId: string, viewerId: string) {
  return !!(await database().prepare("SELECT p.id FROM eth_social_posts p JOIN accounts a ON a.id=p.account_id JOIN profiles pr ON pr.account_id=a.id JOIN eth_profiles ep ON ep.id=pr.id LEFT JOIN media_assets ma ON ma.id=p.media_asset_id LEFT JOIN eth_profile_follows f ON f.follower_id=? AND f.profile_id=ep.id WHERE p.id=? AND a.account_status='active' AND ep.account_state='active' AND (a.id=? OR ep.visibility='public' OR (ep.visibility='unlisted' AND f.profile_id IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=a.id) OR (b.blocker_id=a.id AND b.blocked_id=?)) LIMIT 1").bind(viewerId,postId,viewerId,viewerId,viewerId).first<{id:string}>())
}
async function roleFor(communityId: string, accountId: string) { return database().prepare('SELECT role FROM eth_community_members WHERE community_id=? AND account_id=? LIMIT 1').bind(communityId,accountId).first<{role:string}>() }
function slugify(value: string) { return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,36) }

export const Route = createFileRoute('/api/platform')({
  server: { handlers: {
    GET: async ({ request }) => {
      try {
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to use this part of ETH.' },401)
        const db = database()
        const url = new URL(request.url)
        const view = url.searchParams.get('view') || 'settings'
        if (view === 'settings') {
          const [pref,friends,blocked] = await Promise.all([
            db.prepare('SELECT preferences FROM eth_user_preferences WHERE account_id=?').bind(account.id).first<{preferences:string}>(),
            db.prepare('SELECT a.username,a.display_name AS displayName FROM eth_social_close_friends f JOIN accounts a ON a.id=f.friend_id WHERE f.account_id=? ORDER BY f.created_at DESC').bind(account.id).all<Record<string,unknown>>(),
            db.prepare('SELECT a.username,a.display_name AS displayName FROM eth_social_blocks b JOIN accounts a ON a.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC').bind(account.id).all<Record<string,unknown>>(),
          ])
          return json({ preferences: safePreferences(parseJson(pref?.preferences,{})), closeFriends: friends.results ?? [], blocked: blocked.results ?? [] })
        }
        if (view === 'feed' || view === 'saved') {
          const saved = view === 'saved'
          const query = saved
            ? "SELECT p.id,p.body,p.media_asset_id AS mediaAssetId,ma.content_type AS mediaContentType,p.created_at AS createdAt,a.username,ep.display_name AS displayName,ep.avatar_url AS avatarUrl,ep.accent,(SELECT COUNT(*) FROM eth_social_post_reactions r WHERE r.post_id=p.id) AS reactions,(SELECT COUNT(*) FROM eth_social_comments c WHERE c.post_id=p.id) AS comments,(SELECT COUNT(*) FROM eth_social_reposts rr WHERE rr.post_id=p.id) AS reposts,EXISTS(SELECT 1 FROM eth_social_reposts mine WHERE mine.post_id=p.id AND mine.account_id=?) AS reposted,EXISTS(SELECT 1 FROM eth_social_post_reactions r WHERE r.post_id=p.id AND r.account_id=?) AS liked,1 AS bookmarked FROM eth_social_posts p JOIN eth_social_bookmarks b ON b.post_id=p.id AND b.account_id=? JOIN accounts a ON a.id=p.account_id JOIN profiles pr ON pr.account_id=a.id JOIN eth_profiles ep ON ep.id=pr.id LEFT JOIN media_assets ma ON ma.id=p.media_asset_id LEFT JOIN eth_profile_follows f ON f.follower_id=? AND f.profile_id=ep.id WHERE a.account_status='active' AND ep.account_state='active' AND (a.id=? OR ep.visibility='public' OR (ep.visibility='unlisted' AND f.profile_id IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM eth_social_blocks x WHERE (x.blocker_id=? AND x.blocked_id=a.id) OR (x.blocker_id=a.id AND x.blocked_id=?)) ORDER BY b.created_at DESC LIMIT 60"
            : "SELECT p.id,p.body,p.media_asset_id AS mediaAssetId,p.created_at AS createdAt,a.username,ep.display_name AS displayName,ep.avatar_url AS avatarUrl,ep.accent,(SELECT COUNT(*) FROM eth_social_post_reactions r WHERE r.post_id=p.id) AS reactions,(SELECT COUNT(*) FROM eth_social_comments c WHERE c.post_id=p.id) AS comments,(SELECT COUNT(*) FROM eth_social_reposts rr WHERE rr.post_id=p.id) AS reposts,EXISTS(SELECT 1 FROM eth_social_reposts mine WHERE mine.post_id=p.id AND mine.account_id=?) AS reposted,EXISTS(SELECT 1 FROM eth_social_post_reactions r WHERE r.post_id=p.id AND r.account_id=?) AS liked,EXISTS(SELECT 1 FROM eth_social_bookmarks b WHERE b.post_id=p.id AND b.account_id=?) AS bookmarked FROM eth_social_posts p JOIN accounts a ON a.id=p.account_id JOIN profiles pr ON pr.account_id=a.id JOIN eth_profiles ep ON ep.id=pr.id LEFT JOIN eth_profile_follows f ON f.follower_id=? AND f.profile_id=ep.id WHERE a.account_status='active' AND ep.account_state='active' AND (a.id=? OR f.profile_id IS NOT NULL) AND (a.id=? OR ep.visibility='public' OR (ep.visibility='unlisted' AND f.profile_id IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM eth_social_blocks b WHERE (b.blocker_id=? AND b.blocked_id=a.id) OR (b.blocker_id=a.id AND b.blocked_id=?)) ORDER BY p.created_at DESC LIMIT 60"
          const rows = await db.prepare(query).bind(...(saved ? [account.id,account.id,account.id,account.id,account.id,account.id,account.id] : [account.id,account.id,account.id,account.id,account.id,account.id,account.id,account.id])).all<Record<string,unknown>>()
          if (saved) {
            const [collections,collectionPosts] = await Promise.all([
              db.prepare('SELECT id,name,created_at AS createdAt FROM eth_social_collections WHERE account_id=? ORDER BY created_at DESC').bind(account.id).all<Record<string,unknown>>(),
              db.prepare('SELECT collection_id AS collectionId,post_id AS postId FROM eth_social_collection_posts WHERE account_id=?').bind(account.id).all<Record<string,unknown>>(),
            ])
            return json({posts:rows.results ?? [],mode:view,collections:collections.results ?? [],collectionPosts:collectionPosts.results ?? []})
          }
          return json({ posts: rows.results ?? [], mode: view })
        }
        if (view === 'communities') {
          const rows = await db.prepare("SELECT c.id,c.slug,c.name,c.description,c.visibility,c.created_at AS createdAt,(SELECT COUNT(*) FROM eth_community_members m WHERE m.community_id=c.id) AS members,EXISTS(SELECT 1 FROM eth_community_members mine WHERE mine.community_id=c.id AND mine.account_id=?) AS joined FROM eth_communities c WHERE c.visibility IN ('public','private') ORDER BY members DESC,c.created_at DESC LIMIT 100").bind(account.id).all<Record<string,unknown>>()
          return json({ communities: rows.results ?? [] })
        }
        if (view === 'community') {
          const id = url.searchParams.get('id') || ''
          const role = await roleFor(id,account.id)
          const community = await db.prepare("SELECT c.id,c.slug,c.name,c.description,c.visibility,c.owner_id AS ownerId,(SELECT COUNT(*) FROM eth_community_members m WHERE m.community_id=c.id) AS members FROM eth_communities c WHERE c.id=? LIMIT 1").bind(id).first<Record<string,unknown>>()
          if (!community) return json({error:'Community not found.'},404)
          const joinRequest = await db.prepare('SELECT status FROM eth_community_join_requests WHERE community_id=? AND account_id=?').bind(id,account.id).first<{status:string}>()
          if (community.visibility === 'private' && !role) return json({community,role:null,joinRequest:joinRequest?.status ?? null,channels:[],events:[],polls:[],channelId:'',messages:[],joinRequests:[]})
          const [channels,events,polls,members] = await Promise.all([
            db.prepare('SELECT id,name,description,channel_type AS type,sort_order AS sortOrder FROM eth_community_channels WHERE community_id=? ORDER BY sort_order,created_at').bind(id).all<Record<string,unknown>>(),
            db.prepare("SELECT e.id,e.title,e.description,e.starts_at AS startsAt,e.ends_at AS endsAt,(SELECT COUNT(*) FROM eth_community_event_rsvps r WHERE r.event_id=e.id AND r.response='going') AS going,(SELECT response FROM eth_community_event_rsvps mine WHERE mine.event_id=e.id AND mine.account_id=?) AS myResponse FROM eth_community_events e WHERE e.community_id=? AND e.starts_at>? ORDER BY e.starts_at LIMIT 20").bind(account.id,id,Date.now()).all<Record<string,unknown>>(),
            db.prepare('SELECT p.id,p.question,p.options,p.closes_at AS closesAt,p.created_at AS createdAt,(SELECT option_index FROM eth_community_poll_votes v WHERE v.poll_id=p.id AND v.account_id=?) AS myVote FROM eth_community_polls p WHERE p.community_id=? ORDER BY p.created_at DESC LIMIT 20').bind(account.id,id).all<Record<string,unknown>>(),
            db.prepare('SELECT a.id AS accountId,a.username,a.display_name AS displayName,m.role FROM eth_community_members m JOIN accounts a ON a.id=m.account_id WHERE m.community_id=? ORDER BY CASE m.role WHEN \'owner\' THEN 0 WHEN \'admin\' THEN 1 WHEN \'moderator\' THEN 2 ELSE 3 END,m.joined_at LIMIT 200').bind(id).all<Record<string,unknown>>(),
          ])
          const joinRequests = role && ['owner','admin','moderator'].includes(role.role) ? await db.prepare("SELECT r.account_id AS accountId,a.username,a.display_name AS displayName FROM eth_community_join_requests r JOIN accounts a ON a.id=r.account_id WHERE r.community_id=? AND r.status='pending' ORDER BY r.created_at").bind(id).all<Record<string,unknown>>() : {results:[]}
          const requestedChannelId = url.searchParams.get('channel') || ''
          const defaultChannelId = String((channels.results ?? [])[0]?.id ?? '')
          const channelId = requestedChannelId || defaultChannelId
          let messages: Record<string,unknown>[] = []
          if (channelId && role) {
            const channel = await db.prepare('SELECT id FROM eth_community_channels WHERE id=? AND community_id=? LIMIT 1').bind(channelId,id).first<{id:string}>()
            if (!channel) return json({error:'Channel not found in this community.'},404)
            const rows = await db.prepare('SELECT m.id,m.body,m.parent_id AS parentId,m.created_at AS createdAt,a.username,a.display_name AS displayName,ep.avatar_url AS avatarUrl FROM eth_community_messages m JOIN accounts a ON a.id=m.account_id JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE m.channel_id=? AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 80').bind(channelId).all<Record<string,unknown>>()
            messages = (rows.results ?? []).reverse()
          }
          return json({ community, role:role?.role ?? null, joinRequest:joinRequest?.status ?? null, joinRequests:joinRequests.results ?? [], members:members.results ?? [], channels:channels.results ?? [], events:events.results ?? [], polls:(polls.results ?? []).map(p=>({...p,options:parseJson(String(p.options),[])})), channelId, messages })
        }
        if (view === 'highlights') {
          const [highlights,items,stories] = await Promise.all([
            db.prepare('SELECT id,title,cover_asset_id AS coverAssetId,created_at AS createdAt FROM eth_story_highlights WHERE account_id=? ORDER BY created_at DESC').bind(account.id).all<Record<string,unknown>>(),
            db.prepare('SELECT i.id,i.highlight_id AS highlightId,i.media_asset_id AS mediaAssetId,i.caption,i.original_created_at AS originalCreatedAt FROM eth_story_highlight_items i JOIN eth_story_highlights h ON h.id=i.highlight_id WHERE h.account_id=? ORDER BY i.sort_order,i.original_created_at').bind(account.id).all<Record<string,unknown>>(),
            db.prepare("SELECT id,media_asset_id AS mediaAssetId,caption,created_at AS createdAt FROM eth_social_stories WHERE account_id=? AND audience='public' AND expires_at>? ORDER BY created_at DESC").bind(account.id,Date.now()).all<Record<string,unknown>>(),
          ])
          return json({ highlights: (highlights.results ?? []).map(h=>({...h,items:(items.results ?? []).filter(i=>i.highlightId===h.id)})), stories:stories.results ?? [] })
        }
        if (view === 'sessions') {
          const rows = await db.prepare('SELECT id,created_at AS createdAt,expires_at AS expiresAt,revoked_at AS revokedAt FROM sessions WHERE account_id=? ORDER BY created_at DESC LIMIT 20').bind(account.id).all<Record<string,unknown>>()
          return json({sessions:(rows.results ?? []).map(row=>({...row,current:row.id===account.session_id}))})
        }
        if (view === 'arcade') {
          const [claims,transactions,achievements] = await Promise.all([
            db.prepare('SELECT claim_date AS claimDate,amount FROM eth_arcade_daily_claims WHERE account_id=? ORDER BY claim_date DESC LIMIT 8').bind(account.id).all<Record<string,unknown>>(),
            db.prepare('SELECT id,amount,kind,note,created_at AS createdAt FROM eth_arcade_transactions WHERE account_id=? ORDER BY created_at DESC LIMIT 30').bind(account.id).all<Record<string,unknown>>(),
            db.prepare('SELECT achievement_id AS achievementId,unlocked_at AS unlockedAt FROM eth_arcade_achievements WHERE account_id=? ORDER BY unlocked_at DESC').bind(account.id).all<Record<string,unknown>>(),
          ])
          return json({claims:claims.results ?? [],transactions:transactions.results ?? [],achievements:achievements.results ?? []})
        }
        return json({error:'Unknown platform view.'},400)
      } catch (error) { console.error('ETH platform load failed:',error); return json({error:'Could not load ETH data.'},500) }
    },
    POST: async ({ request }) => {
      try {
        if (!originAllowed(request)) return json({error:'Invalid request origin.'},403)
        const account = await currentAccount(request)
        if (!account) return json({error:'Sign in to use ETH.'},401)
        const db = database()
        const body = await request.json() as Record<string,unknown>
        const action = String(body.action ?? '')
        if (!(await allowRateLimitedAction('platform:'+action,account.id,30,3600000))) return json({error:'You are doing that too quickly.'},429)
        const now = Date.now()
        if (action === 'save_preferences') {
          const clean = safePreferences(body.preferences)
          await db.prepare('INSERT INTO eth_user_preferences (account_id,preferences,updated_at) VALUES (?,?,?) ON CONFLICT(account_id) DO UPDATE SET preferences=excluded.preferences,updated_at=excluded.updated_at').bind(account.id,JSON.stringify(clean),now).run()
          const widgets = new Set(clean.profile.widgets)
          const customization = { showBio: widgets.has('about'), showProjects: widgets.has('projects'), showSkills: widgets.has('skills'), showLinks: widgets.has('socials'), showMeta: widgets.has('statistics'), showReactions: widgets.has('achievements'), showDiscordWidget: widgets.has('activity'), showHighlights: widgets.has('highlights'), showActivity: clean.privacy.showActivity, showOnline: clean.privacy.showOnline, showProfileViews: clean.privacy.showProfileViews, showFollowers: clean.privacy.showFollowers, themePreset: clean.profile.theme, statusExpiresAt: clean.profile.statusExpiresAt }
          await db.prepare('UPDATE eth_profiles SET visibility=?,status=?,accent=?,layout=?,customization=json_patch(COALESCE(customization, \'{}\'), ?),updated_at=? WHERE id=(SELECT profile_id FROM profiles WHERE account_id=? LIMIT 1)').bind(clean.privacy.profileVisibility,[clean.profile.statusEmoji,clean.profile.statusText].filter(Boolean).join(' ').slice(0,100)||null,clean.profile.accent,clean.profile.layout,JSON.stringify(customization),now,account.id).run()
          return json({ok:true,preferences:clean})
        }
        if (action === 'close_friend_add' || action === 'close_friend_remove') {
          const username = String(body.username ?? '').trim().replace(/^@/,'').toLowerCase()
          if (!/^[a-z0-9_]{2,20}$/.test(username)) return json({error:'Enter a valid username.'},400)
          const target = await db.prepare("SELECT a.id FROM accounts a JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE lower(ep.username)=? AND a.account_status='active' AND ep.account_state='active' LIMIT 1").bind(username).first<{id:string}>()
          if (!target || target.id===account.id) return json({error:'Member not found.'},404)
          if (action==='close_friend_add') await db.prepare('INSERT OR IGNORE INTO eth_social_close_friends (account_id,friend_id,created_at) VALUES (?,?,?)').bind(account.id,target.id,now).run()
          else await db.prepare('DELETE FROM eth_social_close_friends WHERE account_id=? AND friend_id=?').bind(account.id,target.id).run()
          return json({ok:true})
        }
        if (action==='bookmark_post' || action==='remove_bookmark' || action==='repost_post' || action==='remove_repost') {
          const postId=String(body.postId ?? '')
          if (!(await visiblePost(postId,account.id))) return json({error:'Post not found.'},404)
          if (action==='bookmark_post') await db.prepare('INSERT OR IGNORE INTO eth_social_bookmarks (account_id,post_id,created_at) VALUES (?,?,?)').bind(account.id,postId,now).run()
          if (action==='remove_bookmark') await db.prepare('DELETE FROM eth_social_bookmarks WHERE account_id=? AND post_id=?').bind(account.id,postId).run()
          if (action==='repost_post') await db.prepare('INSERT INTO eth_social_reposts (account_id,post_id,comment,created_at) VALUES (?,?,?,?) ON CONFLICT(account_id,post_id) DO UPDATE SET comment=excluded.comment,created_at=excluded.created_at').bind(account.id,postId,typeof body.comment==='string'?body.comment.trim().slice(0,280):'',now).run()
          if (action==='remove_repost') await db.prepare('DELETE FROM eth_social_reposts WHERE account_id=? AND post_id=?').bind(account.id,postId).run()
          return json({ok:true})
        }
        if (action==='create_collection') {
          const name=typeof body.name==='string'?body.name.trim().slice(0,32):''
          if(name.length<2)return json({error:'Collection names need at least 2 characters.'},400)
          const id=crypto.randomUUID()
          try{await db.prepare('INSERT INTO eth_social_collections (id,account_id,name,created_at) VALUES (?,?,?,?)').bind(id,account.id,name,now).run()}catch{return json({error:'You already have a collection with that name.'},409)}
          return json({ok:true,id,name})
        }
        if (action==='delete_collection') {
          await db.prepare('DELETE FROM eth_social_collections WHERE id=? AND account_id=?').bind(String(body.collectionId ?? ''),account.id).run()
          return json({ok:true})
        }
        if (action==='add_to_collection' || action==='remove_from_collection') {
          const collectionId=String(body.collectionId ?? ''),postId=String(body.postId ?? '')
          const collection=await db.prepare('SELECT id FROM eth_social_collections WHERE id=? AND account_id=?').bind(collectionId,account.id).first<{id:string}>()
          if(!collection||!(await visiblePost(postId,account.id)))return json({error:'Collection or post not found.'},404)
          if(action==='add_to_collection'){
            const saved=await db.prepare('SELECT 1 AS found FROM eth_social_bookmarks WHERE account_id=? AND post_id=?').bind(account.id,postId).first<{found:number}>()
            if(!saved)return json({error:'Save this post before adding it to a collection.'},400)
            await db.prepare('INSERT OR IGNORE INTO eth_social_collection_posts (collection_id,post_id,account_id,created_at) VALUES (?,?,?,?)').bind(collectionId,postId,account.id,now).run()
          }else await db.prepare('DELETE FROM eth_social_collection_posts WHERE collection_id=? AND post_id=? AND account_id=?').bind(collectionId,postId,account.id).run()
          return json({ok:true})
        }
        if (action==='create_highlight') {
          const title=typeof body.title==='string'?body.title.trim().slice(0,40):''
          const storyIds=Array.isArray(body.storyIds)?[...new Set(body.storyIds.filter((x):x is string=>typeof x==='string'))].slice(0,20):[]
          if (title.length<1||!storyIds.length) return json({error:'Choose a title and at least one story.'},400)
          const stories=await db.prepare("SELECT id,media_asset_id,caption,created_at FROM eth_social_stories WHERE account_id=? AND audience='public' AND id IN ("+storyIds.map(()=>'?').join(',')+")").bind(account.id,...storyIds).all<{id:string;media_asset_id:string;caption:string;created_at:number}>()
          if ((stories.results ?? []).length!==storyIds.length) return json({error:'One or more stories are unavailable.'},404)
          const id=crypto.randomUUID()
          await db.prepare('INSERT INTO eth_story_highlights (id,account_id,title,cover_asset_id,created_at) VALUES (?,?,?,?,?)').bind(id,account.id,title,stories.results?.[0]?.media_asset_id ?? null,now).run()
          await db.batch((stories.results ?? []).map((story,index)=>db.prepare('INSERT INTO eth_story_highlight_items (id,highlight_id,media_asset_id,caption,original_created_at,sort_order) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),id,story.media_asset_id,story.caption,story.created_at,index)))
          return json({ok:true,highlightId:id})
        }
        if (action==='delete_highlight') {
          const id=String(body.highlightId ?? '')
          await db.prepare('DELETE FROM eth_story_highlights WHERE id=? AND account_id=?').bind(id,account.id).run()
          return json({ok:true})
        }
        if (action==='report') {
          const type=String(body.targetType ?? ''), targetId=String(body.targetId ?? ''), reason=String(body.reason ?? '').trim().slice(0,80), details=typeof body.details==='string'?body.details.trim().slice(0,1000):''
          if (!['post','comment','profile','message','community','channel_message'].includes(type)||!targetId||targetId.length>80||reason.length<3) return json({error:'Choose a reason for the report.'},400)
          const recent=await db.prepare('SELECT COUNT(*) AS total FROM eth_social_reports WHERE reporter_id=? AND created_at>?').bind(account.id,now-86400000).first<{total:number}>()
          if ((recent?.total ?? 0)>=10) return json({error:'Daily report limit reached.'},429)
          await db.prepare('INSERT INTO eth_social_reports (id,reporter_id,target_type,target_id,reason,details,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(),account.id,type,targetId,reason,details,now).run()
          return json({ok:true})
        }
        if (action==='create_community') {
          const name=typeof body.name==='string'?body.name.trim().slice(0,48):'', description=typeof body.description==='string'?body.description.trim().slice(0,500):'', visibility=body.visibility==='private'?'private':'public', slug=slugify(name)
          if (name.length<3||!slug) return json({error:'Community names must be at least 3 characters.'},400)
          const id=crypto.randomUUID()
          try { await db.prepare('INSERT INTO eth_communities (id,slug,name,description,visibility,owner_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(id,slug,name,description,visibility,account.id,now,now).run() } catch { return json({error:'That community name is already in use.'},409) }
          await db.batch([
            db.prepare("INSERT INTO eth_community_members (community_id,account_id,role,joined_at) VALUES (?,?,'owner',?)").bind(id,account.id,now),
            db.prepare("INSERT INTO eth_community_channels (id,community_id,name,description,channel_type,sort_order,created_at) VALUES (?,?,'general','Start a conversation.','text',0,?)").bind(crypto.randomUUID(),id,now),
            db.prepare("INSERT INTO eth_community_channels (id,community_id,name,description,channel_type,sort_order,created_at) VALUES (?,?,'announcements','Official community updates.','announcement',1,?)").bind(crypto.randomUUID(),id,now),
          ])
          return json({ok:true,communityId:id,slug})
        }
        if (action==='join_community') {
          const id=String(body.communityId ?? ''), community=await db.prepare('SELECT visibility FROM eth_communities WHERE id=?').bind(id).first<{visibility:string}>()
          if (!community||community.visibility!=='public') return json({error:'This community is private or unavailable.'},403)
          await db.prepare("INSERT OR IGNORE INTO eth_community_members (community_id,account_id,role,joined_at) VALUES (?,?,'member',?)").bind(id,account.id,now).run()
          return json({ok:true})
        }
        if (action==='request_join') {
          const id=String(body.communityId ?? ''), community=await db.prepare('SELECT visibility FROM eth_communities WHERE id=?').bind(id).first<{visibility:string}>()
          if (!community||community.visibility!=='private') return json({error:'This community does not accept private join requests.'},400)
          if (await roleFor(id,account.id)) return json({ok:true,alreadyMember:true})
          await db.prepare("INSERT INTO eth_community_join_requests (community_id,account_id,status,created_at,reviewed_at) VALUES (?,?,'pending',?,NULL) ON CONFLICT(community_id,account_id) DO UPDATE SET status='pending',created_at=excluded.created_at,reviewed_at=NULL").bind(id,account.id,now).run()
          return json({ok:true})
        }
        if (action==='review_join_request') {
          const communityId=String(body.communityId ?? ''), targetId=String(body.accountId ?? ''), decision=body.decision==='approve'?'approve':'decline', role=await roleFor(communityId,account.id)
          if (!role||!['owner','admin','moderator'].includes(role.role)) return json({error:'You cannot review join requests.'},403)
          const pending=await db.prepare("SELECT 1 AS found FROM eth_community_join_requests WHERE community_id=? AND account_id=? AND status='pending'").bind(communityId,targetId).first<{found:number}>()
          if (!pending) return json({error:'Join request not found.'},404)
          await db.prepare('UPDATE eth_community_join_requests SET status=?,reviewed_at=? WHERE community_id=? AND account_id=?').bind(decision==='approve'?'approved':'declined',now,communityId,targetId).run()
          if (decision==='approve') await db.prepare("INSERT OR IGNORE INTO eth_community_members (community_id,account_id,role,joined_at) VALUES (?,?,'member',?)").bind(communityId,targetId,now).run()
          return json({ok:true})
        }
        if (action==='manage_member') {
          const communityId=String(body.communityId ?? ''), targetId=String(body.accountId ?? ''), nextRole=String(body.role ?? ''), actorRole=await roleFor(communityId,account.id), targetRole=await roleFor(communityId,targetId)
          if (!actorRole||!['owner','admin'].includes(actorRole.role)||!targetRole||targetRole.role==='owner'||!['member','moderator','admin','remove'].includes(nextRole)) return json({error:'You cannot change this member’s role.'},403)
          if (actorRole.role==='admin'&&(targetRole.role==='admin'||nextRole==='admin')) return json({error:'Only the community owner can manage administrators.'},403)
          if (nextRole==='remove') await db.prepare('DELETE FROM eth_community_members WHERE community_id=? AND account_id=?').bind(communityId,targetId).run()
          else await db.prepare('UPDATE eth_community_members SET role=? WHERE community_id=? AND account_id=?').bind(nextRole,communityId,targetId).run()
          return json({ok:true})
        }
        if (action==='create_channel') {
          const communityId=String(body.communityId ?? ''), role=await roleFor(communityId,account.id)
          if (!role||!['owner','admin','moderator'].includes(role.role)) return json({error:'You cannot create channels.'},403)
          const name=typeof body.name==='string'?body.name.trim().toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').slice(0,32):'', description=typeof body.description==='string'?body.description.trim().slice(0,160):'', type=body.type==='announcement'||body.type==='forum'?body.type:'text'
          if (name.length<2) return json({error:'Channel names need at least 2 characters.'},400)
          const id=crypto.randomUUID()
          await db.prepare('INSERT INTO eth_community_channels (id,community_id,name,description,channel_type,sort_order,created_at) VALUES (?,?,?,?,?,(SELECT COALESCE(MAX(sort_order),0)+1 FROM eth_community_channels WHERE community_id=?),?)').bind(id,communityId,name,description,type,communityId,now).run()
          return json({ok:true,channelId:id})
        }
        if (action==='send_channel_message') {
          const channelId=String(body.channelId ?? ''), text=typeof body.body==='string'?body.body.trim():'', parentId=typeof body.parentId==='string'?body.parentId:null
          if (!text||text.length>2000) return json({error:'Messages must be 1–2,000 characters.'},400)
          const channel=await db.prepare('SELECT community_id,channel_type FROM eth_community_channels WHERE id=?').bind(channelId).first<{community_id:string;channel_type:string}>(), role=channel?await roleFor(channel.community_id,account.id):null
          if (!channel||!role) return json({error:'Join this community to post here.'},403)
          if (channel.channel_type==='announcement'&&!['owner','admin','moderator'].includes(role.role)) return json({error:'Only moderators can post announcements.'},403)
          if (parentId&&!await db.prepare('SELECT id FROM eth_community_messages WHERE id=? AND channel_id=? AND deleted_at IS NULL').bind(parentId,channelId).first<{id:string}>()) return json({error:'Thread parent not found.'},404)
          const id=crypto.randomUUID()
          await db.prepare('INSERT INTO eth_community_messages (id,channel_id,account_id,parent_id,body,created_at) VALUES (?,?,?,?,?,?)').bind(id,channelId,account.id,parentId,text,now).run()
          return json({ok:true,messageId:id})
        }
        if (action==='create_event') {
          const communityId=String(body.communityId ?? ''), role=await roleFor(communityId,account.id), title=typeof body.title==='string'?body.title.trim().slice(0,80):'', description=typeof body.description==='string'?body.description.trim().slice(0,500):'', startsAt=Number(body.startsAt)
          if (!role||!['owner','admin','moderator'].includes(role.role)) return json({error:'You cannot create events.'},403)
          if (title.length<3||!Number.isFinite(startsAt)||startsAt<now+60000||startsAt>now+365*86400000) return json({error:'Choose a title and a future date within one year.'},400)
          const id=crypto.randomUUID()
          await db.prepare('INSERT INTO eth_community_events (id,community_id,created_by,title,description,starts_at,ends_at,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(id,communityId,account.id,title,description,startsAt,typeof body.endsAt==='number'&&body.endsAt>startsAt?body.endsAt:null,now).run()
          return json({ok:true,eventId:id})
        }
        if (action==='rsvp_event') {
          const eventId=String(body.eventId ?? ''), response=['going','interested','not_going'].includes(String(body.response))?String(body.response):'going', event=await db.prepare('SELECT community_id FROM eth_community_events WHERE id=?').bind(eventId).first<{community_id:string}>()
          if (!event||!await roleFor(event.community_id,account.id)) return json({error:'Event not found.'},404)
          await db.prepare('INSERT INTO eth_community_event_rsvps (event_id,account_id,response,created_at) VALUES (?,?,?,?) ON CONFLICT(event_id,account_id) DO UPDATE SET response=excluded.response,created_at=excluded.created_at').bind(eventId,account.id,response,now).run()
          return json({ok:true})
        }
        if (action==='create_poll') {
          const communityId=String(body.communityId ?? ''), role=await roleFor(communityId,account.id), question=typeof body.question==='string'?body.question.trim().slice(0,180):'', options=Array.isArray(body.options)?body.options.map(x=>String(x).trim().slice(0,80)).filter(Boolean).slice(0,6):[]
          if (!role||question.length<5||options.length<2||new Set(options).size!==options.length) return json({error:'Polls need a question and 2–6 unique options.'},400)
          const id=crypto.randomUUID(), closesAt=typeof body.closesAt==='number'&&body.closesAt>now?body.closesAt:null
          await db.prepare('INSERT INTO eth_community_polls (id,community_id,channel_id,created_by,question,options,closes_at,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(id,communityId,typeof body.channelId==='string'?body.channelId:null,account.id,question,JSON.stringify(options),closesAt,now).run()
          return json({ok:true,pollId:id})
        }
        if (action==='vote_poll') {
          const pollId=String(body.pollId ?? ''), index=Number(body.optionIndex), poll=await db.prepare('SELECT p.options,p.closes_at FROM eth_community_polls p JOIN eth_community_members m ON m.community_id=p.community_id AND m.account_id=? WHERE p.id=?').bind(account.id,pollId).first<{options:string;closes_at:number|null}>(), options=parseJson(poll?.options,[]) as unknown[]
          if (!poll||!Number.isInteger(index)||index<0||index>=options.length||(poll.closes_at&&poll.closes_at<=now)) return json({error:'Poll is closed or unavailable.'},400)
          await db.prepare('INSERT INTO eth_community_poll_votes (poll_id,account_id,option_index,created_at) VALUES (?,?,?,?) ON CONFLICT(poll_id,account_id) DO UPDATE SET option_index=excluded.option_index,created_at=excluded.created_at').bind(pollId,account.id,index,now).run()
          return json({ok:true})
        }
        if (action==='revoke_session' || action==='revoke_other_sessions') {
          if (action==='revoke_other_sessions') {
            await db.prepare('UPDATE sessions SET revoked_at=? WHERE account_id=? AND id<>? AND revoked_at IS NULL').bind(new Date(now).toISOString(),account.id,account.session_id).run()
          } else {
            const id=String(body.sessionId ?? '')
            if (!id||id===account.session_id) return json({error:'Use sign out to end your current session.'},400)
            await db.prepare('UPDATE sessions SET revoked_at=? WHERE id=? AND account_id=? AND revoked_at IS NULL').bind(new Date(now).toISOString(),id,account.id).run()
          }
          return json({ok:true})
        }
        if (action==='daily_reward') {
          const today=new Date(now).toISOString().slice(0,10), yesterday=new Date(now-86400000).toISOString().slice(0,10)
          const history=await db.prepare('SELECT claim_date AS claimDate FROM eth_arcade_daily_claims WHERE account_id=? ORDER BY claim_date DESC LIMIT 40').bind(account.id).all<{claimDate:string}>()
          const prior=history.results ?? []
          let streak=1
          if(prior[0]?.claimDate===yesterday){let expected=now-86400000;for(const claim of prior){if(claim.claimDate===new Date(expected).toISOString().slice(0,10)){streak++;expected-=86400000}else if(claim.claimDate<new Date(expected).toISOString().slice(0,10))break}}
          const amount=100+Math.min(7,streak)*25,id=crypto.randomUUID()
          const statements=[db.prepare('INSERT INTO eth_arcade_daily_claims (account_id,claim_date,amount,created_at) VALUES (?,?,?,?)').bind(account.id,today,amount,now),db.prepare("INSERT INTO eth_arcade_transactions (id,account_id,amount,kind,note,created_at) VALUES (?,?,?,'daily_reward','Daily Arcade reward',?)").bind(id,account.id,amount,now),db.prepare('INSERT INTO eth_arcade_wallets (account_id,balance,updated_at) VALUES (?,?,?) ON CONFLICT(account_id) DO UPDATE SET balance=eth_arcade_wallets.balance+excluded.balance-10000,updated_at=excluded.updated_at').bind(account.id,10000+amount,now)]
          const unlocked:string[]=[]
          if(prior.length===0)unlocked.push('first_reward')
          if(streak>=3)unlocked.push('streak_3')
          if(streak>=7)unlocked.push('streak_7')
          if(streak>=30)unlocked.push('streak_30')
          for(const achievementId of unlocked)statements.push(db.prepare('INSERT OR IGNORE INTO eth_arcade_achievements (account_id,achievement_id,unlocked_at) VALUES (?,?,?)').bind(account.id,achievementId,now))
          try { await db.batch(statements) } catch { return json({error:'You already claimed today’s reward.'},409) }
          return json({ok:true,amount,claimDate:today,streak,unlocked})
        }
        return json({error:'Unknown platform action.'},400)
      } catch (error) { console.error('ETH platform action failed:',error); return json({error:'Could not complete that action.'},500) }
    },
  } },
})
