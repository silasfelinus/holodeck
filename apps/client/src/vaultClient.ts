// Unreal vault on the tablet: this page's view of the Fab vault packs on the
// PC that are not in Holodeck yet. Kind Robots admins only. Import asks the
// PC's converter for one pack by its id; the converter does the rest when the
// PC is free and the pack's licence record allows it.
import { VAULT_FILTERS, VAULT_FILTER_LABEL, parseVaultList, vaultShelf } from '../../../packages/scene-protocol/vault.ts'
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
  selected: string | null = null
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
    this.selected = null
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
    this.list = parseVaultList(await response.json())
    this.state = 'on'
  }

  /** Read the list from the PC (on opening the page, or on demand). */
  async refresh(fresh = false) {
    if (this.busy || !this.credentials) { this.onChange(); return }
    const generation = this.generation
    this.busy = true
    if (this.state !== 'on') this.state = 'loading'
    this.message = fresh ? 'Reading the vault…' : ''
    this.onChange()
    try { await this.read(await this.call('vault-list', { fresh }), generation); if (generation === this.generation && this.state === 'on') this.message = '' }
    catch { if (generation === this.generation) { this.state = 'failed'; this.message = 'The PC did not answer; try Refresh' } }
    finally { if (generation === this.generation) { this.busy = false; this.clamp(); this.onChange() } }
  }

  /** Ask the PC's converter for the chosen pack. */
  async importSelected() {
    const pack = this.list.packs.find(p => p.id === this.selected)
    if (this.busy || !pack?.canQueue) return
    const generation = this.generation
    this.busy = true
    this.message = 'Asking the PC to import ' + pack.name + '…'
    this.onChange()
    try {
      await this.read(await this.call('vault-queue', { packId: pack.id }), generation)
      if (generation === this.generation && this.state === 'on' && this.message.startsWith('Asking'))
        this.message = 'Queued. It imports when the PC is free.'
    } catch { if (generation === this.generation) this.message = 'The PC did not answer; try again' }
    finally { if (generation === this.generation) { this.busy = false; this.clamp(); this.onChange() } }
  }

  private clamp() {
    const shelf = this.shelf()
    this.page = Math.min(this.page, vaultPages(shelf.length) - 1)
    if (this.selected && !this.list.packs.some(p => p.id === this.selected)) this.selected = null
  }

  activate(action: VaultTabletAction) {
    const shelf = this.shelf()
    if (action === 'vault-prev' || action === 'vault-next') {
      const pages = vaultPages(shelf.length)
      this.page = (this.page + pages + (action === 'vault-next' ? 1 : -1)) % pages
    } else if (action === 'vault-filter') {
      this.filter = VAULT_FILTERS[(VAULT_FILTERS.indexOf(this.filter) + 1) % VAULT_FILTERS.length]!
      this.page = 0
    } else if (action === 'vault-refresh') { void this.refresh(true); return }
    else if (action === 'vault-import') { void this.importSelected(); return }
    else if (action.startsWith('vault-row-')) {
      const pack = shelf[this.page * VAULT_ROWS + Number(action.slice(10))]
      if (pack) this.selected = pack.id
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
    const chosen = this.list.packs.find(p => p.id === this.selected)
    const status = this.message || (this.state === 'off' ? 'The vault list is off at the PC (holodeck-up --vault)'
      : this.state === 'denied' ? 'Kind Robots admins only'
      : this.state === 'loading' || this.state === 'idle' ? 'Reading the vault…'
      : this.state === 'failed' ? 'The PC could not read the vault; try Refresh'
      : (this.list.total - this.list.imported) + ' of ' + this.list.total + ' packs not imported · ' + this.list.queued + ' queued' +
        (this.query ? ' · ' + shelf.length + ' match' : ''))
    return {
      available: this.state === 'on',
      status,
      rows: shelf.slice(page * VAULT_ROWS, (page + 1) * VAULT_ROWS).map(p => ({ id: p.id, name: p.name, label: p.label, selected: p.id === this.selected })),
      page, pages,
      filterLabel: VAULT_FILTER_LABEL[this.filter],
      query: this.query,
      importLabel: !chosen ? 'Pick a pack to import' : chosen.imported ? 'Already imported' : chosen.queued ? 'Queued' : chosen.canQueue ? 'Import ' + chosen.name : 'Cannot import here',
      canImport: this.state === 'on' && !this.busy && !!chosen?.canQueue,
    }
  }
}
