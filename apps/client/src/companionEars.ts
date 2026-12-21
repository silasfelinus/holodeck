// The headset's ears for talking with the sisters: one press opens the
// microphone, the next phrase is turned into words by Whisper in a worker,
// and the microphone closes again. Nothing opens on join, reconnect or XR
// entry, and no sound is kept or sent.
import { PhraseCutter, cleanWords, downsample, whisperModelFor } from './speechPhrases.ts'
import type { WhisperReply, WhisperRequest } from './whisper.worker.ts'

export type EarsState = 'idle' | 'loading' | 'listening' | 'hearing' | 'writing'
export type EarsView = { state: EarsState; progress: number; problem: string }
type AudioScope = typeof globalThis & { webkitAudioContext?: typeof AudioContext }

export function earsSupported(): boolean {
  const scope = globalThis as AudioScope
  return typeof Worker === 'function' && typeof WebAssembly === 'object' &&
    !!(scope.AudioContext ?? scope.webkitAudioContext) && !!navigator.mediaDevices?.getUserMedia
}

export class CompanionEars {
  private worker?: Worker
  private ready?: Promise<boolean>
  private nextId = 1
  private waiting = new Map<number, (text: string | null) => void>()
  private session = 0
  private stream?: MediaStream
  private context?: AudioContext
  private processor?: ScriptProcessorNode
  private cutter?: PhraseCutter
  private finishing = false
  private resolveTurn?: (text: string | null) => void
  private view: EarsView = { state: 'idle', progress: 0, problem: '' }
  private readonly publish: (view: EarsView) => void
  private readonly model = whisperModelFor(navigator.userAgent, navigator.hardwareConcurrency || 0)
  constructor(publish: (view: EarsView) => void) { this.publish = publish }
  get state() { return this.view.state }
  private set(next: Partial<EarsView>) { this.view = { ...this.view, ...next }; this.publish(this.view) }

  prepare(): Promise<boolean> {
    if (this.ready) return this.ready
    this.ready = new Promise<boolean>(resolve => {
      let worker: Worker
      try { worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' }) }
      catch { resolve(false); return }
      this.worker = worker
      const timer = setTimeout(() => settle(false), 240_000)
      const settle = (ok: boolean) => {
        clearTimeout(timer)
        if (!ok) { worker.terminate(); this.worker = undefined; this.ready = undefined; this.drop() }
        resolve(ok)
      }
      worker.onmessage = ({ data }: MessageEvent<WhisperReply>) => {
        if (data.kind === 'ready') settle(true)
        else if (data.kind === 'progress') this.set({ progress: data.percent })
        else if (data.kind === 'error' && data.id === 0) settle(false)
        else if (data.kind === 'words' || data.kind === 'error') {
          this.waiting.get(data.id)?.(data.kind === 'words' ? data.text : null)
          this.waiting.delete(data.id)
        }
      }
      worker.onerror = () => settle(false)
      worker.postMessage({ kind: 'load', model: this.model } satisfies WhisperRequest)
    })
    return this.ready
  }

  /** Listens for one phrase. Resolves with the words, or null when nothing usable was heard or it was cancelled. */
  async listen(): Promise<string | null> {
    if (this.view.state !== 'idle') return null
    const session = ++this.session
    this.set({ state: 'loading', problem: '' })
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch {
      if (session === this.session) this.set({ state: 'idle', problem: 'The microphone is blocked for this page.' })
      return null
    }
    if (!(await this.prepare()) || session !== this.session) {
      this.close()
      if (session === this.session) this.set({ state: 'idle', problem: 'Speech recognition could not load on this headset.' })
      return null
    }
    const track = this.stream?.getAudioTracks()[0]
    const scope = globalThis as AudioScope
    const Context = scope.AudioContext ?? scope.webkitAudioContext
    if (!track || !Context) { this.close(); this.set({ state: 'idle' }); return null }
    return new Promise<string | null>(resolve => {
      this.resolveTurn = resolve
      this.finishing = false
      this.cutter = new PhraseCutter({ silenceMs: 1100, maxMs: 20_000 })
      try {
        const context = new Context()
        this.context = context
        void context.resume().catch(() => {})
        const source = context.createMediaStreamSource(new MediaStream([track]))
        const processor = context.createScriptProcessor(4096, 1, 1)
        this.processor = processor
        const rate = context.sampleRate || 48_000
        processor.onaudioprocess = event => {
          event.outputBuffer.getChannelData(0).fill(0)
          if (session !== this.session || this.finishing || !this.cutter) return
          for (const found of this.cutter.feed(downsample(event.inputBuffer.getChannelData(0), rate))) {
            if (found.kind === 'speech') this.set({ state: 'hearing' })
            else void this.write(session, found.samples, found.speechMs)
          }
        }
        source.connect(processor); processor.connect(context.destination)
        this.set({ state: 'listening' })
      } catch { this.end(session, null, 'The microphone could not start.') }
    })
  }

  /** A second press: send what was said so far. */
  finish() {
    if (!this.cutter || this.finishing) return
    const found = this.cutter.flush()
    if (found?.kind === 'phrase') void this.write(this.session, found.samples, found.speechMs)
    else this.end(this.session, null, 'I did not catch that. Press Talk and try again.')
  }

  cancel() { this.end(this.session, null, '') }

  private async write(session: number, samples: Float32Array, speechMs: number) {
    if (session !== this.session || this.finishing) return
    this.finishing = true
    this.closeAudio()
    this.set({ state: 'writing' })
    const text = await new Promise<string | null>(resolve => {
      if (!this.worker) { resolve(null); return }
      const id = this.nextId++
      this.waiting.set(id, resolve)
      this.worker.postMessage({ kind: 'words', id, model: this.model, samples } satisfies WhisperRequest, [samples.buffer])
    })
    const words = cleanWords(text, speechMs)
    this.end(session, words || null, words ? '' : text === null ? 'That did not come through. Try again.' : 'I did not catch that. Press Talk and try again.')
  }

  private end(session: number, words: string | null, problem: string) {
    if (session !== this.session) return
    this.session++
    this.close()
    const resolve = this.resolveTurn
    this.resolveTurn = undefined
    this.cutter = undefined
    this.set({ state: 'idle', problem })
    resolve?.(words)
  }

  private drop() { for (const resolve of this.waiting.values()) resolve(null); this.waiting.clear() }
  private closeAudio() {
    if (this.processor) { this.processor.onaudioprocess = null; this.processor.disconnect() }
    this.processor = undefined
    const context = this.context
    this.context = undefined
    if (context && context.state !== 'closed') void context.close().catch(() => {})
    for (const track of this.stream?.getTracks() ?? []) track.stop()
    this.stream = undefined
  }
  private close() { this.closeAudio() }
  dispose() { this.cancel(); this.worker?.terminate(); this.worker = undefined; this.ready = undefined; this.drop() }
}
