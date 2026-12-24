import type { RoomConnection } from './roomConnection'
import type { ArtCollectionChoice } from './artCollectionState'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
// Collection metadata only. No image access, placement or broadcast authority.
export class ArtCollectionPanel {
  private panel = el<HTMLDetailsElement>('tool-art-collections')
  private refresh = el<HTMLButtonElement>('tool-art-refresh')
  private choice = el<HTMLSelectElement>('tool-art-choice')
  private status = el<HTMLElement>('tool-art-status')
  private revision = 0
  private request?: AbortController
  private items: ArtCollectionChoice[] = []
  constructor(private connection: RoomConnection) {
    this.refresh.addEventListener('click', () => { void this.load() })
    this.choice.addEventListener('change', () => {
      const item = this.items.find(row => String(row.id) === this.choice.value)
      this.status.textContent = item ? item.label + ' · collection selected (metadata only)' : 'Choose a collection.'
    })
    this.panel.addEventListener('toggle', () => { if (!this.panel.open) this.clear() })
    window.addEventListener('pagehide', () => this.clear(), { once: true })
  }
  private clear() {
    this.request?.abort()
    this.request = undefined
    this.items = []
    this.choice.replaceChildren(new Option('Choose a collection', ''))
    this.choice.disabled = true
    this.refresh.disabled = !this.revision
    this.status.textContent = this.revision ? 'Find authorized artwork collections.' : 'Join a room to browse.'
  }
  setRoom(revision: number) {
    if (revision === this.revision) return
    this.revision = revision
    this.clear()
    this.panel.hidden = !revision
    // Three small controls: shown at once, not behind a fold of their own.
    this.panel.open = !!revision
  }
  private async load() {
    if (!this.revision || !this.panel.open) return
    this.clear()
    const controller = new AbortController()
    this.request = controller
    this.refresh.disabled = true
    this.status.textContent = 'Finding authorized collections…'
    try {
      const items = await this.connection.listArtCollections(controller.signal)
      if (this.request !== controller || controller.signal.aborted || !this.panel.open) return
      this.items = items
      for (const item of items) this.choice.add(new Option(item.label, String(item.id)))
      this.choice.disabled = !items.length
      this.status.textContent = items.length ? 'Choose a collection.' : 'No public safe collections available.'
    } catch {
      if (this.request === controller && !controller.signal.aborted) this.status.textContent = 'Artwork collections unavailable.'
    } finally {
      if (this.request === controller) {
        this.request = undefined
        this.refresh.disabled = !this.revision
      }
    }
  }
}
