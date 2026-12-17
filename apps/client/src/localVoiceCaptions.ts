// Require explicit on-device processing and an existing received track.
// No microphone acquisition, implicit model install, cloud or automatic retry.
export type CaptionResult = { isFinal: boolean; 0?: { transcript?: string } }
export type CaptionRecognition = {
  processLocally: boolean
  lang: string
  continuous: boolean
  interimResults: boolean
  start(track: MediaStreamTrack): void
  abort(): void
  onresult: ((event: { resultIndex: number; results: ArrayLike<CaptionResult> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}
export type CaptionConstructor = {
  new(): CaptionRecognition
  available(options: { langs: string[]; processLocally: true }): Promise<string>
}
export type CaptionScope = { track: MediaStreamTrack; current(): boolean }
export type CaptionView = { status: string; text: string }
export function browserCaptionEngine(): CaptionConstructor | undefined {
  // Restrict the initial implementation to desktop Chromium with the known
  // track overload and local-recognition support. No mobile/Quest assumption.
  const ua = navigator.userAgent
  const version = /Chrome\/(\d+)/.exec(ua)
  if (!version || Number(version[1]) < 142 || /Android|Mobile|Oculus|Quest|Edg\/|OPR\//i.test(ua)) return
  const api = globalThis as unknown as { SpeechRecognition?: CaptionConstructor; webkitSpeechRecognition?: CaptionConstructor }
  const engine = api.SpeechRecognition ?? api.webkitSpeechRecognition
  if (engine && typeof engine.available === 'function' && 'processLocally' in engine.prototype)
    return engine
}
export class LocalVoiceCaptions {
  private generation = 0
  private recognition?: CaptionRecognition
  private scope?: CaptionScope
  private readonly publish: (view: CaptionView) => void
  constructor(publish: (view: CaptionView) => void) { this.publish = publish }
  stop(status = 'Captions off') {
    this.generation++
    this.scope = undefined
    const recognition = this.recognition
    this.recognition = undefined
    if (recognition) {
      recognition.onresult = recognition.onerror = recognition.onend = null
      try { recognition.abort() } catch { /* already ended */ }
    }
    this.publish({ status, text: '' })
  }
  reconcile() {
    if (this.scope && (!this.scope.current() || this.scope.track.readyState !== 'live' ||
        this.scope.track.muted || !this.scope.track.enabled)) this.stop()
  }
  async start(engine: CaptionConstructor | undefined, scope: CaptionScope, label: string): Promise<boolean> {
    this.stop()
    if (!engine || !scope.current() || scope.track.kind !== 'audio' ||
        scope.track.readyState !== 'live' || scope.track.muted || !scope.track.enabled) {
      this.publish({ status: 'Local captions unavailable for this peer or browser', text: '' })
      return false
    }
    const generation = this.generation
    this.scope = scope
    const current = () => generation === this.generation && scope.current() &&
      scope.track.readyState === 'live' && !scope.track.muted && scope.track.enabled
    this.publish({ status: 'Checking installed local English recognition…', text: '' })
    try {
      const availability = await engine.available({ langs: ['en-US'], processLocally: true })
      if (!current()) { if (generation === this.generation) this.stop(); return false }
      if (availability !== 'available') {
        this.stop('Installed on-device English recognition required; no download or cloud fallback')
        return false
      }
      const recognition = new engine()
      if (!('processLocally' in recognition)) throw Error('Local recognition unavailable')
      recognition.processLocally = true
      if (recognition.processLocally !== true) throw Error('Local recognition unavailable')
      recognition.lang = 'en-US'; recognition.continuous = false; recognition.interimResults = false
      this.recognition = recognition
      recognition.onresult = event => {
        if (!current() || this.recognition !== recognition) { if (generation === this.generation) this.stop(); return }
        const row = event.results[event.resultIndex]
        if (!row?.isFinal || typeof row[0]?.transcript !== 'string') return
        const text = row[0].transcript.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ').trim().slice(0, 240)
        if (text) this.publish({ status: 'Local caption · ' + label, text })
      }
      recognition.onerror = () => { if (generation === this.generation) this.stop('Local captions ended or unavailable; select a peer to try again') }
      recognition.onend = () => {
        if (generation !== this.generation || this.recognition !== recognition) return
        // Retain only the most recent caption until explicit stop or scope loss.
        recognition.onresult = recognition.onerror = recognition.onend = null
        this.recognition = undefined
        if (!current()) this.stop()
      }
      if (!current()) { this.stop(); return false }
      recognition.start(scope.track)
      this.publish({ status: 'Listening locally · ' + label, text: '' })
      return true
    } catch {
      if (generation === this.generation) this.stop('Local captions unavailable; no cloud fallback')
      return false
    }
  }
}
