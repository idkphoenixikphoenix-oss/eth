import { useEffect, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Activity, ArrowDownRight, ArrowUpRight, Coins, Dice5, LockKeyhole, Pickaxe, ShieldCheck, Sparkles, Spade, TrendingUp, Wallet, Zap } from 'lucide-react'

export const Route = createFileRoute('/arcade')({ component: Arcade })

type ArcadeConfig = {
  enabled?: boolean; tabLabel?: string; pageTitle?: string; subtitle?: string
  games?: Record<string, boolean>; gameTitles?: Record<string, string>
  badges?: { id: string; name: string; icon: string }[]
}
type Account = { username: string; displayName: string }
type ArcadeTransaction = { id:string; amount:number; kind:string; note:string; createdAt:number }
type ArcadeAchievement = { achievementId:string; unlockedAt:number }
type ArcadeLeader = { username:string; displayName:string; balance:number }
type ArcadeTournament = { id:string; title:string; description:string; game:string; entryFee:number; prizePool:number; startsAt:number; endsAt:number; status:string; participants:number; joined:number; myScore:number|null }
const defaults: ArcadeConfig = {
  enabled: true, tabLabel: 'Arcade', pageTitle: 'ETH Arcade', subtitle: 'A little risk. Absolutely nothing at stake.',
  games: { mines: true, coinflip: true, dice: true, slots: true, crash: true, market: true },
  gameTitles: {}, badges: [
    { id: 'arcade-member', name: 'Arcade Member', icon: '🎮' },
    { id: 'high-roller', name: 'High Roller', icon: '💎' },
    { id: 'market-maker', name: 'Market Maker', icon: '📈' },
  ],
}
const gameList = [
  { id: 'mines', name: 'Mines', description: 'Find the gems. Avoid the mines.', icon: Pickaxe },
  { id: 'coinflip', name: 'Coinflip', description: 'Call it. Heads or tails.', icon: Coins },
  { id: 'dice', name: 'Dice', description: 'Beat the roll with a lucky guess.', icon: Dice5 },
  { id: 'slots', name: 'Slots', description: 'Three reels. One spin.', icon: Spade },
  { id: 'crash', name: 'Crash', description: 'Ride the multiplier. Pick your exit.', icon: Zap },
  { id: 'market', name: 'Paper Market', description: 'Trade fictional crypto with demo credits.', icon: TrendingUp },
] as const
const assets = [
  { symbol: 'ETH', name: 'Ethereum', price: 3420.5, color: '#9ca9ff' },
  { symbol: 'SOL', name: 'Solana', price: 184.2, color: '#a78bfa' },
  { symbol: 'XMR', name: 'Monero', price: 216.8, color: '#f59e0b' },
  { symbol: 'BTC', name: 'Bitcoin', price: 97240, color: '#fbbf24' },
]
const money = (n: number) => Math.floor(n).toLocaleString('en-US')
function Arcade() {
  const [config, setConfig] = useState<ArcadeConfig>(defaults)
  const [account, setAccount] = useState<Account | null>(null)
  const [balance, setBalance] = useState(10000)
  const [dailyClaimed, setDailyClaimed] = useState(false)
  const [transactions, setTransactions] = useState<ArcadeTransaction[]>([])
  const [achievements, setAchievements] = useState<ArcadeAchievement[]>([])
  const [leaderboard, setLeaderboard] = useState<ArcadeLeader[]>([])
  const [tournaments, setTournaments] = useState<ArcadeTournament[]>([])
  const [rewardClaiming, setRewardClaiming] = useState(false)
  const [game, setGame] = useState<string>('mines')
  const [notice, setNotice] = useState('Your demo wallet is ready.')
  const [mineMap, setMineMap] = useState<number[]>([])
  const [revealed, setRevealed] = useState<number[]>([])
  const [mineActive, setMineActive] = useState(false)
  const [mineStake, setMineStake] = useState(100)
  const [mineCount, setMineCount] = useState(3)
  const [coinSide, setCoinSide] = useState('Heads')
  const [diceTarget, setDiceTarget] = useState('High')
  const [reels, setReels] = useState(['🍒', '🍋', '🍇'])
  const [crashActive, setCrashActive] = useState(false)
  const [crashValue, setCrashValue] = useState(1)
  const [holdings, setHoldings] = useState<Record<string, number>>({})
  const [stake, setStake] = useState(100)
  const [mineRoundId, setMineRoundId] = useState<string | null>(null)
  const [crashRoundId, setCrashRoundId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/members?settings=1', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => {
      if (active && data?.settings?.arcade) setConfig({ ...defaults, ...data.settings.arcade, games: { ...defaults.games, ...data.settings.arcade.games }, gameTitles: { ...data.settings.arcade.gameTitles }, badges: Array.isArray(data.settings.arcade.badges) ? data.settings.arcade.badges : defaults.badges })
    }).catch(() => undefined)
    fetch('/api/auth/me', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => { if (active && data?.account) setAccount(data.account) }).catch(() => undefined)
    fetch('/api/arcade-wallet', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => {
      if (!active || typeof data?.balance !== 'number') return
      setBalance(Math.max(0,Math.floor(data.balance)))
      setTransactions(data.transactions ?? [])
      setAchievements(data.achievements ?? [])
      setLeaderboard(data.leaderboard ?? [])
      setTournaments(data.tournaments ?? [])
      const nextHoldings: Record<string,number> = {}
      for (const item of data.inventory ?? []) nextHoldings[item.itemKey] = Number(item.quantity ?? 0)
      setHoldings(nextHoldings)
    }).catch(() => undefined)
    fetch('/api/platform?view=arcade', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => { if (active) setDailyClaimed((data?.claims ?? []).some((claim: {claimDate:string}) => claim.claimDate === new Date().toISOString().slice(0,10))) }).catch(() => undefined)
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!crashActive) return
    const timer = window.setTimeout(() => {
      const value = Number((crashValue + 0.025 + crashValue * 0.012).toFixed(2))
      setCrashValue(value)
      if (value >= 6.2) {
        setCrashActive(false)
        const roundId = crashRoundId
        setCrashRoundId(null)
        setNotice('The round crashed. Your demo stake is gone.')
        if (roundId) void fetch('/api/arcade-wallet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'cashout_crash',roundId})})
          .then(async response => await response.json() as {balance?:number})
          .then(data => { if (typeof data.balance === 'number') setBalance(data.balance) })
          .catch(() => undefined)
      }
    }, 100)
    return () => window.clearTimeout(timer)
  }, [crashActive, crashValue, crashRoundId])

  const visibleGames = gameList.filter(item => config.games?.[item.id] !== false)
  const currentGameId = visibleGames.some(item => item.id === game) ? game : (visibleGames[0]?.id ?? '')
  const activeGame = visibleGames.find(item => item.id === currentGameId)
  const titles = config.gameTitles ?? {}
  const activeBadges = config.badges ?? defaults.badges ?? []
  const multiplier = useMemo(() => revealed.length ? Math.min(25, 1 + revealed.length * 0.18 + mineCount * 0.07) : 1, [revealed.length, mineCount])
  const selectGame = (id: string) => { setGame(id); setNotice('Ready when you are.') }
  const refreshWallet = async () => {
    const response = await fetch('/api/arcade-wallet',{cache:'no-store'})
    const data = await response.json() as {balance?:number;transactions?:ArcadeTransaction[];achievements?:ArcadeAchievement[];inventory?:{itemKey:string;quantity:number}[];leaderboard?:ArcadeLeader[];tournaments?:ArcadeTournament[];error?:string}
    if (!response.ok) throw new Error(data.error || 'Could not refresh your wallet.')
    if (typeof data.balance === 'number') setBalance(data.balance)
    setTransactions(data.transactions ?? [])
    setAchievements(data.achievements ?? [])
    setLeaderboard(data.leaderboard ?? [])
    setTournaments(data.tournaments ?? [])
    const next:Record<string,number>={}
    for (const item of data.inventory ?? []) next[item.itemKey]=Number(item.quantity ?? 0)
    setHoldings(next)
  }
  const arcadeAction = async (payload:Record<string,unknown>) => {
    const response=await fetch('/api/arcade-wallet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)})
    const data=await response.json() as Record<string,unknown>
    if (!response.ok) throw new Error(String(data.error ?? 'Arcade action failed.'))
    if (typeof data.balance === 'number') setBalance(data.balance)
    return data
  }
  const joinTournament = async (tournamentId:string) => {
    if(!account||busy)return
    setBusy(true)
    try {
      await arcadeAction({action:'join_tournament',tournamentId})
      await refreshWallet()
      setNotice('You joined the tournament. Your eligible game scores will count automatically.')
    } catch(error) { setNotice(error instanceof Error?error.message:'Could not join tournament.') }
    finally { setBusy(false) }
  }
  const claimDailyReward = async () => {
    if (!account || dailyClaimed || rewardClaiming) return
    setRewardClaiming(true)
    try {
      const response = await fetch('/api/platform', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'daily_reward' }) })
      const data = await response.json() as { amount?: number; error?: string }
      if (!response.ok) { if (response.status === 409) setDailyClaimed(true); throw new Error(data.error || 'Could not claim your reward.') }
      const amount = Math.max(0, Math.floor(data.amount ?? 0))
      await refreshWallet()
      setDailyClaimed(true)
      setNotice('Daily reward claimed: ' + money(amount) + ' demo credits.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not claim your reward.') }
    finally { setRewardClaiming(false) }
  }
  const startMines = async () => {
    if (!account || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'start_mines',stake:mineStake,mineCount})
      setMineRoundId(String(data.roundId));setRevealed([]);setMineActive(true);setMineMap([]);setNotice('Round started. Find a gem or cash out.')
    } catch(error) { setNotice(error instanceof Error?error.message:'Could not start Mines.') }
    finally { setBusy(false) }
  }
  const revealMine = async (index:number) => {
    if (!mineActive || !mineRoundId || revealed.includes(index) || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'reveal_mine',roundId:mineRoundId,index})
      const next=Array.isArray(data.revealed)?data.revealed as number[]:[...revealed,index]
      setRevealed(next)
      if(data.mine===true){setMineMap([index]);setMineActive(false);setMineRoundId(null);setNotice('Mine hit. Your round ended.')}
      else setNotice('Safe tile. Current cash-out: '+money(mineStake*Number(data.multiplier ?? 1))+' credits.')
    } catch(error) { setNotice(error instanceof Error?error.message:'Could not reveal that tile.') }
    finally { setBusy(false) }
  }
  const cashoutMines = async () => {
    if (!mineActive || !mineRoundId || !revealed.length || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'cashout_mines',roundId:mineRoundId})
      setMineActive(false);setMineRoundId(null);setNotice('Cashed out '+money(Number(data.payout ?? 0))+' demo credits.')
      await refreshWallet()
    } catch(error) { setNotice(error instanceof Error?error.message:'Could not cash out.') }
    finally { setBusy(false) }
  }
  const flip = async () => {
    if (!account || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'play',game:'coinflip',stake,side:coinSide})
      setNotice(String(data.landed)+'. '+(data.won?'You won ':'You lost ')+money(Math.abs(Number(data.net ?? -stake)))+' credits.')
      await refreshWallet()
    } catch(error) { setNotice(error instanceof Error?error.message:'Coinflip failed.') }
    finally { setBusy(false) }
  }
  const rollDice = async () => {
    if (!account || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'play',game:'dice',stake,target:diceTarget})
      setNotice('Rolled '+String(data.roll)+'. '+(data.won?'You won ':'You lost ')+money(Math.abs(Number(data.net ?? -stake)))+' credits.')
      await refreshWallet()
    } catch(error) { setNotice(error instanceof Error?error.message:'Dice failed.') }
    finally { setBusy(false) }
  }
  const spinSlots = async () => {
    if (!account || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'play',game:'slots',stake})
      if(Array.isArray(data.reels))setReels(data.reels as string[])
      setNotice(Number(data.payout)>0?'You won '+money(Number(data.payout))+' demo credits.':'No match. Spin again?')
      await refreshWallet()
    } catch(error) { setNotice(error instanceof Error?error.message:'Slots failed.') }
    finally { setBusy(false) }
  }
  const startCrash = async () => {
    if (!account || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'start_crash',stake})
      setCrashRoundId(String(data.roundId));setCrashValue(1);setCrashActive(true);setNotice('Multiplier is live. Cash out before the crash.')
    } catch(error) { setNotice(error instanceof Error?error.message:'Could not start Crash.') }
    finally { setBusy(false) }
  }
  const cashoutCrash = async () => {
    if (!crashActive || !crashRoundId || busy) return
    setBusy(true)
    try {
      const data=await arcadeAction({action:'cashout_crash',roundId:crashRoundId})
      setCrashActive(false);setCrashRoundId(null);setNotice('Cashed out at '+String(data.multiplier)+'× for '+money(Number(data.payout ?? 0))+' credits.')
      await refreshWallet()
    } catch(error) {
      setCrashActive(false);setCrashRoundId(null);setNotice(error instanceof Error?error.message:'Could not cash out.')
      await refreshWallet().catch(()=>undefined)
    } finally { setBusy(false) }
  }
  const trade = async (symbol:string,direction:'buy'|'sell') => {
    if (!account || busy) return
    setBusy(true)
    try {
      const units=Math.floor((Math.min(stake,balance)/(assets.find(a=>a.symbol===symbol)?.price ?? 1))*1000)/1000
      if(units<=0)throw new Error('Choose a valid order size.')
      await arcadeAction({action:'trade',symbol,direction,units})
      await refreshWallet()
      setNotice((direction==='buy'?'Bought ':'Sold ')+units+' '+symbol+' in the paper market.')
    } catch(error) { setNotice(error instanceof Error?error.message:'Market order failed.') }
    finally { setBusy(false) }
  }
  if (config.enabled === false) return <main className="mx-auto grid min-h-[70vh] max-w-3xl place-items-center px-4 text-center"><div><h1 className="text-2xl font-semibold">Arcade is taking a break.</h1><p className="mt-2 text-sm text-text-3">Check back later.</p></div></main>
  return (
    <main className="min-h-[calc(100svh-56px)] bg-[#050608] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(104,112,255,.12),transparent_55%)]" />
      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/[0.06] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.2em] text-violet-200"><Sparkles className="size-3" /> ETH entertainment</div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{config.pageTitle || 'ETH Arcade'}<span className="text-violet-300">.</span></h1>
            <p className="mt-2 max-w-xl text-sm text-white/45">{config.subtitle || defaults.subtitle}</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3 shadow-2xl shadow-black/30">
            <div className="grid size-10 place-items-center rounded-xl bg-violet-400/10 text-violet-200"><Wallet className="size-5" /></div>
            <div><p className="text-[10px] uppercase tracking-widest text-white/40">Demo balance</p><p className="font-mono text-xl font-semibold tabular-nums">{money(balance)} <span className="text-xs text-white/35">credits</span></p></div>
          </div>
        </div>
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/15 bg-amber-100/[.035] px-4 py-3 text-xs text-amber-100/70"><ShieldCheck className="size-4 shrink-0 text-amber-200" /> Simulation only. Credits and coin prices are fictional, have no cash value, and cannot be purchased or withdrawn.</div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/15 bg-emerald-100/[.025] p-3"><div><p className="text-sm font-medium">Daily reward</p><p className="mt-0.5 text-[11px] text-white/40">Claim a server-tracked bonus of demo credits each day.</p></div>{account?<button onClick={()=>void claimDailyReward()} disabled={dailyClaimed||rewardClaiming} className="rounded-md border border-emerald-200/20 px-3 py-2 text-xs text-emerald-100 disabled:opacity-40">{rewardClaiming?'Claiming…':dailyClaimed?'Claimed today':'Claim daily credits'}</button>:<a href="/login" className="rounded-md border border-border px-3 py-2 text-xs">Sign in to claim</a>}</div>
        {account && achievements.length > 0 && <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/15 bg-amber-100/[.025] p-3"><span className="mr-1 text-xs font-medium">Achievements</span>{achievements.map(item=><span key={item.achievementId} className="rounded-full border border-amber-200/20 px-2.5 py-1 text-[10px] text-amber-100">{({first_reward:'First reward',streak_3:'3-day streak',streak_7:'7-day streak',streak_30:'30-day streak'} as Record<string,string>)[item.achievementId]??item.achievementId}</span>)}</div>}
        {account && transactions.length > 0 && <div className="mb-6 rounded-xl border border-white/10 bg-white/[.02] p-3"><div className="mb-2 flex items-center justify-between"><p className="text-xs font-medium">Recent wallet activity</p><span className="text-[10px] text-white/35">Server-recorded transactions</span></div><div className="grid gap-1 sm:grid-cols-2">{transactions.slice(0,6).map(tx=><div key={tx.id} className="flex items-center justify-between gap-2 rounded-md bg-white/[.025] px-2.5 py-2 text-[10px]"><span className="truncate text-white/55">{tx.note||tx.kind}</span><span className={'font-mono '+(tx.amount>=0?'text-emerald-200':'text-rose-200')}>{tx.amount>=0?'+':'−'}{money(Math.abs(tx.amount))}</span></div>)}</div></div>}
        {account && leaderboard.length > 0 && <section className="mb-6 rounded-xl border border-white/10 bg-white/[.02] p-3"><div className="mb-3 flex items-center justify-between"><p className="text-xs font-medium">Top demo wallets</p><span className="text-[10px] text-white/35">Public profiles · top 10</span></div><div className="grid gap-2 sm:grid-cols-2">{leaderboard.map((member,index)=><div key={member.username} className="flex items-center gap-3 rounded-lg bg-white/[.025] px-3 py-2"><span className="w-5 font-mono text-[10px] text-white/35">#{index+1}</span><span className="min-w-0 flex-1 truncate text-xs">{member.displayName||member.username} <span className="text-white/35">@{member.username}</span></span><span className="font-mono text-[11px] text-violet-100">{money(member.balance)}</span></div>)}</div></section>}
        {account && tournaments.length > 0 && <section className="mb-6 rounded-xl border border-violet-200/15 bg-violet-100/[.025] p-3"><div className="mb-3 flex items-center justify-between"><p className="text-xs font-medium">Arcade tournaments</p><span className="text-[10px] text-white/35">Server-scored · demo credits</span></div><div className="grid gap-2 sm:grid-cols-2">{tournaments.map(tournament=><article key={tournament.id} className="rounded-lg border border-white/[.07] bg-black/20 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-sm font-medium">{tournament.title}</p><p className="mt-1 text-[10px] capitalize text-white/40">{tournament.game} · {tournament.status}</p></div><span className="shrink-0 font-mono text-xs text-violet-100">{money(tournament.prizePool)} prize</span></div>{tournament.description&&<p className="mt-2 text-[11px] text-white/45">{tournament.description}</p>}<div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-white/40"><span>{tournament.participants} players · Entry {money(tournament.entryFee)}</span>{tournament.joined?<span className="text-emerald-200">Joined · score {money(tournament.myScore??0)}</span>:<button disabled={busy||false} onClick={()=>void joinTournament(tournament.id)} className="rounded-md border border-violet-200/20 px-2.5 py-1.5 text-violet-100 disabled:opacity-40">Join</button>}</div><p className="mt-2 text-[9px] text-white/25">{new Date(tournament.startsAt).toLocaleString()} – {new Date(tournament.endsAt).toLocaleString()}</p></article>)}</div></section>}
        {account && <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-violet-300/15 bg-violet-300/[.04] p-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{account.displayName || account.username}</p><p className="text-[11px] text-white/40">Signed-in member · arcade badges unlocked</p></div><div className="flex flex-wrap gap-2">{activeBadges.map(badge=><span key={badge.id} title={badge.name} className="inline-flex items-center gap-1.5 rounded-full border border-violet-200/15 bg-violet-200/[.06] px-2.5 py-1 text-[10px] text-violet-100">{/^https:\/\//i.test(badge.icon) ? <img src={badge.icon} alt="" className="size-4 rounded object-contain"/> : <span>{badge.icon}</span>}{badge.name}</span>)}</div></div>}
        <div className="grid gap-6 lg:grid-cols-[245px_minmax(0,1fr)]">
          <aside className="space-y-2">
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[.18em] text-white/35">Games & markets</p>
            {visibleGames.map(item => { const Icon = item.icon; return <button key={item.id} onClick={() => selectGame(item.id)} className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${currentGameId === item.id ? 'border-violet-300/30 bg-violet-300/[.09]' : 'border-transparent bg-white/[.025] hover:border-white/10 hover:bg-white/[.05]'}`}><span className={`grid size-9 place-items-center rounded-lg ${currentGameId === item.id ? 'bg-violet-300/15 text-violet-100' : 'bg-white/[.05] text-white/50'}`}><Icon className="size-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{titles[item.id] || item.name}</span><span className="mt-0.5 block text-[10px] text-white/35">{item.description}</span></span>{currentGameId === item.id && <span className="size-1.5 rounded-full bg-violet-300" />}</button> })}
            {!visibleGames.length && <p className="rounded-xl border border-white/10 p-4 text-xs text-white/40">Games are currently hidden.</p>}
            <div className="mt-5 rounded-xl border border-white/[.08] bg-white/[.02] p-4"><div className="flex items-center gap-2 text-xs font-medium"><LockKeyhole className="size-3.5 text-violet-200" /> Member rewards</div><p className="mt-2 text-[11px] leading-relaxed text-white/40">Sign in to unlock your arcade badge and show your member status.</p></div>
          </aside>
          <section className="min-h-[530px] rounded-2xl border border-white/[.09] bg-[#0b0c11]/90 p-4 shadow-2xl shadow-black/20 sm:p-6">
            {activeGame ? <><div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-white/[.07] pb-5"><div><p className="text-[10px] uppercase tracking-[.18em] text-violet-200/70">Now playing</p><h2 className="mt-1 text-2xl font-semibold">{titles[activeGame.id] || activeGame.name}</h2><p className="mt-1 text-xs text-white/40">{activeGame.description}</p></div><span className="rounded-full border border-white/10 px-3 py-1 text-[10px] text-white/40">DEMO MODE</span></div>
              {currentGameId !== 'market' && <div className="mb-5 flex flex-wrap items-center gap-3"><label className="text-xs text-white/45">Stake <input type="number" min="10" max={balance} step="10" value={stake} onChange={e => setStake(Math.max(10, Math.min(1000000, Number(e.target.value) || 10)))} className="ml-2 w-28 rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 font-mono text-sm text-white outline-none focus:border-violet-300/40" /></label><div className="flex gap-1">{[100,500,1000].map(v => <button key={v} onClick={() => setStake(v)} className="rounded-lg border border-white/10 px-2.5 py-2 text-[10px] text-white/55 hover:bg-white/5">{v}</button>)}</div></div>}
              {currentGameId === 'mines' && <div><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><label className="text-xs text-white/50">Stake <input type="number" min="10" max={balance} step="10" value={mineStake} onChange={e=>setMineStake(Math.max(10,Math.min(1000000,Number(e.target.value)||10)))} className="ml-2 w-24 rounded-lg border border-white/10 bg-white/[.04] px-2 py-2 font-mono text-white"/></label><label className="text-xs text-white/50">Mines <select value={mineCount} onChange={e => setMineCount(Number(e.target.value))} disabled={mineActive} className="ml-2 rounded-lg border border-white/10 bg-[#151620] px-3 py-2 text-white"><option value={3}>3</option><option value={5}>5</option><option value={7}>7</option><option value={10}>10</option></select></label><span className="font-mono text-xs text-violet-200">{revealed.length ? multiplier.toFixed(2) + '×' : '1.00×'}</span></div><div className="mx-auto grid max-w-[420px] grid-cols-5 gap-2">{Array.from({length:25},(_,i)=>{const open=revealed.includes(i);const mine=mineMap.includes(i);return <button key={i} onClick={()=>revealMine(i)} disabled={!mineActive||open} className={`aspect-square rounded-xl border text-xl transition hover:-translate-y-0.5 ${open ? mine ? 'border-rose-300/30 bg-rose-400/15' : 'border-emerald-300/25 bg-emerald-300/10' : 'border-white/10 bg-white/[.045] hover:border-violet-200/30 hover:bg-violet-200/[.08]'}`}>{open ? mine ? '✹' : '✦' : '·'}</button>})}</div><div className="mt-5 flex flex-wrap justify-center gap-2"><button onClick={startMines} disabled={mineActive || busy || !account} className="rounded-xl bg-violet-300 px-5 py-2.5 text-xs font-semibold text-[#100d1c] disabled:opacity-40">Start round · {money(mineStake)}</button><button onClick={cashoutMines} disabled={!mineActive||!revealed.length} className="rounded-xl border border-emerald-200/20 bg-emerald-200/10 px-5 py-2.5 text-xs text-emerald-100 disabled:opacity-40">Cash out {money(mineStake*multiplier)}</button></div></div>}
              {currentGameId === 'coinflip' && <div className="mx-auto max-w-md py-12 text-center"><div className="mx-auto mb-7 grid size-36 place-items-center rounded-full border border-amber-200/20 bg-gradient-to-br from-amber-200/15 to-orange-500/5 text-5xl shadow-[0_0_70px_rgba(245,158,11,.08)]">{coinSide === 'Heads' ? '◉' : '✕'}</div><div className="mb-7 flex justify-center gap-2">{['Heads','Tails'].map(side=><button key={side} onClick={()=>setCoinSide(side)} className={`rounded-lg border px-4 py-2 text-xs ${coinSide===side?'border-amber-200/40 bg-amber-200/10 text-amber-100':'border-white/10 text-white/45'}`}>{side}</button>)}</div><button onClick={flip} className="rounded-xl bg-white px-8 py-3 text-sm font-semibold text-black hover:bg-white/85">Flip coin</button></div>}
              {currentGameId === 'dice' && <div className="mx-auto max-w-md py-14 text-center"><div className="mx-auto mb-8 grid size-32 place-items-center rounded-3xl border border-white/10 bg-white/[.04] text-6xl shadow-xl">⚄</div><div className="mb-7 flex justify-center gap-2">{['Low','High'].map(side=><button key={side} onClick={()=>setDiceTarget(side)} className={`rounded-lg border px-5 py-2 text-xs ${diceTarget===side?'border-violet-200/40 bg-violet-200/10 text-violet-100':'border-white/10 text-white/45'}`}>{side} (1–50 / 51–100)</button>)}</div><button onClick={rollDice} className="rounded-xl bg-violet-300 px-8 py-3 text-sm font-semibold text-black">Roll dice</button></div>}
              {currentGameId === 'slots' && <div className="mx-auto max-w-md py-14 text-center"><div className="mb-8 flex justify-center gap-3">{reels.map((r,i)=><div key={i} className="grid size-24 place-items-center rounded-2xl border border-white/10 bg-white/[.045] text-4xl shadow-inner">{r}</div>)}</div><p className="mb-7 text-xs text-white/40">Three of a kind pays 5× · two of a kind pays 2×</p><button onClick={spinSlots} className="rounded-xl bg-violet-300 px-8 py-3 text-sm font-semibold text-black">Spin reels</button></div>}
              {currentGameId === 'crash' && <div className="mx-auto max-w-lg py-12 text-center"><div className="mb-8 rounded-2xl border border-white/10 bg-black/30 px-4 py-12"><p className="text-[10px] uppercase tracking-[.2em] text-white/35">Multiplier</p><p className={`mt-2 font-mono text-6xl font-bold tabular-nums ${crashActive?'text-emerald-200':'text-white'}`}>{crashValue.toFixed(2)}<span className="text-2xl">×</span></p><div className="mx-auto mt-6 h-1.5 max-w-xs overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-emerald-300 transition-all" style={{width:`${Math.min(100,(crashValue/5)*100)}%`}} /></div></div>{crashActive?<button onClick={cashoutCrash} className="rounded-xl bg-emerald-200 px-8 py-3 text-sm font-semibold text-black">Cash out · {money(stake*crashValue)}</button>:<button onClick={startCrash} className="rounded-xl bg-violet-300 px-8 py-3 text-sm font-semibold text-black">Start crash round</button>}</div>}
              {currentGameId === 'market' && <div><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-white/45">Fictional spot prices · no live market data</p><label className="text-xs text-white/45">Order size <input type="number" min="10" value={stake} onChange={e=>setStake(Math.max(10,Number(e.target.value)||10))} className="ml-2 w-24 rounded-lg border border-white/10 bg-white/[.04] px-2 py-1.5 font-mono text-white"/></label></div><div className="grid gap-3 sm:grid-cols-2">{assets.map(asset=>{const price=asset.price;const owned=holdings[asset.symbol]??0;return <div key={asset.symbol} className="rounded-xl border border-white/[.08] bg-white/[.025] p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-full bg-white/[.06] text-xs font-bold" style={{color:asset.color}}>{asset.symbol.slice(0,1)}</span><div><p className="text-sm font-semibold">{asset.name}</p><p className="text-[10px] text-white/35">{asset.symbol} · simulated</p></div></div><Activity className="size-4 text-emerald-200/60"/></div><p className="mt-4 font-mono text-xl">${price.toLocaleString('en-US',{maximumFractionDigits:2})}</p><p className="mt-1 text-[10px] text-white/35">You own {owned.toFixed(3)} {asset.symbol}</p><div className="mt-4 flex gap-2"><button onClick={()=>trade(asset.symbol,'buy')} className="flex-1 rounded-lg bg-emerald-200/10 py-2 text-[11px] text-emerald-100 hover:bg-emerald-200/15"><ArrowDownRight className="mr-1 inline size-3"/>Buy</button><button onClick={()=>trade(asset.symbol,'sell')} className="flex-1 rounded-lg bg-rose-200/10 py-2 text-[11px] text-rose-100 hover:bg-rose-200/15"><ArrowUpRight className="mr-1 inline size-3"/>Sell</button></div></div>})}</div><p className="mt-4 text-[10px] text-white/30">Fixed fictional reference prices. All orders are stored in your ETH inventory.</p></div>}
            </>:<div className="grid min-h-[420px] place-items-center text-center text-sm text-white/40">No games are currently visible.</div>}
            <div aria-live="polite" className="mt-7 rounded-xl border border-white/[.07] bg-white/[.025] px-4 py-3 text-xs text-white/55">{notice}</div>
          </section>
        </div>
        <p className="mt-8 text-center text-[10px] leading-relaxed text-white/25">ETH Arcade is a fictional entertainment simulation. No real cryptocurrency is traded and no credits have monetary value.</p>
      </div>
    </main>
  )
}
