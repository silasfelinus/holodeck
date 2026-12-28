import type { MediaPlayback } from './mediaPlayback'

type Clip = { video: HTMLVideoElement; url: string; start: number }
type Request = { controller: AbortController; began: number; clip?: Clip }

// Keep at most two upcoming decoded windows (plus the one on screen).
const MAX_STAGED = 2
const endOf = (clip: Clip) => clip.start + clip.video.duration

/** The original is always audible and owns the timeline. A separate, muted
 * decoder supplies only the cinema picture, and only while it can keep up. */
export class LiveDepthMovie {
  private grant?: MediaPlayback
  private active?: Clip
  private readonly staged: Clip[] = []
  private request?: Request
  private retryAt = 0
  private startupLeadSeconds = 0.8
  note = ''
  private readonly original: HTMLVideoElement
  constructor(original: HTMLVideoElement) {
    this.original = original
    for (const event of ['pause', 'seeking', 'waiting', 'ended', 'emptied', 'error', 'ratechange']) {
      original.addEventListener(event, () => this.reset())
    }
  }
  get enabled() { return !!this.grant }
  get pending() { return !!this.request && !this.active }
  enable(grant: MediaPlayback) { this.disable(); this.grant = grant }
  disable() { this.grant = undefined; this.startupLeadSeconds = 0.8; this.reset() }
  private release(clip?: Clip) {
    if (!clip) return
    clip.video.pause(); clip.video.removeAttribute('src'); clip.video.load()
    URL.revokeObjectURL(clip.url)
  }
  private cancel() {
    const request = this.request
    this.request = undefined
    request?.controller.abort()
    this.release(request?.clip)
  }
  private reset() {
    this.cancel()
    this.release(this.active)
    for (const clip of this.staged.splice(0)) this.release(clip)
    this.active = undefined
    this.retryAt = 0; this.note = ''
  }
  frame(now = performance.now()): HTMLVideoElement | undefined {
    const grant = this.grant, original = this.original
    if (!grant?.canDepthMovie) { if (grant) this.disable(); return }
    if (original.paused || original.seeking || original.ended || original.readyState < 3 || original.playbackRate !== 1) return
    const time = original.currentTime
    if (!Number.isFinite(time) || time < 0) return
    if (this.request && now - this.request.began > 38_000) {
      this.cancel()
      this.retryAt = now + 2000
      this.note = '3D is catching up. Still in 2D.'
    }
    while (this.staged[0] && time >= this.staged[0].start) {
      this.release(this.active)
      this.active = this.staged.shift()
    }
    let result: HTMLVideoElement | undefined
    if (this.active) {
      const { start, video } = this.active, offset = time - start
      if (offset < 0 || offset >= video.duration - 1/48 || video.error) {
        this.release(this.active); this.active = undefined
      } else if (Math.abs(video.currentTime - offset) > 0.15) {
        if (!video.seeking) video.currentTime = offset
      } else if (!video.seeking && video.readyState >= 2) {
        if (video.paused && !video.ended) void video.play().catch(() => {})
        else if (!video.ended) result = video
      }
    }
    const bufferedTail = this.staged.at(-1) ?? this.active
    // Once a chain exists, append at its tail. Jumping to the measured latency
    // from the cold request would skip movie time even with a fast warm worker.
    const next = bufferedTail && endOf(bufferedTail) > time
      ? endOf(bufferedTail) : time + this.startupLeadSeconds
    if (this.staged.length < MAX_STAGED && !this.request && now >= this.retryAt && next <= 86399.999 &&
        (!Number.isFinite(original.duration) || next < original.duration - 0.2)) {
      void this.fetch(grant, Math.round(next * 1000) / 1000, now)
    }
    return result
  }
  private async fetch(grant: MediaPlayback, start: number, now: number) {
    const request: Request = { controller: new AbortController(), began: now }
    this.request = request
    const signal = request.controller.signal
    const current = () => this.request === request && !signal.aborted && this.grant === grant && grant.canDepthMovie
    try {
      const blob = await grant.depthMovie(start, signal)
      if (!current()) return
      const video = document.createElement('video')
      video.muted = video.defaultMuted = true; video.playsInline = true; video.preload = 'auto'
      request.clip = { video, url: URL.createObjectURL(blob), start }
      await new Promise<void>((resolve, reject) => {
        const finish = (ok: boolean) => {
          video.removeEventListener('loadeddata', loaded); video.removeEventListener('error', failed)
          signal.removeEventListener('abort', failed)
          if (ok) resolve(); else reject(Error('Clip unavailable'))
        }
        const loaded = () => finish(true), failed = () => finish(false)
        video.addEventListener('loadeddata', loaded); video.addEventListener('error', failed)
        signal.addEventListener('abort', failed, { once: true })
        video.src = request.clip!.url
      })
      if (!current()) return
      if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 2.1 ||
          video.videoWidth !== 1280 || video.videoHeight !== 360) throw Error('Clip unavailable')
      // Use measured latency only when acquiring or recovering a chain.
      this.startupLeadSeconds = Math.min(34, Math.max(0.8, (performance.now() - request.began) / 1000 + 0.35))
      if (this.original.currentTime >= start + video.duration - 0.09) throw Error('Clip unavailable')
      this.staged.push(request.clip); request.clip = undefined
      this.note = ''
    } catch (error) {
      if (current()) {
        this.note = (error as { status?: number }).status === 503
          ? '3D is busy or unavailable. Still in 2D.' : '3D is catching up. Still in 2D.'
        this.retryAt = performance.now() + 2000
      }
    } finally {
      if (this.request === request) { this.request = undefined; this.release(request.clip) }
    }
  }
}
