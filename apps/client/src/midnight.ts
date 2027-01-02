// Midnight comes with Holodeck, so he needs no sign-in and no library. His file is public
// (owner direction 2027-01-02) and pinned here by size and digest. Free of Babylon.
import type { HouseCat } from './catFamiliar.ts'

export const MIDNIGHT = { path: 'assets/midnight-faacde65.glb', bytes: 1_369_272,
  sha256: 'faacde65d41f0390a92d81c79d512619565a1d927cd1470451001a5ffddf8aad' } as const

export const midnight = (base: () => string, fetcher: typeof fetch = (...args) => fetch(...args)): HouseCat => ({
  name: 'Midnight', sha256: MIDNIGHT.sha256,
  async bytes(signal) {
    const res = await fetcher(new URL(MIDNIGHT.path, base()), { credentials: 'omit', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]) })
    // A page server without the file may answer with its front page instead.
    const length = Number(res.headers.get('Content-Length') ?? MIDNIGHT.bytes)
    if (!res.ok || length > MIDNIGHT.bytes) { await res.body?.cancel(); return }
    const bytes = new Uint8Array(await res.arrayBuffer())
    return bytes.length === MIDNIGHT.bytes ? bytes : undefined
  },
})
