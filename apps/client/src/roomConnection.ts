import { parseSnapshot, roomIdentifier } from '../../../packages/scene-protocol/index'
import type { Snapshot } from '../../../packages/scene-protocol/index'

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'denied' | 'disconnected'

export function serviceOrigin(value: string): string {
  const url = new URL(value)
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Use a trusted HTTPS room service origin')
  }
  return url.origin
}

export class RoomConnection {
  private socket?: WebSocket
  private timer?: number
  private abort?: AbortController
  private generation = 0
  private failures = 0
  private revision = 0
  private credentials?: { origin: string; room: string; bearer: string }
  constructor(private readonly update: (snapshot: Snapshot | null) => void,
    private readonly state: (status: ConnectionState) => void) {}

  connect(endpoint: string, room: string, bearer: string) {
    const origin = serviceOrigin(endpoint)
    roomIdentifier(room)
    if (!bearer || bearer.length > 8192 || /\s/.test(bearer)) throw new Error('A human session token is required')
    this.disconnect()
    this.credentials = { origin, room, bearer }
    this.failures = 0
    void this.open(this.generation)
  }

  disconnect() {
    this.generation++
    this.credentials = undefined
    this.abort?.abort()
    window.clearTimeout(this.timer)
    if (this.socket) {
      this.socket.onmessage = null
      this.socket.onerror = null
      this.socket.close()
    }
    this.socket = undefined
    this.revision = 0
    this.update(null)
    this.state('disconnected')
  }

  private retry(generation: number) {
    if (generation !== this.generation || !this.credentials) return
    this.update(null)
    this.revision = 0
    if (++this.failures > 5) {
      this.disconnect()
      return
    }
    this.state('reconnecting')
    this.timer = window.setTimeout(() => void this.open(generation),
      Math.min(8000, 500 * 2 ** (this.failures - 1)))
  }

  private deny() {
    this.disconnect()
    this.state('denied')
  }

  private async open(generation: number) {
    const credentials = this.credentials
    if (!credentials || generation !== this.generation) return
    this.state(this.failures ? 'reconnecting' : 'connecting')
    const controller = new AbortController()
    this.abort = controller
    let timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/ticket', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: controller.signal,
      })
      if (generation !== this.generation) return
      if ([401, 403, 404].includes(response.status)) { this.deny(); return }
      if (!response.ok) throw new Error('Room service unavailable')
      const body = await response.json()
      if (generation !== this.generation) return
      if (typeof body.ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.ticket)) {
        throw new Error('Invalid room ticket')
      }
      const endpoint = new URL('/socket', credentials.origin)
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(endpoint)
      this.socket = ws
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => ws.close(), 15000)
      ws.onopen = () => {
        if (generation === this.generation) ws.send(JSON.stringify({ type: 'join', ticket: body.ticket }))
        else ws.close()
      }
      ws.onmessage = event => {
        if (generation !== this.generation || this.socket !== ws) return
        try {
          if (typeof event.data !== 'string' || event.data.length > 1024 * 1024) throw new Error('Invalid payload')
          const data = JSON.parse(event.data)
          if (data.type === 'error') {
            if (data.code === 'forbidden') this.deny()
            return
          }
          if (data.type !== 'snapshot' && data.type !== 'revision') throw new Error('Invalid message')
          const snapshot = parseSnapshot(data.snapshot)
          if (snapshot.roomId !== credentials.room) throw new Error('Cross-room message')
          if (!this.revision && data.type !== 'snapshot') throw new Error('Initial snapshot required')
          if (snapshot.revision <= this.revision) return
          this.revision = snapshot.revision
          this.update(snapshot)
          this.failures = 0
          this.state('connected')
          window.clearTimeout(timeout)
        } catch { this.deny() }
      }
      ws.onclose = () => {
        window.clearTimeout(timeout)
        if (generation !== this.generation || this.socket !== ws) return
        this.socket = undefined
        this.retry(generation)
      }
      ws.onerror = () => ws.close()
    } catch {
      if (generation === this.generation) this.retry(generation)
    } finally {
      if (!this.socket) window.clearTimeout(timeout)
    }
  }
}
