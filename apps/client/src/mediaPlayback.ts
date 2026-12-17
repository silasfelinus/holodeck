import { serviceOrigin } from './roomConnection'

type Grant = { path: string; expiresAt: number; mime: string }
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
    if (!response.ok) throw new Error('Media session unavailable')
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
    return { url: this.origin + result.path, mime: result.mime, expiresAt: result.expiresAt, fallbackAvailable: result.fallbackAvailable === true }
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
