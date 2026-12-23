import { MEDIA_SEARCH_ROWS } from './toolkitState'

type Book = 'holodeck' | 'superfamous'
type Entry = { author: number; text: string }
type Button = (label: string, x: number, y: number, w: number, h: number, active?: boolean, disabled?: boolean) => void
type Key = { label: string; x: number; y: number; w: number; h: number; run(): void; disabled?: boolean; active?: boolean }
export const GUESTBOOK_MENU = [392, 438, 344, 42] as const

export class GuestbookTablet {
  private book: Book = 'holodeck'
  private entries: Entry[] = []
  private older: string | null = null
  private index = 0
  private draft = ''
  private writing = false
  private available = false
  private busy = false
  private version = 0
  private status = ''
  private redraw = () => {}
  private readonly request: (body: object) => Promise<unknown>
  constructor(request: (body: object) => Promise<unknown>) { this.request = request }
  connect(redraw: () => void) { this.redraw = redraw }
  setAvailable(value: boolean) {
    if (this.available === value) return
    this.available = value
    this.reset()
    this.redraw()
  }
  private reset() {
    this.version++
    this.entries = []; this.older = null; this.index = 0
    this.draft = ''; this.writing = false; this.busy = false; this.status = ''
  }
  open(inCity: boolean) {
    this.reset()
    this.book = inCity ? 'superfamous' : 'holodeck'
    void this.load()
  }
  close() { this.reset() }
  private async load(older = false) {
    if (!this.available) { this.redraw(); return }
    const version = this.version
    this.busy = true
    this.status = 'Loading…'
    this.redraw()
    try {
      const page = await this.request({ place: this.book, action: 'read', ...(older && this.older ? { before: this.older } : {}) }) as { entries: Entry[]; before: string | null }
      if (version !== this.version) return
      if (!Array.isArray(page.entries) || page.entries.length > 40 || page.entries.some(r => typeof r.text !== 'string' || r.text.length > 500)) throw Error('Invalid guestbook')
      this.entries = page.entries
      this.older = page.before
      this.index = this.entries.length - 1
      this.status = this.entries.length ? 'Visible to members of this room.' : 'No notes yet.'
    } catch { if (version === this.version) this.status = 'Could not load. Refresh to try again.' }
    finally { if (version === this.version) { this.busy = false; this.redraw() } }
  }
  private async sign() {
    const version = this.version
    this.busy = true; this.status = 'Saving…'; this.redraw()
    try {
      await this.request({ place: this.book, action: 'sign', text: this.draft })
      if (version !== this.version) return
      this.draft = ''; this.writing = false
      await this.load()
    } catch {
      if (version === this.version) { this.busy = false; this.status = 'Could not save. Wait before retrying.'; this.redraw() }
    }
  }
  private keys(): Key[] {
    const key = (label: string, x: number, y: number, w: number, h: number, run: () => void, disabled = false, active = false): Key =>
      ({ label, x, y, w, h, run, disabled, active })
    const switched = (city: boolean) => { if (this.available) this.open(city) }
    const keys = [
      key('Hall', 32, 84, 340, 48, () => switched(false), this.busy, this.book === 'holodeck'),
      key('City', 396, 84, 340, 48, () => switched(true), this.busy, this.book === 'superfamous'),
    ]
    if (this.writing) {
      MEDIA_SEARCH_ROWS.forEach((row, y) => Array.from(row).forEach((char, x) => {
        keys.push(key(char, 32 + 71 * x, 208 + 50 * y, 65, 46, () => { if (this.draft.length < 500) this.draft += char }, this.busy))
      }))
      keys.push(key('Space', 32, 424, 172, 53, () => { if (this.draft.length < 500) this.draft += ' ' }, this.busy),
        key('⌫', 216, 424, 112, 53, () => { this.draft = this.draft.slice(0, -1) }, this.busy),
        key('Cancel', 340, 424, 188, 53, () => { this.writing = false; this.draft = '' }, this.busy),
        key('Sign', 540, 424, 196, 53, () => { void this.sign() }, this.busy || !this.draft.trim()))
    } else {
      keys.push(key('◀ Older', 32, 421, 168, 56, () => { if (this.index > 0) this.index--; else void this.load(true) }, this.busy || (this.index <= 0 && !this.older)),
        key('Newer ▶', 210, 421, 168, 56, () => { this.index++ }, this.busy || this.index >= this.entries.length - 1),
        key('Refresh', 388, 421, 168, 56, () => { void this.load() }, this.busy || !this.available),
        key('Write note', 566, 421, 170, 56, () => { this.writing = true }, this.busy || !this.available))
    }
    return keys
  }
  press(x: number, y: number) {
    const key = this.keys().find(k => x >= k.x && y >= k.y && x < k.x + k.w && y < k.y + k.h)
    if (key && !key.disabled) { key.run(); this.redraw() }
  }
  draw(context: Pick<CanvasRenderingContext2D, 'font' | 'fillStyle' | 'fillText'>, button: Button) {
    const row = this.entries[this.index]
    context.fillStyle = '#ffffff'
    context.font = 'bold 27px sans-serif'
    context.fillText(this.writing ? this.draft.slice(-48) || 'Type a guestbook note' : row ? 'Member ' + row.author : 'Leave a note for this room', 32, 172, 704)
    if (row && !this.writing) {
      context.font = '24px sans-serif'
      // Short fixed lines retain all 500 characters even if spaces are absent.
      for (let i = 0; i < row.text.length; i += 56)
        context.fillText(row.text.slice(i, i + 56), 32, 199 + 22 * Math.floor(i / 56), 704)
    }
    context.fillStyle = '#b9d8e7'; context.font = '20px sans-serif'
    context.fillText(this.available ? this.status : 'Join a shared room first.', 32, 505, 704)
    for (const key of this.keys()) button(key.label, key.x, key.y, key.w, key.h, key.active, key.disabled)
  }
}
