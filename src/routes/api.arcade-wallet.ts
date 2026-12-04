import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { currentAccount, allowRateLimitedAction } from '@/lib/server/auth'
import { json, originAllowed } from '@/lib/server/discord-admin'

type Statement = {
  bind(...values: unknown[]): Statement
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
function randomInt(max: number) {
  const value = new Uint32Array(1)
  crypto.getRandomValues(value)
  return value[0] % max
}
function parseState(value: string) {
  try { return JSON.parse(value) as Record<string, unknown> } catch { return {} }
}
const market: Record<string, number> = { ETH: 3420, SOL: 184, XMR: 216, BTC: 97240 }
async function ensureWallet(accountId: string) {
  await database().prepare('INSERT OR IGNORE INTO eth_arcade_wallets (account_id,balance,updated_at) VALUES (?,10000,?)').bind(accountId,Date.now()).run()
}
async function debit(accountId: string, amount: number) {
  return database().prepare('UPDATE eth_arcade_wallets SET balance=balance-?,updated_at=? WHERE account_id=? AND balance>=? RETURNING balance').bind(amount,Date.now(),accountId,amount).first<{balance:number}>()
}
async function credit(accountId: string, amount: number) {
  await database().prepare('UPDATE eth_arcade_wallets SET balance=balance+?,updated_at=? WHERE account_id=?').bind(amount,Date.now(),accountId).run()
}
async function log(accountId: string, amount: number, kind: string, note: string) {
  await database().prepare('INSERT INTO eth_arcade_transactions (id,account_id,amount,kind,note,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),accountId,amount,kind,note,Date.now()).run()
}
async function getBalance(accountId: string) {
  const row = await database().prepare('SELECT balance FROM eth_arcade_wallets WHERE account_id=?').bind(accountId).first<{balance:number}>()
  return Math.max(0,Number(row?.balance ?? 0))
}
function multiplierFor(safeCount: number, mineCount: number) {
  return Math.min(25,1+safeCount*0.18+mineCount*0.07)
}

export const Route = createFileRoute('/api/arcade-wallet')({
  server: { handlers: {
    GET: async ({ request }) => {
      try {
        const account = await currentAccount(request)
        if (!account) return json({ error: 'Sign in to access your Arcade wallet.' },401)
        await ensureWallet(account.id)
        const db = database()
        const [wallet,transactions,achievements,inventory,leaderboard,tournaments] = await Promise.all([
          db.prepare('SELECT balance FROM eth_arcade_wallets WHERE account_id=?').bind(account.id).first<{balance:number}>(),
          db.prepare('SELECT id,amount,kind,note,created_at AS createdAt FROM eth_arcade_transactions WHERE account_id=? ORDER BY created_at DESC LIMIT 50').bind(account.id).all<Record<string,unknown>>(),
          db.prepare('SELECT achievement_id AS achievementId,unlocked_at AS unlockedAt FROM eth_arcade_achievements WHERE account_id=? ORDER BY unlocked_at DESC').bind(account.id).all<Record<string,unknown>>(),
          db.prepare('SELECT item_key AS itemKey,quantity FROM eth_arcade_inventory WHERE account_id=? AND quantity>0 ORDER BY item_key').bind(account.id).all<Record<string,unknown>>(),
          db.prepare("SELECT a.username,a.display_name AS displayName,w.balance FROM eth_arcade_wallets w JOIN accounts a ON a.id=w.account_id JOIN profiles p ON p.account_id=a.id JOIN eth_profiles ep ON ep.id=p.id WHERE a.account_status='active' AND ep.account_state='active' AND ep.visibility='public' ORDER BY w.balance DESC LIMIT 10").all<Record<string,unknown>>(),
          db.prepare("SELECT t.id,t.title,t.description,t.game,t.entry_fee AS entryFee,t.prize_pool AS prizePool,t.starts_at AS startsAt,t.ends_at AS endsAt,t.status,(SELECT COUNT(*) FROM eth_arcade_tournament_entries e WHERE e.tournament_id=t.id) AS participants,EXISTS(SELECT 1 FROM eth_arcade_tournament_entries mine WHERE mine.tournament_id=t.id AND mine.account_id=?) AS joined,(SELECT score FROM eth_arcade_tournament_entries mine WHERE mine.tournament_id=t.id AND mine.account_id=?) AS myScore FROM eth_arcade_tournaments t WHERE t.status IN ('scheduled','active') AND t.ends_at>? ORDER BY t.starts_at LIMIT 12").bind(account.id,account.id,Date.now()).all<Record<string,unknown>>(),
        ])
        return json({ balance:Number(wallet?.balance ?? 0),transactions:transactions.results ?? [],achievements:achievements.results ?? [],inventory:inventory.results ?? [],leaderboard:leaderboard.results ?? [],tournaments:tournaments.results ?? [],market })
      } catch (error) {
        console.error('Arcade wallet load failed:',error)
        return json({error:'Could not load your Arcade wallet.'},500)
      }
    },
    POST: async ({ request }) => {
      try {
        if (!originAllowed(request)) return json({error:'Invalid request origin.'},403)
        const account = await currentAccount(request)
        if (!account) return json({error:'Sign in to play Arcade games.'},401)
        if (!(await allowRateLimitedAction('arcade:'+account.id,account.id,90,60*60*1000))) return json({error:'You are playing too quickly. Try again shortly.'},429)
        await ensureWallet(account.id)
        const db = database()
        const body = await request.json() as Record<string,unknown>
        const action = String(body.action ?? '')
        const now = Date.now()
        const stake = Number(body.stake)
        if (action === 'join_tournament') {
          const tournamentId=String(body.tournamentId ?? '')
          const tournament=await db.prepare("SELECT id,game,entry_fee AS entryFee,prize_pool AS prizePool,starts_at AS startsAt,ends_at AS endsAt,status FROM eth_arcade_tournaments WHERE id=?").bind(tournamentId).first<{id:string;game:string;entryFee:number;prizePool:number;startsAt:number;endsAt:number;status:string}>()
          if (!tournament||!['scheduled','active'].includes(tournament.status)||tournament.endsAt<=now) return json({error:'This tournament is not accepting entries right now.'},409)
          const existing=await db.prepare('SELECT 1 AS found FROM eth_arcade_tournament_entries WHERE tournament_id=? AND account_id=?').bind(tournamentId,account.id).first<{found:number}>()
          if(existing)return json({error:'You already joined this tournament.'},409)
          if(tournament.entryFee>0&&!await debit(account.id,tournament.entryFee))return json({error:'Not enough credits for the entry fee.'},409)
          try {
            await db.batch([
              db.prepare('INSERT INTO eth_arcade_tournament_entries (tournament_id,account_id,score,joined_at) VALUES (?,?,0,?)').bind(tournamentId,account.id,now),
              db.prepare('UPDATE eth_arcade_tournaments SET prize_pool=prize_pool+? WHERE id=?').bind(tournament.entryFee,tournamentId),
            ])
          } catch {
            if(tournament.entryFee>0)await credit(account.id,tournament.entryFee)
            return json({error:'Could not join this tournament.'},409)
          }
          if(tournament.entryFee>0)await log(account.id,-tournament.entryFee,'tournament_entry','Entry fee · '+tournament.game)
          return json({ok:true,balance:await getBalance(account.id)})
        }
        if (action === 'play') {
          const game = String(body.game ?? '')
          if (!Number.isSafeInteger(stake)||stake<10||stake>100000) return json({error:'Stake must be between 10 and 100,000 credits.'},400)
          const debited = await debit(account.id,stake)
          if (!debited) return json({error:'Not enough credits.'},409)
          let payout = 0
          let result: Record<string,unknown> = {}
          if (game === 'coinflip') {
            const side = body.side === 'Tails' ? 'Tails' : 'Heads'
            const landed = randomInt(2) ? 'Heads' : 'Tails'
            payout = landed === side ? stake*2 : 0
            result = {landed,won:payout>0}
          } else if (game === 'dice') {
            const target = body.target === 'Low' ? 'Low' : 'High'
            const roll = randomInt(100)+1
            const won = target === 'High' ? roll>50 : roll<=50
            payout = won ? stake*2 : 0
            result = {roll,target,won}
          } else if (game === 'slots') {
            const symbols = ['🍒','🍋','🍇','🔔','💎']
            const reels = Array.from({length:3},()=>symbols[randomInt(symbols.length)])
            payout = reels.every(x=>x===reels[0]) ? stake*5 : new Set(reels).size===2 ? stake*2 : 0
            result = {reels,payout}
          } else {
            await credit(account.id,stake)
            return json({error:'That game is not available for instant play.'},400)
          }
          if (payout) await credit(account.id,payout)
          await log(account.id,-stake,'game_bet',game+' stake')
          if (payout) await log(account.id,payout,'game_payout',game+' payout')
          await db.prepare("UPDATE eth_arcade_tournament_entries SET score=score+? WHERE account_id=? AND tournament_id IN (SELECT id FROM eth_arcade_tournaments WHERE game=? AND status IN ('scheduled','active') AND starts_at<=? AND ends_at>?)").bind(Math.max(0,payout-stake),account.id,game,now,now).run()
          return json({ok:true,balance:await getBalance(account.id),payout,net:payout-stake,...result})
        }
        if (action === 'start_mines') {
          const mineCount = Number(body.mineCount)
          if (!Number.isSafeInteger(stake)||stake<10||stake>100000||![3,5,7,10].includes(mineCount)) return json({error:'Choose a valid stake and mine count.'},400)
          const debited = await debit(account.id,stake)
          if (!debited) return json({error:'Not enough credits.'},409)
          const mines = new Set<number>()
          while (mines.size<mineCount) mines.add(randomInt(25))
          const id=crypto.randomUUID()
          const state={mines:[...mines],revealed:[],mineCount}
          await db.prepare("INSERT INTO eth_arcade_rounds (id,account_id,game,stake,state,status,payout,created_at,updated_at) VALUES (?,?,'mines',?,?,'active',0,?,?)").bind(id,account.id,stake,JSON.stringify(state),now,now).run()
          await log(account.id,-stake,'game_bet','Mines stake')
          return json({ok:true,roundId:id,balance:await getBalance(account.id),multiplier:1})
        }
        if (action === 'reveal_mine') {
          const roundId=String(body.roundId ?? ''),index=Number(body.index)
          if (!/^[0-9a-f-]{36}$/i.test(roundId)||!Number.isInteger(index)||index<0||index>24) return json({error:'Invalid Mines move.'},400)
          const round=await db.prepare("SELECT stake,state,status FROM eth_arcade_rounds WHERE id=? AND account_id=? AND game='mines'").bind(roundId,account.id).first<{stake:number;state:string;status:string}>()
          if (!round||round.status!=='active') return json({error:'This Mines round is no longer active.'},409)
          const state=parseState(round.state),mines=Array.isArray(state.mines)?state.mines as number[]:[],revealed=Array.isArray(state.revealed)?state.revealed as number[]:[]
          if (revealed.includes(index)) return json({error:'That tile is already open.'},400)
          if (mines.includes(index)) {
            await db.prepare("UPDATE eth_arcade_rounds SET status='lost',state=?,updated_at=? WHERE id=? AND account_id=? AND status='active'").bind(JSON.stringify({...state,revealed:[...revealed,index]}),now,roundId,account.id).run()
            return json({ok:true,mine:true,revealed:[...revealed,index],balance:await getBalance(account.id),multiplier:0})
          }
          const next=[...revealed,index],multiplier=multiplierFor(next.length,Number(state.mineCount ?? 3))
          await db.prepare("UPDATE eth_arcade_rounds SET state=?,updated_at=? WHERE id=? AND account_id=? AND status='active'").bind(JSON.stringify({...state,revealed:next}),now,roundId,account.id).run()
          return json({ok:true,mine:false,revealed:next,balance:await getBalance(account.id),multiplier})
        }
        if (action === 'cashout_mines') {
          const roundId=String(body.roundId ?? '')
          const round=await db.prepare("SELECT stake,state,status FROM eth_arcade_rounds WHERE id=? AND account_id=? AND game='mines'").bind(roundId,account.id).first<{stake:number;state:string;status:string}>()
          if (!round||round.status!=='active') return json({error:'This Mines round is no longer active.'},409)
          const state=parseState(round.state),revealed=Array.isArray(state.revealed)?state.revealed as number[]:[]
          if (!revealed.length) return json({error:'Reveal at least one safe tile before cashing out.'},400)
          const payout=Math.floor(round.stake*multiplierFor(revealed.length,Number(state.mineCount ?? 3)))
          const settled = await db.prepare("UPDATE eth_arcade_rounds SET status='won',payout=?,updated_at=? WHERE id=? AND account_id=? AND status='active' RETURNING id").bind(payout,now,roundId,account.id).first<{id:string}>()
          if (!settled) return json({error:'This Mines round has already been settled.'},409)
          await credit(account.id,payout)
          await log(account.id,payout,'game_payout','Mines cash out')
          await db.prepare("UPDATE eth_arcade_tournament_entries SET score=score+? WHERE account_id=? AND tournament_id IN (SELECT id FROM eth_arcade_tournaments WHERE game='mines' AND status IN ('scheduled','active') AND starts_at<=? AND ends_at>?)").bind(Math.max(0,payout-round.stake),account.id,now,now).run()
          return json({ok:true,payout,balance:await getBalance(account.id)})
        }
        if (action === 'start_crash') {
          if (!Number.isSafeInteger(stake)||stake<10||stake>100000) return json({error:'Stake must be between 10 and 100,000 credits.'},400)
          const debited=await debit(account.id,stake)
          if (!debited) return json({error:'Not enough credits.'},409)
          const id=crypto.randomUUID(),crashAt=3.2+randomInt(3001)/1000
          await db.prepare("INSERT INTO eth_arcade_rounds (id,account_id,game,stake,state,status,payout,created_at,updated_at) VALUES (?,?,'crash',?,?,'active',0,?,?)").bind(id,account.id,stake,JSON.stringify({crashAt,startedAt:now}),now,now).run()
          await log(account.id,-stake,'game_bet','Crash stake')
          return json({ok:true,roundId:id,balance:await getBalance(account.id)})
        }
        if (action === 'cashout_crash') {
          const roundId=String(body.roundId ?? '')
          const round=await db.prepare("SELECT stake,state,status FROM eth_arcade_rounds WHERE id=? AND account_id=? AND game='crash'").bind(roundId,account.id).first<{stake:number;state:string;status:string}>()
          if (!round||round.status!=='active') return json({error:'This Crash round is no longer active.'},409)
          const state=parseState(round.state),steps=Math.max(0,Math.floor((now-Number(state.startedAt ?? now))/100))
          const current=Math.min(25,Math.max(1,((1+0.025/0.012)*Math.pow(1.012,steps))-(0.025/0.012)))
          const crashAt=Number(state.crashAt ?? 1)
          if (current>=crashAt) {
            await db.prepare("UPDATE eth_arcade_rounds SET status='lost',updated_at=? WHERE id=? AND account_id=? AND status='active'").bind(now,roundId,account.id).run()
            return json({error:'The round crashed before you cashed out.',crashed:true,balance:await getBalance(account.id)},409)
          }
          const payout=Math.floor(round.stake*current)
          const settled = await db.prepare("UPDATE eth_arcade_rounds SET status='won',payout=?,updated_at=? WHERE id=? AND account_id=? AND status='active' RETURNING id").bind(payout,now,roundId,account.id).first<{id:string}>()
          if (!settled) return json({error:'This Crash round has already been settled.'},409)
          await credit(account.id,payout)
          await log(account.id,payout,'game_payout','Crash cash out at '+current.toFixed(2)+'x')
          await db.prepare("UPDATE eth_arcade_tournament_entries SET score=score+? WHERE account_id=? AND tournament_id IN (SELECT id FROM eth_arcade_tournaments WHERE game='crash' AND status IN ('scheduled','active') AND starts_at<=? AND ends_at>?)").bind(Math.max(0,payout-round.stake),account.id,now,now).run()
          return json({ok:true,payout,multiplier:Number(current.toFixed(2)),balance:await getBalance(account.id)})
        }
        if (action === 'trade') {
          const symbol=String(body.symbol ?? '').toUpperCase(),direction=body.direction==='sell'?'sell':'buy',units=Math.floor(Number(body.units)*1000)/1000,price=market[symbol]
          if (!price||!Number.isFinite(units)||units<=0||units>100000) return json({error:'Choose a valid simulated market order.'},400)
          const cost=Math.floor(units*price)
          if (direction==='buy') {
            const debited=await debit(account.id,cost)
            if (!debited) return json({error:'Not enough credits for this order.'},409)
            await db.prepare('INSERT INTO eth_arcade_inventory (account_id,item_key,quantity,updated_at) VALUES (?,?,?,?) ON CONFLICT(account_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity,updated_at=excluded.updated_at').bind(account.id,symbol,units,now).run()
            await log(account.id,-cost,'market_buy','Bought '+units+' '+symbol)
          } else {
            const sold=await db.prepare('UPDATE eth_arcade_inventory SET quantity=quantity-?,updated_at=? WHERE account_id=? AND item_key=? AND quantity>=? RETURNING quantity').bind(units,now,account.id,symbol,units).first<{quantity:number}>()
            if (!sold) return json({error:'You do not own enough of this asset.'},409)
            await credit(account.id,cost)
            await log(account.id,cost,'market_sell','Sold '+units+' '+symbol)
          }
          return json({ok:true,balance:await getBalance(account.id),inventory:(await db.prepare('SELECT item_key AS itemKey,quantity FROM eth_arcade_inventory WHERE account_id=? AND quantity>0 ORDER BY item_key').bind(account.id).all<Record<string,unknown>>()).results ?? []})
        }
        return json({error:'Unknown Arcade action.'},400)
      } catch (error) {
        console.error('Arcade wallet action failed:',error)
        return json({error:'Could not complete that Arcade action.'},500)
      }
    },
  } },
})
