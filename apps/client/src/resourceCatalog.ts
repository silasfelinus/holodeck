import type { ResourceCard, ResourceKind } from '../../../packages/toys/resource-decks.ts'

type Scope = { origin: string; bearer: string }
type Receipt = { actorId: number | null; cards: ResourceCard[] }

export class ResourceCatalog {
  #scope: Scope | null = null
  #abort: AbortController | undefined
  readonly changed: () => void
  constructor(changed: () => void = () => {}) { this.changed = changed }
  get available() { return !!this.#scope }
  connect(scope: Scope | null) {
    if (scope?.origin === this.#scope?.origin && scope?.bearer === this.#scope?.bearer) return
    this.#abort?.abort()
    this.#scope = scope
    this.changed()
  }
  async load(kind: ResourceKind): Promise<ResourceCard[] | null> {
    const scope = this.#scope
    if (!scope) return null
    this.#abort?.abort()
    const abort = new AbortController()
    this.#abort = abort
    try {
      const response = await fetch(new URL('/account/resource-cards', scope.origin), {
        method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(scope.bearer ? { Authorization: 'Bearer ' + scope.bearer } : {}) },
        body: JSON.stringify({ kind }),
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(60_000)]),
      })
      if (!response.ok) throw new Error('Resource catalog unavailable')
      const receipt = await response.json() as Receipt
      if (abort.signal.aborted || this.#scope !== scope) return null
      if ((scope.bearer ? !Number.isSafeInteger(receipt.actorId) || receipt.actorId! < 1 : receipt.actorId !== null) ||
        !Array.isArray(receipt.cards) || receipt.cards.length > 4608 ||
        !receipt.cards.every(card => card?.resource?.kind === kind && Number.isSafeInteger(card.resource.sourceId) &&
          card.resource.sourceId >= 1 && card.id === 'kind-robots:' + kind + ':' + card.resource.sourceId &&
          typeof card.label === 'string' && card.label.length > 0 && card.label.length <= 100 &&
          (kind === 'character' ? card.resource.taxonomy === undefined : typeof card.resource.taxonomy === 'string' &&
            /^[A-Z][A-Z_]{0,47}$/.test(card.resource.taxonomy))))
        throw new Error('Resource catalog unavailable')
      // Only copy display data. No art links, callable actions or recipe state.
      return receipt.cards.map(card => ({ id: card.id, label: card.label, resource: { ...card.resource } }))
    } catch (error) {
      if (abort.signal.aborted || this.#scope !== scope) return null
      throw error
    }
  }
}
