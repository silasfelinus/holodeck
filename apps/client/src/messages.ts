// The tablet's Messages tab (the owner on 2026-12-23: "This deserves a tablet tab. I should
// be able to message individual bots, select from whom I've chatted with, and see past
// messages. Also choose the text message responder"), and its record button, whose notes
// Serendipity or Sabrina reads and answers. What is on it and what a press does; no Babylon
// and no drawing (messagesTablet.ts), so it is unit tested directly.
import { NOTE_MAX, TEXT_MAX } from '../../../packages/scene-protocol/messages.ts'
import type { MessageLine, MessagePartner, MessagesCommand, MessagesReplies, MessageThread, OpenThread, PeoplePage, PeopleSource, Responder, SentPicture } from '../../../packages/scene-protocol/messages.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { RecorderView } from './voiceRecorder.ts'

export type MessagesView = 'list' | 'record' | 'thread' | 'type' | 'people' | 'responders' | 'picture'
export type MessagesPress =
  | 'record' | 'people' | 'chats' | 'notes' | 'back' | 'older' | 'newer' | 'speak' | 'type' | 'aloud' | 'retry' | 'responders'
  | 'stop-send' | 'stop' | 'go-on' | 'again' | 'send-note' | 'discard' | 'type-note' | 'refresh'
  | 'picture' | 'take-view' | 'take-screen' | 'stop-picture' | 'use-picture' | 'ask-picture' | 'again-picture' | 'drop-picture'
  | 'shift' | 'layer' | 'space' | 'delete' | 'send' | 'find'
  | { sister: CompanionSlug } | { open: number } | { key: string } | { source: PeopleSource } | { person: MessagePartner } | { answer: string | null }

export type Drawable = CanvasImageSource & { width: number; height: number }
/** A screenshot that was taken and not sent yet. */
export type Shot = SentPicture & { image: Drawable }
export type MessagesCamera = {
  /** What the wearer or the page looks at in Holodeck, without the tablet. */
  view(): Promise<Shot>
  /** The computer's own screen, through the browser's question; null where there is none, as in a headset. */
  screen(): (() => Promise<Shot | null>) | null
  decode(jpeg: string): Promise<Drawable>
}
export type MessagesDeps = {
  client: { available(): boolean; ask<C extends MessagesCommand>(command: C): Promise<MessagesReplies[C['action']]> }
  recorder: { readonly view: Readonly<RecorderView>; readonly live: boolean; record(most: number): Promise<void>; stop(why?: string): void; again(): void; discard(): void; settled(): Promise<boolean> }
  voice: { available(): boolean; speak(text: string, companion: CompanionSlug | null): Promise<void>; stop(): void }
  /** The sisters this account may see. Kind Robots decides, and decides again at the send. */
  sisters(): readonly CompanionSlug[]
  /** Something else that listens stops before a recording starts. */
  hush?(): void
  camera?: MessagesCamera
  wait?(ms: number): Promise<void>
  uuid?(): string
  clock?(): number
}
/** Threads on a page of the list, people on one of theirs, and models on one of theirs. */
export const THREADS_SHOWN = 8, PEOPLE_SHOWN = 8, RESPONDERS_SHOWN = 6
const LIST_MS = 15_000, WAITING_MS = 2500, RESTING_MS = 12_000, ASK_AGAIN_MS = 20_000
/** Seconds to look where the picture should be taken, and how many pictures of a conversation are held. */
const COUNT_FROM = 3, PICTURES_HELD = 12
export const LOOK = 'What do you see in this picture?'

