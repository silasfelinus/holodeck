// The sisters' spoken replies on the headset, with the browser's own voices.
// Where the browser has none, replies stay as words on the talk card; the
// card says so. Nothing is sent anywhere to be spoken.
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'

const PREFERRED = [/aria|jenny|zira|samantha|ava|allison|female|woman/i, /^en[-_]us/i, /^en/i]

export function pickVoice(voices: readonly Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>[]) {
  const english = voices.filter(voice => /^en/i.test(voice.lang))
  for (const test of PREFERRED) {
    const found = english.find(voice => test.test(voice.name) || test.test(voice.lang))
    if (found) return found
  }
  return english[0] ?? null
}

/** Breaks a reply into sentences of a size the browser voice reads without stalling. */
export function spokenParts(text: string): string[] {
  const parts = text.replace(/[*_#`~]/g, '').match(/[^.!?\n]+[.!?]*/g) ?? []
  return parts.map(part => part.trim()).filter(Boolean).flatMap(part => {
    const out: string[] = []
    let rest = part
    while (rest.length > 220) {
      const cut = rest.lastIndexOf(' ', 220)
      out.push(rest.slice(0, cut > 40 ? cut : 220))
      rest = rest.slice(cut > 40 ? cut + 1 : 220)
    }
    if (rest) out.push(rest)
    return out
  })
}

export class CompanionVoice {
  private generation = 0
  private readonly onSpeaking: (slug: CompanionSlug | null) => void
  /** Each line as it starts (char 0), then the word reached, where the browser tells. */
  private readonly onLine: (slug: CompanionSlug, text: string, char: number) => void
  constructor(onSpeaking: (slug: CompanionSlug | null) => void = () => {}, onLine: (slug: CompanionSlug, text: string, char: number) => void = () => {}) {
    this.onSpeaking = onSpeaking
    this.onLine = onLine
  }
  private synth() { return typeof speechSynthesis === 'undefined' ? null : speechSynthesis }
  available() { return !!this.synth() && !!pickVoice(this.synth()!.getVoices()) }
  async speak(text: string, slug: CompanionSlug) {
    const synth = this.synth()
    const voice = synth ? pickVoice(synth.getVoices()) : null
    if (!synth || !voice) return
    const turn = ++this.generation
    synth.cancel()
    this.onSpeaking(slug)
    try {
      for (const part of spokenParts(text)) {
        if (turn !== this.generation) return
        await new Promise<void>(resolve => {
          const line = new SpeechSynthesisUtterance(part)
          line.voice = voice as SpeechSynthesisVoice
          line.lang = voice.lang
          line.rate = 1
          line.pitch = slug === 'sabrina' ? 0.92 : 1.08
          const done = () => resolve()
          line.onstart = () => { if (turn === this.generation) this.onLine(slug, part, 0) }
          line.onboundary = event => { if (turn === this.generation && event.charIndex > 0) this.onLine(slug, part, event.charIndex) }
          line.onend = done; line.onerror = done
          setTimeout(done, 20_000)
          synth.speak(line)
        })
      }
    } finally { if (turn === this.generation) this.onSpeaking(null) }
  }
  stop() {
    this.generation++
    this.synth()?.cancel()
    this.onSpeaking(null)
  }
}
