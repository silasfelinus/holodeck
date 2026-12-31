// Unreal vault on the tablet: this page's view of the Fab vault packs on the
// PC that are not in Holodeck yet. Kind Robots admins only. Import asks the
// PC's converter for one pack by its id; the converter does the rest when the
// PC is free and the pack's licence record allows it.
import { MAX_VAULT_BATCH, VAULT_FILTERS, VAULT_FILTER_LABEL, parseVaultList, vaultShelf } from '../../../packages/scene-protocol/vault.ts'
import type { VaultFilter, VaultList, VaultPack } from '../../../packages/scene-protocol/vault.ts'
import { VAULT_ROWS, vaultPages } from './vaultLayout.ts'
import type { VaultTabletAction, VaultTabletState } from './vaultLayout.ts'
import { editMediaSearch } from './toolkitState.ts'
import type { MediaSearchKey } from './toolkitState.ts'

type Credentials = { origin: string; room: string; bearer: string }

export class VaultClient {
  private credentials?: Credentials
  private generation = 0
  private state: 'idle' | 'loading' | 'on' | 'off' | 'denied' | 'failed' = 'idle'
  private list: VaultList = { packs: [], imported: 0, queued: 0, total: 0 }
  private busy = false
  private draft = ''
  filter: VaultFilter = 'unimported'
  query = ''
  page = 0
  private readonly selected = new Set<string>()
  private review: VaultPack[] | null = null
  message = ''
  onChange: () => void = () => {}

  configure(origin: string, room: string, bearer: string) {
    this.clear()
    this.credentials = { origin, room, bearer }
  }

  clear() {
    this.generation++
    this.credentials = undefined
    this.state = 'idle'
    this.list = { packs: [], imported: 0, queued: 0, total: 0 }
    this.busy = false
    this.draft = ''
    this.query = ''
    this.filter = 'unimported'
    this.selected.clear()
    this.review = null
    this.page = 0
    this.message = ''
    this.onChange()
  }

  shelf(): VaultPack[] { return vaultShelf(this.list.packs, this.filter, this.query) }

