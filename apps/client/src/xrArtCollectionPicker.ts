import { parseArtCollectionChoices } from './artCollectionState.ts'
import type { ArtCollectionChoice } from './artCollectionState.ts'

type LoadCollections = (signal: AbortSignal) => Promise<ArtCollectionChoice[]>
// Per-client, revision-bound metadata only. Never grant access, load bytes or
// apply a scene mutation. The room connection independently verifies scope.
export class XrArtCollectionPicker {
  private revision = 0
  private request?: AbortController
  private items: ArtCollectionChoice[] = []
  private index = 0
  private selected = 0
  private status = 'Find authorized artwork collections.'
  private readonly load: LoadCollections
  private readonly changed: () => void
  constructor(load: LoadCollections, changed: () => void) {
    this.load = load
    this.changed = changed
  }
  get available() { return this.revision > 0 }
  get snapshot() {
    return {
      available: this.available, busy: !!this.request, count: this.items.length,
      position: this.items.length ? this.index + 1 : 0,
      candidate: this.items[this.index]?.label ?? '',
      selected: !!this.selected && this.items[this.index]?.id === this.selected,
      status: this.available ? this.status : 'Join a room to browse.',
    }
  }
  setRoom(revision: number) {
    if (revision === this.revision) return false
    this.revision = Number.isSafeInteger(revision) && revision > 0 ? revision : 0
    this.clear()
    return true
  }
  clear() {
    this.request?.abort()
    this.request = undefined
    this.items = []
    this.index = 0
    this.selected = 0
    this.status = 'Find authorized artwork collections.'
  }
  async refresh() {
    if (!this.available || this.request) return
    this.clear()
    const request = new AbortController()
    this.request = request
    this.status = 'Finding authorized collections…'
    this.changed()
    try {
      const items = parseArtCollectionChoices(await this.load(request.signal))
      if (this.request !== request || request.signal.aborted) return
      this.items = items
      this.status = items.length ? 'Browse collections · metadata only' : 'No public safe collections available.'
    } catch {
      if (this.request === request && !request.signal.aborted) this.status = 'Artwork collections unavailable.'
    } finally {
      if (this.request === request) {
        this.request = undefined
        this.changed()
      }
    }
  }
  browse(direction: -1 | 1) {
    if (!this.available || this.request || !this.items.length) return
    this.index = (this.index + direction + this.items.length) % this.items.length
  }
  select() {
    if (!this.available || this.request) return
    const item = this.items[this.index]
    if (item) {
      this.selected = item.id
      this.status = 'Collection selected · metadata only'
    }
  }
  deselect() {
    this.selected = 0
    if (this.items.length) this.status = 'Browse collections · metadata only'
  }
}
