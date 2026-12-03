import worker from './worker.js'

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const fail = (error, status = 400) => json({ error }, status)
const id = () => crypto.randomUUID()
const digest = async (value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map((x) => x.toString(16).padStart(2, '0')).join('')
const randomToken = (n = 18) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const hashPassword = async (password) => {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, key, 256)
  return `pbkdf2_sha256$310000$${btoa(String.fromCharCode(...salt))}$${btoa(String.fromCharCode(...new Uint8Array(bits)))}`
}
async function owner(request, env) {
  const raw = request.headers.get('Cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith('eth_session='))?.slice(12)
  if (!raw) return null
  const account = await env.DB.prepare(`SELECT a.id,a.email,a.role FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.id=? AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP AND a.account_status='active'`).bind(await digest(raw)).first()
  const allow = String(env.OWNER_EMAILS || '').split(',').map(x => x.trim().toLowerCase())
  return account?.role === 'owner' && allow.includes(String(account.email).toLowerCase()) ? account : null
}
async function audit(env, actor, action, targetType, targetId, details = {}) {
  await env.DB.prepare('INSERT INTO audit_logs(id,actor_account_id,action,target_type,target_id,details) VALUES(?,?,?,?,?,?)').bind(id(),actor.id,action,targetType,targetId,JSON.stringify(details)).run()
}
async function admin(request, env, url) {
  const path = url.pathname
  const method = request.method
  if (!path.startsWith('/api/admin/extra/')) return null
  const actor = await owner(request, env)
  if (!actor) return fail('Owner access required.', 403)
  if (path === '/api/admin/extra/accounts' && method === 'POST') {
    const data = await request.json().catch(() => null)
    const email = String(data?.email || '').trim().toLowerCase()
    const username = String(data?.username || '').trim().toLowerCase()
    const display = String(data?.displayName || '').trim()
    const password = String(data?.password || '')
    const role = data?.role === 'owner' ? 'owner' : 'member'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[a-z0-9_]{2,20}$/.test(username) || ['owner','admin','api','login','invite','discover','members','account','settings','terms','privacy'].includes(username) || display.length < 1 || display.length > 80 || password.length < 12 || password.length > 256) return fail('Provide a valid email, username, display name, and password of at least 12 characters.')
    const allowed = String(env.OWNER_EMAILS || '').split(',').map(x => x.trim().toLowerCase())
    if (role === 'owner' && !allowed.includes(email)) return fail('Only emails in OWNER_EMAILS can receive owner access.', 403)
    const accountId = id()
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO accounts(id,email,username,display_name,password_hash,role,force_password_change) VALUES(?,?,?,?,?,?,1)').bind(accountId,email,username,display,await hashPassword(password),role),
        env.DB.prepare('INSERT INTO profiles(id,account_id,username,display_name,visibility) VALUES(?,?,?,?,?)').bind(id(),accountId,username,display,'draft'),
      ])
    } catch { return fail('Account could not be created. Email or username may already be registered.',409) }
    await audit(env,actor,'account.create','account',accountId,{email,username,role})
    return json({ok:true,id:accountId})
  }
  if (path === '/api/admin/extra/invitations' && method === 'GET') {
    const rows = await env.DB.prepare(`SELECT i.id,i.recipient_email,i.expires_at,i.max_uses,i.uses,i.revoked_at,i.created_at,a.email AS creator_email
      FROM invitations i LEFT JOIN accounts a ON a.id=i.created_by ORDER BY i.created_at DESC LIMIT 200`).all()
    return json({invitations:rows.results})
  }
  const revoke = path.match(/^\/api\/admin\/extra\/invitations\/([^/]+)$/)
  if (revoke && method === 'DELETE') {
    const invitationId = decodeURIComponent(revoke[1])
    const result = await env.DB.prepare('UPDATE invitations SET revoked_at=CURRENT_TIMESTAMP WHERE id=? AND revoked_at IS NULL').bind(invitationId).run()
    if (!result.meta?.changes) return fail('Invitation not found or already revoked.',404)
    await audit(env,actor,'invitation.revoke','invitation',invitationId)
    return json({ok:true})
  }
  if (path === '/api/admin/extra/audit' && method === 'GET') {
    const rows = await env.DB.prepare(`SELECT l.id,l.action,l.target_type,l.target_id,l.details,l.created_at,a.email AS actor_email
      FROM audit_logs l LEFT JOIN accounts a ON a.id=l.actor_account_id ORDER BY l.created_at DESC LIMIT 200`).all()
    return json({logs:rows.results})
  }
  const badgeDelete = path.match(/^\/api\/admin\/extra\/badges\/([^/]+)$/)
  if (badgeDelete && method === 'DELETE') {
    const badgeId = decodeURIComponent(badgeDelete[1])
    await env.DB.prepare('DELETE FROM badges WHERE id=?').bind(badgeId).run()
    await audit(env,actor,'badge.delete','badge',badgeId)
    return json({ok:true})
  }
  const profile = path.match(/^\/api\/admin\/extra\/profiles\/([^/]+)$/)
  if (profile && method === 'PATCH') {
    const profileId = decodeURIComponent(profile[1]); const data = await request.json().catch(() => null)
    const row = await env.DB.prepare('SELECT * FROM profiles WHERE id=?').bind(profileId).first()
    if (!row) return fail('Profile not found.',404)
    const username = String(data?.username ?? row.username).trim().toLowerCase()
    const display = String(data?.displayName ?? row.display_name).trim()
    const visibility = ['draft','public','unlisted','hidden','disabled'].includes(data?.visibility) ? data.visibility : row.visibility
    if (!/^[a-z0-9_]{2,20}$/.test(username) || !display || display.length>80) return fail('Invalid profile username or display name.')
    try { await env.DB.prepare('UPDATE profiles SET username=?,display_name=?,description=?,status=?,visibility=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(username,display,String(data?.description??row.description).slice(0,2000),String(data?.status??row.status).slice(0,140),visibility,profileId).run() }
    catch { return fail('Username is unavailable.',409) }
    await audit(env,actor,'profile.update','profile',profileId,{username,visibility})
    return json({ok:true})
  }
  return fail('Admin endpoint not found.',404)
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    try { const response = await admin(request,env,url); if (response) return response }
    catch (error) { console.error('ETH admin API error',error instanceof Error?error.message:'unknown'); return fail('Internal server error.',500) }
    return worker.fetch(request,env,ctx)
  },
}
