// A spoken note or text for the tablet's Messages tab: it records from the press, writes
// down what is said while the talking goes on, and gives back words. The recording is
// held in memory on this device only until its words are there, and is then let go: it is
// never saved, and never sent. No Babylon and no page here, so it is unit tested directly.
import { PHRASE_RATE, PhraseCutter, cleanWords, downsample } from './speechPhrases.ts'
import { audioContext } from './whisperWords.ts'
import type { SpeechWords } from './whisperWords.ts'

/** `ready`: the microphone is closed and everything said is written down. `stuck`: some of it is not, and can be tried again. */
export type RecorderState = 'idle' | 'opening' | 'recording' | 'writing' | 'ready' | 'stuck'
export type RecorderView = { state: RecorderState; seconds: number; words: string; loud: number; loading: number; problem: string }
/** Opens the microphone and hands over what it hears at 16 kHz; what it answers with closes it. */
export type OpenMic = (heard: (samples: Float32Array) => void) => Promise<() => void>

export const RECORD_SECONDS = 300
/** How long a microphone may give nothing at all, not even quiet, before that is said. */
const SILENT_MS = 4000
/** Whisper hears half a minute at a time whatever it is given, so phrases go to it together. */
const ENOUGH = 14 * PHRASE_RATE, MOST = 28 * PHRASE_RATE, PAUSE = 2.5 * PHRASE_RATE, GAP = Math.round(0.2 * PHRASE_RATE)

export const openMicrophone: OpenMic = async heard => {
  const Context = audioContext()
  if (!Context || !navigator.mediaDevices?.getUserMedia) throw Error('No microphone here')
  // Made in the press itself, which is what a browser asks for before it lets sound run.
  const context = new Context()
  let stream: MediaStream | undefined
  const close = () => { for (const track of stream?.getTracks() ?? []) track.stop(); if (context.state !== 'closed') void context.close().catch(() => {}) }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    // Not waited for: a browser that holds it back answers only much later, or never.
    void context.resume().catch(() => {})
    const processor = context.createScriptProcessor(4096, 1, 1), rate = context.sampleRate || 48_000
    processor.onaudioprocess = event => { event.outputBuffer.getChannelData(0).fill(0); heard(downsample(event.inputBuffer.getChannelData(0), rate)) }
    context.createMediaStreamSource(stream).connect(processor); processor.connect(context.destination)
    return () => { processor.onaudioprocess = null; processor.disconnect(); close() }
  } catch (error) { close(); throw error }
}

type Piece = { samples: Float32Array; speechMs: number }
export class VoiceRecorder {
  private readonly speech: SpeechWords
  private readonly publish: () => void
  private readonly open: OpenMic
  private now: RecorderView = { state: 'idle', seconds: 0, words: '', loud: 0, loading: 0, problem: '' }
  private session = 0
  private closeMic?: () => void
  private cutter = new PhraseCutter({ silenceMs: 700, maxMs: 20_000 })
  private batch: Piece[] = []
  private pieces: Piece[] = []
  private heard = 0
  private quiet = 0
  private most = Infinity
  private working = false
  constructor(speech: SpeechWords, publish: () => void, open: OpenMic = openMicrophone) { this.speech = speech; this.publish = publish; this.open = open }
  get view(): Readonly<RecorderView> { return this.now }
  /** Whether the microphone is open now. */
  get live() { return this.now.state === 'opening' || this.now.state === 'recording' }
  private set(next: Partial<RecorderView>) { this.now = { ...this.now, ...next }; this.publish() }

  /** Begins, or goes on after a stop with the words so far. It stops by itself at `most` characters or five minutes. */
  async record(most: number) {
    if (this.live || this.now.state === 'writing') return
    const session = ++this.session
    this.most = most
    if (this.now.state === 'idle') { this.heard = 0; this.now = { ...this.now, seconds: 0, words: '' } }
    this.quiet = 0
    this.set({ state: 'opening', problem: '', loud: 0 })
    // The words come later; the recording does not wait for what writes them down.
    void this.write()
    try {
      const close = await this.open(samples => { if (session === this.session) this.hear(samples) })
      if (session !== this.session) { close(); return }
      this.closeMic = close
      this.set({ state: 'recording' })
      const before = this.heard
      setTimeout(() => { if (session === this.session && this.heard === before) this.set({ problem: 'No sound comes from the microphone. Stop, and try again.' }) }, SILENT_MS)
    } catch { if (session === this.session) { this.session++; this.set({ state: this.rest(), problem: 'The microphone is blocked for this page.' }) } }
  }
  private rest(): RecorderState { return this.pieces.length ? 'stuck' : this.now.words ? 'ready' : 'idle' }

