// Speech to words on the headset itself, for talking with the sisters. The
// Quest browser has no on-device recognizer, so Whisper runs in a worker on
// the headset; the sound never leaves it and only the words are sent on.
// These are the pure parts: cut the microphone into phrases, and tidy what
// Whisper returns. No Babylon, so they are unit tested directly.

export const PHRASE_RATE = 16_000
export const WHISPER_MODULE = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js'
export const WHISPER_MODELS = { small: 'Xenova/whisper-tiny.en', standard: 'Xenova/whisper-base.en' } as const

/** The headset gets the fast model; a desktop browser the more accurate one. */
export function whisperModelFor(userAgent: string, cores: number): string {
  if (/Oculus|Quest|Android|Mobile/i.test(userAgent)) return WHISPER_MODELS.small
  return Number.isFinite(cores) && cores > 0 && cores <= 4 ? WHISPER_MODELS.small : WHISPER_MODELS.standard
}

export function downsample(input: Float32Array, rate: number): Float32Array {
  if (!Number.isFinite(rate) || rate <= 0) return new Float32Array(0)
  if (rate === PHRASE_RATE) return input.slice()
  const ratio = rate / PHRASE_RATE
  const output = new Float32Array(Math.floor(input.length / ratio))
  for (let i = 0; i < output.length; i++) {
    const start = Math.floor(i * ratio), end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let at = start; at < end; at++) sum += input[at]!
    output[i] = end > start ? sum / (end - start) : 0
  }
  return output
}

export function level(frame: Float32Array): number {
  if (!frame.length) return 0
  let sum = 0
  for (let i = 0; i < frame.length; i++) sum += frame[i]! ** 2
  return Math.sqrt(sum / frame.length)
}

export type PhraseEvent = { kind: 'speech' } | { kind: 'phrase'; samples: Float32Array; speechMs: number }
export type PhraseOptions = { silenceMs?: number; maxMs?: number; minSpeechMs?: number; prerollMs?: number; floor?: number }

/** Finds speech by loudness against a slowly learned room noise level; a phrase ends after quiet or at the length limit. */
export class PhraseCutter {
  private readonly silence: number
  private readonly max: number
  private readonly minSpeech: number
  private readonly preroll: number
  private readonly floor: number
  private noise = 0.004
  private chunks: Float32Array[] = []
  private size = 0
  private before: Float32Array[] = []
  private beforeSize = 0
  private speaking = false
  private loud = 0
  private quiet = 0
  private speech = 0
  constructor(options: PhraseOptions = {}) {
    const samples = (ms: number) => Math.round(ms / 1000 * PHRASE_RATE)
    this.silence = samples(options.silenceMs ?? 900)
    this.max = samples(options.maxMs ?? 20_000)
    this.minSpeech = samples(options.minSpeechMs ?? 250)
    this.preroll = samples(options.prerollMs ?? 300)
    this.floor = options.floor ?? 0.012
  }
  get active() { return this.speaking }
  threshold() { return Math.max(this.floor, this.noise * 3) }
  feed(frame: Float32Array): PhraseEvent[] {
    const events: PhraseEvent[] = []
    if (!frame.length) return events
    const value = level(frame)
    const isLoud = value > this.threshold()
    if (!this.speaking) {
      if (!isLoud) this.noise = this.noise * 0.95 + value * 0.05
      this.loud = isLoud ? this.loud + frame.length : 0
      this.before.push(frame); this.beforeSize += frame.length
      while (this.before.length > 1 && this.beforeSize - this.before[0]!.length >= this.preroll) this.beforeSize -= this.before.shift()!.length
      if (this.loud >= Math.min(this.minSpeech, 1600)) {
        this.speaking = true
        this.chunks = this.before; this.size = this.beforeSize
        this.before = []; this.beforeSize = 0
        this.quiet = 0; this.speech = this.loud
        events.push({ kind: 'speech' })
      }
      return events
    }
    this.chunks.push(frame); this.size += frame.length
    if (isLoud) { this.quiet = 0; this.speech += frame.length } else this.quiet += frame.length
    if (this.quiet >= this.silence || this.size >= this.max) {
      const phrase = this.flush()
      if (phrase) events.push(phrase)
    }
    return events
  }
  /** Ends the phrase now (a press on Send), keeping what was said so far. */
  flush(): PhraseEvent | null {
    if (!this.speaking) { this.reset(); return null }
    const samples = new Float32Array(this.size)
    let offset = 0
    for (const chunk of this.chunks) { samples.set(chunk, offset); offset += chunk.length }
    const speechMs = Math.round(this.speech / PHRASE_RATE * 1000)
    const enough = this.speech >= this.minSpeech
    this.reset()
    return enough ? { kind: 'phrase', samples, speechMs } : null
  }
  reset() {
    this.chunks = []; this.size = 0; this.before = []; this.beforeSize = 0
    this.speaking = false; this.loud = 0; this.quiet = 0; this.speech = 0
  }
}

const TAGGED = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪+/g
const PHANTOMS = new Set(['you', 'thanks for watching', 'thank you for watching', 'please subscribe', 'subtitles by the amara.org community'])

/** Whisper tags silence and music and, on near silence, invents stock lines; those are dropped. */
export function cleanWords(text: unknown, speechMs = Infinity, most = 600): string {
  if (typeof text !== 'string') return ''
  const words = text.replace(TAGGED, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (/^[\s.,!?…-]*$/.test(words)) return ''
  if (PHANTOMS.has(words.toLowerCase().replace(/[.,!?…]+$/g, '').trim()) && speechMs < 1500) return ''
  return words.slice(0, most)
}
