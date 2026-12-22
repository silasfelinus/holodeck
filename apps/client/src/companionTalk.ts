// Talking with Serendipity (and Sabrina, for accounts Kind Robots allows)
// from inside the Holodeck: the card by the sisters in the hall. Press Talk
// and speak, or Type on the card's own keys; she answers in words on the
// card and, where the headset has a voice, out loud. Kind Robots runs the
// chat; this only holds the last few lines on screen. No Babylon here, so
// the rules and the card's layout are unit tested directly.
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_CHAT_MAX_MESSAGE, companionMessage, companionMode } from '../../../packages/scene-protocol/companion-chat.ts'
import type { CompanionAsk, CompanionChatStatus, CompanionTurn } from '../../../packages/scene-protocol/companion-chat.ts'
import type { EarsView } from './companionEars.ts'

export type TalkPhase = 'idle' | 'loading' | 'listening' | 'hearing' | 'writing' | 'thinking' | 'speaking'
export type TalkLine = { who: 'you' | CompanionSlug; text: string }
export type TalkAction = 'serendipity' | 'sabrina' | 'talk' | 'type' | 'quiet' | 'close-keys' | 'space' | 'back' | 'send' | `key:${string}`
export type TalkView = {
  signedIn: boolean; slug: CompanionSlug; sisters: CompanionSlug[]; phase: TalkPhase; status: string
  lines: TalkLine[]; typing: boolean; draft: string; progress: number; voice: boolean
}
type Rect = { x: number; y: number; w: number; h: number; action: TalkAction; label: string }

export const TALK_CARD = { width: 1024, height: 640 } as const
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl\'', 'zxcvbnm,.?']
const KEY = { w: 94, h: 82, gap: 6, left: 12, top: 186 }

export type TalkDeps = {
  chat: { available(): boolean; status(): Promise<CompanionChatStatus>; talk(ask: CompanionAsk, progress?: (turn: CompanionTurn) => void): Promise<CompanionTurn> }
  ears: { state: string; listen(): Promise<string | null>; finish(): void; cancel(): void }
  voice: { available(): boolean; speak(text: string, slug: CompanionSlug): Promise<void>; stop(): void }
  uuid?: () => string
}

export function talkButtons(view: Pick<TalkView, 'typing' | 'sisters'>): Rect[] {
  const tabs: Rect[] = view.sisters.map((slug, i) => ({ x: 24 + i * 336, y: 16, w: 320, h: 70, action: slug, label: COMPANION_NAMES[slug] }))
  if (!view.typing) return [...tabs,
    { x: 24, y: 520, w: 400, h: 100, action: 'talk', label: 'Talk' },
    { x: 440, y: 520, w: 270, h: 100, action: 'type', label: 'Type' },
    { x: 726, y: 520, w: 274, h: 100, action: 'quiet', label: 'Quiet' }]
  const keys: Rect[] = KEY_ROWS.flatMap((row, r) => [...row].map((char, c) => ({
    x: KEY.left + c * (KEY.w + KEY.gap), y: KEY.top + r * (KEY.h + KEY.gap), w: KEY.w, h: KEY.h,
    action: `key:${char}` as TalkAction, label: char.toUpperCase() })))
  const bottom = KEY.top + 3 * (KEY.h + KEY.gap)
  return [...tabs, ...keys,
    { x: 12, y: bottom, w: 190, h: 84, action: 'close-keys', label: 'Close' },
    { x: 208, y: bottom, w: 410, h: 84, action: 'space', label: 'Space' },
    { x: 624, y: bottom, w: 180, h: 84, action: 'back', label: 'Delete' },
    { x: 810, y: bottom, w: 202, h: 84, action: 'send', label: 'Send' }]
}

/** The button under a point on the card, in texture pixels. */
export function talkActionAt(view: Pick<TalkView, 'typing' | 'sisters'>, x: number, y: number): TalkAction | null {
  const hit = talkButtons(view).find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  return hit?.action ?? null
}

// Past this, the wait is almost always a picture being drawn on the same GPU.
const LONG_WAIT_MS = 20_000

function uuid() { return crypto.randomUUID() }

export class CompanionTalk {
  private readonly deps: TalkDeps
  private readonly publish: (view: TalkView) => void
  private view: TalkView
  private status: CompanionChatStatus = { standard: false, mature: false }
  private generation = 0
  constructor(deps: TalkDeps, publish: (view: TalkView) => void) {
    this.deps = deps; this.publish = publish
    this.view = { signedIn: false, slug: 'serendipity', sisters: ['serendipity'], phase: 'idle', status: 'Sign in with Kind Robots to talk',
      lines: [], typing: false, draft: '', progress: 0, voice: deps.voice.available() }
  }
  get snapshot(): TalkView { return { ...this.view, lines: [...this.view.lines], sisters: [...this.view.sisters] } }
  private set(next: Partial<TalkView>) { this.view = { ...this.view, ...next }; this.publish(this.snapshot) }
  private name(slug = this.view.slug) { return COMPANION_NAMES[slug].split(' ')[0]! }
  private idleStatus() {
    if (!this.view.signedIn) return 'Sign in with Kind Robots to talk'
    const ready = this.view.slug === 'sabrina' ? this.status.mature : this.status.standard
    if (!ready) return this.name() + ' has no local model ready yet'
    return 'Press Talk or Type to chat with ' + this.name()
  }

