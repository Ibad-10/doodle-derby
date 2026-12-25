import { DurableObject } from 'cloudflare:workers'
import { CODE, POSE_MAX, type FromRoom, type Stroke } from '../../shared/protocol'
import { BoardServer, entry, isPlayer, isScore } from './board'
import { Game, TIMES, fresh, type State, type Times } from './game'

export { BoardServer }
export interface Env {
  BOARD: DurableObjectNamespace<BoardServer>
  ROOMS: DurableObjectNamespace<RoomServer>
  CREATE: RateLimit
  LOOK: RateLimit
  ORIGINS: string
  API?: string
  ROOM_KEY?: string
  TIMES?: string | Partial<Times>
}
type Refusal = Extract<FromRoom, { t: 'error' }>['code']

const SAY: Record<Refusal, string> = {
  'no-room': 'No room with that code. Check the four letters.',
  full: 'This room is full.',
  name: 'Pick a name first.',
  busy: 'Too fast! Try again in a moment.',
  version: 'There is a newer game. Reload the page.',
}
const refusal = (code: Refusal) => JSON.stringify({ t: 'error', code, text: SAY[code] } satisfies FromRoom)
const TEXT_MAX = 48000 // a drawing is at most 30 KB
const SMALL = 1000 // everything else
const LEFT = 4005 // how a phone closes its line when somebody presses Leave; the same number is in web/src/room.ts
const SOCKETS = 20 // open lines in one room, counting people who have not said their name yet

/** Browsers cannot read why a WebSocket was turned down, so open it, say why and close it. */
function refuse(code: Refusal) {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  server.send(refusal(code))
  server.close(4404, code)
  return new Response(null, { status: 101, webSocket: client })
}

/** A * in the list stands for part of one name, never for a dot or a slash. */
const allowed = (origin: string, list: string) =>
  list.split(',').some((one) => {
    const [start, end] = one.trim().split('*')
    if (end === undefined) return origin === start
    const middle = origin.slice(start.length, origin.length - end.length)
    return !!middle && origin === start + middle + end && !/[/.:]/.test(middle)
  })

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '',
      { pathname } = new URL(request.url),
      who = request.headers.get('CF-Connecting-IP') ?? 'local'
    if (!origin || !allowed(origin, env.ORIGINS)) return new Response('Not from here', { status: 403 })
    const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin', 'Cache-Control': 'no-store' }
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

    if (pathname === '/rooms' && request.method === 'POST') {
      if (!(await env.CREATE.limit({ key: who })).success) return json({ error: 'busy' }, 429)
      for (let i = 0; i < 5; i++) {
        const code = [...crypto.getRandomValues(new Uint32Array(4))].map((n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[n % 24]).join('')
        if (await env.ROOMS.getByName(code).open(code)) return json({ code })
      }
      return json({ error: 'busy' }, 503)
    }

    // Not a room: a code has four letters.
    if (pathname === '/rooms/board') {
      const board = env.BOARD.getByName('guess')
      if (request.method === 'GET') {
        if (!(await env.LOOK.limit({ key: who })).success) return json({ error: 'busy' }, 429)
        const asked = new URL(request.url).searchParams, id = asked.get('id'), points = Number(asked.get('points'))
        return json(await board.view(isPlayer(id) ? id : undefined, isScore(points) ? points : 0))
      }
      if (request.method !== 'POST') return json({ error: 'not found' }, 404)
      if (!(await env.CREATE.limit({ key: 'board ' + who })).success) return json({ error: 'busy' }, 429)
      const text = await request.text()
      let sent = null
      try { if (text.length <= SMALL) sent = JSON.parse(text) } catch { /* turned down below */ }
      const e = entry(sent)
      if ('error' in e) return json({ error: e.error }, e.error === 'name' ? 422 : 400)
      return json(await board.add(e.id, e.name, e.points))
    }

    const [, code, ws] = /^\/rooms\/([^/]+)(\/ws)?$/.exec(pathname) ?? []
    if (!code || request.method !== 'GET') return json({ error: 'not found' }, 404)
    const real = CODE.test(code),
      free = (await env.LOOK.limit({ key: who })).success
    if (ws) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'websocket only' }, 426)
      return !free ? refuse('busy') : !real ? refuse('no-room') : env.ROOMS.getByName(code).fetch(request)
    }
    if (!free) return json({ error: 'busy' }, 429)
    const space = real ? await env.ROOMS.getByName(code).space() : null
    return json({ exists: space !== null, space: space ?? 0 }, space === null ? 404 : 200)
  },
} satisfies ExportedHandler<Env>

