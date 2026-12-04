import { useEffect, useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Check, Gift, Save, ShieldCheck, UserRoundPlus } from 'lucide-react'

export const Route = createFileRoute('/owner/arcade')({ component: ArcadeSettings })
type Grant = { id:string; username:string; displayName:string; amount:number; grantedBy:string; createdAt:string | Date }
type Tournament = { id:string; title:string; description:string; game:string; entryFee:number; prizePool:number; startsAt:number; endsAt:number; status:string; participants:number }
type Config = { enabled: boolean; tabLabel: string; pageTitle: string; subtitle: string; games: Record<string, boolean>; gameTitles: Record<string, string>; badges: { id: string; name: string; icon: string }[] }
const defaults: Config = { enabled: true, tabLabel: 'Arcade', pageTitle: 'ETH Arcade', subtitle: 'A little risk. Absolutely nothing at stake.', games: { mines: true, coinflip: true, dice: true, slots: true, crash: true, market: true }, gameTitles: {}, badges: [{ id: 'arcade-member', name: 'Arcade Member', icon: '🎮' }, { id: 'high-roller', name: 'High Roller', icon: '💎' }, { id: 'market-maker', name: 'Market Maker', icon: '📈' }] }
const games = [{ id: 'mines', name: 'Mines' }, { id: 'coinflip', name: 'Coinflip' }, { id: 'dice', name: 'Dice' }, { id: 'slots', name: 'Slots' }, { id: 'crash', name: 'Crash' }, { id: 'market', name: 'Paper Market' }]
function ArcadeSettings() {
  const [config, setConfig] = useState<Config>(defaults)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [grantUsername, setGrantUsername] = useState('')
  const [grantAmount, setGrantAmount] = useState('1000')
  const [grantBusy, setGrantBusy] = useState(false)
  const [grantMessage, setGrantMessage] = useState('')
  const [grants, setGrants] = useState<Grant[]>([])
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [tournamentTitle, setTournamentTitle] = useState('')
  const [tournamentDescription, setTournamentDescription] = useState('')
  const [tournamentGame, setTournamentGame] = useState('mines')
  const [tournamentEntryFee, setTournamentEntryFee] = useState('0')
  const [tournamentPrizePool, setTournamentPrizePool] = useState('1000')
  const [tournamentStarts, setTournamentStarts] = useState('')
  const [tournamentEnds, setTournamentEnds] = useState('')
  const [tournamentBusy, setTournamentBusy] = useState(false)
  const [tournamentMessage, setTournamentMessage] = useState('')
  useEffect(() => {
    fetch('/api/owner-settings?action=settings', { cache: 'no-store' }).then(async r => { if (!r.ok) throw new Error('Could not load settings.'); return await r.json() as { settings?: { arcade?: Partial<Config> } } }).then(data => setConfig({ ...defaults, ...data.settings?.arcade, games: { ...defaults.games, ...data.settings?.arcade?.games }, gameTitles: { ...data.settings?.arcade?.gameTitles }, badges: Array.isArray(data.settings?.arcade?.badges) ? data.settings.arcade.badges : defaults.badges })).catch(e => setMessage(e instanceof Error ? e.message : 'Could not load settings.')).finally(() => setLoading(false))
  }, [])
  useEffect(() => { fetch('/api/owner-settings?action=arcade-grants',{cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error('Could not load grant history.');return await r.json() as {grants?:Grant[]}}).then(d=>setGrants(d.grants??[])).catch(()=>undefined) }, [])
  const update = (patch: Partial<Config>) => setConfig(current => ({ ...current, ...patch }))
  const loadTournaments = async () => { const r=await fetch('/api/owner-settings?action=arcade-tournaments',{cache:'no-store'}); const d=await r.json() as {tournaments?:Tournament[];error?:string}; if(!r.ok)throw new Error(d.error||'Could not load tournaments.'); setTournaments(d.tournaments??[]) }
  useEffect(() => { fetch('/api/owner-settings?action=arcade-tournaments',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{if(d?.tournaments)setTournaments(d.tournaments as Tournament[])}).catch(()=>undefined) }, [])
  const createTournament = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const startsAt=Date.parse(tournamentStarts),endsAt=Date.parse(tournamentEnds),entryFee=Number(tournamentEntryFee),prizePool=Number(tournamentPrizePool); if(!Number.isSafeInteger(entryFee)||!Number.isSafeInteger(prizePool)||!Number.isFinite(startsAt)||!Number.isFinite(endsAt)){setTournamentMessage('Enter valid tournament values and dates.');return} setTournamentBusy(true);setTournamentMessage('');try{const r=await fetch('/api/owner-settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'arcade-tournament-create',title:tournamentTitle,description:tournamentDescription,game:tournamentGame,entryFee,prizePool,startsAt,endsAt})});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error||'Could not create tournament.');setTournamentTitle('');setTournamentDescription('');setTournamentMessage('Tournament created.');await loadTournaments()}catch(e){setTournamentMessage(e instanceof Error?e.message:'Could not create tournament.')}finally{setTournamentBusy(false)} }
  const closeTournament = async (id:string) => { if(!window.confirm('Close this tournament and distribute its prize pool to the top players?'))return;setTournamentBusy(true);setTournamentMessage('');try{const r=await fetch('/api/owner-settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'arcade-tournament-close',tournamentId:id})});const d=await r.json() as {error?:string};if(!r.ok)throw new Error(d.error||'Could not close tournament.');setTournamentMessage('Tournament closed and prizes distributed.');await loadTournaments()}catch(e){setTournamentMessage(e instanceof Error?e.message:'Could not close tournament.')}finally{setTournamentBusy(false)} }
  const save = async () => {
    setSaving(true); setMessage('')
    try {
      const response = await fetch('/api/owner-settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'arcade', value: config }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not save arcade settings.')
      setMessage('Arcade settings saved.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save settings.') } finally { setSaving(false) }
  }
  const field = 'mt-1 w-full rounded-lg border border-border bg-white/[.035] px-3 py-2.5 text-sm text-foreground outline-none focus:border-violet-300/40'
  if (loading) return <p className="text-sm text-text-3">Loading arcade controls…</p>
  return <div className="max-w-3xl space-y-7">
    <div><div className="mb-2 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/[.06] px-3 py-1 text-[10px] uppercase tracking-widest text-violet-200"><ShieldCheck className="size-3"/> Primary owner controls</div><h1 className="text-2xl font-semibold">Arcade controls</h1><p className="mt-1 text-sm text-text-3">Manage the public arcade, game visibility, labels, and signed-in member badge icons.</p></div>
    <section className="space-y-4 rounded-xl border border-violet-300/20 bg-violet-300/[.035] p-5">
      <div className="flex items-center gap-2"><Gift className="size-4 text-violet-200"/><h2 className="text-sm font-semibold">Give demo credits</h2></div>
      <p className="text-xs text-text-3">Grant fictional Arcade credits to a registered ETH member. Credits are added to their saved demo wallet and can only be used inside the Arcade.</p>
      <form className="grid gap-3 sm:grid-cols-[1fr_160px_auto]" onSubmit={async e => {
        e.preventDefault();
        const username = grantUsername.trim().replace(/^@/, '');
        const amount = Number(grantAmount);
        if (!username || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) { setGrantMessage('Enter a valid member username and 1–1,000,000 credits.'); return; }
        if (!window.confirm('Give ' + amount.toLocaleString() + ' demo credits to @' + username + '?')) return;
        setGrantBusy(true); setGrantMessage('');
        try {
          const response = await fetch('/api/owner-settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'arcade-grant', username, amount }) });
          const data = await response.json() as { error?: string; member?: { username: string; displayName: string }; amount?: number };
          if (!response.ok) throw new Error(data.error || 'Could not grant credits.');
          setGrantMessage('Granted ' + Number(data.amount).toLocaleString() + ' credits to @' + data.member?.username + '.');
          setGrantUsername('');
          const history = await fetch('/api/owner-settings?action=arcade-grants',{cache:'no-store'}).then(r=>r.ok?r.json():null) as {grants?:Grant[]}|null;
          if (history?.grants) setGrants(history.grants);
        } catch (error) { setGrantMessage(error instanceof Error ? error.message : 'Could not grant credits.'); }
        finally { setGrantBusy(false); }
      }}>
        <label className="text-xs text-text-3">Member username<input className={field} value={grantUsername} onChange={e=>setGrantUsername(e.target.value)} placeholder="username or @username" maxLength={25} required/></label>
        <label className="text-xs text-text-3">Credits<input className={field} type="number" min="1" max="1000000" step="1" value={grantAmount} onChange={e=>setGrantAmount(e.target.value)} required/></label>
        <div className="flex items-end"><button type="submit" disabled={grantBusy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-violet-300 px-4 py-2.5 text-xs font-semibold text-black disabled:opacity-50"><UserRoundPlus className="size-3.5"/>{grantBusy?"Granting…":"Give credits"}</button></div>
      </form>
      {grantMessage && <p role="status" className="text-xs text-text-2">{grantMessage}</p>}
      <div className="border-t border-violet-300/10 pt-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-semibold">Credit grant history</h3><span className="text-[10px] text-text-3">Latest 100 grants</span></div>{grants.length?<div className="max-h-72 divide-y divide-border overflow-y-auto">{grants.map(grant=><div key={grant.id} className="flex flex-wrap items-center gap-2 py-2 text-xs"><span className="min-w-0 flex-1 truncate">@{grant.username} <span className="text-text-3">· {grant.displayName}</span></span><span className="font-mono text-violet-200">+{Number(grant.amount).toLocaleString()}</span><span className="text-[10px] text-text-3">{new Date(grant.createdAt).toLocaleString()}</span></div>)}</div>:<p className="text-[11px] text-text-3">No credits have been granted yet.</p>}</div>
    </section>
    <section className="space-y-4 rounded-xl border border-violet-300/20 bg-violet-300/[.035] p-5">
      <div><h2 className="text-sm font-semibold">Tournament manager</h2><p className="mt-1 text-xs text-text-3">Schedule demo-credit competitions and distribute prizes to the top three scores.</p></div>
      <form onSubmit={createTournament} className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-text-3">Title<input className={field} value={tournamentTitle} onChange={e=>setTournamentTitle(e.target.value)} minLength={3} maxLength={60} required/></label>
        <label className="text-xs text-text-3">Game<select className={field} value={tournamentGame} onChange={e=>setTournamentGame(e.target.value)}>{games.filter(g=>g.id!=='market').map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label className="text-xs text-text-3">Entry fee<input className={field} type="number" min="0" max="10000" value={tournamentEntryFee} onChange={e=>setTournamentEntryFee(e.target.value)} required/></label>
        <label className="text-xs text-text-3">Prize pool<input className={field} type="number" min="0" max="1000000" value={tournamentPrizePool} onChange={e=>setTournamentPrizePool(e.target.value)} required/></label>
        <label className="text-xs text-text-3">Starts<input className={field} type="datetime-local" value={tournamentStarts} onChange={e=>setTournamentStarts(e.target.value)} required/></label>
        <label className="text-xs text-text-3">Ends<input className={field} type="datetime-local" value={tournamentEnds} onChange={e=>setTournamentEnds(e.target.value)} required/></label>
        <label className="text-xs text-text-3 sm:col-span-2">Description<input className={field} value={tournamentDescription} onChange={e=>setTournamentDescription(e.target.value)} maxLength={300}/></label>
        <button type="submit" disabled={tournamentBusy} className="rounded-lg bg-violet-300 px-4 py-2.5 text-xs font-semibold text-black disabled:opacity-50 sm:col-span-2">{tournamentBusy?'Working…':'Create tournament'}</button>
      </form>
      {tournamentMessage&&<p role="status" className="text-xs text-text-2">{tournamentMessage}</p>}
      <div className="space-y-2 border-t border-white/[.06] pt-4"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Tournament history</h3><button type="button" onClick={()=>void loadTournaments()} className="text-[10px] text-violet-200">Refresh</button></div>
        {tournaments.length?tournaments.map(t=><div key={t.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-xs"><div className="min-w-0 flex-1"><p className="font-medium">{t.title}</p><p className="mt-1 text-text-3">{t.game} · {t.participants} players · {Number(t.prizePool).toLocaleString()} prize pool · {new Date(t.startsAt).toLocaleString()}</p></div><span className="rounded-full bg-white/[.06] px-2 py-1 text-[10px] capitalize text-text-2">{t.status}</span>{!['completed','cancelled'].includes(t.status)&&<button type="button" disabled={tournamentBusy} onClick={()=>void closeTournament(t.id)} className="rounded-md border border-border px-3 py-2 text-[10px] disabled:opacity-50">Close & pay</button>}</div>):<p className="text-[11px] text-text-3">No tournaments created yet.</p>}
      </div>
    </section>
    <section className="space-y-4 rounded-xl border border-border bg-eth-bg-2 p-5">
      <h2 className="text-sm font-semibold">Public tab & page</h2>
      <label className="flex items-center justify-between gap-4 text-sm"><span><span className="block font-medium">Show arcade publicly</span><span className="text-xs text-text-3">Hide the public navigation link and arcade page.</span></span><input type="checkbox" checked={config.enabled} onChange={e=>update({enabled:e.target.checked})} className="size-4 accent-violet-300"/></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs text-text-3">Tab / navigation title<input className={field} maxLength={24} value={config.tabLabel} onChange={e=>update({tabLabel:e.target.value})}/></label><label className="text-xs text-text-3">Page title<input className={field} maxLength={48} value={config.pageTitle} onChange={e=>update({pageTitle:e.target.value})}/></label></div>
      <label className="block text-xs text-text-3">Subtitle<input className={field} maxLength={120} value={config.subtitle} onChange={e=>update({subtitle:e.target.value})}/></label>
    </section>
    <section className="space-y-3 rounded-xl border border-border bg-eth-bg-2 p-5"><h2 className="text-sm font-semibold">Games & feature titles</h2><p className="text-xs text-text-3">Toggle each feature and rename it in the public arcade.</p>
      {games.map(item=><div key={item.id} className="grid items-center gap-3 border-t border-white/[.06] pt-3 sm:grid-cols-[1fr_1fr_auto]"><label className="text-xs text-text-2">{item.name}<input className={field} placeholder={item.name} maxLength={32} value={config.gameTitles[item.id] || ''} onChange={e=>update({gameTitles:{...config.gameTitles,[item.id]:e.target.value}})}/></label><span className="hidden text-[10px] text-text-3 sm:block">Public display name</span><label className="flex items-center gap-2 text-xs text-text-2"><input type="checkbox" checked={config.games[item.id] !== false} onChange={e=>update({games:{...config.games,[item.id]:e.target.checked}})} className="size-4 accent-violet-300"/> Visible</label></div>)}
    </section>
    <section className="space-y-4 rounded-xl border border-border bg-eth-bg-2 p-5"><h2 className="text-sm font-semibold">Signed-in member badges</h2><p className="text-xs text-text-3">Edit the badge names and icons. Use an emoji or paste a direct HTTPS image URL.</p>
      {config.badges.map((badge,index)=><div key={badge.id} className="grid gap-3 border-t border-white/[.06] pt-3 sm:grid-cols-[1fr_1fr]"><label className="text-xs text-text-3">Badge name<input className={field} maxLength={32} value={badge.name} onChange={e=>update({badges:config.badges.map((b,i)=>i===index?{...b,name:e.target.value}:b)})}/></label><label className="text-xs text-text-3">Icon / image URL<input className={field} maxLength={160} value={badge.icon} onChange={e=>update({badges:config.badges.map((b,i)=>i===index?{...b,icon:e.target.value}:b)})}/></label></div>)}
    </section>
    <div className="flex flex-wrap items-center gap-3"><button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-violet-300 px-4 py-2.5 text-xs font-semibold text-black disabled:opacity-50"><Save className="size-3.5"/>{saving?'Saving…':'Save arcade settings'}</button>{message&&<span role="status" className="inline-flex items-center gap-1.5 text-xs text-text-2">{message.includes('saved')&&<Check className="size-3.5 text-emerald-300"/>}{message}</span>}</div>
  </div>
}
