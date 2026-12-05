import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { currentAccount, allowRateLimitedAction } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null>; all<T>(): Promise<{ results?: T[] }>; run(): Promise<{ meta?: { changes?: number } } | unknown> }
type Database = { prepare(query: string): Statement; batch(statements: Statement[]): Promise<unknown[]> }
function database() { const db = (env as unknown as { DB?: Database }).DB; if (!db) throw new Error('Database is not configured.'); return db }
const catalog = [
  { id:'rose-frame', name:'Roseglass Frame', category:'frame', slot:'frame', price:1800, rarity:'Rare', icon:'🌹', gradient:'from-rose-300/30 via-pink-500/15 to-transparent', description:'A soft rose-gold edge for your avatar.' },
  { id:'midnight-frame', name:'Midnight Chrome', category:'frame', slot:'frame', price:3200, rarity:'Epic', icon:'🌑', gradient:'from-slate-200/25 via-indigo-400/15 to-transparent', description:'Polished chrome with a midnight sheen.' },
  { id:'halo-frame', name:'Angel Halo', category:'frame', slot:'frame', price:5200, rarity:'Legendary', icon:'😇', gradient:'from-amber-200/35 via-yellow-400/15 to-transparent', description:'A luminous halo reserved for collectors.' },
  { id:'velvet-plate', name:'Velvet', category:'nameplate', slot:'nameplate', price:1400, rarity:'Uncommon', icon:'✦', gradient:'from-fuchsia-300/25 via-violet-400/15 to-transparent', description:'A velvet gradient behind your display name.' },
  { id:'royal-plate', name:'Royal Amethyst', category:'nameplate', slot:'nameplate', price:2800, rarity:'Epic', icon:'♛', gradient:'from-violet-300/30 via-purple-500/15 to-transparent', description:'A rich amethyst nameplate.' },
  { id:'onyx-theme', name:'Onyx Suite', category:'profile_theme', slot:'profile_theme', price:2400, rarity:'Rare', icon:'⬡', gradient:'from-zinc-200/20 via-neutral-500/10 to-transparent', description:'A refined black-and-silver profile finish.' },
  { id:'aurora-theme', name:'Aurora', category:'profile_theme', slot:'profile_theme', price:4600, rarity:'Epic', icon:'✧', gradient:'from-cyan-300/25 via-violet-500/20 to-transparent', description:'A shifting aurora-inspired profile palette.' },
  { id:'starfall', name:'Starfall', category:'decoration', slot:'decoration', price:1200, rarity:'Uncommon', icon:'🌠', gradient:'from-sky-300/25 via-indigo-400/15 to-transparent', description:'A little celestial detail for your profile.' },
  { id:'cherry-blossom', name:'Cherry Blossom', category:'decoration', slot:'decoration', price:2600, rarity:'Rare', icon:'🌸', gradient:'from-pink-300/30 via-rose-400/15 to-transparent', description:'A delicate blossom profile accent.' },
  { id:'pixel-cat', name:'Pixel Cat', category:'decoration', slot:'decoration', price:3900, rarity:'Epic', icon:'🐈‍⬛', gradient:'from-violet-300/25 via-fuchsia-500/15 to-transparent', description:'A tiny collectible companion.' },
] as const
async function ensureWallet(accountId:string) { await database().prepare('INSERT OR IGNORE INTO eth_arcade_wallets(account_id,balance,updated_at) VALUES(?,10000,?)').bind(accountId,Date.now()).run() }
async function balance(accountId:string) { const row=await database().prepare('SELECT balance FROM eth_arcade_wallets WHERE account_id=?').bind(accountId).first<{balance:number}>(); return Number(row?.balance ?? 0) }
export const Route = createFileRoute('/api/collectibles')({ server:{ handlers:{
 GET: async ({request}) => {
  try {
   const db=database()
   const username=new URL(request.url).searchParams.get('username')?.trim().replace(/^@/,'').toLowerCase()
   if(username) {
    const member=await db.prepare("SELECT a.id FROM accounts a JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE lower(ep.username)=? AND a.account_status='active' AND ep.account_state='active' AND ep.visibility IN ('public','unlisted') LIMIT 1").bind(username).first<{id:string}>()
    if(!member)return json({error:'Profile not found.'},404)
    const equipped=await db.prepare('SELECT slot,item_id AS itemId FROM eth_collectible_equipped WHERE account_id=?').bind(member.id).all<Record<string,unknown>>()
    return json({catalog,equipped:equipped.results??[]})
   }
   const account=await currentAccount(request); if(!account)return json({error:'Sign in to view your collection.'},401)
   await ensureWallet(account.id)
   const [inventory,equipped,gifts,wallet]=await Promise.all([
    db.prepare('SELECT item_id AS itemId,quantity,acquired_at AS acquiredAt FROM eth_collectible_inventory WHERE account_id=? AND quantity>0 ORDER BY acquired_at DESC').bind(account.id).all<Record<string,unknown>>(),
    db.prepare('SELECT slot,item_id AS itemId FROM eth_collectible_equipped WHERE account_id=?').bind(account.id).all<Record<string,unknown>>(),
    db.prepare("SELECT g.id,g.item_id AS itemId,g.message,g.created_at AS createdAt,ep.username,ep.display_name AS displayName FROM eth_collectible_gifts g JOIN profiles p ON p.account_id=g.sender_id JOIN eth_profiles ep ON ep.id=p.id WHERE g.recipient_id=? ORDER BY g.created_at DESC LIMIT 30").bind(account.id).all<Record<string,unknown>>(),
    balance(account.id),
   ])
   return json({catalog,inventory:inventory.results??[],equipped:equipped.results??[],gifts:gifts.results??[],balance:wallet})
  } catch(error) { console.error('Collectibles load failed:',error); return json({error:'Could not load your collection.'},500) }
 },
 POST: async ({request}) => {
  try {
   if(!originAllowed(request))return json({error:'Invalid request origin.'},403)
   const account=await currentAccount(request); if(!account)return json({error:'Sign in to use collectibles.'},401)
   if(!(await allowRateLimitedAction('collectibles:'+account.id,account.id,30,60*60*1000)))return json({error:'Slow down and try again.'},429)
   const db=database(); await ensureWallet(account.id); const body=await request.json() as Record<string,unknown>, action=String(body.action??''), itemId=String(body.itemId??''), item=catalog.find(entry=>entry.id===itemId), now=Date.now()
   if(action==='purchase') {
    if(!item)return json({error:'That collectible does not exist.'},404)
    const debit=await db.prepare('UPDATE eth_arcade_wallets SET balance=balance-?,updated_at=? WHERE account_id=? AND balance>=? RETURNING balance').bind(item.price,now,account.id,item.price).first<{balance:number}>()
    if(!debit)return json({error:'Not enough ETH demo credits.'},409)
    await db.batch([
     db.prepare('INSERT INTO eth_collectible_inventory(account_id,item_id,quantity,acquired_at) VALUES(?,?,1,?) ON CONFLICT(account_id,item_id) DO UPDATE SET quantity=quantity+1').bind(account.id,item.id,now),
     db.prepare('INSERT INTO eth_arcade_transactions(id,account_id,amount,kind,note,created_at) VALUES(?,?,? ,\'collectible_purchase\',?,?)').bind(crypto.randomUUID(),account.id,-item.price,'Collectible · '+item.name,now),
    ])
    return json({ok:true,balance:debit.balance})
   }
   if(action==='equip'||action==='unequip') {
    const slot=String(body.slot??'')
    if(!['frame','nameplate','profile_theme','decoration'].includes(slot))return json({error:'Invalid wardrobe slot.'},400)
    if(action==='unequip')await db.prepare('DELETE FROM eth_collectible_equipped WHERE account_id=? AND slot=?').bind(account.id,slot).run()
    else {
     if(!item||item.slot!==slot)return json({error:'That item does not fit this slot.'},400)
     const owned=await db.prepare('SELECT quantity FROM eth_collectible_inventory WHERE account_id=? AND item_id=? AND quantity>0').bind(account.id,item.id).first<{quantity:number}>()
     if(!owned)return json({error:'You do not own that collectible.'},403)
     await db.prepare('INSERT INTO eth_collectible_equipped(account_id,slot,item_id,equipped_at) VALUES(?,?,?,?) ON CONFLICT(account_id,slot) DO UPDATE SET item_id=excluded.item_id,equipped_at=excluded.equipped_at').bind(account.id,slot,item.id,now).run()
    }
    return json({ok:true})
   }
   if(action==='send_gift') {
    if(!item)return json({error:'That gift does not exist.'},404)
    const username=String(body.username??'').trim().replace(/^@/,'').toLowerCase(), message=String(body.message??'').trim().slice(0,160)
    if(!username)return json({error:'Enter a member username.'},400)
    const recipient=await db.prepare("SELECT a.id FROM accounts a JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE lower(ep.username)=? AND a.account_status='active' AND ep.account_state='active' LIMIT 1").bind(username).first<{id:string}>()
    if(!recipient||recipient.id===account.id)return json({error:'Choose another active ETH member.'},404)
    const owned=await db.prepare('UPDATE eth_collectible_inventory SET quantity=quantity-1 WHERE account_id=? AND item_id=? AND quantity>0 RETURNING quantity').bind(account.id,item.id).first<{quantity:number}>()
    if(!owned)return json({error:'You need to own this item before gifting it.'},409)
    try {
     await db.batch([
      db.prepare('INSERT INTO eth_collectible_inventory(account_id,item_id,quantity,acquired_at) VALUES(?,?,1,?) ON CONFLICT(account_id,item_id) DO UPDATE SET quantity=quantity+1').bind(recipient.id,item.id,now),
      db.prepare('INSERT INTO eth_collectible_gifts(id,sender_id,recipient_id,item_id,message,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),account.id,recipient.id,item.id,message,now),
     ])
    } catch(error) { await db.prepare('UPDATE eth_collectible_inventory SET quantity=quantity+1 WHERE account_id=? AND item_id=?').bind(account.id,item.id).run(); throw error }
    return json({ok:true})
   }
   return json({error:'Unknown collectible action.'},400)
  } catch(error) { console.error('Collectibles action failed:',error); return json({error:'Could not complete that collectible action.'},500) }
 }
}}})