  private hear(samples: Float32Array) {
    this.heard += samples.length
    let sum = 0
    for (const at of samples) sum += at * at
    this.now.loud = Math.min(1, Math.sqrt(sum / Math.max(1, samples.length)) * 8)
    for (const event of this.cutter.feed(samples)) if (event.kind === 'phrase') this.keep(event)
    this.quiet = this.cutter.active ? 0 : this.quiet + samples.length
    // In a longer pause what is waiting is written down early, so that the words keep up.
    if (this.quiet >= PAUSE && !this.pieces.length) this.together()
    const seconds = Math.floor(this.heard / PHRASE_RATE)
    if (seconds !== this.now.seconds) this.set({ seconds })
    if (seconds >= RECORD_SECONDS) this.stop('That is five minutes, the most for one note.')
  }
  private keep(piece: Piece) {
    const size = this.batch.reduce((sum, { samples }) => sum + samples.length + GAP, 0)
    if (size && size + piece.samples.length > MOST) this.together()
    this.batch.push(piece)
    if (size + piece.samples.length >= ENOUGH) this.together()
  }
  private together() {
    if (!this.batch.length) return
    const batch = this.batch.splice(0), samples = new Float32Array(batch.reduce((sum, piece) => sum + piece.samples.length + GAP, -GAP))
    let at = 0
    for (const piece of batch) { samples.set(piece.samples, at); at += piece.samples.length + GAP }
    this.pieces.push({ samples, speechMs: batch.reduce((sum, piece) => sum + piece.speechMs, 0) })
    void this.write()
  }
  private async write() {
    if (this.working) return
    this.working = true
    let failed = false
    try {
      const able = await this.speech.prepare(loading => this.set({ loading }))
      if (this.now.loading) this.set({ loading: 0 })
      if (!able) failed = true
      while (!failed && this.pieces.length) {
        const piece = this.pieces[0]!
        // A copy goes to the worker, so that a piece that fails can be tried again.
        const text = await this.speech.words(piece.samples.slice()) ?? await this.speech.words(piece.samples.slice())
        if (this.pieces[0] !== piece) continue
        if (text === null) { failed = true; break }
        this.pieces.shift()
        const words = [this.now.words, cleanWords(text, piece.speechMs, 2000)].filter(Boolean).join(' ')
        this.set({ words: words.slice(0, this.most) })
        if (words.length >= this.most && this.live) this.stop('That is as long as one message can be.')
      }
    } finally { this.working = false }
    if (this.now.state === 'writing') this.settle(failed)
    else if (failed && this.live) this.set({ problem: 'The words are not coming yet. The recording goes on.' })
  }
  private settle(failed: boolean) {
    if (failed && this.pieces.length) this.set({ state: 'stuck', problem: 'That could not be written down here. It is kept until you try again or throw it away.' })
    else this.set({ state: this.now.words ? 'ready' : 'idle', problem: this.now.problem || (this.now.words ? '' : 'I did not catch any words.') })
  }

  /** Closes the microphone at once, and writes down the rest. */
  stop(why = '') {
    if (!this.live) return
    this.session++
    this.closeMic?.(); this.closeMic = undefined
    const rest = this.cutter.flush()
    if (rest?.kind === 'phrase') this.keep(rest)
    this.set({ state: 'writing', problem: why, loud: 0 })
    this.together()
    void this.write()
  }
  /** Another go at what could not be written down. */
  again() { if (this.now.state === 'stuck') { this.set({ state: 'writing', problem: '' }); void this.write() } }
  /** Lets go of the recording and its words. */
  discard() {
    this.session++
    this.closeMic?.(); this.closeMic = undefined
    this.cutter.reset(); this.batch = []; this.pieces = []; this.heard = 0
    this.set({ state: 'idle', seconds: 0, words: '', loud: 0, problem: '' })
  }
  /** When it stopped, its words are there and nothing is left to write: resolves true. */
  async settled(): Promise<boolean> {
    while (this.now.state === 'writing') await new Promise(resolve => setTimeout(resolve, 60))
    return this.now.state === 'ready'
  }
}
