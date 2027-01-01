import type { ModelAccess, ModelSource } from './modelFormat'
import { matureLibrary } from '../../../packages/media-catalog/maturity.ts'

type Grant = { access: ModelAccess; item: ModelSource }
type Selection = { library: string; item: string }
type ReviewedMonster = Readonly<{ query: string; bytes: number }>
const crabigail: ReviewedMonster = { query: 'Crabigail', bytes: 4302140 }
const tsunamona: ReviewedMonster = { query: 'Tsunamona', bytes: 217852 }
const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
const refreshMs = 30_000

/** Build configuration names catalog IDs, never a path, URL, or credential. */
export function monsterSelection(library: unknown, item: unknown): Selection | null {
  return typeof library === 'string' && slug.test(library) && !matureLibrary({ id: library }) &&
    typeof item === 'string' && opaque.test(item) ? { library, item } : null
}

export const crabigailSelection = monsterSelection

async function grantFor(access: ModelAccess, selection: Selection, monster: ReviewedMonster, fetcher: typeof fetch, current: () => boolean): Promise<Grant | null> {
  try {
    const origin = new URL(access.origin)
    if (origin.origin !== access.origin || (origin.protocol !== 'https:' &&
      !(origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)))) return null
    const get = async (path: string) => {
      if (!current()) throw Error('Session changed')
      const res = await fetcher(access.origin + path, {
        headers: { Authorization: 'Bearer ' + access.bearer },
        credentials: 'omit', redirect: 'error', cache: 'no-store',
      })
      if (!res.ok) throw Error('Catalog unavailable')
      return res.json()
    }
    const catalog = await get('/media/libraries')
    const library = Array.isArray(catalog.libraries) && catalog.libraries.find((row: any) => row?.id === selection.library)
    if (!library || matureLibrary(library) || !Array.isArray(library.kinds) || !library.kinds.includes('model')) return null
    const params = new URLSearchParams({ kind: 'model', query: monster.query, offset: '0', limit: '100' })
    const page = await get('/media/libraries/' + selection.library + '/items?' + params)
    const row = Array.isArray(page.items) && page.items.find((entry: any) => entry?.id === selection.item)
    if (!row || row.kind !== 'model' || typeof row.name !== 'string' ||
      !row.name.toLowerCase().endsWith('.glb') || row.bytes !== monster.bytes) return null
    // The existing loader additionally verifies the entire reviewed GLB hash.
    return { access, item: { library: selection.library, item: selection.item, name: row.name, bytes: monster.bytes } }
  } catch { return null }
}

/** One authorized mount per active beach/room identity; no work in the render loop
 * beyond the cheap identity/refresh check. Failures keep the procedural performer. */
class ReviewedMonsterMount {
  private access?: ModelAccess
  private epoch = 0
  private pending = false
  private installed = false
  private nextCheck = 0

  private readonly monster: ReviewedMonster
  private readonly selection: Selection | null
  private readonly select: (grant: Grant | null) => Promise<boolean>
  private readonly fetcher: typeof fetch
  constructor(monster: ReviewedMonster, selection: Selection | null, select: (grant: Grant | null) => Promise<boolean>,
    fetcher: typeof fetch = fetch) {
    this.monster = monster
    this.selection = selection
    this.select = select
    this.fetcher = fetcher
  }

  clear() {
    if (!this.access && !this.pending && !this.installed) return
    this.epoch++
    this.access = undefined
    this.pending = this.installed = false
    this.nextCheck = 0
    void this.select(null)
  }

  update(active: boolean, access?: ModelAccess, now = performance.now()) {
    if (!active || !this.selection || !access?.bearer) { this.clear(); return }
    if (this.access?.origin !== access.origin || this.access.bearer !== access.bearer) {
      this.clear()
      this.access = { ...access }
    }
    if (this.pending || now < this.nextCheck) return
    this.pending = true
    this.nextCheck = now + refreshMs
    const epoch = this.epoch
    void grantFor(access, this.selection, this.monster, this.fetcher, () => epoch === this.epoch).then(async grant => {
      if (epoch !== this.epoch) return
      if (!grant) {
        if (this.installed) await this.select(null)
        if (epoch === this.epoch) this.installed = false
      } else if (!this.installed) {
        const installed = await this.select(grant)
        if (epoch === this.epoch) this.installed = installed
      }
    }).catch(() => {
      if (epoch === this.epoch) { this.installed = false; void this.select(null) }
    }).finally(() => {
      if (epoch === this.epoch) this.pending = false
    })
  }
}

export class CrabigailMount extends ReviewedMonsterMount {
  constructor(selection: Selection | null, select: (grant: Grant | null) => Promise<boolean>, fetcher: typeof fetch = fetch) {
    super(crabigail, selection, select, fetcher)
  }
}

export class TsunamonaMount extends ReviewedMonsterMount {
  constructor(selection: Selection | null, select: (grant: Grant | null) => Promise<boolean>, fetcher: typeof fetch = fetch) {
    super(tsunamona, selection, select, fetcher)
  }
}
