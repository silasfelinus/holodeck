// The Band Stage's saved songs on the signed-in Kind Robots account, through
// the room service's /band/songs route (t-111). Every answer is checked
// before it is used; the bearer stays in memory and is never stored.
import { parseSongShelf } from '../../../packages/band/shelf.ts'
import type { SongShelf, SongUpdate } from '../../../packages/band/shelf.ts'

export type ShelfAnswer = { ok: true; shelf: SongShelf; saved: string | null } | { ok: false; reason: 'conflict' | 'full' | 'offline' | 'refused' }

export class BandSongClient {
  private credentials: { origin: string; bearer: string } | null = null
  private epoch = 0

  get connected() { return this.credentials !== null }

  /** The room service's origin, as the music player uses it: secure connections only. */
  connect(origin: string, bearer: string) {
    this.epoch++
    this.credentials = origin.startsWith('https:') && bearer ? { origin, bearer } : null
  }
  disconnect() { this.epoch++; this.credentials = null }

  private async post(body: unknown): Promise<ShelfAnswer> {
    const credentials = this.credentials
    if (!credentials) return { ok: false, reason: 'offline' }
    const epoch = this.epoch
    try {
      const response = await fetch(credentials.origin + '/band/songs', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      })
      if (epoch !== this.epoch) return { ok: false, reason: 'offline' }
      if (response.status === 409) return { ok: false, reason: (await response.json().catch(() => null))?.error === 'full' ? 'full' : 'conflict' }
      if (!response.ok) return { ok: false, reason: response.status === 403 || response.status === 401 ? 'refused' : 'offline' }
      const data = await response.json()
      const { actorId: _actor, saved, ...rest } = data ?? {}
      return { ok: true, shelf: parseSongShelf(rest), saved: typeof saved === 'string' ? saved : null }
    } catch { return { ok: false, reason: 'offline' } }
  }
  load() { return this.post({ action: 'load' }) }
  change(update: SongUpdate) { return this.post(update) }
}