/** Where what is being recorded or typed goes. */
export type Target = { note: true } | { thread: number }
export class Messages {
  private readonly deps: MessagesDeps
  /** Counts up whenever there is something new to draw. */
  revision = 0
  /** Administrators only, as the room service says itself; without it there is no tab. */
  admin = false
  view: MessagesView = 'list'
  notesOnly = false
  page = 0
  threads: MessageThread[] | null = null
  open: OpenThread | null = null
  /** The person or thread shown while the messages are still on their way. */
  opening: { title: string; partner: MessagePartner } | null = null
  /** Lines of the thread scrolled up from its end; the drawing knows how far that can go. */
  scroll = 0
  sister: CompanionSlug = 'serendipity'
  target: Target = { note: true }
  draft = ''
  shift = true
  layer: 'letters' | 'signs' = 'letters'
  /** What the keys write: a message, or a name to look for. */
  typing: 'message' | 'search' = 'message'
  people: (PeoplePage & { source: PeopleSource; query: string }) | null = null
  responders: Responder[] | null = null
  status = ''
  busy = false
  speaking = false
  /** A text that is on its way, shown at once. */
  sent: { thread: number; text: string; image: Drawable | null } | null = null
  /** A screenshot that goes along with what is said or typed next. */
  shot: Shot | null = null
  /** Seconds until one is taken; 0 while it is being taken, null when none is. */
  count: number | null = null
  private takes = 0
  private besides: 'thread' | 'record' = 'thread'
  private pictures = new Map<number, Drawable | 'coming' | 'gone'>()
  private generation = 0
  private wanted = 0
  private asked = 0
  private polled = 0
  private polling = false
  private checking = false
  private waiting = false
  private pending: { text: string; key: string; id: string; shot: Shot | null } | null = null

  constructor(deps: MessagesDeps) { this.deps = deps }
  private now() { return (this.deps.clock ?? Date.now)() }
  changed() { this.revision++ }
  get recorder() { return this.deps.recorder.view }
  get recording() { return this.deps.recorder.live }
  get sisters(): readonly CompanionSlug[] { return this.deps.sisters() }
  get canSpeak() { return this.deps.voice.available() }

  /** Asks the room service whether this is an administrator. Again after a while if it did not answer. */
  async check(): Promise<void> {
    if (this.admin || this.checking || !this.deps.client.available()) return
    this.checking = true; this.asked = this.now()
    const generation = this.generation
    try { await this.deps.client.ask({ action: 'status' }); if (generation === this.generation) { this.admin = true; this.changed() } }
    catch (error) { if ((error as { code?: string }).code === 'forbidden') this.asked = Infinity }
    finally { this.checking = false }
  }
  /** Somebody left the room or another account signed in: nothing of this one's stays. */
  reset() {
    this.generation++
    this.deps.recorder.discard(); this.deps.voice.stop(); this.noPicture(); this.pictures.clear()
    Object.assign(this, { admin: false, view: 'list', notesOnly: false, page: 0, threads: null, open: null, opening: null, scroll: 0, sister: 'serendipity', target: { note: true }, draft: '',
      people: null, responders: null, status: '', busy: false, speaking: false, sent: null, pending: null, wanted: 0, waiting: false, asked: 0, polled: 0 })
    this.changed()
  }
  /** Called often. `shown`: the tab is open where somebody can see it. `about`: the tablet is, on whatever page. */
  tick(shown: boolean, about = shown) {
    const now = this.now()
    if (!this.admin) { if (now - this.asked > ASK_AGAIN_MS) void this.check(); return }
    if (this.polling || this.busy) return
    // An answer that is on its way is told on the tab, whatever else is on the tablet.
    if (!shown) { if (about && this.waiting && now - this.polled > ASK_AGAIN_MS) void this.load(); return }
    if (this.view === 'list' && now - this.polled > LIST_MS) void this.load()
    else if (this.view === 'thread' && this.open && now - this.polled > (this.open.activity === 'idle' ? RESTING_MS : WAITING_MS)) void this.read(this.open.id)
  }
  private say(error: unknown, otherwise: string) {
    const code = (error as { code?: string }).code
    this.status = code === 'forbidden' ? 'Kind Robots did not allow that for this account.' : code === 'busy' ? 'Kind Robots is busy or chat is resting. Try again in a moment.' : otherwise
    this.changed()
  }
  private async load() {
    const generation = this.generation
    this.polling = true; this.polled = this.now()
    try {
      const threads = await this.deps.client.ask({ action: 'list' })
      if (generation !== this.generation) return
      this.threads = threads; this.waiting = threads.some(row => row.activity !== 'idle')
      if (this.view === 'list') this.status = ''
      this.page = Math.min(this.page, this.pages - 1); this.changed()
    } catch (error) { if (generation === this.generation && this.view === 'list') this.say(error, 'The messages could not be reached. Trying again.') } finally { this.polling = false }
  }
  private async read(id: number) {
    const generation = this.generation
    this.polling = true; this.polled = this.now()
    try {
      const thread = await this.deps.client.ask({ action: 'open', threadId: id })
      if (generation !== this.generation || this.wanted !== id) return
      const known = this.open?.id === id ? this.open : null
      if (this.sent?.thread === id && thread.lines.some(line => line.from === 'me' && line.text === this.sent!.text && !known?.lines.some(old => old.id === line.id))) this.sent = null
      void this.fetchPictures(thread)
      if (known && JSON.stringify(known) === JSON.stringify(thread)) return
      const news = known ? thread.lines.filter(line => line.from === 'them' && !known.lines.some(old => old.id === line.id)) : []
      this.open = thread; this.opening = null; this.status = ''
      if (news.length) this.scroll = 0
      const row = this.threads?.find(row => row.id === id)
      if (row) row.unread = 0
      this.changed()
    } catch (error) { if (generation === this.generation) this.say(error, 'This conversation could not be reached. Trying again.') } finally { this.polling = false }
  }

