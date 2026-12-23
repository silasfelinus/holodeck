// An open audiobook: which file of it is playing, where its chapters are, how
// fast it is read, and the listener's place, saved every few seconds with the
// room service (which keeps it in step with Audiobookshelf). The sound itself
// is the same private playback as music, one file of the book at a time. Pure
// logic over a small panel, so it is tested without a page.
import { timeLabel } from './mediaTransport.ts'
import type { BookChapter, BookMetadata, BookPlace } from '../../../packages/media-catalog/books.ts'

export type { BookPlace }
/** The part of SharedMediaPanel a book is played through. */
export type BookPanel = {
  openFromBrowser(library: string, kind: 'audio', item: string, siblings: string[], resumeAt: number, title: string, comic: boolean, book: boolean): Promise<boolean>
  closePrivate(): void
  privateNow(): { kind: string; library: string; item: string; running: boolean } | undefined
  privatePosition(): { seconds: number; duration: number }
  seekPrivate(seconds: number): void
  setRate(rate: number): void
  activate(action: 'play' | 'pause'): void
}
export type BookHost = {
  panel: BookPanel
  get(path: string, body?: unknown, patience?: number): Promise<any>
  /** The place moved, or something to show changed. */
  placed(library: string, item: string, place: BookPlace): void
  store?: Pick<Storage, 'getItem' | 'setItem'>
  now?: () => number
}
type Part = { id: string; start?: number; length?: number }
export type OpenBook = { library: string; item: string; about: BookMetadata; parts: Part[]; chapters: BookChapter[]; connected: boolean }

type Reading = OpenBook & { part: number; seconds: number; length: number; running: boolean; moving: boolean
  /** The last place the room service is known to have, and when it was sent. */
  saved: { part: number; seconds: number }; savedAt: number; saving?: boolean; stoppedAt: number; note: string }

export const SKIP = 30
export const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75] as const
const SAVE_MS = 15_000
/** Paused this long, someone may have listened on somewhere else. */
const AWAY_MS = 20_000
const MOVED = 5
const SPEED_KEY = 'holodeck.books.speed.v1'
const opaque = /^[0-9a-f]{64}$/
const amount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
const words = (value: unknown, max = 300) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined

export function cleanBook(raw: unknown): BookMetadata | undefined {
  const row = raw as BookMetadata | undefined, title = words(row?.title)
  if (!row || !title || !Number.isSafeInteger(row.part) || !Number.isSafeInteger(row.parts) || row.part < 0 || row.parts <= row.part) return undefined
  return { title, author: words(row.author), narrator: words(row.narrator), series: words(row.series), year: amount(row.year), length: amount(row.length) || undefined, part: row.part, parts: row.parts }
}
export function cleanPlace(raw: unknown): BookPlace | undefined {
  const row = raw as BookPlace | undefined, seconds = amount(row?.seconds)
  return row && Number.isSafeInteger(row.part) && row.part >= 0 && seconds !== undefined
    ? { part: row.part, seconds, fraction: Math.min(1, amount(row.fraction) ?? 0), finished: row.finished === true, at: amount(row.at) ?? 0 } : undefined
}
/** "11 h 5 min", or "42 min". */
export function hours(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60))
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '')
}
/** What a book's tile says under its title. */
export function bookDetail(about: BookMetadata, place?: BookPlace) {
  const left = place && !place.finished && place.fraction > 0 && about.length ? hours(about.length * (1 - place.fraction)) + ' left' : ''
  return [about.author, place?.finished ? 'Finished' : left || (about.length ? hours(about.length) : '')].filter(Boolean).join(' · ')
}
/** Why a book did not open, in words that say what to do about it. */
export function bookFault(title: string, error: unknown) {
  const { reason, indexing } = (error ?? {}) as { reason?: unknown; indexing?: boolean }
  return 'Could not open ' + title + '. ' + (indexing ? 'The audiobooks are still being indexed.' : reason === 'missing' ? 'Its file is not where Audiobookshelf says it is.'
    : reason === 'linked' ? 'Its file is a hard link, which Holodeck does not open.' : reason === 'changed' ? 'Its file changed just now. Try it again.' : 'The room service did not send it.')
}

