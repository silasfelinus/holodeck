// Kind Robots games on a surface (t-045): this page's seat at a game that runs
// on the Holodeck PC. One game at a time. Encoded pictures and sound arrive on
// their own socket and are decoded here with WebCodecs; the pointer and keys go
// back. The sign-in is held in memory like the room's: never stored or put in
// a URL.
import { decodeGameFrame, GAME_CODECS, GAMES, parseGameEvent } from '../../../packages/scene-protocol/games.ts'
import type { GameCodec, GameCommand, GameEvent, GameId } from '../../../packages/scene-protocol/games.ts'

export type GameView = {
  game: GameId | null
  /** signed-out: no Kind Robots sign-in yet; idle: ready to be started. */
  phase: 'signed-out' | 'idle' | 'opening' | 'playing' | 'failed'
  /** Said on the surface when it is not playing. */
  note: string
  dialog: { message: string; choice: boolean } | null
}

const ENDED: Record<Extract<GameEvent, { type: 'game-ended' }>['reason'], string> = {
  replaced: 'You are playing on another of your devices.',
  denied: 'Your Kind Robots sign-in has ended. Sign in again to play.',
  'host-stopped': 'Holodeck restarted. Press to play again.',
  busy: 'All the seats are taken. Try again when someone gets up.',
  unavailable: 'The game could not be opened. Press to try again.',
}

/** Decoded sound, a moment behind so that it never stutters, at the loudness and side the surface is heard from. */
class GameSpeaker {
  private context?: AudioContext
  private gain?: GainNode
  private panner?: StereoPannerNode
  private decoder?: AudioDecoder
  private next = 0
  /** From a press, so the browser allows sound. */
  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (!this.context) {
      this.context = new AudioContext()
      this.gain = this.context.createGain()
      this.panner = this.context.createStereoPanner()
      this.panner.connect(this.gain); this.gain.connect(this.context.destination)
    }
    if (this.context.state !== 'running') void this.context.resume().catch(() => { /* the next press tries again */ })
  }
  configure(sampleRate: number, channels: number) {
    this.stop()
    if (typeof AudioDecoder === 'undefined') return
    try {
      const decoder: AudioDecoder = new AudioDecoder({ output: data => { if (this.decoder === decoder) this.play(data); data.close() }, error: () => { if (this.decoder === decoder) this.decoder = undefined } })
      decoder.configure({ codec: 'opus', sampleRate, numberOfChannels: channels })
      this.decoder = decoder
    } catch { /* this browser plays the picture without sound */ }
  }
  packet(timestamp: number, data: Uint8Array) {
    const decoder = this.decoder
    if (decoder?.state !== 'configured' || decoder.decodeQueueSize > 50) return
    try { decoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: timestamp * 1000, data })) } catch { /* the next packet stands on its own */ }
  }
  private play(data: AudioData) {
    const { context, panner } = this
    if (!context || !panner || context.state !== 'running') return
    const buffer = context.createBuffer(data.numberOfChannels, data.numberOfFrames, data.sampleRate)
    for (let channel = 0; channel < data.numberOfChannels; channel++) data.copyTo(buffer.getChannelData(channel), { planeIndex: channel, format: 'f32-planar' })
    const now = context.currentTime
    // Fallen behind, or run far ahead: start again a moment from now.
    if (this.next < now + 0.01 || this.next > now + 0.5) this.next = now + 0.09
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(panner)
    source.start(this.next)
    this.next += buffer.duration
  }
  hear(gain: number, pan: number) {
    if (!this.context || !this.gain || !this.panner) return
    this.gain.gain.setTargetAtTime(gain, this.context.currentTime, 0.08)
    this.panner.pan.setTargetAtTime(pan, this.context.currentTime, 0.08)
  }
  stop() {
    const decoder = this.decoder
    this.decoder = undefined
    try { if (decoder && decoder.state !== 'closed') decoder.close() } catch { /* already closed */ }
    this.next = 0
  }
}