  /** The newest pictures of what is open, one after another. */
  private async fetchPictures(thread: OpenThread) {
    const camera = this.deps.camera, pictures = this.pictures
    if (!camera || [...pictures.values()].includes('coming')) return
    for (const { id } of thread.lines.filter(line => line.picture).slice(-PICTURES_HELD).reverse()) {
      if (pictures !== this.pictures || this.wanted !== thread.id) return
      if (pictures.has(id)) continue
      pictures.set(id, 'coming')
      let got: Drawable | 'gone' = 'gone'
      try { got = await camera.decode((await this.deps.client.ask({ action: 'picture', threadId: thread.id, messageId: id })).jpeg) } catch { /* the line says so */ }
      if (pictures !== this.pictures) return
      pictures.set(id, got)
      while (pictures.size > PICTURES_HELD * 2) pictures.delete(pictures.keys().next().value!)
      this.changed()
    }
  }
  pictureOf(line: MessageLine) { return line.picture ? this.pictures.get(line.id) ?? 'coming' : null }
  /** Mature content went on or off: what may be seen is asked anew, and a picture taken with it on is not kept. */
  recheckPictures(mature: boolean) {
    this.pictures = new Map()
    if (!mature && this.shot?.isMature) this.shot = null
    if (this.open) void this.fetchPictures(this.open)
    this.changed()
  }

  // ----- a screenshot sent along -----
  /** What would answer about a picture: the model picked here when it can, otherwise the first that does. */
  get seer(): Responder | undefined {
    const able = (this.responders ?? []).filter(row => row.ready && row.pictures)
    return able.find(row => row.model === this.open?.responder) ?? able[0]
  }
  get canCapture() { return !!this.deps.camera && !!this.seer }
  get hasScreen() { return !!this.deps.camera?.screen() }
  /** Whether the picture goes with a recording that is under way, or with whatever comes next here. */
  get beside() { return this.besides }
  private noPicture() { this.takes++; this.count = null; this.shot = null }
  private async take(from: 'view' | 'screen') {
    const camera = this.deps.camera, screen = from === 'screen' ? camera?.screen() : null
    if (!camera || !this.canCapture || this.count !== null || (from === 'screen' && !screen)) return
    const take = ++this.takes, wait = this.deps.wait ?? ((ms: number) => new Promise<void>(done => setTimeout(done, ms)))
    this.status = ''; this.shot = null
    try {
      let shot: Shot | null
      if (screen) {
        // Asked for within the press itself, or the browser refuses.
        const coming = screen()
        this.count = 0; this.changed(); shot = await coming
      } else {
        for (this.count = COUNT_FROM; this.count > 0; this.count--) { this.changed(); await wait(1000); if (take !== this.takes) return }
        this.changed(); shot = await camera.view()
      }
      if (take !== this.takes) return
      this.shot = shot; this.status = shot ? '' : 'No screen was picked, so nothing was taken.'
    } catch { if (take === this.takes) this.status = 'That picture did not work. Try again.' }
    finally { if (take === this.takes) { this.count = null; this.changed() } }
  }
  private stopTaking() { if (this.count !== null) { this.takes++; this.count = null } }

