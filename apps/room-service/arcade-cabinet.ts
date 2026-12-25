import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { cabinetFor, parseCabinetVisual } from '../../packages/scene-protocol/arcade-bank.ts'
import type { CabinetVisual } from '../../packages/scene-protocol/arcade-bank.ts'

const PILOT = 'dune-digger-dash'
const SHELL_BYTES = 44_304
const SHELL_SHA = 'd71ddb4253a0332549dfceed414454119ce36a989276501f0af7c972a2c07c20'
const PICTURE_LIMIT = 4 * 1024 * 1024
type Part = 'shell' | 'left' | 'right'
export const parseCabinetPart = (value: unknown): Part | null =>
  value === 'shell' || value === 'left' || value === 'right' ? value : null

export class CabinetUnavailable extends Error {
  readonly status: 403 | 404 | 502
  constructor(status: 403 | 404 | 502) { super('Cabinet asset unavailable'); this.status = status }
}

/** Art and binary files never enter the public static tree. The source registry gates every read. */
export function arcadeCabinetHost(root: string, source: string, fetcher = fetch) {
  const base = new URL(source)
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('Invalid Arcade source origin')
  return async (bearer: string, part: Part): Promise<{ contentType: string; bytes: Uint8Array }> => {
    const request = (path: string) => fetcher(new URL(path, base), {
      headers: { Authorization: 'Bearer ' + bearer }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
    })
    const registry = await request('/api/arcade/exterior-art')
    if (registry.status === 401 || registry.status === 403) throw new CabinetUnavailable(403)
    if (!registry.ok) throw new CabinetUnavailable(502)
    const { success, data } = await registry.json()
    const pair = data?.[PILOT]
    if (success !== true || !Number.isSafeInteger(pair?.left) || !Number.isSafeInteger(pair?.right) || pair.left <= 0 || pair.right <= 0 || pair.left === pair.right) throw new CabinetUnavailable(502)
    if (part === 'shell') return readCabinetShell(root)
    return readCabinetPicture(await request('/api/art/images/' + pair[part] + '/file'))
  }
}

async function readCabinetShell(root: string): Promise<{ contentType: string; bytes: Uint8Array }> {
  const file = await open(join(root, 'arcade', 'cabinet.glb'), 'r').catch(() => null)
  if (!file) throw new CabinetUnavailable(404)
  try {
    if ((await file.stat()).size !== SHELL_BYTES) throw new CabinetUnavailable(404)
    const bytes = Buffer.alloc(SHELL_BYTES)
    const { bytesRead } = await file.read(bytes, 0, SHELL_BYTES, 0)
    if (bytesRead !== SHELL_BYTES || createHash('sha256').update(bytes).digest('hex') !== SHELL_SHA) throw new CabinetUnavailable(404)
    return { contentType: 'model/gltf-binary', bytes }
  } finally { await file.close() }
}

async function readCabinetPicture(response: Response): Promise<{ contentType: string; bytes: Uint8Array }> {
  if (response.status === 401 || response.status === 403) throw new CabinetUnavailable(403)
  if (!response.ok || !response.body) throw new CabinetUnavailable(404)
  const contentType = response.headers.get('content-type')?.split(';')[0]
  if (contentType !== 'image/webp' && contentType !== 'image/png' && contentType !== 'image/jpeg') throw new CabinetUnavailable(502)
  const bytes = Buffer.alloc(PICTURE_LIMIT)
  const reader = response.body.getReader()
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (size + value.byteLength > bytes.length) throw new CabinetUnavailable(502)
      bytes.set(value, size); size += value.byteLength
    }
  } finally { await reader.cancel().catch(() => {}) }
  if (!size) throw new CabinetUnavailable(502)
  return { contentType, bytes: bytes.subarray(0, size) }
}

export function publicArcadeCabinetHost(root: string, source: string, fetcher = fetch) {
  const base = new URL(source)
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('Invalid Arcade source origin')
  return async (input: CabinetVisual | Part): Promise<{ contentType: string; bytes: Uint8Array }> => {
    const visual = typeof input === 'string' ? parseCabinetVisual(input) : input
    if (!visual || (visual.part !== 'shell' && !cabinetFor(visual.slug))) throw new CabinetUnavailable(404)
    if (visual.part === 'shell') return readCabinetShell(root)
    const response = await fetcher(new URL('/api/arcade/cabinet-art/' + visual.slug + '/' + visual.part, base), {
      redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(10_000),
    })
    if (response.ok && response.headers.get('content-type')?.split(';')[0] !== 'image/webp') throw new CabinetUnavailable(502)
    return readCabinetPicture(response)
  }
}
