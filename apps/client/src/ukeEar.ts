// The game's ear for a real ukulele: a microphone, or the ukulele's own jack
// into a computer's audio input, whichever this browser is given. The sound
// is cut into short pieces off the main thread and turned into strums at once
// (packages/band/listen.ts). It is never recorded, played back or sent.
import { StrumFinder } from '../../../packages/band/listen.ts'
import type { Strum } from '../../../packages/band/listen.ts'

export type EarState = 'unavailable' | 'closed' | 'asking' | 'refused' | 'open'
// A worklet keeps going when the page is behind another window, which timers do not.
const WORKLET = `registerProcessor('uke-ear', class extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(512); this.filled = 0 }
  process([[sound]]) {
    if (sound) for (let i = 0; i < sound.length; i++) {
      this.piece[this.filled++] = sound[i]
      if (this.filled === this.piece.length) { this.port.postMessage({ sound: this.piece, end: currentTime + (i + 1) / sampleRate }); this.piece = new Float32Array(512); this.filled = 0 }
    }
    return true
  }
})`

export class UkeEar {
  state: EarState = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== 'undefined' ? 'closed' : 'unavailable'
  /** The audio inputs this device has, once it has been allowed to hear one. */
  inputs: { id: string; name: string }[] = []
  using = ''
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private opened = 0
  /** `alone` is for a computer nothing else plays on: the sound is taken as it is. Where the band plays beside the microphone the browser takes the band out again. */
  constructor(private readonly strummed: (strum: Strum) => void, private readonly changed: () => void, private readonly alone: boolean) {}

  /** Asks the browser, which asks the player the first time. */
  async open(input?: string) {
    if (this.state === 'unavailable' || this.state === 'asking') return
    this.close()
    this.state = 'asking'; this.changed()
    const turn = ++this.opened
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !this.alone, noiseSuppression: false, autoGainControl: false, ...(input ? { deviceId: { exact: input } } : {}) } })
      if (turn !== this.opened) { for (const track of stream.getTracks()) track.stop(); return }
      this.stream = stream
      const context = this.context = new AudioContext({ latencyHint: 'interactive' })
      const code = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
      try { await context.audioWorklet.addModule(code) } finally { URL.revokeObjectURL(code) }
      if (turn !== this.opened) return
      const finder = new StrumFinder(context.sampleRate), node = new AudioWorkletNode(context, 'uke-ear', { numberOfOutputs: 0 })
      node.port.onmessage = ({ data }: MessageEvent<{ sound: Float32Array; end: number }>) => {
        // From the sound card's clock to the page's own, in milliseconds.
        for (const strum of finder.feed(data.sound, data.end)) this.strummed({ ...strum, at: performance.now() - (context.currentTime - strum.at) * 1000 })
      }
      context.createMediaStreamSource(stream).connect(node)
      const track = stream.getAudioTracks()[0]
      if (track) track.onended = () => { if (turn === this.opened) { this.close(); this.changed() } }
      this.using = track?.getSettings().deviceId ?? ''
      this.inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput').map(d => ({ id: d.deviceId, name: d.label || 'Audio input' }))
      if (turn !== this.opened) return
      this.state = 'open'
    } catch {
      if (turn !== this.opened) return
      this.close()
      this.state = 'refused'
    }
    this.changed()
  }
  close() {
    this.opened++
    for (const track of this.stream?.getTracks() ?? []) track.stop()
    this.stream = null
    void this.context?.close()
    this.context = null
    if (this.state !== 'unavailable') this.state = 'closed'
  }
}