  // ----- what the list and the people show -----
  get listed(): MessageThread[] { return (this.threads ?? []).filter(row => !this.notesOnly || row.note) }
  get pages() { return Math.max(1, Math.ceil(this.listed.length / THREADS_SHOWN)) }
  get onPage() { return this.listed.slice(this.page * THREADS_SHOWN, (this.page + 1) * THREADS_SHOWN) }
  get unread() { return (this.threads ?? []).reduce((sum, row) => sum + row.unread, 0) }
  get peopleOnPage() { return (this.people?.people ?? []).slice(this.page * PEOPLE_SHOWN, (this.page + 1) * PEOPLE_SHOWN) }
  /** The usual model first, then each that can be picked. */
  get answers(): (Responder | null)[] { return this.responders ? [null, ...this.responders] : [] }
  get answersOnPage() { return this.answers.slice(this.page * RESPONDERS_SHOWN, (this.page + 1) * RESPONDERS_SHOWN) }
  /** What answers in the open thread, in words. */
  get answering() {
    const picked = this.open?.responder
    return !picked ? 'the usual model' : this.responders?.find(row => row.model === picked)?.label ?? picked
  }
  /** Whether what is open has more above or below. */
  get scrolls() { return this.view === 'thread' || (this.view === 'list' && this.pages > 1) || this.view === 'people' || (this.view === 'responders' && this.answers.length > RESPONDERS_SHOWN) }
  get most() { return 'note' in this.target ? NOTE_MAX : TEXT_MAX }
  get lastReply(): MessageLine | undefined { return this.open?.lines.filter(line => line.from === 'them').at(-1) }
  get failed() { const last = this.open?.lines.filter(line => line.from !== 'aside').at(-1); return !!last?.failed && last.from === 'me' }

  private show(view: MessagesView, status = '') { this.view = view; this.status = status; this.changed() }
  private quiet() { if (this.speaking) { this.deps.voice.stop(); this.speaking = false } }
  private openThread(id: number, title: string, partner: MessagePartner) {
    this.quiet()
    if (this.open?.id !== id) this.open = null
    if (!('thread' in this.target) || this.target.thread !== id) { this.target = { thread: id }; this.draft = ''; this.noPicture() }
    this.wanted = id; this.opening = { title, partner }; this.scroll = 0; this.sent = null
    this.show('thread')
    void this.read(id)
    if (!this.responders) void this.deps.client.ask({ action: 'responders' }).then(rows => { this.responders = rows; this.changed() }).catch(() => { /* the button says the model's own name */ })
  }
  private toList() { this.quiet(); this.noPicture(); this.wanted = 0; this.open = null; this.opening = null; this.page = 0; this.polled = 0; this.show('list') }
  private startRecording(target: Target) {
    this.quiet(); this.deps.hush?.()
    this.target = target
    if ('note' in target) { this.sister = 'serendipity'; this.noPicture() }
    this.show('record')
    void this.deps.recorder.record(this.most)
  }
  private leaveRecording() { this.deps.recorder.discard(); this.noPicture(); if ('note' in this.target) this.toList(); else this.show('thread') }
  /** The tablet was put away: the microphone never stays open on a tablet nobody sees. The words are kept. */
  putAway() { this.stopTaking(); if (this.recording) this.deps.recorder.stop('The tablet was put away, so the microphone closed. Your words are kept.') }