export class BookPlayer {
  #host: BookHost
  #open?: Reading
  #epoch = 0
  #speed = 1
  constructor(host: BookHost) {
    this.#host = host
    try { const speed = Number(host.store?.getItem(SPEED_KEY)); if ((SPEEDS as readonly number[]).includes(speed)) this.#speed = speed } catch { /* storage unavailable */ }
  }
  get #now() { return (this.#host.now ?? Date.now)() }
  get current(): OpenBook | undefined { return this.#open }
  is(library: string, item: string) { return this.#open?.library === library && this.#open.item === item }

  /** Open a book where it was left, or from the start once it was finished. */
  async open(library: string, item: string): Promise<boolean> {
    const epoch = ++this.#epoch
    const data = await this.#host.get('/media/books/' + library + '/' + item, undefined, 60_000)
    if (epoch !== this.#epoch) return false
    const about = cleanBook(data?.item?.book), parts: Part[] = (Array.isArray(data?.parts) ? data.parts : []).filter((part: Part) => opaque.test(part?.id)).map((part: Part) => ({ id: part.id, start: amount(part.start), length: amount(part.length) || undefined }))
    if (!about || !parts.length || parts.length !== about.parts) throw Error('Invalid book')
    const chapters: BookChapter[] = (Array.isArray(data.chapters) ? data.chapters : []).flatMap((row: BookChapter) => {
      const at = amount(row?.at), title = words(row?.title, 160)
      return title && at !== undefined && Number.isSafeInteger(row.part) && parts[row.part] ? [{ title, part: row.part, at }] : []
    })
    const place = cleanPlace(data.place), from = place && !place.finished && parts[place.part] ? place : { part: 0, seconds: 0 }
    this.close()
    this.#open = { library, item, about, parts, chapters, connected: data.sync === 'audiobookshelf', part: from.part, seconds: from.seconds, length: parts[from.part]!.length ?? 0,
      running: false, moving: false, saved: { part: from.part, seconds: from.seconds }, savedAt: this.#now, stoppedAt: this.#now, note: data.synced === false ? AWAY : '' }
    if (place) this.#host.placed(library, item, place)
    return this.#play(from.part, from.seconds, true)
  }

  async #play(part: number, seconds: number, run: boolean) {
    const open = this.#open
    if (!open) return false
    const epoch = ++this.#epoch
    open.part = part; open.seconds = seconds; open.length = open.parts[part]!.length ?? 0; open.moving = true
    const id = open.parts[part]!.id
    const opened = await this.#host.panel.openFromBrowser(open.library, 'audio', id, [id], seconds, open.about.title, false, true)
    if (epoch !== this.#epoch || this.#open !== open) return false
    open.moving = false
    if (!opened) { this.#open = undefined; return false }
    this.#host.panel.setRate(this.#speed)
    if (run) { this.#host.panel.activate('play'); open.running = true }
    return true
  }

  /** Called a few times a second: follows the player, and saves the place. */
  tick() {
    const open = this.#open
    if (!open || open.moving) return
    const now = this.#host.panel.privateNow()
    if (now?.kind !== 'audio' || now.library !== open.library || now.item !== open.parts[open.part]!.id) {
      // Something else was opened, or the room closed.
      void this.#save(open); this.#open = undefined; this.#epoch++
      return
    }
    const { seconds, duration } = this.#host.panel.privatePosition()
    // Until the file has loaded it claims to be at its beginning.
    if (Number.isFinite(duration) && duration > 0 && Number.isFinite(seconds)) { if (seconds > 0 || open.seconds < 1) open.seconds = seconds; open.length = duration }
    const stopped = open.running && !now.running
    if (stopped) open.stoppedAt = this.#now
    open.running = now.running
    if (stopped || (now.running && this.#now - open.savedAt >= SAVE_MS)) void this.#save(open)
  }

  async #save(open: Reading): Promise<void> {
    const { part, seconds, length } = open
    // Only a place that moved is worth saving: never write an old one over what was heard elsewhere.
    if (open.saving || (open.saved.part === part && Math.abs(open.saved.seconds - seconds) < 1)) return
    open.saving = true
    open.savedAt = this.#now
    let sent = false
    try {
      const data = await this.#host.get('/media/books/' + open.library + '/' + open.item + '/place', { part, seconds: Math.round(seconds * 10) / 10, ...(length > 0 ? { length } : {}) }, 15_000)
      open.saved = { part, seconds }
      open.note = data?.synced === false ? AWAY : ''
      sent = true
      const place = cleanPlace(data?.place)
      if (place) this.#host.placed(open.library, open.item, place)
    } catch { open.note = 'Your place could not be saved just now. It will be tried again.' }
    open.saving = false
    // Stopped, or on to the next file, while this was on its way: send where it ended up.
    if (sent && (this.#open !== open || !open.running)) await this.#save(open)
  }

  /** The file ended: true when the book goes on in the next one. */
  ended() {
    const open = this.#open
    if (!open || open.moving || this.#host.panel.privateNow()?.item !== open.parts[open.part]!.id) return false
    if (open.part + 1 < open.parts.length) { void this.#play(open.part + 1, 0, true); return true }
    open.seconds = open.length; open.running = false
    void this.#save(open)
    return false
  }

  async toggle() {
    const open = this.#open
    if (!open || open.moving) return
    if (open.running) { this.#host.panel.activate('pause'); this.tick(); return }
    // Finished: start it over.
    if (open.part + 1 === open.parts.length && open.length > 0 && open.seconds >= open.length - 1) { await this.#go(0, 0, true); return }
    if (this.#now - open.stoppedAt >= AWAY_MS) {
      // Listened on elsewhere meanwhile? Then go on from there.
      const epoch = this.#epoch
      const place = await this.#host.get('/media/books/' + open.library + '/' + open.item, undefined, 3_000).then(data => cleanPlace(data?.place), () => undefined)
      if (epoch !== this.#epoch || this.#open !== open) return
      if (place && !place.finished && open.parts[place.part] && open.saved && (place.part !== open.saved.part || Math.abs(place.seconds - open.saved.seconds) > MOVED)) {
        open.saved = { part: place.part, seconds: place.seconds }
        await this.#go(place.part, place.seconds, true)
        open.note = 'Moved to where you last listened.'
        return
      }
    }
    this.#host.panel.activate('play'); open.running = true
  }

  async #go(part: number, seconds: number, run = this.#open?.running ?? false) {
    const open = this.#open
    if (!open || open.moving) return
    if (part !== open.part) { await this.#play(part, seconds, run); return }
    open.seconds = seconds
    this.#host.panel.seekPrivate(seconds)
    if (run && !open.running) { this.#host.panel.activate('play'); open.running = true }
  }

  /** Seconds from the start of the book, when every file's length is known. */
  #whole() { const open = this.#open, start = open?.parts[open.part]?.start; return open?.about.length && start !== undefined ? start + open.seconds : undefined }
  #to(seconds: number) {
    const open = this.#open!
    const at = Math.max(0, Math.min(open.about.length! - 1, seconds))
    let part = 0
    while (part + 1 < open.parts.length && (open.parts[part + 1]!.start ?? Infinity) <= at) part++
    return this.#go(part, at - (open.parts[part]!.start ?? 0))
  }
  async skip(seconds: number) {
    const open = this.#open, whole = this.#whole()
    if (!open || open.moving) return
    if (whole !== undefined) return this.#to(whole + seconds)
    const at = open.seconds + seconds
    if (open.length && at >= open.length) { if (open.part + 1 < open.parts.length) await this.#go(open.part + 1, 0); return }
    await this.#go(open.part, Math.max(0, at))
  }
  async seekFraction(fraction: number) {
    const open = this.#open
    if (!open || !(fraction >= 0 && fraction <= 1)) return
    if (this.#whole() !== undefined) await this.#to(fraction * open.about.length!)
    else if (open.length) await this.#go(open.part, fraction * open.length)
  }
  get chapter() {
    const open = this.#open
    let found = -1
    open?.chapters.forEach((chapter, at) => { if (chapter.part < open.part || (chapter.part === open.part && chapter.at <= open.seconds + .5)) found = at })
    return found
  }
  async openChapter(index: number) { const chapter = this.#open?.chapters[index]; if (chapter) await this.#go(chapter.part, chapter.at) }
  /** Back goes to the start of this chapter first, then to the one before. */
  async stepChapter(direction: -1 | 1) {
    const open = this.#open, at = this.chapter, here = open?.chapters[at]
    if (!open) return
    if (direction < 0 && here && (here.part !== open.part || open.seconds - here.at > 3)) return this.openChapter(at)
    await this.openChapter(at + direction)
  }
  nextSpeed() {
    this.#speed = SPEEDS[(SPEEDS.indexOf(this.#speed as typeof SPEEDS[number]) + 1) % SPEEDS.length]!
    try { this.#host.store?.setItem(SPEED_KEY, String(this.#speed)) } catch { /* storage unavailable */ }
    if (this.#open) this.#host.panel.setRate(this.#speed)
  }

  /** Save the place and stop. */
  close() {
    const open = this.#open
    if (!open) return
    if (!open.moving) this.tick()
    this.#epoch++
    void this.#save(open)
    this.#open = undefined
    this.#host.panel.closePrivate()
  }

  /** Everything a surface shows about the open book. */
  view() {
    const open = this.#open
    if (!open) return undefined
    const { about, chapters } = open, whole = this.#whole(), at = this.chapter
    const position = whole ?? open.seconds, duration = whole !== undefined ? about.length! : open.length
    const facts = [about.author, about.narrator && about.narrator !== about.author ? 'read by ' + about.narrator : ''].filter(Boolean).join(' · ')
    return { title: about.title, facts, series: about.series ?? '', chapter: chapters[at]?.title ?? '', chapterIndex: at, chapters: chapters.length,
      count: chapters.length ? 'Chapter ' + (Math.max(0, at) + 1) + ' of ' + chapters.length : open.parts.length > 1 ? 'Part ' + (open.part + 1) + ' of ' + open.parts.length : '',
      position: Math.floor(position), duration: Math.floor(duration), running: open.running, speed: String(this.#speed).replace(/^(\d)$/, '$1.0') + '×',
      note: open.note || (open.connected ? 'In step with Audiobookshelf' : 'Holodeck keeps your place') }
  }
  /** Where a chapter begins, as a time in the book where that is known. */
  chapterTime(index: number) {
    const open = this.#open, chapter = open?.chapters[index], start = chapter && open!.parts[chapter.part]!.start
    return chapter && start !== undefined ? timeLabel(start + chapter.at) : ''
  }
}
const AWAY = 'Audiobookshelf is not answering. Your place is kept here and sent later.'
