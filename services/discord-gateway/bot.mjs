#!/usr/bin/env node
/* global process, setTimeout, fetch, WebSocket, setInterval, console, clearInterval, AbortSignal */
const gatewayBase = 'wss://gateway.discord.gg/?v=10&encoding=json'
const token = process.env.DISCORD_BOT_TOKEN
const guildId = process.env.DISCORD_GUILD_ID
const ingestUrl = process.env.ETH_GATEWAY_INGEST_URL
const ingestSecret = process.env.ETH_GATEWAY_INGEST_SECRET
if (!token || !guildId || !ingestUrl || !ingestSecret) {
  throw new Error('Missing required Discord Gateway service environment variables')
}

const requiredIntents = (1 << 0) | (1 << 1) | (1 << 8)
let gatewayUrl = gatewayBase
let sessionId = null
let sequence = null
let socket
let heartbeat
let heartbeatAck = true
let stopped = false
let reconnectDelay = 1000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function cleanActivities(activities) {
  if (!Array.isArray(activities)) return []
  return activities.slice(0, 20).flatMap((activity) => {
    if (!activity || typeof activity.name !== 'string' || !Number.isInteger(activity.type)) return []
    return [{
      name: activity.name.slice(0, 128),
      type: Math.max(0, Math.min(5, activity.type)),
      details: typeof activity.details === 'string' ? activity.details.slice(0, 128) : null,
      state: typeof activity.state === 'string' ? activity.state.slice(0, 128) : null,
      url: typeof activity.url === 'string' && /^https:\/\//i.test(activity.url) ? activity.url.slice(0, 500) : null,
    }]
  })
}

async function postPresence(payload) {
  let lastError
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(ingestUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${ingestSecret}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300)
        throw new Error(`Presence ingest failed (${response.status}): ${detail}`)
      }
      return await response.json().catch(() => ({}))
    } catch (error) {
      lastError = error
      if (attempt < 2) await sleep(500 * (2 ** attempt))
    }
  }
  throw lastError
}

async function ingest(presence) {
  const user = presence.user
  if (!user?.id || !user.username) return
  return await postPresence({
    guildId,
    user: {
      id: user.id,
      username: user.username,
      global_name: user.global_name ?? null,
      discriminator: user.discriminator ?? null,
      avatar: user.avatar ?? null,
      public_flags: Number.isSafeInteger(user.public_flags) ? user.public_flags : 0,
    },
    status: ['online', 'idle', 'dnd', 'offline'].includes(presence.status) ? presence.status : 'unknown',
    activities: cleanActivities(presence.activities),
    observedAt: new Date().toISOString(),
  })
}

