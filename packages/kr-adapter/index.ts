import type { Reference } from '../scene-protocol/index.ts'
import { parseAccountAppearance } from '../scene-protocol/player-appearance.ts'
import type { PlayerAppearance } from '../scene-protocol/player-appearance.ts'

export type Principal = { id: number; admin: boolean }
export interface IdentityAdapter {
  identify(bearer: string): Promise<Principal | null>
  authorize(bearer: string, ref: Reference): Promise<boolean>
  playerAppearance?(bearer: string): Promise<PlayerAppearance | null>
}

// Reuse the current Kind Robots human JWT, never a server/agent API key.
// Only fixed catalog routes are reachable; a manifest cannot supply a URL.
export function kindRobotsAdapter(base: string, request: typeof fetch = fetch): IdentityAdapter {
  const origin = new URL(base)
  if (origin.protocol !== 'https:' || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Kind Robots origin must be an HTTPS origin')
  }
  async function get(path: string, bearer: string) {
    try {
      const response = await request(new URL(path, origin), {
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json' },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) return null
      const body = await response.json()
      return body?.success === true && body.data && typeof body.data === 'object'
        ? body.data : null
    } catch { return null }
  }
  return {
    async identify(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const user = await get('/api/users/me', bearer)
      if (!user || user.authKind !== 'jwt' || user.isServerKey !== false ||
          user.isActive !== true || !Number.isSafeInteger(user.id) || user.id < 1 ||
          !Array.isArray(user.roles)) return null
      const admin = user.isAdmin === true && user.roles.includes('ADMIN')
      if (!admin && !user.roles.includes('FAMILY')) return null
      return { id: user.id, admin }
    },
    async playerAppearance(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const receipt = await get('/api/users/me/holodeck-avatar', bearer)
      try { return parseAccountAppearance(receipt) } catch { return null }
    },
    async authorize(bearer, ref) {
      // No 3D catalog exists yet. Fail closed until its real authorization
      // contract lands, rather than borrowing ArtImage visibility.
      if (ref.kind === 'asset') return false
      if (!Number.isSafeInteger(ref.id) || ref.id < 1) return false
      const path = ref.kind === 'location'
        ? '/api/dreams/' + ref.id : '/api/characters/' + ref.id
      const row = await get(path, bearer)
      return row?.id === ref.id && row.isActive === true && row.isMature === false &&
        (ref.kind !== 'location' || row.dreamType === 'LOCATION')
    },
  }
}
