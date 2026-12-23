import { chatText } from '../../../packages/scene-protocol/chat'
type Place = 'holodeck' | 'superfamous'
type Entry = { id: string; author: number; at: number; text: string; canRemove: boolean }
type Page = { entries: Entry[]; before: string | null }

export class GuestbookPanel {
  private available = false
  private epoch = 0
  private before: string | null = null
  private place: Place = 'holodeck'
  private readonly dialog = document.createElement('dialog')
  private readonly buttons = document.createElement('div')
  private readonly log = document.createElement('ol')
  private readonly input = document.createElement('input')
  private readonly send = document.createElement('button')
  private readonly more = document.createElement('button')
  private readonly status = document.createElement('p')

  constructor(private readonly request: (body: object) => Promise<unknown>, private readonly inCity: () => boolean) {
    const launch = document.createElement('button')
    launch.textContent = 'Guestbooks'
    launch.type = 'button'
    launch.setAttribute('aria-haspopup', 'dialog')
    launch.addEventListener('click', () => {
      this.dialog.showModal()
      this.open(this.inCity() ? 'superfamous' : 'holodeck')
    })
    document.querySelector('.header-actions')?.prepend(launch)
    this.dialog.setAttribute('aria-label', 'Hub guestbooks')
    this.dialog.style.cssText = 'max-width:min(32rem, calc(100vw - 2rem));color:inherit;background:#101828'
    this.log.setAttribute('aria-label', 'Guestbook entries')
    this.log.style.cssText = 'max-height: min(45vh, 22rem); overflow:auto; overflow-wrap:anywhere'
    this.status.setAttribute('role', 'status')
    const close = document.createElement('button')
    close.type = 'button'; close.textContent = 'Close'
    close.addEventListener('click', () => this.dialog.close())
    this.dialog.addEventListener('close', () => { this.epoch++; this.log.replaceChildren(); this.input.value = '' })
    for (const [place, label] of [['holodeck', 'Holodeck hall'], ['superfamous', 'Superfamous City']] as const) {
      const button = document.createElement('button')
      button.type = 'button'; button.textContent = label; button.dataset.place = place
      button.addEventListener('click', () => this.open(place))
      this.buttons.append(button)
    }
    const form = document.createElement('form')
    this.input.maxLength = 500; this.input.required = true
    this.input.placeholder = 'Leave a note for this room…'
    this.input.setAttribute('aria-label', 'Guestbook note')
    this.send.type = 'submit'; this.send.textContent = 'Sign guestbook'
    this.more.type = 'button'; this.more.textContent = 'Older entries'
    this.more.addEventListener('click', () => { void this.load(true) })
    form.append(this.input, this.send)
    form.addEventListener('submit', event => { event.preventDefault(); void this.change({ action: 'sign', text: this.input.value }, true) })
    this.dialog.append(this.buttons, this.status, this.more, this.log, form, close)
    document.body.append(this.dialog)
  }
  setAvailable(available: boolean) {
    if (this.available === available) return
    this.available = available
    if (this.dialog.open) this.open(this.place)
  }
  private open(place: Place) {
    this.epoch++
    this.place = place
    this.before = null
    this.log.replaceChildren()
    this.input.value = ''
    this.input.disabled = this.send.disabled = !this.available
    this.more.hidden = true
    this.status.textContent = this.available ? 'Loading…' : 'Join a shared room to read or sign its guestbooks.'
    for (const button of this.buttons.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.dataset.place === place))
    if (this.available) void this.load()
  }
  private async load(older = false) {
    const epoch = this.epoch
    this.more.disabled = true
    try {
      const page = await this.request({ action: 'read', place: this.place, ...(older && this.before ? { before: this.before } : {}) }) as Page
      if (epoch !== this.epoch) return
      if (!Array.isArray(page.entries) || page.entries.length > 40 ||
          (page.before !== null && typeof page.before !== 'string')) throw Error('Invalid guestbook')
      const rows = page.entries.map(entry => {
        const row = document.createElement('li')
        const author = document.createElement('strong')
        author.textContent = 'Member ' + entry.author + ' · ' + new Date(entry.at).toLocaleDateString() + ': '
        const text = document.createElement('span')
        text.textContent = chatText(entry.text)
        row.append(author, text)
        if (entry.canRemove === true) {
          const remove = document.createElement('button')
          remove.type = 'button'; remove.textContent = 'Remove'
          remove.addEventListener('click', () => { if (window.confirm('Remove this guestbook entry?')) void this.change({ action: 'remove', id: entry.id }) })
          row.append(' ', remove)
        }
        return row
      })
      if (older) this.log.prepend(...rows)
      else { this.log.replaceChildren(...rows); this.log.scrollTop = this.log.scrollHeight }
      this.before = page.before
      this.more.hidden = !page.before
      this.status.textContent = this.log.childElementCount ? 'Visible to members of this room.' : 'No notes yet. Sign the guestbook to leave one.'
    } catch { if (epoch === this.epoch) this.status.textContent = 'Could not load the guestbook. Close and reopen to retry.' }
    finally { if (epoch === this.epoch) this.more.disabled = false }
  }
  private async change(action: object, clearText = false) {
    if (!this.available || this.send.disabled) return
    const epoch = ++this.epoch
    this.send.disabled = true
    this.more.disabled = true
    try {
      await this.request({ ...action, place: this.place })
      if (epoch !== this.epoch) return
      if (clearText) this.input.value = ''
      await this.load()
    } catch { if (epoch === this.epoch) this.status.textContent = 'The change could not be saved. Wait a moment and try again.' }
    finally { if (epoch === this.epoch) this.send.disabled = this.more.disabled = false }
  }
}
