import { serviceOrigin } from './roomConnection'

type Grant = { path: string; expiresAt: number; mime: string; depthPhotoAvailable?: boolean; depthMovieAvailable?: boolean }
export { mediaRefused } from './mediaRefused'
const pathPattern = /^\/media\/playback\/[0-9a-f]{32}$/
export class MediaPlayback {
  private origin: string
  private grant?: Grant
  constructor(endpoint: string, private readonly bearer: () => string) {
    this.origin = serviceOrigin(endpoint)
    if (!this.origin.startsWith('https:')) throw new Error('Secure media service required')
  }
  private async post(path: string) {
    const response = await fetch(this.origin + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + this.bearer() },
      credentials: 'include', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw Object.assign(new Error('Media session unavailable'), { status: response.status })
    return await response.json()
  }
  async open(libraryId: string, itemId: string, compatible = false) {
    if (this.grant) throw new Error('Close the current media session first')
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(libraryId) || !/^[0-9a-f]{64}$/.test(itemId))
      throw new Error('Invalid media selection')
    return this.openPath('/media/libraries/' + libraryId + '/items/' + itemId + (compatible ? '/playback-compatible' : '/playback'))
  }
  async openShared(sessionId: string, peerId: string) {
    if (this.grant || !/^[0-9a-f]{32}$/.test(sessionId) || !/^[0-9a-f]{32}$/.test(peerId))
      throw new Error('Invalid shared media selection')
    return this.openPath('/media/shared/' + sessionId + '/' + peerId + '/playback')
  }
  private async openPath(path: string) {
    const result = await this.post(path)
    if (typeof result.path !== 'string' || !pathPattern.test(result.path) ||
        typeof result.mime !== 'string' || !/^(audio|video|image)\/[a-z0-9.-]+$/.test(result.mime) ||
        !Number.isSafeInteger(result.expiresAt)) throw new Error('Invalid media session')
    this.grant = result
    return { url: this.origin + result.path, mime: result.mime, expiresAt: result.expiresAt,
      previewUrl: result.previewAvailable === true && result.mime.startsWith('image/') ? this.origin + result.path + '/preview' : undefined,
      fallbackAvailable: result.fallbackAvailable === true, convertible: result.convertible === true }
  }
  /** Full-length compatibility stream of a private film; `streamUrl(t)` starts it at t seconds. */
  async openConverted(libraryId: string, itemId: string, format: 'mp4' | 'webm' = 'mp4') {
    if (this.grant) throw new Error('Close the current media session first')
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(libraryId) || !/^[0-9a-f]{64}$/.test(itemId)) throw new Error('Invalid media selection')
    const result = await this.post('/media/libraries/' + libraryId + '/items/' + itemId + (format === 'webm' ? '/playback-converted-webm' : '/playback-converted'))
    if (typeof result.path !== 'string' || !pathPattern.test(result.path) || result.mime !== (format === 'webm' ? 'video/webm' : 'video/mp4') || result.converted !== true ||
        typeof result.duration !== 'number' || !(result.duration > 0) || result.duration > 86400 ||
        !Number.isSafeInteger(result.expiresAt)) throw new Error('Invalid media session')
    this.grant = result
    const url = this.origin + result.path
    return { duration: result.duration as number, expiresAt: result.expiresAt as number,
      streamUrl: (t: number) => url + '/stream?t=' + (Math.floor(Math.max(0, Math.min(t, result.duration - 1)) * 1000) / 1000) }
  }
  get canDepthPhoto() { return this.grant?.depthPhotoAvailable === true && this.grant.expiresAt > Date.now() }
  async depthPhoto(signal: AbortSignal) {
    const grant = this.grant, cap = 3 * 1024 * 1024
    if (!grant || !this.canDepthPhoto) throw Error('Photo depth unavailable')
    const response = await fetch(this.origin + grant.path + '/depth-photo', {
      method: 'POST', headers: { Authorization: 'Bearer ' + this.bearer() },
      credentials: 'include', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]),
    })
    const size = Number(response.headers.get('Content-Length'))
    if (!response.ok || response.headers.get('Content-Type') !== 'image/png' ||
        !Number.isSafeInteger(size) || size < 45 || size > cap || !response.body) {
      await response.body?.cancel().catch(() => {})
      throw Object.assign(new Error('Photo depth unavailable'), { status: response.status })
    }
    const reader = response.body.getReader(), data = new Uint8Array(size)
    let at = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (at + value.length > size) throw Error('Photo depth unavailable')
        data.set(value, at); at += value.length
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
    if (signal.aborted || at !== size || this.grant !== grant || !this.canDepthPhoto) throw Error('Photo depth unavailable')
    return new Blob([data], { type: 'image/png' })
  }
  get canDepthMovie() {
    return this.grant?.depthMovieAvailable === true && this.grant.mime.startsWith('video/') && this.grant.expiresAt > Date.now()
  }
  async depthMovie(t: number, signal: AbortSignal) {
    const grant = this.grant, cap = 3 * 1024 * 1024
    if (!grant || !this.canDepthMovie || !Number.isFinite(t) || t < 0 || t > 86399.999)
      throw Error('Movie depth unavailable')
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(8000)])
    const response = await fetch(this.origin + grant.path + '/depth-movie?t=' + t.toFixed(3), {
      method: 'POST', headers: { Authorization: 'Bearer ' + this.bearer() },
      credentials: 'include', cache: 'no-store', redirect: 'error', signal: requestSignal,
    })
    const size = Number(response.headers.get('Content-Length'))
    if (!response.ok || response.headers.get('Content-Type') !== 'video/mp4' ||
        !Number.isSafeInteger(size) || size < 32 || size > cap || !response.body) {
      await response.body?.cancel().catch(() => {})
      throw Object.assign(new Error('Movie depth unavailable'), { status: response.status })
    }
    const reader = response.body.getReader(), data = new Uint8Array(size)
    let at = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (at + value.length > size) throw Error('Movie depth unavailable')
        data.set(value, at); at += value.length
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
    if (requestSignal.aborted || at !== size || this.grant !== grant || !this.canDepthMovie)
      throw Error('Movie depth unavailable')
    return new Blob([data], { type: 'video/mp4' })
  }
  async renew() {
    if (!this.grant) throw new Error('No active media session')
    const grant = this.grant
    const result = await this.post(grant.path + '/renew')
    if (!Number.isSafeInteger(result.expiresAt) || this.grant !== grant) throw new Error('Invalid media renewal')
    grant.expiresAt = result.expiresAt
    return grant.expiresAt
  }
  async close() {
    const grant = this.grant
    this.grant = undefined
    if (grant) await this.post(grant.path + '/revoke')
  }
}
