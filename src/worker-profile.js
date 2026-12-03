import adminWorker from './worker-admin.js'

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})
const fail=(error,status=400)=>json({error},status)
const id=()=>crypto.randomUUID()
const digest=async(value)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('')
async function session(request,env){const token=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('eth_session='))?.slice(12);if(!token)return null;return env.DB.prepare(`SELECT a.id,a.email,a.role,a.username,a.display_name FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.id=? AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP AND a.account_status='active'`).bind(await digest(token)).first()}
function isOwner(user,env){return user?.role==='owner'&&String(env.OWNER_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).includes(String(user.email).toLowerCase())}
const allowedVisibility=new Set(['draft','public','unlisted','hidden'])
async function profileApi(request,env,url){const path=url.pathname,method=request.method;if(!path.startsWith('/api/profile/editor'))return null;const user=await session(request,env);if(!user)return fail('Authentication required.',401)
 if(method==='GET'){
  const accountId=url.searchParams.get('accountId');if(accountId&&!isOwner(user,env))return fail('Owner access required.',403)
  const profile=await env.DB.prepare(`SELECT p.* FROM profiles p WHERE p.account_id=?`).bind(accountId||user.id).first();if(!profile)return json({profile:null,links:[],projects:[],sections:[],badges:[]})
  const [links,projects,sections,badges,allBadges]=await Promise.all([
   env.DB.prepare('SELECT id,platform,label,url,sort_order FROM social_links WHERE profile_id=? ORDER BY sort_order').bind(profile.id).all(),
   env.DB.prepare('SELECT id,title,description,thumbnail_key,url,sort_order,visibility FROM projects WHERE profile_id=? ORDER BY sort_order').bind(profile.id).all(),
   env.DB.prepare('SELECT id,type,title,content,sort_order,enabled FROM profile_sections WHERE profile_id=? ORDER BY sort_order').bind(profile.id).all(),
   env.DB.prepare('SELECT badge_id,sort_order,visible FROM profile_badges WHERE profile_id=? ORDER BY sort_order').bind(profile.id).all(),
   isOwner(user,env)?env.DB.prepare('SELECT id,name,description,color,variant,icon_key,visible FROM badges ORDER BY name').all():env.DB.prepare('SELECT b.id,b.name,b.description,b.color,b.variant,b.icon_key,b.visible FROM badges b JOIN profile_badges pb ON pb.badge_id=b.id WHERE pb.profile_id=? ORDER BY pb.sort_order').bind(profile.id).all(),
  ]);return json({profile,links:links.results,projects:projects.results,sections:sections.results,badges:badges.results,availableBadges:allBadges.results})
 }
 if(method!=='PUT')return fail('Method not allowed.',405)
 const data=await request.json().catch(()=>null);if(!data||typeof data!=='object')return fail('Invalid profile payload.')
 const accountId=String(data.accountId||user.id);if(accountId!==user.id&&!isOwner(user,env))return fail('Owner access required.',403)
 let profile=await env.DB.prepare('SELECT * FROM profiles WHERE account_id=?').bind(accountId).first()
 const username=String(data.username||'').trim().toLowerCase(),display=String(data.displayName||'').trim()
 if(!/^[a-z0-9_]{2,20}$/.test(username)||['owner','admin','api','login','invite','discover','members','account','settings','terms','privacy','assets','support','404','img'].includes(username)||!display||display.length>80)return fail('Username or display name is invalid.')
 if(!profile){const acct=await env.DB.prepare('SELECT id,username,display_name FROM accounts WHERE id=?').bind(accountId).first();if(!acct)return fail('Account not found.',404);profile={id:id(),account_id:accountId};try{await env.DB.prepare(`INSERT INTO profiles(id,account_id,username,display_name,description,visibility,customization) VALUES(?,?,?,?,?,?,?)`).bind(profile.id,accountId,username,display,String(data.bio||''),allowedVisibility.has(data.visibility)&&isOwner(user,env)?data.visibility:'draft',JSON.stringify(data.customization||{})).run()}catch{return fail('Could not create profile. Username may be unavailable.',409)}}
 const customization=data.customization||{};if(JSON.stringify(customization).length>50000)return fail('Appearance settings exceed the size limit.')
 const visibility=isOwner(user,env)&&allowedVisibility.has(data.visibility)?data.visibility:profile.visibility||'draft'
 try{await env.DB.prepare(`UPDATE profiles SET username=?,display_name=?,description=?,status=?,picture_url=?,banner_url=?,background_url=?,accent=?,layout=?,customization=?,visibility=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(username,display,String(data.bio||'').slice(0,2000),String(data.status||'').slice(0,140),data.avatarUrl||null,data.bannerUrl||null,data.backgroundUrl||null,/^#[\da-f]{6}$/i.test(data.accent||'')?data.accent:'#758DEB',['default','minimal','portfolio'].includes(data.layout)?data.layout:'default',JSON.stringify(customization),visibility,profile.id).run()}catch{return fail('Profile username is already in use.',409)}
 const links=Array.isArray(data.links)?data.links.slice(0,50):[],projects=Array.isArray(data.projects)?data.projects.slice(0,50):[],sections=Array.isArray(data.sections)?data.sections.slice(0,50):[]
 for(const link of links){try{const u=new URL(String(link.url));if(!['http:','https:'].includes(u.protocol))return fail('Social links must use http or https.')}catch{return fail('A social link URL is invalid.')}}
 const statements=[env.DB.prepare('DELETE FROM social_links WHERE profile_id=?').bind(profile.id),env.DB.prepare('DELETE FROM projects WHERE profile_id=?').bind(profile.id),env.DB.prepare('DELETE FROM profile_sections WHERE profile_id=?').bind(profile.id),
  ...links.map((x,i)=>env.DB.prepare('INSERT INTO social_links(id,profile_id,platform,label,url,sort_order) VALUES(?,?,?,?,?,?)').bind(id(),profile.id,String(x.platform||'custom').slice(0,40),String(x.label||'Link').slice(0,80),String(x.url).slice(0,500),i)),
  ...projects.map((x,i)=>env.DB.prepare('INSERT INTO projects(id,profile_id,title,description,thumbnail_key,url,sort_order,visibility) VALUES(?,?,?,?,?,?,?,?)').bind(String(x.id||id()),profile.id,String(x.title||'Untitled').slice(0,100),String(x.description||'').slice(0,2000),x.thumbnailKey||null,x.url||null,i,x.visibility==='hidden'?'hidden':'public')),
  ...sections.map((x,i)=>env.DB.prepare('INSERT INTO profile_sections(id,profile_id,type,title,content,sort_order,enabled) VALUES(?,?,?,?,?,?,?)').bind(String(x.id||id()),profile.id,String(x.type||'custom').slice(0,40),String(x.title||'Section').slice(0,100),JSON.stringify(x.content??{}).slice(0,10000),i,x.enabled===false?0:1))]
 try{await env.DB.batch(statements)}catch(e){console.error('Profile content save failed',e instanceof Error?e.message:'unknown');return fail('Could not save profile content.')}
 if(isOwner(user,env)&&Array.isArray(data.badgeIds)){
  const badgeIds=[...new Set(data.badgeIds.filter(x=>typeof x==='string'))].slice(0,100);const bStatements=[env.DB.prepare('DELETE FROM profile_badges WHERE profile_id=?').bind(profile.id),...badgeIds.map((badgeId,i)=>env.DB.prepare('INSERT OR IGNORE INTO profile_badges(profile_id,badge_id,sort_order,visible) VALUES(?,?,?,1)').bind(profile.id,badgeId,i))];await env.DB.batch(bStatements)
 }
 if(isOwner(user,env))await env.DB.prepare('INSERT INTO audit_logs(id,actor_account_id,action,target_type,target_id,details) VALUES(?,?,?,?,?,?)').bind(id(),user.id,'profile.editor.save','profile',profile.id,JSON.stringify({username,visibility})).run()
 return json({ok:true,id:profile.id,username,visibility})
}
export default{async fetch(request,env,ctx){const url=new URL(request.url);try{const r=await profileApi(request,env,url);if(r)return r}catch(e){console.error('Profile API error',e instanceof Error?e.message:'unknown');return fail('Internal server error.',500)}return adminWorker.fetch(request,env,ctx)}}