export class GameClient {
  readonly speaker = new GameSpeaker()
  private cabinetEpoch = 0
  private account?: { origin: string; bearer: string }
  private game: GameId | null = null
  private phase: 'idle' | 'opening' | 'playing' | 'failed' = 'idle'
  private note = ''
  private dialog: GameView['dialog'] = null
  private socket?: WebSocket
  private generation = 0
  private failures = 0
  private retry?: number
  private decoder?: VideoDecoder
  private codec?: string
  private needKey = true
  private picture?: VideoFrame
  private pendingMove?: { x: number; y: number }
  private moveTimer?: number
  private lastMoveAt = 0
  private decodable?: Promise<GameCodec[]>
  /** Decoded pictures so far, for the page's own diagnostics. */
  pictures = 0
  onChange: () => void = () => {}

  view(): GameView {
    return { game: this.game, phase: this.phase === 'idle' && !this.account ? 'signed-out' : this.phase, note: this.note, dialog: this.dialog }
  }

  /** The signed-in account and the room service it plays through. */
  connect(origin: string, bearer: string) {
    if (this.account?.origin === origin && this.account.bearer === bearer) return
    this.stop()
    this.cabinetEpoch++
    this.account = { origin, bearer }
    this.onChange()
  }
  disconnect() { this.stop(); this.account = undefined; this.onChange() }

  /** Sit down at a game. From a press. */
  play(game: GameId) {
    this.speaker.unlock()
    if (!this.account || (this.game === game && this.socket)) return
    this.close(this.game !== null && this.game !== game)
    this.game = game
    this.phase = 'opening'
    this.note = ''
    this.failures = 0
    void this.open()
    this.onChange()
  }
  /** Step away: the game waits for a while where it was. */
  pause() { this.close(false); this.phase = 'idle'; this.note = ''; this.onChange() }
  /** Get up: the game's page closes. */
  stop() { this.close(true); this.game = null; this.phase = 'idle'; this.note = ''; this.onChange() }

  move(x: number, y: number) {
    this.pendingMove = { x, y }
    const wait = 16 - (performance.now() - this.lastMoveAt)
    if (wait <= 0) this.flushMove()
    else this.moveTimer ??= window.setTimeout(() => { this.moveTimer = undefined; this.flushMove() }, wait)
  }
  private flushMove() {
    const move = this.pendingMove
    this.pendingMove = undefined
    if (!move) return
    this.lastMoveAt = performance.now()
    this.input({ type: 'move', ...move })
  }
  input(command: GameCommand) {
    if (command.type === 'button') this.pendingMove = undefined
    if (command.type === 'dialog') { this.dialog = null; this.onChange() }
    return this.send(command)
  }
  private send(message: unknown) {
    const socket = this.socket
    if (!socket || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 64 * 1024) return false
    socket.send(JSON.stringify(message))
    return true
  }

  /** The newest decoded picture, once. The caller draws it and closes it. */
  takePicture(): VideoFrame | undefined {
    const picture = this.picture
    this.picture = undefined
    return picture
  }

  private close(leave: boolean) {
    this.generation++
    window.clearTimeout(this.retry); this.retry = undefined
    window.clearTimeout(this.moveTimer); this.moveTimer = undefined
    if (leave) this.send({ type: 'game-leave' })
    const socket = this.socket
    this.socket = undefined
    if (socket) { socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null; socket.close() }
    this.dialog = null
    this.dropDecoder()
    this.speaker.stop()
  }
  private dropDecoder() {
    const decoder = this.decoder
    this.decoder = undefined
    try { if (decoder && decoder.state !== 'closed') decoder.close() } catch { /* already closed */ }
    this.picture?.close(); this.picture = undefined
    this.needKey = true
  }
  private fail(note: string) { this.close(false); this.phase = 'failed'; this.note = note; this.onChange() }
  private again(generation: number) {
    if (generation !== this.generation) return
    this.close(false)
    if (++this.failures > 4) { this.fail('Lost the connection to the game. Press to try again.'); return }
    this.phase = 'opening'
    this.onChange()
    this.retry = window.setTimeout(() => void this.open(), 500 * 2 ** (this.failures - 1))
  }

  private codecs() {
    return this.decodable ??= (async () => {
      const able: GameCodec[] = []
      if (typeof VideoDecoder !== 'undefined') for (const codec of ['h264', 'vp8'] as const) {
        try { if ((await VideoDecoder.isConfigSupported({ codec: GAME_CODECS[codec], optimizeForLatency: true })).supported) able.push(codec) } catch { /* not this one */ }
      }
      return able
    })()
  }

