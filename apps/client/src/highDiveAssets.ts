import { HIGH_DIVE_ASSETS, HIGH_DIVE_ASSET_PREFIX, type HighDiveAsset } from '../../../packages/hidden-worlds/high-dive-assets.ts'
import { defaultEndpoint, rememberedSession } from './krSignIn.ts'

// Only the deployment's trusted origin gets a bearer, never a remembered/custom room URL.
export function managedHighDiveAssets() {
  try {
    const token = rememberedSession(window.localStorage)
    const endpoint = defaultEndpoint(undefined, __HOLODECK_ROOM_SERVICE__, location, __HOLODECK_PUBLIC_HOSTS__)
    if (!token || !endpoint) return undefined
    return async (ids: readonly HighDiveAsset[], signal: AbortSignal): Promise<File[]> => Promise.all(ids.map(async id => {
      const asset = HIGH_DIVE_ASSETS[id]
      const response = await fetch(new URL(HIGH_DIVE_ASSET_PREFIX + id, endpoint), {
        headers: { Authorization: 'Bearer ' + token }, credentials: 'omit', redirect: 'error',
        cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      })
      if (!response.ok || !response.body) throw Error('Rehearsal asset unavailable')
      const bytes = new Uint8Array(asset.size)
      const reader = response.body.getReader()
      let offset = 0
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          if (offset + value.length > bytes.length) throw Error('Rehearsal asset size mismatch')
          bytes.set(value, offset)
          offset += value.length
        }
        if (offset !== bytes.length) throw Error('Rehearsal asset size mismatch')
      } finally {
        await reader.cancel().catch(() => {})
        reader.releaseLock()
      }
      return new File([bytes], asset.name, { type: asset.type })
    }))
  } catch { return undefined }
}