type Line = { id?: string; since: number } // kept with the socket while the room naps

/** One room. All rules are in game.ts; this only brings sockets, storage and the alarm. */
export class RoomServer extends DurableObject<Env> {
  private game?: Game
  private sockets = new Map<string, WebSocket>()
  private budget = new WeakMap<WebSocket, { at: number; text: number; pose: number; refused: number }>()
  private alarmAt: number | null = null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const state = ctx.storage.kv.get<State>('room')
    if (!state) return
    this.start(state, ctx.storage.kv.get<Record<string, Stroke[]>>('strokes') ?? {})
    this.game!.dirty = false
    for (const ws of ctx.getWebSockets()) {
      const { id } = ws.deserializeAttachment() as Line
      if (id && ws.readyState === WebSocket.OPEN) this.sockets.set(id, ws)
    }
    // A new version of this Worker cuts every line without telling us.
    for (const p of state.people) if (p.connected && !this.sockets.has(p.id)) this.game!.left(p.id)
  }

  private start(state: State, strokes: Record<string, Stroke[]>) {
    const { TIMES: change, API, ROOM_KEY } = this.env
    const times = { ...TIMES, ...(typeof change === 'string' ? JSON.parse(change || '{}') : change) }
    const deliver = (id: string, data: string | ArrayBuffer) => {
      try {
        this.sockets.get(id)?.send(data)
      } catch {
        /* Closing. webSocketClose follows. */
      }
    }
    this.game = new Game(
      state,
      strokes,
      {
        now: () => Date.now(),
        random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
        send: (id, msg) => deliver(id, JSON.stringify(msg)),
        pose: (data, from) => {
          for (const id of this.sockets.keys()) if (id !== from) deliver(id, data)
        },
        warm: (kind, count) => {
          if (!API || !ROOM_KEY) return
          const call = fetch(`${API.replace(/\/$/, '')}/warm`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-room-key': ROOM_KEY },
            body: JSON.stringify({ kind, count }),
            signal: AbortSignal.timeout(10000),
          })
          // If it fails, a machine starts cold. That never breaks a round.
          this.ctx.waitUntil(call.then((r) => r.body?.cancel()).catch(() => {}))
        },
        drop: (id) => {
          this.sockets.get(id)?.close(4002, 'silent')
          this.sockets.delete(id)
          this.game!.left(id)
        },
      },
      times,
    )
  }

  // ---------- called by the Worker ----------
  open(code: string) {
    if (this.game) return false
    this.start(fresh(code, Date.now()), {})
    this.settle()
    return true
  }
  space() {
    return this.game ? this.game.space() : null
  }

  async fetch() {
    if (!this.game) return refuse('no-room')
    const lines = this.ctx.getWebSockets().filter((ws) => {
      const { id, since } = ws.deserializeAttachment() as Line
      const idle = !id && Date.now() - since > 60000
      if (idle) ws.close(4003, 'no name')
      return !idle
    })
    if (lines.length >= SOCKETS) return refuse('busy')
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ since: Date.now() } satisfies Line)
    return new Response(null, { status: 101, webSocket: client })
  }

  // ---------- sockets ----------
  webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const game = this.game
    if (!game) {
      ws.send(refusal('no-room'))
      return ws.close(4000, 'closed')
    }
    const text = typeof data === 'string'
    if (text ? data.length > TEXT_MAX : data.byteLength > POSE_MAX) return ws.close(1009, 'too big')
    if (!this.spend(ws, text)) return
    const { id, since } = ws.deserializeAttachment() as Line
    if (id && this.sockets.get(id) !== ws) return // this tab lost its place to a newer one
    if (!text) {
      if (id) game.pose(id, data)
      if (game.dirty) this.settle()
      return
    }
    let m
    try {
      m = JSON.parse(data)
    } catch {
      return
    }
    if (!m || (data.length > SMALL && m.t !== 'drawn')) return
    if (id) game.message(id, m)
    else if (m.t === 'join') this.join(ws, m, since)
    this.settle()
  }

  private join(ws: WebSocket, m: { name?: unknown; token?: unknown }, since: number) {
    const game = this.game!,
      got = game.join(m.name, m.token)
    if ('error' in got) {
      ws.send(refusal(got.error))
      if (got.error === 'full') ws.close(4404, 'full')
      return
    }
    const { id, token } = got.person,
      old = this.sockets.get(id)
    this.sockets.set(id, ws)
    ws.serializeAttachment({ id, since } satisfies Line)
    old?.close(4001, 'moved')
    game.tick()
    ws.send(JSON.stringify({ t: 'welcome', you: id, token, now: Date.now(), room: game.view(id) } satisfies FromRoom))
    game.catchUp(id, (pose) => ws.send(pose))
  }

  /** Enough for a host driving five animals and a fast typist. More is dropped; far more ends the line. */
  private spend(ws: WebSocket, text: boolean) {
    const now = Date.now(),
      b = this.budget.get(ws) ?? { at: now, text: 30, pose: 90, refused: 0 },
      passed = (now - b.at) / 1000
    this.budget.set(ws, b)
    b.at = now
    b.text = Math.min(30, b.text + passed * 8)
    b.pose = Math.min(90, b.pose + passed * 75)
    b.refused = Math.max(0, b.refused - passed * 20)
    const kind = text ? 'text' : 'pose'
    if (b[kind] >= 1) {
      b[kind]--
      return true
    }
    if (++b.refused > 200) ws.close(1008, 'too fast')
    return false
  }

  webSocketClose(ws: WebSocket, code?: number) {
    try {
      ws.close() // without an answer the phone hangs in a half-closed line and never comes back
    } catch {
      /* already closed from this side */
    }
    const { id } = ws.deserializeAttachment() as Line
    if (!id || this.sockets.get(id) !== ws) return // moved to another tab
    this.sockets.delete(id)
    this.game?.left(id, code === LEFT)
    this.settle()
  }
  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws)
  }

  // ---------- time and storage ----------
  alarm() {
    this.alarmAt = null
    this.settle()
  }

  /** After every event: do what is due, tell everybody, save, and set the next alarm. */
  private settle() {
    const game = this.game
    if (!game) return
    game.tick()
    if (game.closed) return this.close()
    if (game.dirty) {
      game.dirty = false
      for (const p of game.s.people) if (p.connected) game.io.send(p.id, { t: 'state', room: game.view(p.id), now: Date.now() })
      this.ctx.storage.kv.put('room', game.s)
    }
    if (game.inked) {
      game.inked = false
      this.ctx.storage.kv.put('strokes', game.strokes)
    }
    const due = game.due()
    if (due !== null && due !== this.alarmAt) this.ctx.storage.setAlarm((this.alarmAt = due))
  }

  private close() {
    this.game = undefined
    this.sockets.clear()
    this.alarmAt = null
    for (const ws of this.ctx.getWebSockets()) ws.close(4000, 'closed')
    this.ctx.storage.deleteAlarm()
    this.ctx.storage.deleteAll()
  }
}
