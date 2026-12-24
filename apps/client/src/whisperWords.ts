// Whisper on this device, once for everybody who listens: the sisters' talk card
// (companionEars.ts) and the tablet's voice notes (voiceRecorder.ts). It loads at the
// first use, and no sound leaves it.
import { whisperModelFor } from './speechPhrases.ts'
import type { WhisperReply, WhisperRequest } from './whisper.worker.ts'

type AudioScope = typeof globalThis & { webkitAudioContext?: typeof AudioContext }
export const audioContext = () => { const scope = globalThis as AudioScope; return scope.AudioContext ?? scope.webkitAudioContext }
export function earsSupported(): boolean {
  return typeof Worker === 'function' && typeof WebAssembly === 'object' && !!audioContext() && !!navigator.mediaDevices?.getUserMedia
}
export type SpeechWords = {
  /** Loads what is needed; false when this browser cannot. */
  prepare(progress?: (percent: number) => void): Promise<boolean>
  /** The words in this sound at 16 kHz, or null when it could not be done. */
  words(samples: Float32Array): Promise<string | null>
}
export class WhisperWords implements SpeechWords {
  private worker?: Worker
  private ready?: Promise<boolean>
  private nextId = 1
  private readonly waiting = new Map<number, (text: string | null) => void>()
  private readonly told = new Set<(percent: number) => void>()
  private readonly model = whisperModelFor(navigator.userAgent, navigator.hardwareConcurrency || 0)
  async prepare(progress?: (percent: number) => void): Promise<boolean> {
    if (progress) this.told.add(progress)
    try { return await (this.ready ??= this.load()) } finally { if (progress) this.told.delete(progress) }
  }
  private load() {
    return new Promise<boolean>(resolve => {
      let worker: Worker
      try { worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' }) }
      catch { this.ready = undefined; resolve(false); return }
      this.worker = worker
      const timer = setTimeout(() => settle(false), 240_000)
      const settle = (ok: boolean) => {
        clearTimeout(timer)
        if (!ok) { worker.terminate(); this.worker = undefined; this.ready = undefined; this.drop() }
        resolve(ok)
      }
      worker.onmessage = ({ data }: MessageEvent<WhisperReply>) => {
        if (data.kind === 'ready') settle(true)
        else if (data.kind === 'progress') for (const tell of this.told) tell(data.percent)
        else if (data.kind === 'error' && data.id === 0) settle(false)
        else if (data.kind === 'words' || data.kind === 'error') {
          this.waiting.get(data.id)?.(data.kind === 'words' ? data.text : null)
          this.waiting.delete(data.id)
        }
      }
      worker.onerror = () => settle(false)
      worker.postMessage({ kind: 'load', model: this.model } satisfies WhisperRequest)
    })
  }
  words(samples: Float32Array): Promise<string | null> {
    return new Promise(resolve => {
      if (!this.worker) { resolve(null); return }
      const id = this.nextId++
      this.waiting.set(id, resolve)
      this.worker.postMessage({ kind: 'words', id, model: this.model, samples } satisfies WhisperRequest, [samples.buffer])
    })
  }
  private drop() { for (const resolve of this.waiting.values()) resolve(null); this.waiting.clear() }
  dispose() { this.worker?.terminate(); this.worker = undefined; this.ready = undefined; this.drop() }
}