  async press(press: MessagesPress): Promise<void> {
    if (this.busy) return
    if (typeof press === 'object') return this.pressRow(press)
    if (this.view === 'type') return this.pressKeys(press)
    switch (press) {
      case 'refresh': return this.load()
      case 'record': return this.startRecording({ note: true })
      case 'speak': if (this.open) this.startRecording({ thread: this.open.id }); return
      case 'chats': case 'notes': this.notesOnly = press === 'notes'; this.page = 0; this.changed(); return
      case 'people': this.page = 0; this.show('people'); return this.find(this.people?.source ?? 'bot', '', 1)
      case 'find': this.typing = 'search'; this.draft = this.people?.query ?? ''; this.shift = true; this.layer = 'letters'; return this.show('type')
      case 'type': if (!this.open) return
        this.target = { thread: this.open.id }; return this.keys()
      case 'type-note':
        this.deps.recorder.discard()
        if (!('note' in this.target)) return this.keys()
        this.draft = ''; return this.keys()
      case 'aloud': return this.readAloud()
      case 'retry': return this.retry()
      case 'responders':
        if (!this.open) return
        this.page = 0; this.show('responders', this.responders ? '' : 'Looking up what can answer…')
        try { this.responders = await this.deps.client.ask({ action: 'responders' }); this.status = ''; this.changed() } catch (error) { this.say(error, 'The list of models could not be reached.') }
        return
      case 'picture':
        if (this.view !== 'record' && !this.open) return
        this.besides = this.view === 'record' ? 'record' : 'thread'
        this.show('picture')
        try { this.responders = await this.deps.client.ask({ action: 'responders' }); this.changed() } catch (error) { if (!this.responders) this.say(error, 'What can read a picture could not be looked up.') }
        return
      case 'take-view': return this.take('view')
      case 'take-screen': return this.take('screen')
      case 'stop-picture': this.stopTaking(); return this.changed()
      case 'use-picture': if (this.shot) this.show(this.besides); return
      case 'again-picture': this.shot = null; this.status = ''; return this.changed()
      case 'drop-picture': this.noPicture(); return this.show(this.besides)
      case 'ask-picture': if (!this.open || !this.shot) return
        this.target = { thread: this.open.id }; return this.send(LOOK)
      case 'older': case 'newer': return this.turn(press === 'older' ? 1 : -1)
      case 'back':
        if (this.view === 'record') return this.leaveRecording()
        if (this.view === 'responders') return this.show('thread')
        if (this.view === 'picture') { this.stopTaking(); return this.show(this.besides) }
        return this.toList()
      case 'stop': return this.deps.recorder.stop()
      case 'go-on': this.deps.hush?.(); return this.deps.recorder.record(this.most)
      case 'again': return this.deps.recorder.again()
      case 'discard': return this.leaveRecording()
      case 'stop-send': case 'send-note':
        if (this.recorder.state !== 'recording' && this.recorder.state !== 'ready') return
        this.deps.recorder.stop()
        if (await this.deps.recorder.settled()) await this.send(this.recorder.words)
    }
  }
  private async pressRow(press: Exclude<MessagesPress, string>) {
    if ('sister' in press) { if (this.sisters.includes(press.sister)) { this.sister = press.sister; this.changed() } }
    else if ('open' in press) { const row = this.threads?.find(row => row.id === press.open); if (row) this.openThread(row.id, row.title, row.partner) }
    else if ('key' in press) this.write(press.key)
    else if ('source' in press) { this.page = 0; await this.find(press.source, '', 1) }
    else if ('person' in press) await this.start(press.person)
    else await this.answerWith(press.answer)
  }
  /** Up a page or down one: threads, people and models by the page, a conversation by its lines. */
  private async turn(by: 1 | -1) {
    if (this.view === 'thread') { this.scroll = Math.max(0, this.scroll + by * 6); this.changed(); return }
    if (this.view === 'list') this.page = (this.page + by + this.pages) % this.pages
    else if (this.view === 'responders') { const pages = Math.max(1, Math.ceil(this.answers.length / RESPONDERS_SHOWN)); this.page = (this.page + by + pages) % pages }
    else if (this.view === 'people' && this.people) {
      const { people, page, more, source, query } = this.people, at = this.page + by
      if (at >= 0 && at * PEOPLE_SHOWN < people.length) this.page = at
      else if (by > 0 && more) { this.page = 0; return this.find(source, query, page + 1) }
      else if (by < 0 && page > 1) { await this.find(source, query, page - 1); this.page = Math.max(0, Math.ceil((this.people?.people.length ?? 1) / PEOPLE_SHOWN) - 1) }
    }
    this.changed()
  }
  private async find(source: PeopleSource, query: string, page: number) {
    const generation = this.generation
    this.busy = true; this.status = 'Looking…'; this.changed()
    try {
      const found = await this.deps.client.ask({ action: 'people', source, query, page })
      if (generation !== this.generation) return
      this.people = { ...found, source, query }; this.status = found.people.length ? '' : query ? `Nobody called “${query}” here.` : 'Nobody here yet.'
    } catch (error) { if (generation === this.generation) this.say(error, 'The list could not be reached.') } finally { this.busy = false; this.changed() }
  }
  private async start(person: MessagePartner) {
    const generation = this.generation
    this.busy = true; this.status = 'Opening…'; this.changed()
    try {
      const { threadId } = await this.deps.client.ask({ action: 'start', kind: person.kind, id: person.id })
      if (generation === this.generation) this.openThread(threadId, '', person)
    } catch (error) { if (generation === this.generation) this.say(error, 'That conversation could not be opened.') } finally { this.busy = false; this.changed() }
  }
  private async answerWith(model: string | null) {
    const thread = this.open, generation = this.generation
    if (!thread || (model !== null && !this.responders?.some(row => row.model === model && row.ready))) return
    this.busy = true; this.changed()
    try {
      await this.deps.client.ask({ action: 'respond', threadId: thread.id, model })
      if (generation === this.generation && this.open?.id === thread.id) { this.open = { ...this.open, responder: model }; this.show('thread') }
    } catch (error) { if (generation === this.generation) this.say(error, 'That could not be changed.') } finally { this.busy = false; this.changed() }
  }
  private async retry() {
    const thread = this.open, generation = this.generation
    if (!thread) return
    this.busy = true; this.changed()
    try { await this.deps.client.ask({ action: 'retry', threadId: thread.id }); if (generation === this.generation) await this.read(thread.id) }
    catch (error) { if (generation === this.generation) this.say(error, 'It could not be asked again.') } finally { this.busy = false; this.changed() }
  }
  private async readAloud() {
    if (this.speaking) { this.quiet(); this.changed(); return }
    const line = this.lastReply, thread = this.open
    if (!line || !thread || !this.canSpeak) return
    this.speaking = true; this.changed()
    try { await this.deps.voice.speak(line.text, thread.partner.companion) } finally { if (this.open === thread || this.open?.id === thread.id) { this.speaking = false; this.changed() } }
  }

