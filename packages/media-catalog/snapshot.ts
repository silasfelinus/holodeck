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

// Library mode: an operator-enabled persistent index for libraries too large
// to rebuild on demand (tens of thousands of files over a network share).
// A stale snapshot keeps being served while one refresh at a time runs in the
// background, and snapshots survive restarts through the load/save hooks.
// Authorization and per-read file verification are unchanged, so a stale
// listing can only name a file that then fails closed when read.
export class MediaIndexingError extends Error {
  constructor() { super('Media library is still being indexed') }
}
type Stored<T> = { value: T; builtAt: number }
type LibraryOptions<T> = {
  now: () => number; waitMs: number; retryMs: number
  load?: (id: string) => Promise<Stored<T> | undefined>
  save?: (id: string, entry: Stored<T>) => Promise<void>
}
export class MediaLibraryIndex<T> {
  #values = new Map<string, Stored<T>>()
  #loads = new Map<string, Promise<void>>()
  #flights = new Map<string, Promise<T>>()
  #failed = new Map<string, { until: number; error: unknown }>()
  #queue: Promise<unknown> = Promise.resolve()
  #options: LibraryOptions<T>
  constructor(options: LibraryOptions<T>) { this.#options = options }
  /** The snapshot currently held, fresh or stale. */
  peek(id: string) { return this.#values.get(id)?.value }
  /** Mark stale: the next request refreshes in the background. */
  invalidate(id: string) { const entry = this.#values.get(id); if (entry) entry.builtAt = -Infinity }
  // `ttlMs` may depend on the snapshot held (a small library is cheap to walk
  // again). `staleWaitMs` is how long a stale snapshot may wait for its own
  // refresh before it is served anyway; 0 keeps answering at once.
  async get(id: string, build: () => Promise<T>, ttlMs: number | ((held: T) => number), wait = false,
    staleWaitMs: (held: T) => number = () => 0): Promise<T> {
    let load = this.#loads.get(id)
    if (!load) {
      load = (async () => {
        const stored = await this.#options.load?.(id).catch(() => undefined)
        if (stored && !this.#values.has(id)) this.#values.set(id, stored)
      })()
      this.#loads.set(id, load)
    }
    await load
    const now = this.#options.now()
    const entry = this.#values.get(id)
    if (entry && now - entry.builtAt < (typeof ttlMs === 'function' ? ttlMs(entry.value) : ttlMs)) return entry.value
    const failed = this.#failed.get(id)
    if (failed && failed.until > now) { if (entry) return entry.value; throw failed.error }
    const flight = this.#refresh(id, build)
    flight.catch(() => {})
    let timer: ReturnType<typeof setTimeout> | undefined
    if (entry) {
      const patience = staleWaitMs(entry.value)
      if (!(patience > 0)) return entry.value
      // A failed or slow refresh still answers with the snapshot already held.
      try {
        return await Promise.race([flight, new Promise<T>(resolve => { timer = setTimeout(() => resolve(entry.value), patience) })])
      } catch { return entry.value } finally { clearTimeout(timer) }
    }
    if (wait) return flight
    try {
      return await Promise.race([flight, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new MediaIndexingError()), this.#options.waitMs)
      })])
    } finally { clearTimeout(timer) }
  }
  #refresh(id: string, build: () => Promise<T>) {
    const running = this.#flights.get(id)
    if (running) return running
    const flight = this.#queue.then(build).then(async value => {
      const entry = { value, builtAt: this.#options.now() }
      this.#values.set(id, entry); this.#failed.delete(id)
      await this.#options.save?.(id, entry).catch(() => {})
      return value
    }, error => {
      this.#failed.set(id, { until: this.#options.now() + this.#options.retryMs, error })
      throw error
    }).finally(() => { this.#flights.delete(id) })
    this.#queue = flight.catch(() => {})
    this.#flights.set(id, flight)
    return flight
  }
}
