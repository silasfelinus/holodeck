import { readModelBytes } from './modelFormat'
import type { ModelAccess, ModelSource } from './modelFormat'

// Exact reviewed Blender pilot only; asset IDs must come from the private catalog,
// not names, a query parameter, a public room set or an arbitrary caller-provided URL.
const PILOT_BYTES = 217852
const PILOT_SHA256 = '4719eeb6dba44f958ed1c123b7d96baa1f71fdde17dba8195cb9e33921929676'
const ID = /^[a-zA-Z0-9_-]{1,128}$/
export type SunsetAssetGrant = Readonly<{ access: ModelAccess; item: ModelSource }>

export async function readPrivateTsunamona(grant: SunsetAssetGrant, fetcher: typeof fetch = fetch) {
  const { access, item } = grant
  if (!access.bearer || item.bytes !== PILOT_BYTES || !item.name.toLowerCase().endsWith('.glb') ||
      !ID.test(item.library) || !ID.test(item.item)) return null
  try {
    const origin = new URL(access.origin)
    if (!['http:', 'https:'].includes(origin.protocol) || origin.origin !== access.origin) return null
    const bytes = await readModelBytes(access, item, fetcher)
    if (!bytes) return null
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    const hex = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('')
    return hex === PILOT_SHA256 ? bytes : null
  } catch { return null }
}