  // ----- the keys -----
  private keys() { this.typing = 'message'; this.shift = this.draft === ''; this.layer = 'letters'; this.show('type') }
  write(text: string) {
    const most = this.typing === 'search' ? 80 : this.most
    if (this.draft.length + text.length > most) return
    this.draft += this.shift && text.length === 1 ? text.toUpperCase() : text
    this.shift = this.typing === 'message' && /[.!?]\s$/.test(this.draft)
    this.changed()
  }
  private pressKeys(press: Extract<MessagesPress, string>): Promise<void> | void {
    if (press === 'space') this.write(' ')
    else if (press === 'delete') { this.draft = Array.from(this.draft).slice(0, -1).join(''); if (!this.draft) this.shift = true }
    else if (press === 'shift') this.shift = !this.shift
    else if (press === 'layer') this.layer = this.layer === 'letters' ? 'signs' : 'letters'
    else if (press === 'back') return this.typing === 'search' ? (this.draft = '', this.show('people')) : 'note' in this.target ? this.toList() : this.show('thread')
    else if (press === 'send') {
      const text = this.draft.trim()
      if (this.typing === 'search') { this.draft = ''; this.page = 0; this.show('people'); return this.find(this.people?.source ?? 'bot', text, 1) }
      return text ? this.send(text) : undefined
    }
    this.changed()
  }

  /** Sends the words where they were meant to go; the recording and the draft go only once they arrived. */
  private async send(text: string) {
    const target = this.target, generation = this.generation, sister = this.sister, shot = this.shot
    const along = shot ? { picture: { jpeg: shot.jpeg, isMature: shot.isMature } } : {}
    // The same words sent again after a lost answer are the same message, not a second one.
    const key = 'note' in target ? 'note:' + sister : 'thread:' + target.thread
    if (this.pending?.text !== text || this.pending.key !== key || this.pending.shot !== shot) this.pending = { text, key, shot, id: (this.deps.uuid ?? (() => crypto.randomUUID()))() }
    const requestId = this.pending.id
    this.busy = true; this.status = 'Sending…'; this.changed()
    try {
      const { threadId } = await this.deps.client.ask('note' in target ? { action: 'note', companion: sister, text, requestId, ...along } : { action: 'send', threadId: target.thread, text, requestId, ...along })
      if (generation !== this.generation) return
      this.pending = null; this.draft = ''; this.waiting = true; this.deps.recorder.discard(); this.noPicture()
      if ('note' in target) this.openThread(threadId, '', { kind: 'BOT', id: 0, name: sister === 'sabrina' ? 'Sabrina' : 'Serendipity', label: '', picture: null, companion: sister })
      else { this.show('thread'); this.sent = { thread: threadId, text, image: shot?.image ?? null }; this.scroll = 0; void this.read(threadId) }
    } catch (error) {
      if (generation === this.generation) this.say(error, 'It was not sent. It is all still here; try again.')
    } finally { this.busy = false; this.changed() }
  }
}