  /** The sisters this account may see, from Kind Robots' own list. Signed out means none to talk to. */
  async setSisters(signedIn: boolean, sisters: readonly CompanionSlug[]) {
    const generation = ++this.generation
    this.deps.ears.cancel(); this.deps.voice.stop()
    const list = sisters.length ? [...sisters] : ['serendipity' as const]
    const slug = list.includes(this.view.slug) ? this.view.slug : 'serendipity'
    this.set({ signedIn, sisters: list, slug, phase: 'idle', lines: signedIn ? this.view.lines : [], typing: false, draft: '' })
    this.status = { standard: false, mature: false }
    if (signedIn && this.deps.chat.available()) {
      try { const status = await this.deps.chat.status(); if (generation === this.generation) this.status = status }
      catch { /* shown as not ready */ }
    }
    if (generation === this.generation) this.set({ status: this.idleStatus() })
  }

  earsChanged(ears: EarsView) {
    if (this.view.phase === 'thinking' || this.view.phase === 'speaking') return
    const phase: TalkPhase = ears.state === 'idle' ? 'idle' : ears.state
    const status = phase === 'loading' ? (ears.progress > 0 && ears.progress < 100 ? 'Loading speech ' + ears.progress + '%' : 'Getting ready to listen…')
      : phase === 'listening' ? 'Listening… press Talk again to send'
      : phase === 'hearing' ? 'I hear you. Pause or press Talk to send'
      : phase === 'writing' ? 'Writing down what you said…'
      : ears.problem || this.idleStatus()
    this.set({ phase, status, progress: ears.progress })
  }

  async press(action: TalkAction) {
    if (action === 'serendipity' || action === 'sabrina') {
      if (!this.view.sisters.includes(action) || action === this.view.slug) return
      this.deps.ears.cancel(); this.deps.voice.stop()
      this.view = { ...this.view, slug: action, phase: 'idle' }
      this.set({ status: this.idleStatus() })
      return
    }
    if (action === 'quiet') { this.deps.voice.stop(); if (this.view.phase === 'speaking') this.set({ phase: 'idle', status: this.idleStatus() }); return }
    if (action === 'type') { this.deps.ears.cancel(); this.set({ typing: true }); return }
    if (action === 'close-keys') { this.set({ typing: false }); return }
    if (action === 'space') { this.edit(this.view.draft + ' '); return }
    if (action === 'back') { this.edit(this.view.draft.slice(0, -1)); return }
    if (action.startsWith('key:')) { this.edit(this.view.draft + action.slice(4)); return }
    if (action === 'send') {
      const draft = this.view.draft
      if (!draft.trim()) return
      this.set({ typing: false, draft: '' })
      await this.ask(draft)
      return
    }
    if (action === 'talk') {
      if (this.view.phase === 'listening' || this.view.phase === 'hearing') { this.deps.ears.finish(); return }
      if (this.view.phase === 'speaking') this.deps.voice.stop()
      else if (this.view.phase !== 'idle') return
      if (!this.ready()) return
      const words = await this.deps.ears.listen()
      if (words) await this.ask(words)
    }
  }

  private edit(draft: string) {
    if (draft.length > COMPANION_CHAT_MAX_MESSAGE) return
    this.set({ draft })
  }

  private ready() {
    if (this.view.signedIn && this.deps.chat.available() && (this.view.slug === 'sabrina' ? this.status.mature : this.status.standard)) return true
    this.set({ status: this.idleStatus() })
    return false
  }

  private remember(line: TalkLine) { return [...this.view.lines, line].slice(-6) }

  async ask(text: string) {
    let message: string
    try { message = companionMessage(text) } catch { return }
    if (!this.ready() || this.view.phase === 'thinking') return
    const generation = this.generation
    const slug = this.view.slug
    this.set({ phase: 'thinking', status: this.name(slug) + ' is thinking…', lines: this.remember({ who: 'you', text: message }) })
    let turn: CompanionTurn
    const asked = Date.now()
    try {
      turn = await this.deps.chat.talk({ mode: companionMode(slug), message, requestId: (this.deps.uuid ?? uuid)() }, progress => {
        if (generation === this.generation && progress.state === 'waiting')
          this.set({ status: Date.now() - asked < LONG_WAIT_MS ? 'Waiting for the home computer to answer…'
            : 'Still waiting. The home computer answers between pictures' })
      })
    } catch (error) {
      if (generation !== this.generation) return
      const code = (error as { code?: string }).code
      this.set({ phase: 'idle', status: code === 'busy' ? 'Still answering your last message. One moment.'
        : code === 'forbidden' ? 'Kind Robots did not allow that chat for this account.'
        : code === 'timeout' ? 'No answer came in time. Try again.' : 'Chat is not reachable right now.' })
      return
    }
    if (generation !== this.generation) return
    if (turn.state !== 'done') { this.set({ phase: 'idle', status: this.name(slug) + ' could not answer that one. Try again.' }); return }
    this.set({ lines: this.remember({ who: slug, text: turn.reply }), phase: this.deps.voice.available() ? 'speaking' : 'idle',
      status: this.deps.voice.available() ? this.name(slug) + ' is speaking. Press Quiet to stop' : this.idleStatus() })
    if (!this.deps.voice.available()) return
    await this.deps.voice.speak(turn.reply, slug)
    if (generation === this.generation && this.view.phase === 'speaking') this.set({ phase: 'idle', status: this.idleStatus() })
  }
}
