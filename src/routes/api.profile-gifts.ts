import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { currentAccount, allowRateLimitedAction } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Stmt={bind(...v:unknown[]):Stmt;first<T>():Promise<T|null>;all<T>():Promise<{results?:T[]}>;run():Promise<unknown>}
type DB={prepare(q:string):Stmt;batch(statements:Stmt[]):Promise<unknown[]>}
const gifts=[
{id:'starlight',name:'Starlight',emoji:'🌟',price:650,rarity:'Common',description:'A little piece of the night sky.',finish:'from-indigo-300/30 via-blue-500/15 to-slate-950'},
{id:'pink-heart',name:'Pink Heart',emoji:'💗',price:900,rarity:'Common',description:'A soft heart, sent with love.',finish:'from-pink-300/35 via-rose-500/20 to-fuchsia-950'},
{id:'bouquet',name:'Forever Bouquet',emoji:'💐',price:1800,rarity:'Rare',description:'Flowers that never fade.',finish:'from-rose-200/35 via-pink-500/20 to-emerald-950'},
{id:'diamond',name:'Blue Diamond',emoji:'💎',price:3200,rarity:'Epic',description:'A brilliant keepsake for someone special.',finish:'from-cyan-200/40 via-blue-500/25 to-indigo-950'},
{id:'crown',name:'Golden Crown',emoji:'👑',price:5200,rarity:'Legendary',description:'A royal limited-feel collectible.',finish:'from-amber-200/45 via-yellow-500/25 to-orange-950'},
{id:'teddy',name:'Plush Bear',emoji:'🧸',price:1400,rarity:'Rare',description:'A tiny friend worth keeping.',finish:'from-amber-200/35 via-orange-500/20 to-rose-950'},
{id:'moon',name:'Moonlight',emoji:'🌙',price:1100,rarity:'Uncommon',description:'A quiet moonlit memento.',finish:'from-violet-200/35 via-indigo-500/20 to-slate-950'},
{id:'champagne',name:'Golden Celebration',emoji:'🎁',price:4200,rarity:'Epic',description:'A beautifully wrapped surprise.',finish:'from-yellow-200/40 via-amber-500/25 to-stone-950'},
] as const
function db(){const value=(env as unknown as {DB?:DB}).DB;if(!value)throw new Error('Database unavailable');return value}
async function wallet(id:string){await db().prepare('INSERT OR IGNORE INTO eth_arcade_wallets(account_id,balance,updated_at) VALUES(?,10000,?)').bind(id,Date.now()).run()}
export const Route=createFileRoute('/api/profile-gifts')({server:{handlers:{
GET:async({request})=>{try{
 const url=new URL(request.url),username=url.searchParams.get('username')?.trim().replace(/^@/,'').toLowerCase(),database=db()
 if(username){
  const member=await database.prepare("SELECT a.id FROM accounts a JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE lower(ep.username)=? AND a.account_status='active' AND ep.account_state='active' AND ep.visibility IN ('public','unlisted') LIMIT 1").bind(username).first<{id:string}>()
  if(!member)return json({error:'Profile not found'},404)
  const rows=await database.prepare("SELECT id,gift_id AS giftId,serial_number AS serialNumber,sender_id AS senderId,created_at AS createdAt,received_at AS receivedAt,showcase_order AS showcaseOrder FROM eth_profile_gifts WHERE owner_id=? AND status='received' AND opened_at IS NOT NULL AND is_showcased=1 ORDER BY showcase_order,received_at DESC LIMIT 36").bind(member.id).all<Record<string,unknown>>()
  return json({catalog:gifts,showcase:rows.results??[]})
 }
 const account=await currentAccount(request);if(!account)return json({error:'Sign in to view gifts'},401)
 await wallet(account.id)
 const [inventory,collection,inbox,balance]=await Promise.all([
 database.prepare("SELECT id,gift_id AS giftId,serial_number AS serialNumber,created_at AS createdAt FROM eth_profile_gifts WHERE owner_id=? AND status='inventory' ORDER BY created_at DESC").bind(account.id).all<Record<string,unknown>>(),
 database.prepare("SELECT id,gift_id AS giftId,serial_number AS serialNumber,created_at AS createdAt,is_showcased AS isShowcased,showcase_order AS showcaseOrder FROM eth_profile_gifts WHERE owner_id=? AND status='received' AND opened_at IS NOT NULL ORDER BY received_at DESC LIMIT 100").bind(account.id).all<Record<string,unknown>>(),
 database.prepare("SELECT id,gift_id AS giftId,message,serial_number AS serialNumber,created_at AS createdAt,sender_id AS senderId FROM eth_profile_gifts WHERE recipient_id=? AND status='sent' ORDER BY sent_at DESC LIMIT 50").bind(account.id).all<Record<string,unknown>>(),
 database.prepare('SELECT balance FROM eth_arcade_wallets WHERE account_id=?').bind(account.id).first<{balance:number}>()
 ])
 return json({catalog:gifts,inventory:inventory.results??[],collection:collection.results??[],inbox:inbox.results??[],balance:Number(balance?.balance??0)})
}catch(error){console.error('Gift load failed',error);return json({error:'Could not load gifts'},500)}},
POST:async({request})=>{try{
 if(!originAllowed(request))return json({error:'Invalid request origin'},403)
 const account=await currentAccount(request);if(!account)return json({error:'Sign in to manage gifts'},401)
 if(!(await allowRateLimitedAction('profile-gifts:'+account.id,account.id,40,3600000)))return json({error:'Slow down and try again'},429)
 const body=await request.json() as Record<string,unknown>,action=String(body.action??''),id=String(body.id??''),now=Date.now(),database=db()
 if(action==='purchase'){
  const gift=gifts.find(item=>item.id===String(body.giftId));if(!gift)return json({error:'Gift not found'},404)
  await wallet(account.id)
  const debit=await database.prepare('UPDATE eth_arcade_wallets SET balance=balance-?,updated_at=? WHERE account_id=? AND balance>=? RETURNING balance').bind(gift.price,now,account.id,gift.price).first<{balance:number}>()
  if(!debit)return json({error:'Not enough demo credits'},409)
  const serial=await database.prepare('SELECT COUNT(*) AS count FROM eth_profile_gifts WHERE gift_id=?').bind(gift.id).first<{count:number}>()
  await database.prepare("INSERT INTO eth_profile_gifts(id,gift_id,owner_id,serial_number,status,created_at) VALUES(?,?,?,?, 'inventory',?)").bind(crypto.randomUUID(),gift.id,account.id,Number(serial?.count??0)+1,now).run()
  return json({ok:true,balance:debit.balance})
 }
 if(action==='send'){
  const username=String(body.username??'').trim().replace(/^@/,'').toLowerCase(),message=String(body.message??'').trim().slice(0,180)
  const recipient=await database.prepare("SELECT a.id FROM accounts a JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE lower(ep.username)=? AND a.account_status='active' AND ep.account_state='active' LIMIT 1").bind(username).first<{id:string}>()
  if(!recipient||recipient.id===account.id)return json({error:'Choose another active member'},404)
  const result=await database.prepare("UPDATE eth_profile_gifts SET status='sent',sender_id=?,recipient_id=?,message=?,sent_at=? WHERE id=? AND owner_id=? AND status='inventory'").bind(account.id,recipient.id,message,now,id,account.id).run()
  return json({ok:true,changes:(result as {meta?:{changes?:number}}).meta?.changes??1})
 }
 if(action==='open'){
  const row=await database.prepare("UPDATE eth_profile_gifts SET status='received',owner_id=recipient_id,opened_at=?,received_at=?,is_showcased=0 WHERE id=? AND recipient_id=? AND status='sent' RETURNING id").bind(now,now,id,account.id).first<{id:string}>()
  if(!row)return json({error:'Gift is unavailable or already opened'},409)
  return json({ok:true})
 }
 if(action==='showcase'){
  const visible=body.visible===true?1:0
  const row=await database.prepare("UPDATE eth_profile_gifts SET is_showcased=? WHERE id=? AND owner_id=? AND status='received' AND opened_at IS NOT NULL RETURNING id").bind(visible,id,account.id).first<{id:string}>()
  if(!row)return json({error:'Gift not found in your collection'},404)
  return json({ok:true})
 }
 if(action==='reorder'){
  const ids=Array.isArray(body.ids)?body.ids.filter((v):v is string=>typeof v==='string').slice(0,36):[]
  await database().batch(ids.map((giftId,index)=>database.prepare("UPDATE eth_profile_gifts SET showcase_order=? WHERE id=? AND owner_id=? AND status='received'").bind(index,giftId,account.id)))
  return json({ok:true})
 }
 return json({error:'Unknown gift action'},400)
}catch(error){console.error('Gift action failed',error);return json({error:'Could not complete gift action'},500)}}
}}})
