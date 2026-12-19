import { createHash } from 'node:crypto'
import { meshChoicesFromPublicCatalog, parseMeshReference, MAX_MESH_BYTES } from '../scene-protocol/mesh-catalog.ts'
import type { MeshChoice } from '../scene-protocol/mesh-catalog.ts'
import { ART_COLLECTION_PATH, readArtCollections } from './art-collections.ts'
import type { ArtCollectionChoice } from './art-collections.ts'
import type { Reference } from '../scene-protocol/index.ts'
import { parseAccountAppearance, parseAvatarAccount, parseAvatarUpdate } from '../scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate, PlayerAppearance } from '../scene-protocol/player-appearance.ts'

export type Principal = { id: number; admin: boolean }
export class AvatarAccountError extends Error {
  readonly code: 'forbidden' | 'conflict' | 'invalid' | 'unavailable'
  constructor(code: AvatarAccountError['code']) {
    super('Avatar account ' + code)
    this.code = code
  }
}
export interface IdentityAdapter {
  identify(bearer: string): Promise<Principal | null>
  authorize(bearer: string, ref: Reference): Promise<boolean>
  characterName?(bearer: string, characterId: number): Promise<string | null>
  meshCatalog?(bearer: string): Promise<MeshChoice[]>
  meshBytes?(ref: { id: string; revision: number }): Promise<Uint8Array>
  artCollections?(bearer: string): Promise<ArtCollectionChoice[]>
  playerAppearance?(bearer: string): Promise<PlayerAppearance | null>
  avatarAccount?(bearer: string): Promise<AvatarAccount>
  saveAvatarAccount?(bearer: string, update: AvatarUpdate): Promise<AvatarAccount>
  /** First active, non-mature Kind Robots location a new room may be anchored to. */
  defaultLocation?(bearer: string): Promise<number | null>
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
  async function account(bearer: string, update?: AvatarUpdate): Promise<AvatarAccount> {
    if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3)
      throw new AvatarAccountError('forbidden')
    let validated: AvatarUpdate | undefined
    if (update !== undefined) {
      try { validated = parseAvatarUpdate(update) }
      catch { throw new AvatarAccountError('invalid') }
    }
    try {
      const response = await request(new URL('/api/users/me/holodeck-avatar', origin), {
        method: validated ? 'PUT' : 'GET',
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json',
          ...(validated ? { 'Content-Type': 'application/json' } : {}) },
        ...(validated ? { body: JSON.stringify(validated) } : {}),
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      if (response.status === 401 || response.status === 403) throw new AvatarAccountError('forbidden')
      if (response.status === 409) throw new AvatarAccountError('conflict')
      if (response.status === 400) throw new AvatarAccountError('invalid')
      if (!response.ok) throw new AvatarAccountError('unavailable')
      const body = await response.json()
      if (body?.success !== true) throw new AvatarAccountError('unavailable')
      const receipt = parseAvatarAccount(body.data)
      if (validated && (receipt.revision !== validated.baseRevision + 1 ||
          (validated.appearance !== null && JSON.stringify(receipt.appearance) !== JSON.stringify(validated.appearance))))
        throw new AvatarAccountError('unavailable')
      return receipt
    } catch (error) {
      if (error instanceof AvatarAccountError) throw error
      throw new AvatarAccountError('unavailable')
    }
  }
  async function runtimeResponse(ref: { id: string; revision: number }) {
    const mesh = parseMeshReference(ref)
    if (!mesh) throw Error('Invalid mesh reference')
    const response = await request(new URL('/api/art/meshes/' + mesh.id + '/runtime', origin), {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    })
    if (!response.ok || response.headers.get('etag') !== '"' + mesh.sha256 + '"' ||
        response.headers.get('content-type')?.split(';')[0] !== 'model/gltf-binary') {
      await response.body?.cancel()
      throw Error('Mesh unavailable')
    }
    return { response, mesh }
  }
  return {
    async meshCatalog() {
      const response = await request(new URL('/api/art/meshes', origin), {
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw Error('Mesh catalogue unavailable')
      return meshChoicesFromPublicCatalog(await response.json())
    },
    async meshBytes(ref) {
      const { response, mesh } = await runtimeResponse(ref)
      const reader = response.body?.getReader()
      if (!reader) throw Error('Mesh missing')
      const chunks: Uint8Array[] = []
      let total = 0
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          total += value.byteLength
          if (total > MAX_MESH_BYTES) throw Error('Mesh exceeds budget')
          chunks.push(value)
        }
      } finally { await reader.cancel() }
      const bytes = Buffer.concat(chunks, total)
      if (createHash('sha256').update(bytes).digest('hex') !== mesh.sha256) throw Error('Mesh digest mismatch')
      return bytes
    },
    async artCollections(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) throw Error('Artwork catalog unavailable')
      const response = await request(new URL(ART_COLLECTION_PATH, origin), {
        headers: { Authorization: 'Bearer ' + bearer, Accept: 'application/json' },
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      return readArtCollections(response)
    },
    avatarAccount: bearer => account(bearer),
    saveAvatarAccount: (bearer, update) => account(bearer, update),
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
    async defaultLocation(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const rows = await get('/api/dreams?dreamType=LOCATION&take=50', bearer)
      const row = (Array.isArray(rows) ? rows : []).find(row => row && Number.isSafeInteger(row.id) && row.id > 0 &&
        row.dreamType === 'LOCATION' && row.isActive === true && row.isMature === false)
      return row ? row.id : null
    },
    async playerAppearance(bearer) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3) return null
      const receipt = await get('/api/users/me/holodeck-avatar', bearer)
      try { return parseAccountAppearance(receipt) } catch { return null }
    },
    async characterName(bearer, characterId) {
      if (!bearer || bearer.length > 8192 || bearer.split('.').length !== 3 ||
          !Number.isSafeInteger(characterId) || characterId < 1) return null
      const row = await get('/api/characters/' + characterId, bearer)
      if (row?.id !== characterId || row.isActive !== true || row.isMature !== false ||
          typeof row.name !== 'string') return null
      const name = row.name.trim()
      return name.length > 0 && name.length <= 100 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) ? name : null
    },
    async authorize(bearer, ref) {
      if (ref.kind === 'asset') {
        try {
          const { response } = await runtimeResponse(ref)
          await response.body?.cancel()
          return true
        } catch { return false }
      }
      if (!Number.isSafeInteger(ref.id) || ref.id < 1) return false
      const path = ref.kind === 'location'
        ? '/api/dreams/' + ref.id : '/api/characters/' + ref.id
      const row = await get(path, bearer)
      return row?.id === ref.id && row.isActive === true && row.isMature === false &&
        (ref.kind !== 'location' || row.dreamType === 'LOCATION')
    },
  }
}
