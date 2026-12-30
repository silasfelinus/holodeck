import type { CinemaFrame } from './cinemaScreen'
import { MediaPlayback } from './mediaPlayback'
import { chooseMode, isImmersive } from './stereoVideo'
import type { StereoMode } from './stereoVideo'

export type PocketClipChoice = { library: string; item: string; title: string; stereo?: StereoMode }
type Access = { origin: string; bearer: string }
type Selection = PocketClipChoice & { access: Access; scope: string; playback: MediaPlayback; video?: HTMLVideoElement; renew?: number }
export type PocketClipState = 'unavailable' | 'select' | 'choose' | 'opening' | 'paused' | 'playing'

/** An explicitly chosen clip, private to the current viewer and never on the main transport. */
export class PocketClip {
  private selection?: Selection
  private opening = false
  private choosing = false
  private scope?: string
  private access?: Access

  constructor(private readonly allows: (library: string) => boolean) {}

  private valid(clip: Selection) {
    return !!this.scope && clip.scope === this.scope && clip.access.bearer === this.access?.bearer &&
      clip.access.origin === this.access.origin && this.allows(clip.library)
  }

  updateAccess(scope: string | undefined, access?: Access) {
    if (this.scope !== scope || this.access?.origin !== access?.origin || this.access?.bearer !== access?.bearer) this.stop()
    this.scope = scope
    this.access = access
    if (this.selection && !this.valid(this.selection)) this.stop()
  }

  get state(): PocketClipState {
    if (!this.scope || !this.access) return 'unavailable'
    if (this.choosing) return 'choose'
    return this.selection?.video ? this.selection.video.paused ? 'paused' : 'playing' : this.opening ? 'opening' : 'select'
  }

  choose() {
    if (this.choosing) { this.choosing = false; return false }
    if (!this.scope || !this.access || this.opening || this.selection) return false
    this.choosing = true; return true
  }

  // Return false only when this is not an explicit Pocket pick. A rejected Pocket
  // pick must never cascade into replacing the main film.
  async pick({ library, item, title, stereo }: PocketClipChoice): Promise<boolean> {
    if (!this.choosing) return false
    this.choosing = false
    const access = this.access, scope = this.scope, mode = chooseMode(undefined, stereo, title).mode
    if (!scope || !access || this.opening || !this.allows(library) || isImmersive(mode)) return true
    let playback: MediaPlayback
    try { playback = new MediaPlayback(access.origin, () => access.bearer) }
    catch { return true }
    const clip: Selection = this.selection = { library, item, title: '', stereo: mode, scope, access, playback }
    this.opening = true
    try {
      const grant = await playback.open(library, item)
      if (this.selection !== clip || !this.valid(clip) || !grant.mime.startsWith('video/')) return true
      const video = clip.video = document.createElement('video')
      video.crossOrigin = 'use-credentials'
      video.playsInline = video.muted = video.defaultMuted = true
      video.preload = 'metadata'
      video.addEventListener('error', () => { if (this.selection === clip) this.stop() }, { once: true })
      video.addEventListener('ended', () => { if (this.selection === clip) this.stop() }, { once: true })
      this.scheduleRenewal(clip, grant.expiresAt)
      video.src = grant.url
      void video.play().catch(() => {}) // A separate Play button handles blocked autoplay.
      return true
    } catch { return true }
    finally {
      this.opening = false
      if (!clip.video || this.selection !== clip || !this.valid(clip)) {
        if (this.selection === clip) this.stop()
        await playback.close().catch(() => {}) // Covers a grant arriving after stow or sign-out.
      }
    }
  }

  get frame(): CinemaFrame | undefined {
    const clip = this.selection, source = clip?.video
    return clip && source && this.valid(clip) && source.readyState >= 2 && source.videoWidth > 0
      ? { source, width: source.videoWidth, height: source.videoHeight, fit: 'contain', zoom: 1, caption: clip.stereo?.layout === 'mono' ? 'Pocket clip · muted' : 'Pocket clip · one eye · muted', stereo: clip.stereo }
      : undefined
  }

  toggle() {
    const clip = this.selection, video = clip?.video
    if (!clip || !video || !this.valid(clip)) return
    if (video.paused) void video.play().catch(() => {})
    else video.pause()
  }

  private scheduleRenewal(clip: Selection, expiresAt: number) {
    clip.renew = window.setTimeout(async () => {
      if (this.selection !== clip || !this.valid(clip)) return
      try {
        const renewed = await clip.playback.renew()
        if (this.selection === clip && this.valid(clip)) this.scheduleRenewal(clip, renewed)
      } catch { if (this.selection === clip) this.stop() }
    }, Math.min(180_000, Math.max(10_000, expiresAt - Date.now() - 60_000)))
  }

  stop() {
    this.choosing = false
    const clip = this.selection
    this.selection = undefined
    if (!clip) return
    window.clearTimeout(clip.renew)
    const video = clip.video
    if (video) { video.pause(); video.removeAttribute('src'); video.load() }
    void clip.playback.close().catch(() => {})
  }
}