async function connect() {
  if (stopped) return
  socket = new WebSocket(gatewayUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })

  socket.addEventListener('message', async (event) => {
    try {
      const packet = JSON.parse(String(event.data))
      if (packet.s != null) sequence = packet.s
      if (packet.op === 10) {
        const interval = packet.d.heartbeat_interval
        heartbeatAck = true
        clearInterval(heartbeat)
        heartbeat = setInterval(() => {
          if (!heartbeatAck) {
            socket.close(4000, 'heartbeat timeout')
            return
          }
          heartbeatAck = false
          socket.send(JSON.stringify({ op: 1, d: sequence }))
        }, interval)
        socket.send(JSON.stringify(sessionId && sequence != null
          ? { op: 6, d: { token, session_id: sessionId, seq: sequence } }
          : { op: 2, d: {
              token,
              intents: requiredIntents,
              properties: { os: process.platform, browser: 'eth-discord-presence', device: 'eth-discord-presence' },
              presence: { status: 'online', since: null, activities: [], afk: false },
            } }))
        return
      }
      if (packet.op === 11) { heartbeatAck = true; return }
      if (packet.op === 1) { socket.send(JSON.stringify({ op: 1, d: sequence })); return }
      if (packet.op === 7) { socket.close(4000, 'gateway reconnect'); return }
      if (packet.op === 9) {
        if (packet.d === false) { sessionId = null; sequence = null; gatewayUrl = gatewayBase }
        reconnectDelay = 1000 + Math.floor(Math.random() * 4000)
        socket.close(4000, 'invalid gateway session')
        return
      }
      if (packet.t === 'READY') {
        sessionId = packet.d.session_id
        gatewayUrl = packet.d.resume_gateway_url || gatewayBase
        reconnectDelay = 1000
        console.info('Discord Gateway ready; session established')
      }
      if (packet.t === 'RESUMED') {
        reconnectDelay = 1000
        console.info('Discord Gateway session resumed')
      }
      if (packet.t === 'GUILD_CREATE' && packet.d.id === guildId) {
        const initialPresences = packet.d.presences ?? []
        console.info(`Configured guild received; initial presences: ${initialPresences.length}. Requesting full member presence snapshot.`)
        for (const presence of initialPresences) {
          try {
            const result = await ingest(presence)
            if (result?.linkedProfilesUpdated) console.info(`Initial presence matched ${result.linkedProfilesUpdated} linked ETH profile(s).`)
          } catch (error) {
            console.error('Initial presence delivery failed:', error)
          }
        }
        socket.send(JSON.stringify({
          op: 8,
          d: {
            guild_id: guildId,
            query: '',
            limit: 0,
            presences: true,
            nonce: `eth-presence-${Date.now()}`,
          },
        }))
        console.info('Requested Discord guild member chunks with presence data.')
      }
      if (packet.t === 'GUILD_MEMBERS_CHUNK' && packet.d.guild_id === guildId) {
        const members = packet.d.members ?? []
        const presences = packet.d.presences ?? []
        const presentIds = new Set(presences.map((presence) => presence.user?.id).filter(Boolean))
        let matchedProfiles = 0
        let delivered = 0
        for (const presence of presences) {
          try {
            const result = await ingest(presence)
            delivered += 1
            matchedProfiles += Number(result?.linkedProfilesUpdated ?? 0)
          } catch (error) {
            console.error('Chunk presence delivery failed:', error)
          }
        }
        for (const member of members) {
          const user = member.user
          if (!user?.id || presentIds.has(user.id)) continue
          try {
            const result = await ingest({ user, status: 'offline', activities: [] })
            delivered += 1
            matchedProfiles += Number(result?.linkedProfilesUpdated ?? 0)
          } catch (error) {
            console.error('Offline member presence delivery failed:', error)
          }
        }
        console.info(`Presence snapshot chunk ${packet.d.chunk_index + 1}/${packet.d.chunk_count}: ${members.length} members, ${presences.length} active presences, ${delivered} updates delivered, ${matchedProfiles} linked ETH profile matches.`)
      }
      if (packet.t === 'PRESENCE_UPDATE' && packet.d.guild_id === guildId) {
        try {
          const result = await ingest(packet.d)
          if (result?.linkedProfilesUpdated) console.info(`Live presence update matched ${result.linkedProfilesUpdated} linked ETH profile(s).`)
        } catch (error) {
          console.error('Presence event delivery failed:', error)
        }
      }
    } catch (error) {
      console.error('Gateway event processing failed:', error)
    }
  })

  await new Promise((resolve) => socket.addEventListener('close', resolve, { once: true }))
  clearInterval(heartbeat)
  heartbeat = undefined
}

async function runForever() {
  while (!stopped) {
    try {
      await connect()
    } catch (error) {
      console.error('Discord Gateway connection failed:', error)
    }
    if (stopped) break
    await sleep(reconnectDelay)
    reconnectDelay = Math.min(reconnectDelay * 2, 30000)
  }
}

function shutdown() {
  stopped = true
  clearInterval(heartbeat)
  socket?.close(1000, 'service shutdown')
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
void runForever()