  private async call(path: string, body: unknown): Promise<Response | undefined> {
    const credentials = this.credentials
    if (!credentials) return undefined
    return fetch(credentials.origin + '/rooms/' + credentials.room + '/' + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(130_000),
    })
  }

  private async read(response: Response | undefined, generation: number) {
    if (generation !== this.generation || !response) return
    if (response.status === 404) { this.state = 'off'; return }
    if (response.status === 401 || response.status === 403) { this.state = 'denied'; return }
    if (response.status === 409) { this.message = 'That pack cannot be imported here'; return }
    if (!response.ok) { this.state = 'failed'; this.message = 'The PC could not read the vault; try Refresh'; return }
    const list = parseVaultList(await response.json())
    if (generation !== this.generation) return
    this.list = list
    this.state = 'on'
  }

  /** Read the list from the PC (on opening the page, or on demand). */
  async refresh(fresh = false) {
    if (this.busy || !this.credentials) { this.onChange(); return }
    const generation = this.generation
    this.review = null
    this.busy = true
    if (this.state !== 'on') this.state = 'loading'
    this.message = fresh ? 'Reading the vault…' : ''
    this.onChange()
    try { await this.read(await this.call('vault-list', { fresh }), generation); if (generation === this.generation && this.state === 'on') this.message = '' }
    catch { if (generation === this.generation) { this.state = 'failed'; this.message = 'The PC did not answer; try Refresh' } }
    finally { if (generation === this.generation) { this.busy = false; this.clamp(); this.onChange() } }
  }

  async confirm() {
    if (this.busy || this.state !== 'on' || !this.review?.length) return
    const packIds = this.review.map(pack => pack.id)
    const generation = this.generation
    this.busy = true
    this.message = 'Submitting ' + packIds.length + ' selected packs.'
    this.onChange()
    try {
      const response = await this.call('vault-queue-batch', { packIds })
      if (generation !== this.generation) return
      if (response?.status === 409) {
        this.message = 'A pack is no longer eligible. Cancel and refresh the list.'
        return
      }
      if (response && [401, 403, 404].includes(response.status)) {
        this.review = null
        this.selected.clear()
        await this.read(response, generation)
        return
      }
      if (!response?.ok) throw new Error('Queue response unavailable')
      await this.read(response, generation)
      if (generation !== this.generation) return
      this.review = null
      this.selected.clear()
      this.message = 'Submitted ' + packIds.length + '. See status in Queued or All packs.'
    } catch {
      if (generation === this.generation) this.message = 'Status uncertain. Retry the same selection safely.'
    } finally { if (generation === this.generation) { this.busy = false; this.clamp(); this.onChange() } }
  }

  private clamp() {
    const shelf = this.shelf()
    this.page = Math.min(this.page, vaultPages(shelf.length) - 1)
    for (const id of this.selected) if (!this.list.packs.some(p => p.id === id && p.canQueue)) this.selected.delete(id)
  }

  activate(action: VaultTabletAction) {
    if (this.busy || (this.state !== 'on' && action !== 'vault-refresh')) return
    if (this.review) {
      if (action === 'vault-confirm') void this.confirm()
      if (action === 'vault-cancel') { this.review = null; this.message = ''; this.onChange() }
      return
    }
    const shelf = this.shelf()
    if (action === 'vault-prev' || action === 'vault-next') {
      const pages = vaultPages(shelf.length)
      this.page = (this.page + pages + (action === 'vault-next' ? 1 : -1)) % pages
    } else if (action === 'vault-filter') {
      this.filter = VAULT_FILTERS[(VAULT_FILTERS.indexOf(this.filter) + 1) % VAULT_FILTERS.length]!
      this.page = 0
    } else if (action === 'vault-refresh') { void this.refresh(true); return }
    else if (action === 'vault-import') {
      const chosen = this.list.packs.filter(pack => pack.canQueue && this.selected.has(pack.id))
      if (chosen.length) { this.review = chosen; this.message = '' }
    }
    else if (action.startsWith('vault-row-')) {
      const pack = shelf[this.page * VAULT_ROWS + Number(action.slice(10))]
      if (pack?.canQueue) {
        this.message = ''
        if (this.selected.has(pack.id)) this.selected.delete(pack.id)
        else if (this.selected.size < MAX_VAULT_BATCH) this.selected.add(pack.id)
        else this.message = 'Select up to ' + MAX_VAULT_BATCH + ' packs.'
      }
    }
    this.onChange()
  }

  editSearch(key: MediaSearchKey) {
    if (key === 'submit') { this.query = this.draft.trim(); this.page = 0 }
    else this.draft = editMediaSearch(this.draft, key, 40)
    this.onChange()
  }
  searchDraft() { return this.draft }

  snapshot(): VaultTabletState {
    const shelf = this.shelf()
    const pages = vaultPages(shelf.length)
    const page = Math.min(this.page, pages - 1)
    const count = this.selected.size
    const status = this.message || (this.state === 'off' ? 'The vault list is off at the PC (holodeck-up --vault)'
      : this.state === 'denied' ? 'Kind Robots admins only'
      : this.state === 'loading' || this.state === 'idle' ? 'Reading the vault…'
      : this.state === 'failed' ? 'The PC could not read the vault; try Refresh'
      : (this.list.total - this.list.imported) + ' of ' + this.list.total + ' packs not imported · ' + this.list.queued + ' queued' +
        (this.query ? ' · ' + shelf.length + ' match' : ''))
    return {
      available: this.state === 'on',
      status,
      rows: shelf.slice(page * VAULT_ROWS, (page + 1) * VAULT_ROWS).map(p => ({ id: p.id, name: p.name, label: p.label, selected: this.selected.has(p.id), selectable: p.canQueue })),
      page, pages,
      filterLabel: VAULT_FILTER_LABEL[this.filter],
      query: this.query,
      importLabel: count ? 'Review ' + count + ' selected' : 'Select packs to import',
      canImport: this.state === 'on' && !this.busy && count > 0,
      review: this.review?.map(pack => pack.name) ?? null,
      busy: this.busy,
    }
  }
}
