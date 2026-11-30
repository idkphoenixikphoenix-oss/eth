#!/usr/bin/env node
/** Minimal official Discord Gateway client for a long-running Node service.
 * It refuses insecure/incomplete configuration and never runs in Workers. */
const gatewayBase = 'wss://gateway.discord.gg/?v=10&encoding=json'
const token = process.env.DISCORD_BOT_TOKEN
const guildId = process.env.DISCORD_GUILD_ID
const ingestUrl = process.env.ETH_GATEWAY_INGEST_URL
const ingestSecret = process.env.ETH_GATEWAY_INGEST_SECRET
if (!token || !guildId || !ingestUrl || !ingestSecret) throw new Error('Missing required Discord gateway service environment variables')
const intents = (1 << 0) | (1 << 1) | (1 << 8) | (1 << 9) | (1 << 12) // GUILDS, GUILD_MEMBERS, GUILD_PRESENCES, GUILD_MESSAGES? includes GUILD_MESSAGE_REACTIONS; avoid unneeded? presence/member only
const requiredIntents = (1 << 0) | (1 << 1) | (1 << 8) // GUILDS, GUILD_MEMBERS, GUILD_PRESENCES
let sessionId = null
let sequence = null
let socket
let heartbeat
let heartbeatAck = true
let stopped = false
let reconnectDelay = 1000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function ingest(presence) {
  const member = presence.user
  if (!member?.id || !member.username) return
  const body = JSON.stringify({
    guildId,
    user: { id: member.id, username: member.username, global_name: member.global_name ?? null, discriminator: member.discriminator ?? null, avatar: member.avatar ?? null },
    status: ['online', 'idle', 'dnd', 'offline'].includes(presence.status) ? presence.status : 'unknown',
    activities: (presence.activities ?? []).map((a) => ({ name: a.name, type: a.type, details: a.details ?? null, state: a.state ?? null, url: a.url ?? null, created_at: a.created_at ?? null })),
    observedAt: new Date().toISOString(),
  })
  const response = await fetch(ingestUrl, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${ingestSecret}` }, body })
  if (!response.ok) throw new Error(`Presence ingest failed (${response.status})`)
}

async function connect() {
  if (stopped) return
  const url = new URL(gatewayBase)
  if (sessionId && sequence != null) {
    // Discord session resume is sent over the newly negotiated gateway socket.
  }
  socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  socket.addEventListener('message', async (event) => {
    const packet = JSON.parse(String(event.data))
    if (packet.s != null) sequence = packet.s
    if (packet.op === 10) {
      const interval = packet.d.heartbeat_interval
      heartbeat = setInterval(() => {
        if (!heartbeatAck) { socket.close(4000, 'heartbeat timeout'); return }
        heartbeatAck = false
        socket.send(JSON.stringify({ op: 1, d: sequence }))
      }, interval)
      socket.send(JSON.stringify(sessionId && sequence != null
        ? { op: 6, d: { token, session_id: sessionId, seq: sequence } }
        : { op: 2, d: { token, intents: requiredIntents, properties: { os: process.platform, browser: 'eth-discord-presence', device: 'eth-discord-presence' }, presence: { status: 'online', since: null, activities: [], afk: false } } }))
      return
    }
    if (packet.op === 11) { heartbeatAck = true; return }
    if (packet.op === 1) { socket.send(JSON.stringify({ op: 1, d: sequence })); return }
    if (packet.op === 7) { socket.close(4000, 'gateway reconnect'); return }
    if (packet.op === 9) {
      if (packet.d === false) { sessionId = null; sequence = null }
      reconnectDelay = 1000 + Math.floor(Math.random() * 4000)
      socket.close(4000, 'invalid gateway session')
      return
    }
    if (packet.t === 'READY') { sessionId = packet.d.session_id; reconnectDelay = 1000; console.info('Discord Gateway ready') }
    if (packet.t === 'RESUMED') { reconnectDelay = 1000; console.info('Discord Gateway session resumed') }
    if (packet.t === 'GUILD_CREATE' && packet.d.id === guildId) {
      for (const presence of packet.d.presences ?? []) {
        try { await ingest({ ...presence, guild_id: guildId }) }
        catch (error) { console.error('Initial presence delivery failed:', error) }
      }
    }
    if (packet.t === 'PRESENCE_UPDATE' && packet.d.guild_id === guildId) {
      try { await ingest(packet.d) } catch (error) { console.error('Presence event delivery failed:', error) }
    }
  })
  await new Promise((resolve) => socket.addEventListener('close', resolve, { once: true }))
  clearInterval(heartbeat)
  if (!stopped) { await sleep(reconnectDelay); reconnectDelay = Math.min(reconnectDelay * 2, 30000); return connect() }
}

process.on('SIGINT', () => { stopped = true; clearInterval(heartbeat); socket?.close(1000, 'shutdown') })
process.on('SIGTERM', () => { stopped = true; clearInterval(heartbeat); socket?.close(1000, 'shutdown') })
void connect().catch((error) => { console.error(error); process.exitCode = 1 })