  get cabinetAccountKey() { return this.account ? this.cabinetEpoch : null }

  async cabinetAsset(part: 'shell' | 'left' | 'right'): Promise<Blob | null> {
    const account = this.account
    if (!account) return null
    try {
      const response = await fetch(account.origin + '/games/arcade-cabinet', {
        method: 'POST', headers: { Authorization: 'Bearer ' + account.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ part }), credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      })
      if (!response.ok || this.account !== account) return null
      const blob = await response.blob()
      return this.account === account && blob.size <= 4 * 1024 * 1024 ? blob : null
    } catch { return null }
  }

  private async open() {
    const { account, game } = this
    if (!account || !game) return
    const generation = ++this.generation
    try {
      const codecs = await this.codecs()
      if (generation !== this.generation) return
      if (!codecs.length) { this.fail('This browser cannot show the game.'); return }
      const response = await fetch(account.origin + '/games/ticket', {
        method: 'POST', headers: { Authorization: 'Bearer ' + account.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ game, codecs }), credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      })
      if (generation !== this.generation) return
      if (response.status === 404) { this.fail('Games need Chrome or Edge on the Holodeck PC, and its newest version running.'); return }
      if (response.status === 401 || response.status === 403) { this.fail(ENDED.denied); return }
      if (!response.ok) throw new Error('Game unavailable')
      const { ticket } = await response.json()
      if (generation !== this.generation) return
      if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) throw new Error('Invalid game ticket')
      const endpoint = new URL('/games/play', account.origin)
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(endpoint)
      socket.binaryType = 'arraybuffer'
      this.socket = socket
      socket.onopen = () => socket.send(JSON.stringify({ type: 'game-join', ticket }))
      socket.onmessage = event => {
        if (generation !== this.generation) return
        if (typeof event.data === 'string') this.receive(event.data, generation)
        else if (event.data instanceof ArrayBuffer) this.frame(event.data)
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => this.again(generation)
    } catch { this.again(generation) }
  }

  private receive(text: string, generation: number) {
    let event: GameEvent
    try { event = parseGameEvent(JSON.parse(text)) } catch { this.again(generation); return }
    if (event.type === 'game-state') {
      if (event.phase === 'failed') { this.fail(ENDED.unavailable); return }
      this.failures = 0
      this.phase = event.phase
    } else if (event.type === 'game-video') { this.codec = event.codec; this.startDecoder() }
    else if (event.type === 'game-audio') this.speaker.configure(event.sampleRate, event.channels)
    else if (event.type === 'game-dialog') this.dialog = event.message === null ? null : { message: event.message, choice: event.choice }
    else { this.fail(ENDED[event.reason]); return }
    this.onChange()
  }

  private startDecoder() {
    this.dropDecoder()
    if (!this.codec) return
    try {
      const decoder: VideoDecoder = new VideoDecoder({
        output: picture => {
          if (this.decoder !== decoder) { picture.close(); return }
          this.picture?.close()
          this.picture = picture
          this.pictures++
        },
        error: () => { if (this.decoder === decoder) { this.startDecoder(); this.lost() } },
      })
      decoder.configure({ codec: this.codec, optimizeForLatency: true })
      this.decoder = decoder
    } catch { this.fail('This browser cannot show the game.') }
  }
  private frame(buffer: ArrayBuffer) {
    let frame
    try { frame = decodeGameFrame(buffer) } catch { return }
    if (frame.kind === 'audio') { this.speaker.packet(frame.timestamp, frame.data); return }
    const decoder = this.decoder
    if (decoder?.state !== 'configured') return
    // Behind: skip to the next key picture rather than fall further back.
    if (decoder.decodeQueueSize > 6 && !this.needKey) this.lost()
    if (this.needKey && !frame.key) return
    this.needKey = false
    try { decoder.decode(new EncodedVideoChunk({ type: frame.key ? 'key' : 'delta', timestamp: frame.timestamp * 1000, data: frame.data })) }
    catch { this.lost() }
  }
  private lost() { this.needKey = true; this.send({ type: 'refresh' }) }

  /** The name on the surface. */
  static label(game: GameId) { return GAMES[game].label }
}
