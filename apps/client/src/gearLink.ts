// One end of the wire between the instruments page and the headset, through
// the room service's /band/live socket (packages/band/gear-relay.ts). Both
// ends sign in as the same Kind Robots account. It reconnects by itself while
// wanted; the bearer stays in memory, goes in the first message and never in
// an address.
export class GearLink {
  private socket: WebSocket | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private tries = 0
  private wanted: { origin: string; bearer: string } | null = null
  state: 'off' | 'connecting' | 'on' | 'refused' = 'off'
  constructor(private readonly role: 'gear' | 'stage', private readonly heard: (message: Record<string, unknown>) => void, private readonly changed: () => void) {}

  connect(origin: string, bearer: string) {
    this.disconnect()
    if (!origin.startsWith('https:') || !bearer) return
    this.wanted = { origin, bearer }
    this.open()
  }
  disconnect() {
    clearTimeout(this.timer)
    this.wanted = null
    this.tries = 0
    const socket = this.socket
    this.socket = null
    socket?.close(1000)
    this.become('off')
  }
  private become(state: GearLink['state']) { if (state !== this.state) { this.state = state; this.changed() } }
  private open() {
    const wanted = this.wanted
    if (!wanted) return
    this.become('connecting')
    const socket = new WebSocket(wanted.origin.replace(/^http/, 'ws') + '/band/live')
    this.socket = socket
    socket.onopen = () => { if (this.socket === socket) socket.send(JSON.stringify({ type: 'join', role: this.role, bearer: wanted.bearer })) }
    socket.onmessage = event => {
      if (this.socket !== socket || typeof event.data !== 'string') return
      let message: Record<string, unknown>
      try { message = JSON.parse(event.data) } catch { return }
      if (message?.type === 'there') { this.tries = 0; this.become('on') }
      this.heard(message)
    }
    socket.onclose = event => {
      if (this.socket !== socket) return
      this.socket = null
      // The room service answers a sign-in it does not know with 4403: asking again would not help.
      if (event.code === 4403) { this.wanted = null; this.become('refused'); return }
      this.become('connecting')
      this.timer = setTimeout(() => this.open(), Math.min(15000, 800 * 2 ** this.tries++))
    }
  }
  send(message: unknown) {
    const socket = this.socket
    if (this.state !== 'on' || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 64 * 1024) return false
    socket.send(JSON.stringify(message))
    return true
  }
}
