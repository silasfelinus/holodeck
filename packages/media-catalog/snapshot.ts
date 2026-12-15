// Bounded, process-local metadata snapshots. A refresh publishes a complete
// new revision atomically. Never serve an expired snapshot on refresh failure.
export class MediaRevisionError extends Error {
  constructor() { super('Media index changed; restart pagination') }
}
type Snapshot = { visited: number }
type Options = { ttlMs: number; maxEntries: number; now: () => number }

export class MediaSnapshotCache<T extends Snapshot> {
  #values = new Map<string, { until: number; value: T }>()
  #flight?: { id: string; promise: Promise<T>; invalidated: boolean }
  #total = 0
  #options: Options
  constructor(options: Options) { this.#options = options }
  #delete(id: string) {
    const entry = this.#values.get(id)
    if (entry) {
      this.#total -= entry.value.visited
      this.#values.delete(id)
    }
  }
  invalidate(id: string) {
    this.#delete(id)
    if (this.#flight?.id === id) this.#flight.invalidated = true
  }
  async get(id: string, build: () => Promise<T>): Promise<T> {
    const now = this.#options.now()
    for (const [key, entry] of this.#values) if (entry.until <= now) this.#delete(key)
    const entry = this.#values.get(id)
    if (entry) {
      // Map iteration order is LRU order.
      this.#values.delete(id); this.#values.set(id, entry)
      return entry.value
    }
    if (this.#flight) {
      if (this.#flight.id === id && !this.#flight.invalidated) return this.#flight.promise
      throw new Error('Media catalog busy')
    }
    const flight = { id, invalidated: false, promise: undefined as unknown as Promise<T> }
    flight.promise = Promise.resolve().then(build).then(value => {
      if (flight.invalidated) throw new Error('Media catalog invalidated')
      if (!Number.isSafeInteger(value.visited) || value.visited <= 0 || value.visited > this.#options.maxEntries)
        throw new Error('Media index exceeds cache budget')
      while (this.#values.size >= 4 || this.#total + value.visited > this.#options.maxEntries) {
        const oldest = this.#values.keys().next().value
        if (oldest === undefined) throw new Error('Media index exceeds cache budget')
        this.#delete(oldest)
      }
      this.#values.set(id, { until: this.#options.now() + this.#options.ttlMs, value })
      this.#total += value.visited
      return value
    }).finally(() => {
      if (this.#flight === flight) this.#flight = undefined
    })
    this.#flight = flight
    return flight.promise
  }
}
