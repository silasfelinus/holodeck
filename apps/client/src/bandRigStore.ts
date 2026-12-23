// The saved layout of the Band Stage's real-kit instruments: in this browser
// at once, and on the signed-in Kind Robots account through the room service's
// /band/rig route, so another headset opens with it. The newer one wins.
import { DEFAULT_RIG, parseRig } from '../../../packages/band/rig.ts'
import type { Rig } from '../../../packages/band/rig.ts'

const KEY = 'holodeck-band-rig-v1'
/** `lined` is whether a station has been lined up with the real thing before; `savedAt` is empty until the first change. */
export type SavedRig = { rig: Rig; savedAt: string; lined: { drums: boolean; keys: boolean } }
const fresh = (): SavedRig => ({ rig: DEFAULT_RIG, savedAt: '', lined: { drums: false, keys: false } })

export function loadRig(): SavedRig {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw) return fresh()
    return { rig: parseRig(raw.rig), savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '', lined: { drums: raw.lined?.drums === true, keys: raw.lined?.keys === true } }
  } catch { return fresh() }
}
export function saveRig(saved: SavedRig, savedAt = new Date().toISOString()): SavedRig {
  const next = { ...saved, savedAt }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage is optional */ }
  return next
}

/** The account's copy. The bearer stays in memory and is never stored. */
export class RigAccount {
  private credentials: { origin: string; bearer: string } | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  constructor(private readonly newer: (saved: SavedRig) => void) {}

  connect(origin: string, bearer: string, here: SavedRig) {
    this.credentials = origin.startsWith('https:') && bearer ? { origin, bearer } : null
    void this.meet(here)
  }
  disconnect() { this.credentials = null; clearTimeout(this.timer) }

  private async meet(here: SavedRig) {
    const answer = await this.post({ action: 'load' })
    if (!answer) return
    try {
      const there = answer.saved as { rig: unknown; savedAt: string; lined: SavedRig['lined'] } | null
      if (there && there.savedAt > here.savedAt) this.newer({ rig: parseRig(there.rig), savedAt: there.savedAt, lined: { drums: there.lined?.drums === true, keys: there.lined?.keys === true } })
      else if (here.savedAt && here.savedAt !== there?.savedAt) this.save(here)
    } catch { /* an account copy this client can't read leaves the one here */ }
  }
  /** Soon after the last change, once. */
  save(saved: SavedRig) {
    clearTimeout(this.timer)
    if (this.credentials) this.timer = setTimeout(() => void this.post({ action: 'save', saved }), 1500)
  }
  private async post(body: unknown): Promise<{ saved: unknown } | null> {
    const credentials = this.credentials
    if (!credentials) return null
    try {
      const response = await fetch(credentials.origin + '/band/rig', {
        method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      })
      return response.ok && credentials === this.credentials ? await response.json() : null
    } catch { return null }
  }
}
