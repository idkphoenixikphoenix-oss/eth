const SESSION_COOKIE = 'eth_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const USERNAME = /^[a-z0-9_]{2,20}$/;
const RESERVED = new Set(['owner','admin','api','login','invite','discover','members','account','settings','terms','privacy','assets','support','404','img']);
const MIME = new Map([
  ['image/jpeg', 'image'], ['image/png', 'image'], ['image/webp', 'image'], ['image/gif', 'image'],
  ['audio/mpeg', 'audio'], ['audio/ogg', 'audio'], ['audio/wav', 'audio'],
]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
}
function fail(message, status = 400) { return json({ error: message }, status); }
function id() { return crypto.randomUUID(); }
function cookie(value, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function readCookie(request) {
  const pair = request.headers.get('Cookie')?.split(';').map((x) => x.trim()).find((x) => x.startsWith(`${SESSION_COOKIE}=`));
  return pair?.slice(SESSION_COOKIE.length + 1) || '';
}
async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, key, 256);
  return `pbkdf2_sha256$310000$${btoa(String.fromCharCode(...salt))}$${btoa(String.fromCharCode(...new Uint8Array(bits)))}`;
}
async function verifyPassword(password, stored) {
  const [algorithm, count, saltEncoded, hashEncoded] = String(stored).split('$');
  if (algorithm !== 'pbkdf2_sha256' || Number(count) !== 310000) return false;
  const salt = Uint8Array.from(atob(saltEncoded), (c) => c.charCodeAt(0));
  const result = await hashPassword(password, salt);
  return result === stored && hashEncoded.length > 10;
}
async function body(request) {
  try { return await request.json(); } catch { return null; }
}
function validEmail(value) { return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function validPassword(value) { return typeof value === 'string' && value.length >= 12 && value.length <= 256; }
async function audit(env, actor, action, targetType, targetId, details = {}) {
  await env.DB.prepare('INSERT INTO audit_logs(id,actor_account_id,action,target_type,target_id,details) VALUES(?,?,?,?,?,?)')
    .bind(id(), actor?.id ?? null, action, targetType, targetId ?? null, JSON.stringify(details)).run();
}
async function currentAccount(request, env) {
  const token = readCookie(request);
  if (!token) return null;
  const tokenHash = await digest(token);
  const row = await env.DB.prepare(`SELECT a.id,a.email,a.username,a.display_name,a.role,a.account_status,a.force_password_change,s.id AS session_id
    FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE s.id=? AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP AND a.account_status='active'`).bind(tokenHash).first();
  return row || null;
}
function isOwner(account, env) {
  if (!account || account.role !== 'owner') return false;
  const allow = String(env.OWNER_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  return allow.includes(String(account.email).toLowerCase());
}
async function requireOwner(request, env) {
  const account = await currentAccount(request, env);
  return isOwner(account, env) ? account : null;
}
async function newSession(account, env) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions(id,account_id,expires_at) VALUES(?,?,?)').bind(await digest(token), account.id, expires).run();
  return token;
}
async function routeApi(request, env, url) {
  if (!env.DB) return fail('D1 binding DB is unavailable', 503);
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/health' && method === 'GET') return json({ ok: true, database: 'bound', media: Boolean(env.MEDIA) });
  if (path === '/api/auth/register' && method === 'POST') {
    const data = await body(request);
    if (!data || !validEmail(data.email) || !validPassword(data.password) || !USERNAME.test(String(data.username || '').toLowerCase()) || RESERVED.has(String(data.username).toLowerCase()) || typeof data.displayName !== 'string' || !data.displayName.trim() || data.displayName.length > 80) return fail('Check your email, username, display name, and password. Passwords must be at least 12 characters.');
    const email = data.email.trim().toLowerCase();
    const username = data.username.trim().toLowerCase();
    const token = String(data.invitation || '');
    if (!token) return fail('An invitation is required.', 403);
    const tokenHash = await digest(token);
    const invitation = await env.DB.prepare(`SELECT id,recipient_email FROM invitations WHERE token_hash=? AND revoked_at IS NULL AND uses<max_uses AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)`).bind(tokenHash).first();
    if (!invitation || (invitation.recipient_email && invitation.recipient_email.toLowerCase() !== email)) return fail('Invitation is invalid or expired.', 403);
    const accountId = id();
    try {
      await env.DB.batch([
        env.DB.prepare('UPDATE invitations SET uses=uses+1 WHERE id=? AND uses<max_uses').bind(invitation.id),
        env.DB.prepare('INSERT INTO accounts(id,email,username,display_name,password_hash,role) VALUES(?,?,?,?,?,?)').bind(accountId,email,username,data.displayName.trim(),await hashPassword(data.password),'member'),
        env.DB.prepare('INSERT INTO profiles(id,account_id,username,display_name,visibility) VALUES(?,?,?,?,?)').bind(id(),accountId,username,data.displayName.trim(),'draft'),
      ]);
    } catch { return fail('Could not create account. The email or username may already be registered.', 409); }
    const session = await newSession({ id: accountId }, env);
    return json({ ok: true, account: { id: accountId, email, username, displayName: data.displayName.trim(), role: 'member' } }, 201, { 'set-cookie': cookie(session) });
  }
  if (path === '/api/auth/login' && method === 'POST') {
    const data = await body(request);
    if (!data || !validEmail(data.email) || typeof data.password !== 'string') return fail('Email and password are required.');
    const account = await env.DB.prepare('SELECT id,email,username,display_name,password_hash,role,account_status,force_password_change FROM accounts WHERE email=?').bind(data.email.trim().toLowerCase()).first();
    if (!account || account.account_status !== 'active' || !(await verifyPassword(data.password, account.password_hash))) return fail('Email or password is incorrect.', 401);
    const session = await newSession(account, env);
    return json({ ok: true, account: { id: account.id, email: account.email, username: account.username, displayName: account.display_name, role: account.role, forcePasswordChange: Boolean(account.force_password_change) } }, 200, { 'set-cookie': cookie(session) });
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    const token = readCookie(request);
    if (token) await env.DB.prepare('UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE id=?').bind(await digest(token)).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }
  if (path === '/api/auth/me' && method === 'GET') {
    const account = await currentAccount(request, env);
    if (!account) return fail('Authentication required.', 401);
    return json({ account: { id: account.id, email: account.email, username: account.username, displayName: account.display_name, role: account.role, forcePasswordChange: Boolean(account.force_password_change) } });
  }
  if (path === '/api/account/password' && method === 'POST') {
    const account = await currentAccount(request, env);
    if (!account) return fail('Authentication required.', 401);
    const data = await body(request);
    if (!data || !validPassword(data.password) || typeof data.currentPassword !== 'string') return fail('A valid current password and new password are required.');
    const full = await env.DB.prepare('SELECT password_hash FROM accounts WHERE id=?').bind(account.id).first();
    if (!full || !(await verifyPassword(data.currentPassword, full.password_hash))) return fail('Current password is incorrect.', 403);
    await env.DB.batch([
      env.DB.prepare('UPDATE accounts SET password_hash=?,force_password_change=0,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(await hashPassword(data.password),account.id),
      env.DB.prepare('UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE account_id=? AND id<>?').bind(account.id,account.session_id),
    ]);
    return json({ ok: true });
  }

  if (path === '/api/profile' && method === 'GET') {
    const account = await currentAccount(request, env);
    if (!account) return fail('Authentication required.', 401);
    const profile = await env.DB.prepare('SELECT * FROM profiles WHERE account_id=?').bind(account.id).first();
    return json({ profile });
  }
  if (path.startsWith('/api/profiles/') && method === 'GET') {
    const username = decodeURIComponent(path.slice('/api/profiles/'.length)).toLowerCase();
    const profile = await env.DB.prepare(`SELECT id,username,display_name,description,status,picture_url,banner_url,background_url,accent,layout,customization,visibility,created_at
      FROM profiles WHERE username=? AND visibility IN ('public','unlisted')`).bind(username).first();
    if (!profile) return fail('Profile not found.', 404);
    const [links, projects, badges, sections] = await Promise.all([
      env.DB.prepare('SELECT platform,label,url,sort_order FROM social_links WHERE profile_id=? ORDER BY sort_order').bind(profile.id).all(),
      env.DB.prepare("SELECT id,title,description,thumbnail_key,url,sort_order FROM projects WHERE profile_id=? AND visibility='public' ORDER BY sort_order").bind(profile.id).all(),
      env.DB.prepare('SELECT b.id,b.name,b.description,b.color,b.variant,b.icon_key FROM profile_badges pb JOIN badges b ON b.id=pb.badge_id WHERE pb.profile_id=? AND pb.visible=1 AND b.visible=1 ORDER BY pb.sort_order').bind(profile.id).all(),
      env.DB.prepare('SELECT id,type,title,content,sort_order FROM profile_sections WHERE profile_id=? AND enabled=1 ORDER BY sort_order').bind(profile.id).all(),
    ]);
    return json({ profile, links: links.results, projects: projects.results, badges: badges.results, sections: sections.results });
  }
  if (path === '/api/profile' && method === 'PUT') {
    const account = await currentAccount(request, env);
    if (!account) return fail('Authentication required.', 401);
    const data = await body(request);
    if (!data || typeof data !== 'object') return fail('Invalid profile data.');
    const owner = isOwner(account, env);
    const profile = owner && data.accountId
      ? await env.DB.prepare('SELECT * FROM profiles WHERE account_id=?').bind(String(data.accountId)).first()
      : await env.DB.prepare('SELECT * FROM profiles WHERE account_id=?').bind(account.id).first();
    if (!profile) return fail('Create a profile before editing it.', 404);
    const username = typeof data.username === 'string' ? data.username.trim().toLowerCase() : profile.username;
    if (!USERNAME.test(username) || RESERVED.has(username)) return fail('Username must be 2–20 letters, numbers, or underscores and not reserved.');
    if (typeof data.customization !== 'undefined' && JSON.stringify(data.customization).length > 50000) return fail('Customization exceeds 50 KB.');
    try {
      await env.DB.prepare(`UPDATE profiles SET username=?,display_name=?,description=?,status=?,picture_url=?,banner_url=?,background_url=?,accent=?,layout=?,customization=?,visibility=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .bind(username,String(data.displayName ?? profile.display_name).slice(0,80),String(data.description ?? profile.description).slice(0,2000),String(data.status ?? profile.status).slice(0,140),data.pictureUrl ?? profile.picture_url,data.bannerUrl ?? profile.banner_url,data.backgroundUrl ?? profile.background_url,String(data.accent ?? profile.accent),String(data.layout ?? profile.layout),JSON.stringify(data.customization ?? JSON.parse(profile.customization || '{}')),owner && ['draft','public','unlisted','hidden'].includes(data.visibility) ? data.visibility : profile.visibility,profile.id).run();
    } catch { return fail('Username is unavailable.', 409); }
    await audit(env, account, 'profile.update', 'profile', profile.id, { username });
    return json({ ok: true });
  }

  if (path === '/api/media' && method === 'POST') {
    const account = await currentAccount(request, env);
    if (!account) return fail('Authentication required.', 401);
    if (!env.MEDIA) return fail('R2 binding MEDIA is unavailable.', 503);
    const form = await request.formData();
    const file = form.get('file');
    const category = String(form.get('category') || 'profile');
    if (!(file instanceof File) || !MIME.has(file.type) || file.size < 1 || file.size > 10 * 1024 * 1024) return fail('Unsupported file or file exceeds 10 MB.');
    const profile = await env.DB.prepare('SELECT id FROM profiles WHERE account_id=?').bind(account.id).first();
    const key = `${account.id}/${crypto.randomUUID()}`;
    await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
    const assetId = id();
    try {
      await env.DB.prepare('INSERT INTO media_assets(id,owner_account_id,profile_id,key,public_url,content_type,byte_size,category) VALUES(?,?,?,?,?,?,?,?)').bind(assetId,account.id,profile?.id ?? null,key,null,file.type,file.size,category.slice(0,32)).run();
    } catch (error) { await env.MEDIA.delete(key); throw error; }
    return json({ ok: true, asset: { id: assetId, key, url: `/media/${encodeURIComponent(key)}` } }, 201);
  }
  if (path.startsWith('/media/') && method === 'GET') {
    if (!env.MEDIA) return fail('R2 binding MEDIA is unavailable.', 503);
    const key = decodeURIComponent(path.slice('/media/'.length));
    const asset = await env.DB.prepare('SELECT key,content_type FROM media_assets WHERE key=?').bind(key).first();
    if (!asset) return fail('Media not found.', 404);
    const object = await env.MEDIA.get(key);
    if (!object) return fail('Media not found.', 404);
    return new Response(object.body, { headers: { 'content-type': asset.content_type, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
  }

  if (path.startsWith('/api/admin/')) {
    const actor = await requireOwner(request, env);
    if (!actor) return fail('Owner access required.', 403);
    if (path === '/api/admin/overview' && method === 'GET') {
      const [users, published, drafts, sessions, invitations, badges, views, recent] = await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS n FROM accounts').first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM profiles WHERE visibility IN ('public','unlisted')").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM profiles WHERE visibility='draft'").first(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP").first(),
        env.DB.prepare('SELECT COUNT(*) AS total,SUM(CASE WHEN revoked_at IS NULL AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) AND uses<max_uses THEN 1 ELSE 0 END) AS pending FROM invitations').first(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM badges').first(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM profile_views').first(),
        env.DB.prepare('SELECT id,email,username,display_name,role,account_status,created_at FROM accounts ORDER BY created_at DESC LIMIT 10').all(),
      ]);
      return json({ users: users?.n ?? 0, published: published?.n ?? 0, drafts: drafts?.n ?? 0, activeSessions: sessions?.n ?? 0, invitations: invitations?.total ?? 0, pendingInvitations: invitations?.pending ?? 0, badges: badges?.n ?? 0, profileViews: views?.n ?? 0, recent: recent.results });
    }
    if (path === '/api/admin/accounts' && method === 'GET') {
      const q = (url.searchParams.get('q') || '').slice(0,100);
      const rows = await env.DB.prepare(`SELECT a.id,a.email,a.username,a.display_name,a.role,a.account_status,a.created_at,p.visibility AS profile_visibility
        FROM accounts a LEFT JOIN profiles p ON p.account_id=a.id WHERE a.email LIKE ? OR a.username LIKE ? OR a.id LIKE ? ORDER BY a.created_at DESC LIMIT 100`).bind(`%${q}%`,`%${q}%`,`%${q}%`).all();
      return json({ accounts: rows.results });
    }
    if (path === '/api/admin/profiles' && method === 'GET') {
      const rows = await env.DB.prepare('SELECT p.*,a.email FROM profiles p LEFT JOIN accounts a ON a.id=p.account_id ORDER BY p.created_at DESC LIMIT 200').all();
      return json({ profiles: rows.results });
    }
    if (path === '/api/admin/profiles' && method === 'POST') {
      const data = await body(request);
      const username = String(data?.username || '').trim().toLowerCase();
      if (!USERNAME.test(username) || RESERVED.has(username) || typeof data.displayName !== 'string' || !data.displayName.trim()) return fail('A valid username and display name are required.');
      let accountId = data.accountId;
      if (data.email) {
        if (!validEmail(data.email) || !validPassword(data.password)) return fail('Creating an account requires a valid email and initial password (12+ characters).');
        accountId = id();
        try { await env.DB.prepare('INSERT INTO accounts(id,email,username,display_name,password_hash,role) VALUES(?,?,?,?,?,?)').bind(accountId,data.email.trim().toLowerCase(),username,data.displayName.trim(),await hashPassword(data.password),'member').run(); }
        catch { return fail('Email or username already exists.',409); }
      }
      if (accountId && !await env.DB.prepare('SELECT id FROM accounts WHERE id=?').bind(accountId).first()) return fail('Selected account does not exist.',404);
      const profileId = id();
      try { await env.DB.prepare('INSERT INTO profiles(id,account_id,username,display_name,description,accent,layout,customization,visibility) VALUES(?,?,?,?,?,?,?,?,?)').bind(profileId,accountId ?? null,username,data.displayName.trim(),String(data.description || ''),'#758DEB','default','{}',data.visibility === 'public' ? 'public' : 'draft').run(); }
      catch { return fail('Username already exists, or this account already has a profile.',409); }
      await audit(env,actor,'profile.create','profile',profileId,{username,accountId:accountId ?? null});
      return json({ ok:true,id:profileId,username },201);
    }
    if (path === '/api/admin/badges' && method === 'GET') {
      const rows=await env.DB.prepare('SELECT b.*,COUNT(pb.profile_id) AS assigned_count FROM badges b LEFT JOIN profile_badges pb ON pb.badge_id=b.id GROUP BY b.id ORDER BY b.name').all();
      return json({ badges:rows.results });
    }
    if (path === '/api/admin/badges' && method === 'POST') {
      const data=await body(request);
      if (!data || typeof data.name!=='string' || !data.name.trim() || data.name.length>60 || !/^#[\da-f]{6}$/i.test(data.color || '')) return fail('Badge name and valid hex color are required.');
      const badgeId=id();
      await env.DB.prepare('INSERT INTO badges(id,name,description,color,variant,visible) VALUES(?,?,?,?,?,?)').bind(badgeId,data.name.trim(),String(data.description||'').slice(0,300),data.color,String(data.variant||'custom').slice(0,40),data.visible===false?0:1).run();
      await audit(env,actor,'badge.create','badge',badgeId,{name:data.name.trim()});
      return json({ok:true,id:badgeId},201);
    }
    const badgeMatch=path.match(/^\/api\/admin\/badges\/([^/]+)$/);
    if (badgeMatch && method==='PATCH') {
      const badgeId=decodeURIComponent(badgeMatch[1]); const data=await body(request);
      await env.DB.prepare('UPDATE badges SET name=?,description=?,color=?,variant=?,visible=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(String(data.name||'').slice(0,60),String(data.description||'').slice(0,300),/^#[\da-f]{6}$/i.test(data.color||'')?data.color:'#94A6F4',String(data.variant||'custom').slice(0,40),data.visible===false?0:1,badgeId).run();
      await audit(env,actor,'badge.update','badge',badgeId); return json({ok:true});
    }
    const assignMatch=path.match(/^\/api\/admin\/profiles\/([^/]+)\/badges$/);
    if (assignMatch && (method==='PUT'||method==='DELETE')) {
      const profileId=decodeURIComponent(assignMatch[1]); const data=await body(request); const ids=Array.isArray(data?.badgeIds)?data.badgeIds.filter((x)=>typeof x==='string').slice(0,100):[];
      if(method==='PUT') { const statements=[env.DB.prepare('DELETE FROM profile_badges WHERE profile_id=?').bind(profileId),...ids.map((badgeId,index)=>env.DB.prepare('INSERT OR IGNORE INTO profile_badges(profile_id,badge_id,sort_order) VALUES(?,?,?)').bind(profileId,badgeId,index))]; await env.DB.batch(statements); }
      else await env.DB.prepare('DELETE FROM profile_badges WHERE profile_id=? AND badge_id=?').bind(profileId,String(data?.badgeId||'')).run();
      await audit(env,actor,method==='PUT'?'badge.bulk_assign':'badge.remove','profile',profileId,{count:ids.length}); return json({ok:true});
    }
    const accountMatch=path.match(/^\/api\/admin\/accounts\/([^/]+)\/(suspend|restore|role|password-reset|revoke-sessions)$/);
    if(accountMatch) {
      const target=decodeURIComponent(accountMatch[1]); const action=accountMatch[2]; const data=await body(request) || {};
      if(action==='suspend'||action==='restore') await env.DB.prepare('UPDATE accounts SET account_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(action==='suspend'?'suspended':'active',target).run();
      if(action==='role') { if(!['member','admin','owner'].includes(data.role)) return fail('Invalid role.'); const user=await env.DB.prepare('SELECT email FROM accounts WHERE id=?').bind(target).first(); if(data.role==='owner'&&!String(env.OWNER_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).includes(String(user?.email||'').toLowerCase())) return fail('Owner role is restricted to OWNER_EMAILS.',403); await env.DB.prepare('UPDATE accounts SET role=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(data.role,target).run(); }
      if(action==='password-reset') { const password=randomToken(18); await env.DB.batch([env.DB.prepare('UPDATE accounts SET password_hash=?,force_password_change=1,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(await hashPassword(password),target),env.DB.prepare('UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE account_id=?').bind(target)]); await audit(env,actor,'account.password_reset','account',target); return json({ok:true,temporaryPassword:password}); }
      if(action==='revoke-sessions') await env.DB.prepare('UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE account_id=?').bind(target).run();
      await audit(env,actor,`account.${action}`,'account',target); return json({ok:true});
    }
    if(path==='/api/admin/invitations'&&method==='POST') { const data=await body(request)||{};const count=Math.max(1,Math.min(50,Number(data.count)||1));const results=[];for(let i=0;i<count;i++){const token=randomToken(18);const invitationId=id();const expiry=data.expiresInDays?new Date(Date.now()+Math.min(365,Number(data.expiresInDays))*86400000).toISOString():null;await env.DB.prepare('INSERT INTO invitations(id,token_hash,created_by,recipient_email,expires_at,max_uses) VALUES(?,?,?,?,?,?)').bind(invitationId,await digest(token),actor.id,data.email||null,expiry,Math.max(1,Math.min(100,Number(data.maxUses)||1))).run();results.push(token);}await audit(env,actor,'invitation.create','invitation',null,{count});return json({ok:true,tokens:results},201); }
    if(path==='/api/admin/settings'&&method==='GET') { const rows=await env.DB.prepare('SELECT key,value,updated_at FROM platform_settings ORDER BY key').all();return json({settings:rows.results}); }
    if(path==='/api/admin/settings'&&method==='PUT') { const data=await body(request);if(!data||typeof data.key!=='string'||data.key.length>100||typeof data.value!=='string'||data.value.length>5000)return fail('Invalid setting.');await env.DB.prepare('INSERT INTO platform_settings(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP').bind(data.key,data.value).run();await audit(env,actor,'setting.update','setting',data.key);return json({ok:true}); }
    return fail('Admin endpoint not found.',404);
  }
  return fail('API endpoint not found.',404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return await routeApi(request, env, url);
      if (request.method !== 'GET' && request.method !== 'HEAD') return fail('Method not allowed.',405);
      if (!env.ASSETS) return fail('Static asset binding ASSETS is unavailable.',503);
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error('ETH worker request failed', error instanceof Error ? error.message : 'unknown error');
      return fail('Internal server error.',500);
    }
  },
};
