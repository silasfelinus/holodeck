import type { CinemaFrame } from './cinemaScreen'

export type GuestChannel = 'watch' | 'listen'
export type GuestOffer = { handle: string; kind: 'audio' | 'video' | 'image'; revision: number; playing: boolean; position: number; at: number }
export type GuestPresentationEvent = { type: 'guest-presentation'; channel: GuestChannel; state: GuestOffer | null }
export function parseGuestPresentation(input: unknown): GuestPresentationEvent {
  const frame = input as GuestPresentationEvent
  const deny = () => { throw Error('Invalid guest presentation') }
  if (!frame || frame.type !== 'guest-presentation' || !['watch', 'listen'].includes(frame.channel) ||
      Object.keys(frame).length !== 3 || !Object.hasOwn(frame, 'state')) return deny()
  if (frame.state === null) return frame
  const s = frame.state
  if (!s || Object.keys(s).length !== 6 || typeof s.handle !== 'string' || !/^[0-9a-f]{32}$/.test(s.handle) ||
      !['image', 'video', 'audio'].includes(s.kind) || (frame.channel === 'listen' && s.kind !== 'audio') ||
      !Number.isSafeInteger(s.revision) || s.revision < 1 || typeof s.playing !== 'boolean' ||
      !Number.isFinite(s.at) || !Number.isFinite(s.position) || s.position < 0 || s.position > 86400) return deny()
  return frame
}
export type OpenGuestPresentation = (handle: string, signal: AbortSignal) => Promise<{ url: string; expiresAt: number }>

export class GuestPresentation {
  private offers: Partial<Record<GuestChannel, GuestOffer & { heardAt: number }>> = {}
  private active?: GuestChannel
  private loaded?: string
  private abort?: AbortController
  private retry?: number
  private video = document.createElement('video')
  private image = document.createElement('img')
  private panel = document.querySelector<HTMLElement>('#guest-presentation')!
  private status = document.querySelector<HTMLElement>('#guest-presentation-status')!
  private watch = document.querySelector<HTMLButtonElement>('#guest-presentation-watch')!
  private listen = document.querySelector<HTMLButtonElement>('#guest-presentation-listen')!
  private leave = document.querySelector<HTMLButtonElement>('#guest-presentation-leave')!

  constructor(private open: OpenGuestPresentation) {
    this.video.crossOrigin = this.image.crossOrigin = 'use-credentials'
    this.video.playsInline = true
    this.video.preload = 'auto'
    this.video.hidden = this.image.hidden = true
    this.image.alt = 'Photo from the room host'
    this.panel.append(this.video, this.image)
    this.watch.onclick = () => { this.join('watch') }
    this.listen.onclick = () => { this.join('listen') }
    this.leave.onclick = () => this.stop()
    this.video.onloadedmetadata = () => this.align()
    this.video.onwaiting = () => { if (this.active) this.status.textContent = 'Opening what the host is playing…' }
    this.video.onerror = this.image.onerror = () => {
      if (!this.active) return
      this.stop()
      this.status.textContent = 'The room presentation is not available.'
    }
  }
  get canWatch() { return !!this.offers.watch }
  get showing() {
    const state = this.active && this.offers[this.active]
    return state && state.kind !== 'audio' ? 'presentation:' + state.handle : null
  }
  cinemaFrame(): CinemaFrame | undefined {
    const s = this.active && this.offers[this.active]
    if (!s || this.loaded !== s.handle) return
    if (s.kind === 'video' && this.video.readyState >= 2 && this.video.videoWidth)
      return { source: this.video, width: this.video.videoWidth, height: this.video.videoHeight, fit: 'contain', zoom: 1 }
    if (s.kind === 'image' && this.image.complete && this.image.naturalWidth)
      return { source: this.image, width: this.image.naturalWidth, height: this.image.naturalHeight, fit: 'contain', zoom: 1 }
  }
  receive(frame: GuestPresentationEvent | null) {
    if (!frame) { this.offers = {}; this.stop(); return }
    const old = this.offers[frame.channel]
    if (!frame.state) {
      delete this.offers[frame.channel]
      if (this.active === frame.channel) this.stop()
    } else {
      if (old?.handle === frame.state.handle && old.revision >= frame.state.revision) return
      this.offers[frame.channel] = { ...frame.state, heardAt: performance.now() }
      if (this.active === frame.channel) {
        if (this.loaded !== frame.state.handle) { if (old?.handle !== frame.state.handle) this.load() }
        else this.align()
      }
    }
    this.render()
  }
  join(channel: GuestChannel) {
    if (!this.offers[channel]) return false
    if (this.active === channel && this.loaded === this.offers[channel]?.handle) this.align()
    else { this.active = channel; this.load() }
    this.render()
    return true
  }
  private align() {
    const s = this.active && this.offers[this.active]
    if (!s || s.kind === 'image' || s.handle !== this.loaded || this.video.readyState < 1) return
    const pos = s.position + (s.playing ? Math.max(0, performance.now() - s.heardAt) / 1000 : 0)
    const target = Math.min(Number.isFinite(this.video.duration) ? this.video.duration : 86400, pos)
    if (Math.abs(target - this.video.currentTime) > (s.playing ? 0.35 : 0.07)) this.video.currentTime = target
    if (s.playing) {
      void this.video.play().then(() => {
        if (this.loaded === s.handle) this.status.textContent = 'Following the room host'
      }).catch(() => {
        if (this.loaded === s.handle) this.status.textContent = 'Press the presentation button again to enable playback.'
      })
    } else { this.video.pause(); this.status.textContent = 'Paused by the room host' }
  }
  private load(renew = false) {
    if (!renew) this.clear()
    else { this.abort?.abort(); window.clearTimeout(this.retry) }
    const offer = this.active && this.offers[this.active]
    if (!offer) return
    const controller = this.abort = new AbortController()
    if (!renew) this.status.textContent = 'Opening the room presentation…'
    void this.open(offer.handle, controller.signal).then(({ url, expiresAt }) => {
      if (controller.signal.aborted || !this.active || this.offers[this.active]?.handle !== offer.handle) return
      this.loaded = offer.handle
      if (offer.kind === 'image') {
        this.image.hidden = false
        if (this.image.src !== url) this.image.src = url
        this.status.textContent = 'Following the room host'
      } else {
        this.video.hidden = offer.kind !== 'video'
        if (this.video.src !== url) this.video.src = url
        this.align()
      }
      this.retry = window.setTimeout(() => this.load(true), Math.max(5000, expiresAt - Date.now() - 15_000))
    }).catch(() => {
      if (controller.signal.aborted) return
      this.stop()
      this.status.textContent = 'The room presentation is no longer available.'
    })
  }
  private clear() {
    this.abort?.abort(); this.abort = undefined
    window.clearTimeout(this.retry)
    this.loaded = undefined
    this.video.pause(); this.video.removeAttribute('src'); this.video.load(); this.video.hidden = true
    this.image.removeAttribute('src'); this.image.hidden = true
  }
  private stop() { this.active = undefined; this.clear(); this.status.textContent = ''; this.render() }
  private render() {
    this.watch.hidden = !this.offers.watch
    this.listen.hidden = !this.offers.listen
    this.leave.hidden = !this.active
    this.panel.hidden = this.watch.hidden && this.listen.hidden
  }
}
