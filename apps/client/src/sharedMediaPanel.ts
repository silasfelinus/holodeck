import { MatureMedia } from './matureMedia'
import type { CinemaFrame } from './cinemaScreen'
import { RoomAudioMix, DEFAULT_ROOM_VOLUME } from './roomAudioMix'
import { SpatialRoomAudio, roomSpeakerPosition, spatialRoomMix } from './spatialRoomAudio'
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index.ts'
import { MediaPlayback, mediaRefused } from './mediaPlayback'
import type { LibraryTabletAction, MediaTabletAction, MediaTabletState } from './toolkitState'
import { serviceOrigin } from './roomConnection'
import { LiveDepthMovie } from './liveDepthMovie'
import { gifFrames, type GalleryAnimation } from './galleryGif'
import type { TransportState } from './mediaTransport'
import { MediaClock, correction } from './mediaClock'
import { SubtitleTracks } from './subtitles'
import { mediaPosition } from '../../../packages/scene-protocol/media'
import type { MediaCommand, MediaEvent, SharedMediaState } from '../../../packages/scene-protocol/media'
import { FLAT_VIDEO, STEREO_PRESETS, StereoChoices, chooseMode, isImmersive, isFlatVideo, presetLabel, stepPreset } from './stereoVideo'
import type { StereoMode, StereoSource } from './stereoVideo'
import { httpRangeReader, probeStereo } from './stereoMetadata'
import { ComicPages, pagesAround } from './comicPages'
import type { ComicPicture } from './comicPages'
const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
function el<T extends HTMLElement>(id: string): T { return document.getElementById('shared-media-' + id) as T }

function safeStorage() { try { return window.localStorage } catch { return undefined } }
const STEREO_BY_ID = new Map(STEREO_PRESETS.map(preset => [preset.id as string, { layout: preset.layout, projection: preset.projection, swap: false } as StereoMode]))

export class SharedMediaPanel {
  private send: (command: MediaCommand) => boolean
  private auth?: { origin: string; bearer: string }
  private self?: string
  private portableViewerGeneration = 0
  private canHost = false
  private invitation?: string
  private state?: SharedMediaState
  private privateKind?: 'image' | 'video'
  private privateLibrary = ''
  private privateItem = ''
  private resumeAt = 0
  // Converted film: the stream restarts at `streamOffset` on every seek, so the
  // film's own time is offset + the element's time.
  private converted?: { duration: number; streamUrl: (t: number) => string }
  private streamOffset = 0
  private convertTried = false
  // An audiobook plays through the same media element as private video. Music has
  // its own player (musicPlayer.ts).
  private privateAudio = false
  private lastProgress = 0
  private audioEndListener?: () => boolean
  /** Play was pressed last, and not pause: the element's own word for it goes with a file it cannot read. */
  private askedToPlay = false
  private filmEndListener?: (library: string, item: string, seconds: number) => boolean
  private progressListener?: (library: string, item: string, seconds: number, duration: number, state: 'playing' | 'paused' | 'stopped') => void
  // An open comic: its pages are the slides, turned by hand and never wrapping round.
  private slideComic = false
  private pageListener?: (page: number, count: number) => void
  // Its pages near the one being read are loaded ahead (comicPages.ts); the grant
  // it was opened with stays, and losing that closes the comic.
  private comicAfter?: string
  private comicPhoto?: { id: string; url: string }
  private comicPages = new ComicPages((library, id, signal) => this.loadComicPage(library, id, signal),
    async (id, blob) => { const source = await createImageBitmap(blob); return { id, source, width: source.width, height: source.height, blob } },
    picture => { if (picture.id === this.slideItems[this.slideIndex]) this.showComicPage() },
    (_id, refused) => {
      if (!this.slideComic || this.privateKind !== 'image') return
      // A slow page is waited for with the comic still open; only a no closes it.
      if (refused) this.mediaFailure('This page would not open. Open the comic again to carry on from here.')
      else this.message('This page is taking a while. Still trying…')
    })
  private slideItems: string[] = []
  private slideLibrary = ''
  private slideIndex = 0
  private slideTimer?: number
  private slideRunning = false
  private slideSeconds = 10
  // Shared slideshow: the host's step waits for the room's confirmed state.
  private sharedStep = false
  private browsePending = false
  private accepted = false
  private pending = false
  private playback?: MediaPlayback
  private epoch = 0
  private browseEpoch = 0
  private clock = new MediaClock()
  private probe?: { nonce: string; sent: number }
  private renew?: number
  private ticker?: number
  private probeTicker?: number
  private offset = 0
  private nextOffset: number | null = null
  private revision?: string
  private video = el<HTMLVideoElement>('video')
  private depthMovie = new LiveDepthMovie(this.video)
  private image = el<HTMLImageElement>('image')
  private cinema = el<HTMLInputElement>('cinema')
  private fit = el<HTMLButtonElement>('cinema-fit')
  private zoom = el<HTMLButtonElement>('cinema-zoom')
  private fullscreen = el<HTMLButtonElement>('cinema-fullscreen')
  private photoQuality = document.createElement('button')
  private gifRequest?: AbortController
  private gifAnimation?: GalleryAnimation & { since: number }
  private photoFailed = false
  private photoOriginal?: string
  private photoPreview?: string
  private photoWarm?: AbortController
  private photoWarmedEpoch = -1
  private subtitleButton = el<HTMLButtonElement>('subtitles')
  private subtitles = new SubtitleTracks(this.video, path => this.get(path), () => this.controls())
  private cinemaStatus = el('cinema-status')
  private cinemaFit: 'contain' | 'cover' = 'contain'
  // 3D and 180°/360° video (t-030): the viewer's pick per film, kept on this
  // device; otherwise the file's own 3D description; otherwise a title hint.
  private stereoChoices = new StereoChoices(safeStorage())
  private stereoKey = ''
  private stereoTitle = ''
  private stereoFile?: StereoMode
  private stereoNote = ''
  private leftCinema = false
  private backToRoom = document.querySelector<HTMLButtonElement>('#holodeck-return')!
  private stereoMode: StereoMode = FLAT_VIDEO
  private stereoSource: StereoSource = 'none'
  private stereoEpoch = 0
  private stereoSelect = el<HTMLSelectElement>('stereo')
  private stereoSwap = el<HTMLButtonElement>('stereo-swap')
  private recenterListener?: () => void
  private cinemaZoom = 1
  private status = el('status')
  private title = el('title')
  private libraries = el<HTMLSelectElement>('library')
  private items = el<HTMLSelectElement>('item')
  private kind = el<HTMLSelectElement>('kind')
  private query = el<HTMLInputElement>('query')
  private search = el<HTMLButtonElement>('search')
  private more = el<HTMLButtonElement>('more')
  private create = el<HTMLButtonElement>('create')
  private view = el<HTMLButtonElement>('private-view')
  private slidePrevious = el<HTMLButtonElement>('slide-previous')
  private slideNext = el<HTMLButtonElement>('slide-next')
  private slideAuto = el<HTMLButtonElement>('slide-auto')
  private slideInterval = el<HTMLButtonElement>('slide-interval')
  private slideStatus = el('slide-status')
  private join = el<HTMLButtonElement>('join')
  private leave = el<HTMLButtonElement>('leave')
  private play = el<HTMLButtonElement>('play')
  private pause = el<HTMLButtonElement>('pause')
  private seek = el<HTMLButtonElement>('seek')
  private position = el<HTMLInputElement>('position')
  private mute = el<HTMLInputElement>('mute')
  private volume = el<HTMLInputElement>('volume')
  private duck = el<HTMLInputElement>('duck')
  private mixStatus = el('mix-status')
  private spatial = el<HTMLInputElement>('spatial')
  private spatialStatus = el('spatial-status')
  private spatialGraph = new SpatialRoomAudio(this.video)
  private spatialEpoch = 0
  private listener: Pose | null = null
  private speaker: Vec3 | null = null
  private lastSpatialSample = -Infinity
  private attenuation = 1
  private pan = 0
  private mixer = new RoomAudioMix()
  private speechActive = false
  private ducked = false
  private enable = el<HTMLButtonElement>('enable')
  private transfer = el<HTMLButtonElement>('transfer')
  private target = el<HTMLSelectElement>('target')
  private refreshTargets = el<HTMLButtonElement>('targets-refresh')

  constructor(send: (command: MediaCommand) => boolean, private maturity: MatureMedia) {
    let wasEnabled = false, catalogVersion = -1
    maturity.subscribe(() => {
      const toggleChanged = wasEnabled !== maturity.enabled
      if (!toggleChanged && catalogVersion === maturity.catalogVersion) return
      wasEnabled = maturity.enabled; catalogVersion = maturity.catalogVersion
      if (this.state && !maturity.allows(this.state.item.libraryId)) this.mediaFailure('Mature media is off on this device')
      if (this.privateKind && !maturity.allows(this.privateLibrary)) this.closePrivate()
      if (this.self) {
        if (!maturity.allows(this.libraries.value)) this.items.replaceChildren(new Option('Select media', ''))
        if (toggleChanged) void this.loadLibraries()
      }
    })
    this.send = send
    this.video.crossOrigin = 'use-credentials'
    this.image.crossOrigin = 'use-credentials'
    this.video.preload = 'metadata'
    this.video.muted = true
    this.mute.checked = true
    this.volume.value = String(DEFAULT_ROOM_VOLUME)
    this.video.volume = DEFAULT_ROOM_VOLUME
    this.duck.checked = true
    this.spatial.checked = false
    window.addEventListener('pagehide', () => this.spatialGraph.dispose(), { once: true })
    this.spatial.addEventListener('change', () => { void this.toggleSpatial() })
    this.libraries.addEventListener('change', () => { void this.browse(false) })
    this.kind.addEventListener('change', () => { void this.browse(false) })
    this.search.addEventListener('click', () => { void this.browse(false) })
    this.more.addEventListener('click', () => { void this.browse(true) })
    this.items.addEventListener('change', () => this.controls())
    this.create.addEventListener('click', () => {
      if (this.create.disabled || !this.canHost || !this.maturity.allows(this.libraries.value) || !slug.test(this.libraries.value) || !opaque.test(this.items.value)) return
      this.accepted = true; this.pending = true
      if (this.kind.value === 'image') {
        // The host's loaded photo results become the shared slideshow.
        this.slideLibrary = this.libraries.value
        this.slideItems = [...new Set(Array.from(this.items.options).map(option => option.value).filter(value => opaque.test(value)))].slice(0, 500)
        this.slideIndex = Math.max(0, this.slideItems.indexOf(this.items.value))
      }
      if (!this.send({ type: 'media-create', item: { libraryId: this.libraries.value, itemId: this.items.value } })) this.error('unavailable')
      this.controls()
    })
    this.view.addEventListener('click', () => { if (!this.view.disabled) void this.openPrivate() })
    this.slidePrevious.addEventListener('click', () => { if (!this.slidePrevious.disabled) void this.stepSlide(-1) })
    this.slideNext.addEventListener('click', () => { if (!this.slideNext.disabled) void this.stepSlide(1) })
    this.slideAuto.addEventListener('click', () => {
      if (this.slideAuto.disabled) return
      this.slideRunning = !this.slideRunning; this.scheduleSlide(); this.controls()
    })
    this.slideInterval.addEventListener('click', () => {
      if (this.slideInterval.disabled) return
      const intervals = [5, 10, 20, 30, 60]
      this.slideSeconds = intervals[(intervals.indexOf(this.slideSeconds) + 1) % intervals.length]!
      this.scheduleSlide(); this.controls()
    })
    this.join.addEventListener('click', () => {
      if (this.join.disabled || !this.invitation) return
      this.accepted = true; this.pending = true
      if (!this.send({ type: 'media-join', sessionId: this.invitation })) this.error('unavailable')
      this.controls()
    })
    this.leave.addEventListener('click', () => {
      if (this.privateKind) {
        const invite = this.invitation
        this.clearMedia(); this.invitation = invite; this.controls()
        this.message('Closed private viewing'); return
      }
      const sessionId = this.state?.sessionId ?? this.invitation
      if (sessionId) this.send({ type: 'media-leave', sessionId })
      this.clearMedia()
      this.message('Left shared media')
    })
    this.play.addEventListener('click', () => this.control('play'))
    this.pause.addEventListener('click', () => this.control('pause'))
    this.seek.addEventListener('click', () => {
      const position = this.position.valueAsNumber
      if (Number.isFinite(position) && position >= 0 && position <= 86400) this.control('seek', position)
    })
    this.refreshTargets.addEventListener('click', () => {
      if (!this.state || !this.isHost()) return
      this.clearTargets('Checking eligible members…')
      if (!this.send({ type: 'media-sync', sessionId: this.state.sessionId })) this.error('unavailable')
    })
    this.target.addEventListener('change', () => this.controls())
    this.transfer.addEventListener('click', () => {
      const peerId = this.target.value
      if (!/^[0-9a-f]{32}$/.test(peerId) || !this.state || !this.isHost()) return
      if (!this.send({ type: 'media-control', sessionId: this.state.sessionId, revision: this.state.revision, action: 'transfer', peerId })) {
        this.error('unavailable')
        return
      }
      this.clearTargets('Transfer requested')
    })
    this.mute.addEventListener('change', () => { this.video.muted = this.mute.checked; this.updateMix(this.speechActive) })
    this.volume.addEventListener('input', () => this.updateMix(this.speechActive))
    this.duck.addEventListener('change', () => this.updateMix(this.speechActive))
    this.enable.addEventListener('click', () => {
      if (this.spatialGraph.attached && !this.spatialGraph.running) void this.toggleSpatial(true)
      if (this.privateKind) this.control('play')
      else void this.align(true)
    })
    this.video.addEventListener('loadedmetadata', () => { void this.align() })
    this.video.addEventListener('canplay', () => { void this.align() })
    this.video.addEventListener('waiting', () => { if (this.state) this.message('Buffering; will rejoin the room timeline') })
    this.video.addEventListener('error', () => {
      if (!this.playback) return
      if (this.privateKind === 'video' && !this.privateAudio && !this.converted && !this.convertTried) {
        const library = this.privateLibrary, item = this.privateItem, at = this.video.currentTime, previous = this.playback
        const epoch = ++this.epoch
        this.playback = undefined; this.pending = true
        window.clearTimeout(this.renew)
        void previous.close().catch(() => {})
        this.resumeAt = Math.max(this.resumeAt, at)
        // It was asked to play before anybody knew that it could not.
        void this.openConvertedWith(epoch, library, item).then(opened => { if (opened && this.askedToPlay && epoch === this.epoch) this.control('play') })
        return
      }
      this.mediaFailure('Media unavailable or unsupported')
    })
    this.image.addEventListener('error', () => {
      if (!this.playback) return
      if (this.photoOriginal && this.photoPreview && this.image.src === this.photoPreview) {
        // An unsupported input codec or busy converter must not break playback.
        this.image.src = this.photoOriginal; this.controls(); return
      }
      if (this.privateKind === 'image' && !this.slideComic && this.slideItems.length > 1) {
        this.photoFailed = true; this.slideRunning = false; this.clearDepthPhoto(); this.clearGif()
        this.image.hidden = true; this.scheduleSlide(); this.controls()
        this.message('This slide could not load. Use Next or Previous to continue.')
        return
      }
      this.mediaFailure('Image unavailable')
    })
    this.photoQuality.type = 'button'
    this.photoQuality.hidden = true
    this.photoQuality.id = 'shared-media-photo-quality'
    this.zoom.after(this.photoQuality)
    this.photoQuality.addEventListener('click', () => {
      if (!this.playback || !this.photoOriginal || !this.photoPreview) return
      this.image.src = this.image.src === this.photoPreview ? this.photoOriginal : this.photoPreview
      this.controls()
    })
    this.video.addEventListener('ended', () => {
      if (this.isHost() && this.state?.playing) this.control('pause')
      if (this.privateAudio && this.audioEndListener?.()) return
      if (this.privateKind === 'video' && !this.privateAudio) {
        this.progressListener?.(this.privateLibrary, this.privateItem, this.mediaDuration(), this.mediaDuration(), 'stopped')
        if (this.filmEndListener?.(this.privateLibrary, this.privateItem, this.mediaDuration())) return
      }
      this.message('End of media')
    })
    this.backToRoom.addEventListener('click', () => {
      this.returnToRoom()
      document.getElementById('world')?.focus({ preventScroll: true })
    })
    this.cinema.addEventListener('change', () => {
      if (!this.cinema.checked) { this.depthMovie.disable(); this.stopDepthPhoto() }
      this.leftCinema = !this.cinema.checked
      this.controls()
    })
    this.fit.addEventListener('click', () => { this.cinemaFit = this.cinemaFit === 'contain' ? 'cover' : 'contain'; this.controls() })
    this.zoom.addEventListener('click', () => { this.cinemaZoom = this.cinemaZoom === 2 ? 1 : this.cinemaZoom + 0.5; this.controls() })
    this.subtitleButton.addEventListener('click', () => { if (!this.subtitleButton.disabled) void this.subtitles.cycle() })
    this.stereoSelect.addEventListener('change', () => {
      const value = this.stereoSelect.value
      if (value === 'auto') this.pickStereo(undefined)
      else { const mode = STEREO_BY_ID.get(value); if (mode) this.pickStereo({ ...mode, swap: mode.layout === 'mono' ? false : this.stereoMode.swap }) }
    })
    this.stereoSwap.addEventListener('click', () => { if (!this.stereoSwap.disabled) this.pickStereo({ ...this.stereoMode, swap: !this.stereoMode.swap }) })
    this.fullscreen.addEventListener('click', () => {
      const node = this.kindNow() === 'image' ? this.image : this.video
      if (!this.fullscreen.disabled) void node.requestFullscreen().catch(() => { this.cinemaStatus.textContent = 'Fullscreen unavailable' })
    })
    this.video.addEventListener('timeupdate', () => {
      if (this.privateKind !== 'video') return
      if (document.activeElement !== this.position) this.position.value = String(Math.round(this.mediaTime() * 10) / 10)
      const now = performance.now()
      if (this.progressListener && now - this.lastProgress > 5000) {
        this.lastProgress = now
        this.progressListener(this.privateLibrary, this.privateItem, this.mediaTime(), this.mediaDuration(), this.video.paused ? 'paused' : 'playing')
      }
    })
    this.video.addEventListener('pause', () => {
      if (this.privateKind === 'video') this.progressListener?.(this.privateLibrary, this.privateItem, this.mediaTime(), this.mediaDuration(), 'paused')
    })
    this.video.addEventListener('loadedmetadata', () => {
      if (this.privateKind === 'video' && !this.converted && this.resumeAt > 0 && Number.isFinite(this.video.duration) && this.resumeAt < this.video.duration - 5)
        this.video.currentTime = this.resumeAt
      this.resumeAt = 0
      this.controls()
    })
    this.image.addEventListener('load', () => { this.controls(); this.scheduleSlide(); this.warmNextPhoto() })
    this.controls()
  }
  private photoDepthWanted = false
  private depthRequest?: AbortController
  private depthPicture?: { image: HTMLImageElement; url: string }
  private depthNote = ''
  private depthEligible() {
    const selection = this.privateNow()
    return !!this.auth && !!this.playback?.canDepthPhoto && !this.pending && !this.state &&
      selection?.kind === 'image' && !selection.comic && this.maturity.allows(selection.library)
  }
  private movieDepthEligible() {
    const selection = this.privateNow()
    return !!this.auth && !!this.playback?.canDepthMovie && !this.pending && !this.state && !this.converted &&
      selection?.kind === 'video' && !this.privateAudio && isFlatVideo(this.stereoMode) && this.maturity.allows(selection.library)
  }
  depthView() {
    if (this.movieDepthEligible()) return {
      available: true, active: this.depthMovie.enabled, pending: this.depthMovie.pending,
      note: this.depthMovie.note || (this.depthMovie.pending ? 'Preparing 3D. 2D stays on' : ''),
    }
    const eligible = this.depthEligible()
    return { available: eligible, active: eligible && !!this.depthPicture, pending: eligible && !!this.depthRequest, note: eligible ? this.depthNote : '' }
  }
  get presentingDepthPhoto() { return this.photoDepthWanted && this.depthEligible() }
  private clearDepthPhoto() {
    this.depthRequest?.abort(); this.depthRequest = undefined
    if (this.depthPicture) URL.revokeObjectURL(this.depthPicture.url)
    this.depthPicture = undefined; this.depthNote = ''
  }
  private stopDepthPhoto() {
    const waiting = !!this.depthRequest
    this.photoDepthWanted = false
    this.clearDepthPhoto()
    if (waiting) this.scheduleSlide()
  }
  async toggleDepthPhoto() {
    if (this.depthMovie.enabled) { this.depthMovie.disable(); return }
    if (this.movieDepthEligible()) {
      this.depthMovie.enable(this.playback!)
      this.leftCinema = false; this.cinema.checked = true; this.controls()
      return
    }
    if (this.photoDepthWanted) { this.stopDepthPhoto(); this.controls(); return }
    if (!this.depthEligible()) return
    this.photoDepthWanted = true
    await this.loadDepthPhoto()
  }
  private async loadDepthPhoto() {
    const auth = this.auth, grant = this.playback, selection = this.privateNow(), epoch = this.epoch
    if (!this.photoDepthWanted || !auth || !grant || !selection || !this.depthEligible()) return
    const controller = new AbortController()
    this.depthRequest = controller; this.depthNote = 'Preparing 3D… 2D stays on'
    // Start this hold with the request, not with when the original slide opened.
    this.scheduleSlide()
    const current = () => this.photoDepthWanted && this.depthRequest === controller && !controller.signal.aborted &&
      this.auth === auth && this.playback === grant && this.epoch === epoch &&
      this.privateNow()?.item === selection.item && this.depthEligible()
    let url: string | undefined
    try {
      const blob = await grant.depthPhoto(controller.signal)
      if (!current()) return
      url = URL.createObjectURL(blob)
      const image = new Image()
      const cancel = () => image.removeAttribute('src')
      controller.signal.addEventListener('abort', cancel, { once: true })
      try { image.src = url; await image.decode() } finally { controller.signal.removeEventListener('abort', cancel) }
      if (!current()) return
      if (image.naturalWidth <= 0 || image.naturalWidth > 1280 || image.naturalWidth % 2 ||
          image.naturalHeight <= 0 || image.naturalHeight > 640) throw Error('Invalid stereo photo')
      this.depthPicture = { image, url }; url = undefined; this.depthNote = ''
      this.leftCinema = false; this.cinema.checked = true
    } catch (error) {
      if (current()) {
        this.photoDepthWanted = false
        this.depthNote = (error as { status?: number }).status === 503
          ? '3D is busy or unavailable. Still in 2D.' : 'Couldn’t open 3D. Still in 2D.'
      }
    } finally {
      if (url) URL.revokeObjectURL(url)
      if (this.depthRequest === controller) {
        this.depthRequest = undefined
        this.controls(); this.scheduleSlide()
      }
    }
  }
  cinemaFrame(): CinemaFrame | undefined {
    if (this.depthMovie.enabled && (!this.movieDepthEligible() || !this.cinema.checked)) this.depthMovie.disable()
    const movie = this.depthMovie.frame()
    if (movie) return { source: movie, width: movie.videoWidth, height: movie.videoHeight,
      fit: this.cinemaFit, zoom: this.cinemaZoom, caption: this.subtitles.caption(this.mediaTime()) || undefined,
      stereo: { layout: 'sbs', projection: 'screen', swap: false } }
    if (!this.depthEligible() && (this.depthRequest || this.depthPicture)) this.clearDepthPhoto()
    const depth = this.depthPicture?.image
    if (this.cinema.checked && depth) return { source: depth, width: depth.naturalWidth, height: depth.naturalHeight,
      fit: this.cinemaFit, zoom: this.cinemaZoom, revision: this.epoch, stereo: { layout: 'sbs', projection: 'screen', swap: false } }
    if (this.slideComic || !this.cinema.checked || !this.playback || (!this.privateKind && (!this.state || !this.accepted))) return
    const animation = this.gifAnimation
    if (this.kindNow() === 'image' && !this.image.hidden && animation && this.image.complete && this.image.naturalWidth > 0) {
      const frame = animation.frames[Math.floor((performance.now() - animation.since) / animation.interval) % animation.frames.length]!
      return { source: this.image, bitmap: frame, width: frame.width, height: frame.height, fit: this.cinemaFit, zoom: this.cinemaZoom, revision: this.epoch }
    }
    if (this.kindNow() === 'image' && !this.image.hidden && this.image.complete && this.image.naturalWidth > 0)
      return { source: this.image, width: this.image.naturalWidth, height: this.image.naturalHeight, fit: this.cinemaFit, zoom: this.cinemaZoom, revision: this.epoch }
    if (this.kindNow() === 'video' && !this.video.hidden && this.video.readyState >= 2 && this.video.videoWidth > 0)
      return { source: this.video, width: this.video.videoWidth, height: this.video.videoHeight, fit: this.cinemaFit, zoom: this.cinemaZoom,
        caption: this.subtitles.caption(this.mediaTime()) || undefined, stereo: this.privateAudio ? undefined : this.stereoMode }
  }
  /** The comic page on show, for the stand in front of the reader; `picture` is missing while the next one loads. */
  comicPage(): { picture?: ComicPicture; before?: ComicPicture; after?: ComicPicture } | undefined {
    if (!this.slideComic || this.privateKind !== 'image') return
    const { slideItems: pages, slideIndex: at } = this
    return { picture: this.comicPages.get(pages[at]), before: this.comicPages.get(pages[at - 1]), after: this.comicPages.get(at + 1 < pages.length ? pages[at + 1] : this.comicAfter) }
  }
  /** The first page of the issue that follows, to have ready at the end of this one. */
  comicFollowedBy(page: string | undefined) {
    if (!this.slideComic || (page !== undefined && !opaque.test(page))) return
    this.comicAfter = page
    this.comicPages.want(this.slideLibrary, pagesAround(this.slideItems, this.slideIndex, page))
  }
  private stepComicPage(direction: -1 | 1) {
    if (this.privateKind !== 'image' || !this.slideItems[this.slideIndex + direction]) return
    this.slideIndex += direction
    this.readComicPage()
    this.pageListener?.(this.slideIndex, this.slideItems.length)
  }
  private readComicPage() {
    this.comicPages.want(this.slideLibrary, pagesAround(this.slideItems, this.slideIndex, this.comicAfter))
    this.showComicPage(); this.controls()
  }
  /** The page in the control panel's own picture, which fullscreen shows. */
  private showComicPage() {
    const picture = this.comicPages.get(this.slideItems[this.slideIndex]), last = this.comicPhoto
    if (picture?.id === last?.id && last) return
    this.comicPhoto = picture?.blob && { id: picture.id, url: URL.createObjectURL(picture.blob) }
    if (this.comicPhoto) { this.image.hidden = false; this.image.src = this.comicPhoto.url }
    else { this.image.hidden = true; this.image.removeAttribute('src') }
    if (last) URL.revokeObjectURL(last.url)
  }
  /** One page's file, asked for whole. The room service checks the reader for each one. */
  private async loadComicPage(library: string, id: string, signal: AbortSignal): Promise<Blob> {
    const auth = this.auth
    if (!auth || !this.maturity.allows(library) || !slug.test(library) || !opaque.test(id)) throw Error('Not allowed')
    const picture = async (url: string, ours: RequestInit) => {
      signal.throwIfAborted()
      const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]), ...ours })
      if (!response.ok || !/^image\//.test(response.headers.get('Content-Type') ?? '')) throw Object.assign(Error('Page unavailable'), { status: response.status, refused: response.status === 403 })
      return response.blob()
    }
    try { return await picture(auth.origin + '/media/libraries/' + library + '/items/' + id + '/sheet', { headers: { Authorization: 'Bearer ' + auth.bearer }, credentials: 'omit' }) }
    catch (error) { if ((error as { status?: number }).status !== 404) throw error }
    // A room service from before pages could be asked for whole.
    const playback = new MediaPlayback(auth.origin, () => auth.bearer)
    try {
      const grant = await playback.open(library, id)
      if (!grant.mime.startsWith('image/')) throw Error('Not a page')
      return await picture(grant.previewUrl ?? grant.url, { credentials: 'include' })
    } finally { void playback.close().catch(() => {}) }
  }
  get insideCinema() { return this.cinema.checked && isImmersive(this.stereoMode) && this.kindNow() === 'video' && !!this.playback }
  returnToRoom() {
    this.depthMovie.disable()
    this.stopDepthPhoto()
    if (!this.insideCinema) return
    // Leave only this viewer's projection, not XR or the shared film. A
    // late metadata response must not turn the sphere back on.
    this.leftCinema = true
    this.cinema.checked = false
    this.controls()
  }

  roomTransport(): { playing: string; transport: TransportState; room: true; roomHost: boolean } | undefined {
    const state = this.state
    if (this.privateKind || !state || !this.accepted) return
    const host = this.isHost()
    const now = this.clock.now(performance.now())
    const duration = state.kind === 'video' && host && now !== undefined && Number.isFinite(this.video.duration)
      ? Math.min(86400, this.video.duration) : 0
    const slides = state.kind === 'image' && !this.slideAuto.disabled
    return {
      playing: this.title.textContent || 'Room media', room: true, roomHost: host,
      transport: { kind: state.kind, running: state.kind === 'image' ? this.slideRunning : state.playing,
        previous: slides || duration > 0, next: slides || duration > 0, toggle: slides || (host && state.kind === 'video'),
        position: duration && now !== undefined ? Math.min(duration, Math.floor(mediaPosition(state, now))) : 0, duration,
        ...(slides ? { slides: { at: this.slideIndex, count: this.slideItems.length, seconds: this.slideSeconds } } : {}) },
    }
  }

  activateRoomTransport(action: LibraryTabletAction) {
    const view = this.roomTransport()
    if (!view) return false
    const { transport } = view
    if (action === 'lib-stop') this.activate('leave')
    else if (action === 'lib-toggle') {
      if (transport.toggle) this.activate(transport.kind === 'image' ? 'slide-auto' : transport.running ? 'pause' : 'play')
    } else if (action === 'lib-previous' || action === 'lib-next') {
      const back = action === 'lib-previous'
      if (transport[back ? 'previous' : 'next'])
        this.activate(transport.kind === 'image' ? back ? 'slide-previous' : 'slide-next' : back ? 'host-back' : 'host-forward')
    } else return false
    return true
  }

  seekRoomFraction(fraction: number) {
    const duration = this.roomTransport()?.transport.duration
    if (duration && Number.isFinite(fraction) && fraction >= 0 && fraction <= 1) this.control('seek', fraction * duration)
  }
  // XR and desktop use exactly the same gated controls and handlers.
  snapshot(): MediaTabletState {
    const seekable = !this.seek.disabled && (this.privateKind === 'video' || (!!this.state && this.clock.now(performance.now()) !== undefined))
    return {
      subtitles: !this.subtitleButton.disabled, subtitleLabel: this.subtitles.label,
      ...this.stereoSnapshot(),
      join: !this.join.disabled, leave: !this.leave.disabled, play: !this.play.disabled, pause: !this.pause.disabled, enable: !this.enable.disabled,
      'slide-previous': !this.slidePrevious.disabled, 'slide-next': !this.slideNext.disabled,
      'slide-auto': !this.slideAuto.disabled, 'slide-interval': !this.slideInterval.disabled,
      'host-back': seekable, 'host-forward': seekable,
      'volume-down': !this.volume.disabled && this.loud > 0, 'volume-up': !this.volume.disabled && this.loud < 1, volume: this.volume.disabled ? null : this.loud,
    }
  }
  private get loud() { return this.mute.checked ? 0 : this.volume.valueAsNumber }
  activate(action: MediaTabletAction) {
    if (!this.snapshot()[action]) return
    if (action === 'subtitles') this.subtitleButton.click()
    else if (action === 'stereo-next' || action === 'stereo-prev') this.pickStereo(stepPreset(this.stereoMode, action === 'stereo-next' ? 1 : -1))
    else if (action === 'stereo-swap') this.stereoSwap.click()
    else if (action === 'stereo-auto') this.pickStereo(undefined)
    else if (action === 'stereo-recenter') this.recenterListener?.()
    else if (action === 'slide-previous') this.slidePrevious.click()
    else if (action === 'slide-next') this.slideNext.click()
    else if (action === 'slide-auto') this.slideAuto.click()
    else if (action === 'slide-interval') this.slideInterval.click()
    else if (action === 'volume-down' || action === 'volume-up') {
      const loud = Math.max(0, Math.min(10, Math.round(this.loud * 10) + (action === 'volume-up' ? 1 : -1))) / 10
      if (this.mute.checked) this.mute.click()
      this.volume.value = String(loud)
      this.updateMix(this.speechActive)
    }
    else if (action === 'host-back' || action === 'host-forward') {
      if (this.privateKind === 'video') {
        this.control('seek', this.mediaTime() + (action === 'host-back' ? -15 : 15)); return
      }
      const state = this.state
      const now = this.clock.now(performance.now())
      if (!state || now === undefined || !this.isHost() || state.kind === 'image') return
      const delta = action === 'host-back' ? -15 : 15
      const end = Number.isFinite(this.video.duration) ? Math.min(86400, this.video.duration) : 86400
      this.control('seek', Math.max(0, Math.min(end, mediaPosition(state, now) + delta)))
    } else {
      const control = { join: this.join, leave: this.leave, play: this.play, pause: this.pause, enable: this.enable }[action]
      if (!control.disabled) control.click()
    }
  }
  /** `stage`: where the sound comes from instead, while a theatre screen shows the film. */
  updateSpatial(listener: Pose | null, spawn: Pose | null, stage?: Vec3) {
    this.listener = listener
    this.speaker = stage ?? (spawn ? roomSpeakerPosition(spawn) : null)
  }
  private async toggleSpatial(resume = false) {
    const epoch = ++this.spatialEpoch
    if (this.spatial.checked || resume) {
      this.controls()
      const ready = await this.spatialGraph.enable(() => epoch === this.spatialEpoch && !!this.kindNow())
      if (epoch !== this.spatialEpoch) { this.controls(); return }
      if (!ready) this.spatial.checked = false
    }
    this.lastSpatialSample = -Infinity
    this.updateMix(this.speechActive)
    this.controls()
  }
  updateMix(speechActive: boolean) {
    this.speechActive = speechActive
    const enabled = this.duck.checked && !!this.kindNow() && this.kindNow() !== 'image' && !this.video.muted
    const result = this.mixer.update(this.volume.valueAsNumber, enabled, speechActive, performance.now())
    this.ducked = result.ducked
    const now = performance.now()
    if (now - this.lastSpatialSample >= 100) {
      this.lastSpatialSample = now
      const spatial = spatialRoomMix(this.listener, this.speaker, this.spatial.checked && this.spatialGraph.running)
      this.attenuation = spatial.attenuation; this.pan = spatial.pan
    }
    if (this.spatialGraph.attached) {
      this.spatialGraph.apply(result.gain * this.attenuation, this.pan, this.video.muted || !this.kindNow())
    } else if (Math.abs(this.video.volume - result.gain) > 0.001) this.video.volume = result.gain
    const spatialMessage = this.spatialGraph.pending ? 'Starting spatial audio…' :
      this.spatialGraph.attached && !this.spatialGraph.running ? 'Audio suspended · Enable playback to resume' :
      this.spatial.checked ? 'Spatial speaker · near room entrance' :
      !this.spatialGraph.supported ? 'Spatial audio unavailable · stereo mix' : 'Stereo room mix'
    if (this.spatialStatus.textContent !== spatialMessage) this.spatialStatus.textContent = spatialMessage
    const message = this.ducked ? 'Voice active · room audio reduced' : 'Local room volume only'
    if (this.mixStatus.textContent !== message) this.mixStatus.textContent = message
  }
  private message(value: string) { this.status.textContent = value }
  private clearTargets(label = 'Refresh eligible members') {
    this.target.replaceChildren(new Option(label, ''))
    this.controls()
  }
  configure(endpoint: string, bearer: string) {
    this.disconnect()
    const origin = serviceOrigin(endpoint)
    if (origin.startsWith('https:')) this.auth = { origin, bearer }
  }
  disconnect() { this.reset(); this.auth = undefined; this.maturity.bind() }
  reset() {
    this.portableViewerGeneration++
    this.clearMedia()
    this.self = undefined; this.canHost = false
    this.mute.checked = true; this.video.muted = true
    this.volume.value = String(DEFAULT_ROOM_VOLUME); this.duck.checked = true
    this.listener = this.speaker = null
    this.mixer.reset(); this.updateMix(false)
    this.browseEpoch++; this.browsePending = false
    this.libraries.replaceChildren(new Option('Library', ''))
    this.items.replaceChildren(new Option('Select media', ''))
    this.query.value = ''; this.nextOffset = null
    this.clock.clear(); this.probe = undefined
    window.clearInterval(this.ticker); window.clearInterval(this.probeTicker)
    this.message('Join a private room to share media')
    this.controls()
  }
  private clearMedia() {
    this.depthMovie.disable()
    this.stopDepthPhoto()
    this.clearGif(); this.photoFailed = false
    this.photoWarm?.abort(); this.photoWarm = undefined
    this.epoch++
    window.clearTimeout(this.renew)
    window.clearTimeout(this.slideTimer)
    if (this.privateKind === 'video' && this.mediaTime() > 0) this.progressListener?.(this.privateLibrary, this.privateItem, this.mediaTime(), this.mediaDuration(), 'stopped')
    this.converted = undefined; this.streamOffset = 0; this.convertTried = false
    this.privateAudio = this.askedToPlay = false
    if (this.slideComic) {
      this.comicPages.leave(); this.comicAfter = undefined
      if (this.comicPhoto) { URL.revokeObjectURL(this.comicPhoto.url); this.comicPhoto = undefined }
    }
    this.slideItems = []; this.slideComic = false; this.slideLibrary = ''; this.slideIndex = 0; this.slideRunning = false; this.slideSeconds = 10
    this.sharedStep = false
    this.privateLibrary = this.privateItem = ''; this.resumeAt = 0
    this.subtitles.clear()
    this.video.pause(); this.video.defaultPlaybackRate = this.video.playbackRate = 1; this.video.removeAttribute('src'); this.video.load()
    this.image.removeAttribute('src')
    this.photoOriginal = this.photoPreview = undefined
    this.video.hidden = this.image.hidden = true
    this.cinema.checked = false; this.cinemaFit = 'contain'; this.cinemaZoom = 1
    this.resetStereo()
    if (document.fullscreenElement === this.video || document.fullscreenElement === this.image) void document.exitFullscreen().catch(() => {})
    const playback = this.playback
    this.playback = undefined
    if (playback) void playback.close().catch(() => {})
    this.state = undefined; this.privateKind = undefined; this.invitation = undefined; this.accepted = this.pending = false
    this.mute.checked = true; this.video.muted = true
    this.spatialEpoch++; this.spatial.checked = false; this.lastSpatialSample = -Infinity
    this.mixer.reset(); this.updateMix(false)
    this.clearTargets()
    this.title.textContent = 'No shared session'
    this.controls()
  }
  private mediaFailure(message: string) {
    const sessionId = this.state?.sessionId
    const invite = this.privateKind ? this.invitation : undefined
    if (sessionId) this.send({ type: 'media-leave', sessionId })
    this.clearMedia(); this.invitation = invite; this.controls(); this.message(message)
  }
  error(code: string) {
    if (this.pending && !this.state) { this.pending = this.accepted = false; this.controls() }
    if (this.sharedStep) { this.sharedStep = false; this.scheduleSlide(); this.controls() }
    if (this.state && code === 'conflict') this.send({ type: 'media-sync', sessionId: this.state.sessionId })
    this.clearTargets()
    this.message(code === 'forbidden' ? 'Media access denied' : code === 'conflict' ? 'Room state changed; synchronizing' : 'Shared media unavailable')
  }
  private ping() {
    if (!this.self) return
    const nonce = crypto.randomUUID().replaceAll('-', '')
    this.probe = { nonce, sent: performance.now() }
    if (!this.send({ type: 'media-clock', nonce })) this.probe = undefined
  }
  receive(event: MediaEvent | null) {
    if (!event) { this.reset(); return }
    if (event.type === 'media-self') {
      this.self = event.peerId; this.canHost = event.canHost
      this.ping()
      window.clearInterval(this.ticker); window.clearInterval(this.probeTicker)
      this.ticker = window.setInterval(() => { void this.align() }, 500)
      this.probeTicker = window.setInterval(() => this.ping(), 15000)
      void this.loadLibraries()
      this.message('Shared media ready; no autoplay')
    } else if (event.type === 'media-clock') {
      if (this.probe?.nonce === event.nonce) {
        this.clock.sample(this.probe.sent, performance.now(), event.at); this.probe = undefined
        void this.align()
      }
    } else if (event.type === 'media-invite') {
      if (!this.state && (!this.pending || this.privateKind)) { this.invitation = event.sessionId; if (!this.privateKind) this.message('A room media invitation is available') }
    } else if (event.type === 'media-ended') {
      if (this.privateKind && this.invitation === event.sessionId) this.invitation = undefined
      else if (this.state?.sessionId === event.sessionId || this.invitation === event.sessionId) {
        this.clearMedia(); this.message('Shared session ended')
      }
    } else if (event.type === 'media-transfer-options') {
      if (!this.isHost() || !this.state || event.sessionId !== this.state.sessionId ||
          event.revision !== this.state.revision) return
      const options = event.options.filter(option => option.peerId !== this.self)
      this.target.replaceChildren(new Option(options.length ? 'Choose an eligible member' : 'No eligible members', ''),
        ...options.map(option => new Option('Member #' + option.userId + ' · ' + option.peerId.slice(-6), option.peerId)))
    } else if (event.type === 'media-state') {
      if (!this.accepted || (this.state && this.state.sessionId !== event.sessionId)) return
      if (this.state && event.revision < this.state.revision) return
      if (!this.maturity.allows(event.item.libraryId)) {
        this.send({ type: 'media-leave', sessionId: event.sessionId })
        this.clearMedia(); this.message('Mature media is off on this device'); return
      }
      const previous = this.state
      const first = !previous
      if (first || event.revision !== previous?.revision) this.clearTargets()
      this.state = event; this.pending = false; this.invitation = undefined
      this.title.textContent = event.kind === 'image' ? 'Shared image' : 'Shared ' + event.kind
      const photoChanged = !!previous && event.kind === 'image' &&
        (previous.item.libraryId !== event.item.libraryId || previous.item.itemId !== event.item.itemId)
      if (photoChanged || first) {
        this.sharedStep = false
        const index = this.slideItems.indexOf(event.item.itemId)
        if (index >= 0 && event.item.libraryId === this.slideLibrary) this.slideIndex = index
      }
      if (first) void this.open(event.sessionId, event.kind)
      else if (photoChanged) this.showSharedPhoto(event.sessionId)
      else void this.align()
    }
    this.controls()
  }
  private async get(path: string) {
    const auth = this.auth
    if (!auth) throw Error('No session')
    const res = await fetch(auth.origin + path, { headers: { Authorization: 'Bearer ' + auth.bearer },
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) })
    if (!res.ok) throw Error('Media unavailable')
    return res.json()
  }
  private async loadLibraries() {
    const epoch = ++this.browseEpoch
    try {
      const data = await this.get('/media/libraries')
      if (epoch !== this.browseEpoch) return
      this.maturity.learn(this.auth?.origin, data.actorId, data.libraries)
      const selected = this.libraries.value
      this.libraries.replaceChildren(...(Array.isArray(data.libraries) ? data.libraries : [])
        .filter((row: { id: string; label: string }) => row && slug.test(row.id) && typeof row.label === 'string' && this.maturity.allows(row.id))
        .map((row: { id: string; label: string }) => new Option(row.label, row.id)))
      if (Array.from(this.libraries.options).some(option => option.value === selected)) this.libraries.value = selected
      await this.browse(false)
    } catch { if (epoch === this.browseEpoch) this.message('Media libraries unavailable') }
    this.controls()
  }
  private async browse(append: boolean) {
    const epoch = ++this.browseEpoch
    if (!this.self || this.kindNow() || this.pending || !this.maturity.allows(this.libraries.value) || !slug.test(this.libraries.value)) return
    this.browsePending = true
    if (!append) { this.offset = 0; this.revision = undefined; this.items.replaceChildren(new Option('Select media', '')) }
    else if (this.nextOffset !== null) this.offset = this.nextOffset
    else return
    this.nextOffset = null
    this.controls()
    const params = new URLSearchParams({ kind: this.kind.value, offset: String(this.offset), limit: '50' })
    if (this.query.value.trim()) params.set('query', this.query.value.trim())
    if (this.revision) params.set('revision', this.revision)
    try {
      const data = await this.get('/media/libraries/' + this.libraries.value + '/items?' + params)
      if (epoch !== this.browseEpoch) return
      if (!opaque.test(data.revision) || !Array.isArray(data.items)) throw Error('Invalid catalog')
      this.revision = data.revision
      while (this.items.options.length > 451) this.items.remove(1)
      for (const row of data.items) if (row && opaque.test(row.id) && typeof row.name === 'string')
        this.items.add(new Option(row.name, row.id))
      this.nextOffset = Number.isSafeInteger(data.nextOffset) && data.nextOffset > this.offset ? data.nextOffset : null
    } catch { if (epoch === this.browseEpoch) this.message('Catalog unavailable or changed; search again') }
    if (epoch === this.browseEpoch) this.browsePending = false
    this.controls()
  }
  private kindNow() { return this.privateKind ?? this.state?.kind }
  private isHost() { return !!this.state && this.state.hostPeerId === this.self }
  private control(action: 'play' | 'pause' | 'seek', position?: number) {
    if (this.privateKind === 'video' && this.playback) {
      if (action !== 'seek') this.askedToPlay = action === 'play'
      if (action === 'play') void this.video.play().catch(() => this.message('Press Enable playback to allow browser playback'))
      else if (action === 'pause') this.video.pause()
      else if (typeof position === 'number' && Number.isFinite(position) && this.converted) {
        // A converted stream cannot seek inside itself: start a new one there.
        const wasPlaying = !this.video.paused
        this.streamOffset = Math.max(0, Math.min(this.converted.duration - 1, position))
        this.subtitles.offset(this.streamOffset)
        this.video.src = this.converted.streamUrl(this.streamOffset)
        if (wasPlaying) void this.video.play().catch(() => this.message('Press Enable playback to allow browser playback'))
      } else if (typeof position === 'number' && Number.isFinite(position) && Number.isFinite(this.video.duration)) this.video.currentTime = Math.max(0, Math.min(this.video.duration, position))
      return
    }
    const state = this.state
    if (!state || !this.isHost()) return
    const base = { type: 'media-control', sessionId: state.sessionId, revision: state.revision } as const
    if (!this.send(action === 'seek' ? { ...base, action, position: position! } : { ...base, action })) this.error('unavailable')
  }
  private controls() {
    const active = !!this.kindNow()
    const host = this.isHost()
    const privateVideo = this.privateKind === 'video' && !!this.playback
    const pick = !!this.self && !active && !this.pending
    this.libraries.disabled = this.items.disabled = this.kind.disabled = this.query.disabled = this.search.disabled = !pick
    this.more.disabled = !pick || this.nextOffset === null
    this.create.disabled = !pick || !this.canHost || this.browsePending || !opaque.test(this.items.value)
    this.view.disabled = !pick || this.browsePending || !opaque.test(this.items.value) || !['image','video'].includes(this.kind.value)
    this.join.disabled = !this.invitation || this.pending || active
    this.leave.disabled = !active && !this.invitation
    this.play.disabled = this.pause.disabled = this.seek.disabled = this.position.disabled = !privateVideo && (!host || this.state?.kind === 'image')
    this.play.textContent = this.privateKind ? 'Private play' : 'Room play'
    this.pause.textContent = this.privateKind ? 'Private pause' : 'Room pause'
    this.seek.textContent = this.privateKind ? 'Private seek' : 'Room seek'
    this.refreshTargets.disabled = !host
    this.target.disabled = !host || this.target.options.length < 2
    this.transfer.disabled = !host || !/^[0-9a-f]{32}$/.test(this.target.value)
    this.enable.disabled = !active || !this.playback || this.kindNow() === 'image'
    this.mute.disabled = !active || !this.playback || this.kindNow() === 'image'
    this.volume.disabled = this.duck.disabled = this.mute.disabled
    this.spatial.disabled = this.mute.disabled || !this.spatialGraph.supported || this.spatialGraph.pending
    const visual = active && !!this.playback && (this.kindNow() === 'video' || this.kindNow() === 'image')
    this.cinema.disabled = !visual
    this.fit.disabled = this.zoom.disabled = !visual || !this.cinema.checked
    this.fullscreen.disabled = !visual || !document.fullscreenEnabled
    this.photoQuality.hidden = !visual || this.kindNow() !== 'image' || !this.photoPreview
    this.photoQuality.textContent = this.image.src === this.photoPreview ? 'Original quality' : 'Screen preview'
    this.fit.textContent = 'Fit: ' + this.cinemaFit
    this.zoom.textContent = 'Zoom: ' + this.cinemaZoom + '×'
    // Guarded: SubtitleTracks reports changes through controls() as it is set up.
    const subtitles = this.subtitles
    this.subtitleButton.disabled = !subtitles || !(this.kindNow() === 'video' && !this.privateAudio && !!this.playback && subtitles.available)
    this.subtitleButton.textContent = 'Subtitles: ' + (subtitles?.label ?? 'Off')
    this.stereoControls()
    this.backToRoom.hidden = !this.insideCinema
    this.cinemaStatus.textContent = visual ? (this.privateKind ? 'Private screen · only you' : 'Local screen · shared timeline') : 'Choose authorized photo or video'
    // A comic turns whether or not the page has arrived; the stand says when one is still on its way.
    const photoLoaded = this.photoFailed || this.slideComic || (!!this.playback && !this.pending && this.image.complete && this.image.naturalWidth > 0)
    const slides = (this.privateKind === 'image' || (this.sharedSlides() && !this.sharedStep)) && this.slideItems.length > 1 && photoLoaded
    this.slidePrevious.disabled = this.slideNext.disabled = !slides
    // Pausing it and its pace need no picture: they answer while the next one is on its way too.
    this.slideAuto.disabled = this.slideInterval.disabled = !slides && !(this.privateKind === 'image' && this.slideItems.length > 1)
    if (this.slideComic) {
      this.slideAuto.disabled = this.slideInterval.disabled = true
      if (this.slideIndex === 0) this.slidePrevious.disabled = true
      if (this.slideIndex >= this.slideItems.length - 1) this.slideNext.disabled = true
    }
    this.slideAuto.textContent = this.slideRunning ? 'Pause slideshow' : 'Start slideshow'
    this.slideInterval.textContent = 'Interval: ' + this.slideSeconds + 's'
    this.slideStatus.textContent = this.slideComic ? 'Page ' + (this.slideIndex + 1) + ' / ' + this.slideItems.length :
      this.privateKind === 'image' ? 'Photo ' + (this.slideIndex + 1) + ' / ' + this.slideItems.length + ' · loaded results' :
      this.sharedSlides() && this.slideItems.length > 1 ? 'Shared photo ' + (this.slideIndex + 1) + ' / ' + this.slideItems.length + ' · the room follows you' :
      this.state?.kind === 'image' ? 'Shared slideshow · the host changes photos' : 'Private photo slideshow'
  }
  private async openPrivate() {
    const library = this.libraries.value, item = this.items.value, kind = this.kind.value
    if (this.view.disabled || (kind !== 'image' && kind !== 'video')) return
    const siblings = kind === 'image' ? Array.from(this.items.options).map(option => option.value) : [item]
    await this.openPrivateWith(library, kind, item, siblings)
  }
  /** True when the library browser may start private viewing. */
  /** The existing spatial graph's analyser, when that graph is attached (sky pulse, t-105). */
  roomAnalyser() { return this.spatialGraph.analyser() }
  /** A film, an audiobook or the room's own film with its sound on: the listener's music makes way for it. */
  get sounding() { return this.privateKind === 'video' || (!!this.state && this.accepted && this.state.kind !== 'image' && !this.video.muted) }
  /** Opaque live viewer scope; never a library identifier, credential or grant URL. */
  portableViewerScope(): number | undefined {
    const library = this.privateKind ? this.privateLibrary : this.state?.item.libraryId
    return this.auth && this.self && library && this.maturity.allows(library) ? this.portableViewerGeneration : undefined
  }

  canBrowse() { return !!this.auth && !!this.self && !this.state && !this.pending }
  /** Bearer-scoped catalog access for the Holodeck Media browser; never persisted. */
  catalogAccess(): { origin: string; bearer: string } | undefined { return this.auth && this.self ? { ...this.auth } : undefined }
  /** Open a library item privately from the Holodeck Media browser, on the in-room screen. */
  async openFromBrowser(library: string, kind: 'image' | 'video' | 'audio', item: string, siblings: string[], resumeAt = 0, title = '', comic = false) {
    if (!this.canBrowse()) return false
    if (this.privateKind) this.clearMedia()
    this.slideComic = comic && kind === 'image'
    this.stereoTitle = kind === 'video' ? title.slice(0, 300) : ''
    this.resumeAt = kind !== 'image' && Number.isFinite(resumeAt) && resumeAt > 0 ? resumeAt : 0
    const audio = kind === 'audio'
    const opened = await this.openPrivateWith(library, audio ? 'video' : kind, item, siblings, audio)
    if (opened) {
      // Audio has no picture, so the in-room screen stays off.
      this.cinema.checked = !audio
      if (kind !== 'image') { this.mute.checked = false; this.video.muted = false; this.updateMix(this.speechActive) }
      if (kind === 'image' && !this.slideComic && this.slideItems.length > 1) { this.slideRunning = true; this.scheduleSlide() }
      if (this.slideComic) this.pageListener?.(this.slideIndex, this.slideItems.length)
      this.controls()
    }
    return opened
  }
  /** Close any private viewing started here or from the browser. */
  /** Called when the viewer asks to turn 180°/360° video to face them. */
  onRecenter(listener: () => void) { this.recenterListener = listener }
  private resetStereo() {
    this.stereoEpoch++
    this.stereoKey = ''; this.stereoTitle = ''; this.stereoFile = undefined; this.stereoNote = ''
    this.leftCinema = false
    this.stereoMode = FLAT_VIDEO; this.stereoSource = 'none'
  }
  /** Settles the format for a film just opened, then reads its own 3D tags. */
  private startStereo(key: string, read: ReturnType<typeof httpRangeReader>) {
    const epoch = ++this.stereoEpoch
    this.stereoKey = key; this.stereoFile = undefined; this.stereoNote = 'Reading the file’s 3D info…'
    this.applyStereo()
    void probeStereo(read).then(result => {
      if (epoch !== this.stereoEpoch) return
      if ('found' in result) { const { source: _source, ...mode } = result.found; this.stereoFile = mode; this.stereoNote = 'File says ' + presetLabel(mode) }
      else if ('unsupported' in result) this.stereoNote = result.unsupported + ' · not supported yet'
      else this.stereoNote = 'No 3D info in the file'
      this.applyStereo()
    }, () => { if (epoch === this.stereoEpoch) { this.stereoNote = 'Could not read the file’s 3D info'; this.applyStereo() } })
  }
  private applyStereo() {
    const chosen = chooseMode(this.stereoKey ? this.stereoChoices.get(this.stereoKey) : undefined, this.stereoFile, this.stereoTitle)
    this.stereoMode = chosen.mode; this.stereoSource = chosen.source
    // 3D needs the in-room screen: turn it on for a film that is 3D or 180°/360°.
    if (!this.leftCinema && !isFlatVideo(this.stereoMode) && !this.cinema.disabled && !this.cinema.checked) this.cinema.checked = true
    this.controls()
  }
  /** `undefined` forgets the pick and goes back to the file's own info. */
  private pickStereo(mode: StereoMode | undefined) {
    if (!this.stereoAvailable()) return
    this.leftCinema = false
    if (this.stereoKey) this.stereoChoices.set(this.stereoKey, mode)
    if (!this.stereoKey && mode) { this.stereoMode = mode; this.stereoSource = 'saved'; this.controls(); return }
    this.applyStereo()
  }
  private stereoAvailable() { return this.kindNow() === 'video' && !this.privateAudio && !!this.playback && !this.pending }
  private stereoStatus() {
    const from = this.stereoSource === 'saved' ? 'Your pick for this film' : this.stereoSource === 'file' ? 'From the file' :
      this.stereoSource === 'title' ? 'Guessed from the title' : 'Flat video'
    return from + (this.stereoNote && this.stereoSource !== 'file' ? ' · ' + this.stereoNote : '')
  }
  private stereoSnapshot() {
    const available = this.stereoAvailable()
    return { stereoLabel: presetLabel(this.stereoMode), stereoSwapped: this.stereoMode.swap, stereoStatus: available ? this.stereoStatus() : 'Play a video to choose its 3D format',
      stereoImmersive: isImmersive(this.stereoMode),
      'stereo-next': available, 'stereo-prev': available, 'stereo-swap': available && this.stereoMode.layout !== 'mono',
      'stereo-auto': available && this.stereoSource === 'saved', 'stereo-recenter': available && isImmersive(this.stereoMode) && !!this.recenterListener }
  }
  private stereoControls() {
    const select = this.stereoSelect, swap = this.stereoSwap
    if (!select || !swap) return
    if (select.options.length === 0) {
      select.append(new Option('3D: from file', 'auto'))
      for (const [id, mode] of STEREO_BY_ID) select.append(new Option(presetLabel(mode), id))
    }
    const available = this.stereoAvailable()
    select.disabled = !available
    select.value = this.stereoSource === 'saved' ? [...STEREO_BY_ID].find(([, mode]) => mode.layout === this.stereoMode.layout && mode.projection === this.stereoMode.projection)?.[0] ?? 'auto' : 'auto'
    select.options[0]!.textContent = '3D: ' + (available ? (this.stereoSource === 'saved' ? 'back to file' : presetLabel(this.stereoMode)) + ' (auto)' : 'off')
    select.title = available ? this.stereoStatus() : ''
    swap.disabled = !available || this.stereoMode.layout === 'mono'
    swap.textContent = this.stereoMode.swap ? 'Eyes: swapped' : 'Eyes: normal'
  }
  closePrivate() { if (this.privateKind) { const invite = this.invitation; this.clearMedia(); this.invitation = invite; this.controls() } }
  /** Private playback position reports for resume, at most every few seconds. */
  onPrivateProgress(listener: NonNullable<SharedMediaPanel['progressListener']>) { this.progressListener = listener }
  /** The page of a comic just turned to, counted from 0. */
  onPrivatePage(listener: (page: number, count: number) => void) { this.pageListener = listener }
  onPrivateAudioEnd(listener: () => boolean) { this.audioEndListener = listener }
  /** A film or a music video came to its end; true when something follows. */
  onPrivateFilmEnd(listener: NonNullable<SharedMediaPanel['filmEndListener']>) { this.filmEndListener = listener }
  /** Which film or slideshow is open, for a screen that opens for a new one: the pictures of one show are one. */
  get showing(): string | null {
    if (this.privateKind) return this.privateAudio || this.slideComic ? null : this.privateLibrary + ':' + (this.privateKind === 'image' ? this.slideItems[0] ?? this.privateItem : this.privateItem)
    return this.state && this.accepted && this.state.kind !== 'audio' ? 'room:' + (this.state.kind === 'video' ? this.state.item.itemId : 'image') : null
  }
  /** What this plays, named as the music player names its tracks: an address is new each time it is opened, and this is not. */
  get piece(): string | null {
    if (this.privateKind) return this.privateLibrary + ':' + this.privateItem
    return this.state && this.accepted ? this.state.item.libraryId + ':' + this.state.item.itemId : null
  }
  /** Stable selection for the cinema, independent of decoding/buffering a frame. */
  get cinemaShowing(): string | null { return this.cinema.checked ? this.showing : null }
  /** Current private viewing, for the browser's now-playing strip. */
  privateNow(): { kind: 'image' | 'video' | 'audio'; library: string; item: string; index: number; count: number; running: boolean; seconds: number; comic?: boolean } | undefined {
    if (!this.privateKind || !this.privateLibrary) return
    if (this.privateAudio) return { kind: 'audio', library: this.privateLibrary, item: this.privateItem,
      index: 0, count: 1, running: !this.video.paused, seconds: 0 }
    return { kind: this.privateKind, library: this.privateLibrary, comic: this.slideComic,
      item: this.privateKind === 'image' ? (this.slideItems[this.slideIndex] ?? this.privateItem) : this.privateItem,
      index: this.slideIndex, count: Math.max(1, this.slideItems.length), running: this.privateKind === 'image' ? this.slideRunning : !this.video.paused, seconds: this.slideSeconds }
  }
  /** How fast private audio is read; back to normal with whatever is opened next. */
  setRate(rate: number) { if (this.privateAudio) this.video.defaultPlaybackRate = this.video.playbackRate = rate }
  /** Local scrubbing never issues a room media command. */
  seekPrivate(position: number) {
    const duration = this.mediaDuration()
    if (this.privateKind === 'video' && this.playback && !this.pending &&
        Number.isFinite(position) && Number.isFinite(duration) && duration > 0)
      this.control('seek', Math.max(0, Math.min(duration, position)))
  }
  private async openPrivateWith(library: string, kind: 'image' | 'video', item: string, siblings: string[], audio = false) {
    const auth = this.auth
    if (!auth || !this.self || this.state || this.pending || !this.maturity.allows(library) || !slug.test(library) || !opaque.test(item)) return false
    if (kind === 'image') {
      this.slideLibrary = library
      this.slideItems = [...new Set(siblings.filter(value => opaque.test(value)))].slice(0, 2000)
      this.slideIndex = this.slideItems.indexOf(item)
      if (this.slideIndex < 0) { this.slideItems = [item]; this.slideIndex = 0 }
      if (this.slideComic) this.readComicPage()
    }
    const epoch = ++this.epoch
    this.privateKind = kind; this.pending = true; this.privateAudio = audio
    this.privateLibrary = library; this.privateItem = item
    this.title.textContent = 'Private ' + (audio ? 'audio' : kind)
    this.message('Authorizing private viewing…'); this.controls()
    const playback = new MediaPlayback(auth.origin, () => auth.bearer)
    try {
      let grant: Awaited<ReturnType<MediaPlayback['open']>> | undefined
      for (let tries = 0; !grant; tries++) {
        try { grant = await playback.open(library, item) }
        catch (error) {
          // No answer, or a busy moment: once or twice more before giving up.
          if (mediaRefused(error) || tries >= 2 || epoch !== this.epoch) throw error
          await new Promise(done => setTimeout(done, 1200))
        }
      }
      if (epoch !== this.epoch || this.privateKind !== kind) { await playback.close().catch(() => {}); return false }
      if (kind === 'video' && !audio && grant.mime.startsWith('video/') && !this.video.canPlayType(grant.mime) && grant.convertible) {
        await playback.close().catch(() => {})
        return epoch === this.epoch && await this.openConvertedWith(epoch, library, item)
      }
      if (!grant.mime.startsWith((audio ? 'audio' : kind) + '/') || (kind === 'video' && !this.video.canPlayType(grant.mime))) {
        await playback.close().catch(() => {})
        if (epoch === this.epoch) this.mediaFailure(audio ? 'This audio format cannot play in this browser' : kind === 'video' ? 'This video format needs conversion before it can play here' : 'Unsupported private media codec')
        return false
      }
      this.convertTried = !grant.convertible
      this.playback = playback; this.pending = false
      if (kind === 'image') { if (!this.slideComic) this.showPhoto(grant) }
      else {
        this.video.hidden = false; this.video.src = grant.url
        if (!audio) { void this.subtitles.load(library, item); this.startStereo(library + ':' + item, httpRangeReader(grant.url, { credentials: 'include' })) }
      }
      this.controls(); this.scheduleRenew(epoch, playback, grant.expiresAt)
      this.message(this.slideComic ? 'Comic · only you see it' : 'Private viewing · no room invitation or autoplay')
      return true
    } catch { if (epoch === this.epoch) this.mediaFailure('Private viewing unavailable'); return false }
  }
  /** The host of a shared photo session, holding the photo list it was started from. */
  private sharedSlides() { return !this.privateKind && this.state?.kind === 'image' && this.isHost() && slug.test(this.slideLibrary) }
  /** The film's own position and length, also while a converted stream plays. */
  private mediaTime() { return this.converted ? this.streamOffset + this.video.currentTime : this.video.currentTime }
  private mediaDuration() { return this.converted ? this.converted.duration : this.video.duration }
  /** Position of private viewing for the browser's now-playing strip. */
  privatePosition() { return { seconds: this.mediaTime(), duration: this.mediaDuration(), converted: !!this.converted } }
  // Films the browser cannot decode play through the room service's local
  // conversion, when the operator has turned it on.
  private async openConvertedWith(epoch: number, library: string, item: string) {
    const auth = this.auth
    if (!auth) return false
    this.convertTried = true
    this.message('Converting for this headset… starting in a few seconds'); this.controls()
    const playback = new MediaPlayback(auth.origin, () => auth.bearer)
    try {
      // H.264/AAC where the browser has it (Chrome, Quest); VP8/Opus otherwise.
      const mp4 = this.video.canPlayType('video/mp4; codecs="avc1.4d401f, mp4a.40.2"') !== ''
      const stream = await playback.openConverted(library, item, mp4 ? 'mp4' : 'webm')
      if (epoch !== this.epoch || this.privateKind !== 'video') { await playback.close().catch(() => {}); return false }
      this.playback = playback; this.pending = false
      this.converted = { duration: stream.duration, streamUrl: stream.streamUrl }
      this.streamOffset = this.resumeAt > 0 && this.resumeAt < stream.duration - 5 ? this.resumeAt : 0
      this.resumeAt = 0
      this.video.hidden = false; this.video.src = stream.streamUrl(this.streamOffset)
      void this.subtitles.load(library, item).then(() => this.subtitles.offset(this.streamOffset))
      // The conversion drops 3D tags, so read them from the original file.
      this.startStereo(library + ':' + item, httpRangeReader(auth.origin + '/media/libraries/' + library + '/items/' + item + '/content',
        { credentials: 'include', headers: { Authorization: 'Bearer ' + auth.bearer } }))
      this.controls(); this.scheduleRenew(epoch, playback, stream.expiresAt)
      this.message('Private viewing · converted on the room service')
      return true
    } catch {
      if (epoch === this.epoch) this.mediaFailure('This film needs conversion, and the room service could not convert it right now')
      return false
    }
  }
  private scheduleSlide() {
    window.clearTimeout(this.slideTimer)
    if (!this.depthRequest && this.slideRunning && (this.privateKind === 'image' || (this.sharedSlides() && !this.sharedStep)) &&
        this.playback && !this.pending && this.slideItems.length > 1 && this.image.complete && this.image.naturalWidth > 0) {
      const epoch = this.epoch
      this.slideTimer = window.setTimeout(() => {
        if (epoch === this.epoch && this.slideRunning && !this.depthRequest) void this.stepSlide(1)
      }, this.slideSeconds * 1000)
    }
  }
  private async stepSlide(direction: -1 | 1) {
    if (this.sharedSlides()) {
      const state = this.state!
      if (this.sharedStep || this.slideItems.length < 2) return
      window.clearTimeout(this.slideTimer)
      const index = (this.slideIndex + direction + this.slideItems.length) % this.slideItems.length
      this.sharedStep = true
      if (!this.send({ type: 'media-control', sessionId: state.sessionId, revision: state.revision, action: 'show',
        item: { libraryId: this.slideLibrary, itemId: this.slideItems[index]! } })) { this.sharedStep = false; this.error('unavailable') }
      this.controls()
      return
    }
    if (this.slideComic) { this.stepComicPage(direction); return }
    const auth = this.auth
    if (!auth || this.privateKind !== 'image' || this.pending || !this.playback || this.slideItems.length < 2) return
    this.photoWarm?.abort(); this.photoWarm = undefined
    this.clearDepthPhoto()
    const epoch = this.epoch
    window.clearTimeout(this.slideTimer)
    const previous = this.playback
    this.pending = true
    const next = (this.slideIndex + direction + this.slideItems.length) % this.slideItems.length
    this.controls()
    const playback = new MediaPlayback(auth.origin, () => auth.bearer)
    try {
      const grant = await playback.open(this.slideLibrary, this.slideItems[next]!)
      if (epoch !== this.epoch || this.privateKind !== 'image') { await playback.close().catch(() => {}); return }
      if (!grant.mime.startsWith('image/')) throw Error('Unsupported photo')
      const newEpoch = ++this.epoch
      this.slideIndex = next
      this.playback = playback; this.pending = false
      this.showPhoto(grant)
      this.controls(); this.scheduleRenew(newEpoch, playback, grant.expiresAt)
      void previous.close().catch(() => {})
      this.message('Private photo · no room invitation')
      if (this.photoDepthWanted) void this.loadDepthPhoto()
    } catch {
      void playback.close().catch(() => {})
      if (epoch !== this.epoch) return
      this.pending = false; this.slideRunning = false
      this.controls(); this.message('Next slide unavailable. The slideshow is paused.')
    }
  }
  private warmNextPhoto() {
    const auth = this.auth
    const library = this.slideLibrary
    if (!auth || this.privateKind !== 'image' || this.pending || !this.playback ||
        !this.photoPreview || this.image.src !== this.photoPreview || this.photoWarmedEpoch === this.epoch ||
        this.slideItems.length < 2 || !this.maturity.allows(library) || !slug.test(library)) return
    const item = this.slideItems[(this.slideIndex + 1) % this.slideItems.length]!
    if (!opaque.test(item)) return
    this.photoWarmedEpoch = this.epoch
    this.photoWarm?.abort()
    const controller = new AbortController()
    this.photoWarm = controller
    // No additional playback grant, image transfer, or browser blob cache.
    void fetch(auth.origin + '/media/libraries/' + library + '/items/' + item + '/preview-warm', {
      method: 'POST', headers: { Authorization: 'Bearer ' + auth.bearer },
      credentials: 'omit', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
    }).then(response => { if (response.body) void response.body.cancel().catch(() => {}) })
      .catch(() => {}).finally(() => { if (this.photoWarm === controller) this.photoWarm = undefined })
  }
  private clearGif() {
    this.gifRequest?.abort(); this.gifRequest = undefined
    this.gifAnimation?.frames.forEach(frame => frame.close())
    this.gifAnimation = undefined
  }
  private showPhoto(grant: { url: string; mime: string; previewUrl?: string }) {
    this.clearGif(); this.photoFailed = false
    this.photoOriginal = grant.url
    this.photoPreview = grant.mime === 'image/gif' ? undefined : grant.previewUrl
    this.image.hidden = false
    this.image.src = this.photoPreview ?? grant.url
    if (grant.mime !== 'image/gif' || typeof ImageDecoder === 'undefined') return
    const controller = new AbortController(), epoch = this.epoch
    this.gifRequest = controller
    void fetch(grant.url, { credentials: 'include', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]) })
      .then(response => response.ok ? gifFrames(response) : undefined)
      .then(animation => {
        if (!animation) return
        if (this.gifRequest !== controller || controller.signal.aborted || this.epoch !== epoch) {
          animation.frames.forEach(frame => frame.close()); return
        }
        this.gifAnimation = { ...animation, since: performance.now() }
      }).catch(() => {}).finally(() => { if (this.gifRequest === controller) this.gifRequest = undefined })
  }

  /** Shared slideshow step: drop the previous photo's grant and load the new one. */
  private showSharedPhoto(sessionId: string) {
    window.clearTimeout(this.renew); window.clearTimeout(this.slideTimer)
    const previous = this.playback
    this.playback = undefined
    this.clearGif()
    this.image.hidden = true; this.image.removeAttribute('src')
    if (previous) void previous.close().catch(() => {})
    this.controls()
    void this.open(sessionId, 'image')
  }
  private async open(sessionId: string, kind: SharedMediaState['kind']) {
    const auth = this.auth
    const peerId = this.self
    if (!auth || !peerId) return
    const epoch = ++this.epoch
    const playback = new MediaPlayback(auth.origin, () => auth.bearer)
    try {
      const grant = await playback.openShared(sessionId, peerId)
      if (epoch !== this.epoch || !this.state) { await playback.close().catch(() => {}); return }
      if (!grant.mime.startsWith(kind + '/') || (kind !== 'image' && !this.video.canPlayType(grant.mime))) {
        await playback.close().catch(() => {}); if (epoch === this.epoch) this.mediaFailure('Unsupported media codec'); return
      }
      this.playback = playback
      if (kind === 'image') { this.showPhoto(grant) }
      else {
        this.video.hidden = false; this.video.src = grant.url
        if (kind === 'video' && this.state) {
          void this.subtitles.load(this.state.item.libraryId, this.state.item.itemId)
          this.startStereo(this.state.item.libraryId + ':' + this.state.item.itemId, httpRangeReader(grant.url, { credentials: 'include' }))
        }
      }
      this.controls()
      this.scheduleRenew(epoch, playback, grant.expiresAt)
      this.message('Joined shared media; sound is muted locally')
      void this.align()
    } catch { if (epoch === this.epoch) this.mediaFailure('Shared playback unavailable') }
  }
  // A grant lasts five minutes and is renewed two minutes early, so a renewal
  // that gets no answer is asked again until there is one. Only a no, or two
  // minutes of silence, ends what is playing.
  private scheduleRenew(epoch: number, playback: MediaPlayback, expires: number, silentSince?: number) {
    window.clearTimeout(this.renew)
    // By this device's clock, which may be wrong: never sooner than that, or later than three minutes.
    const wait = silentSince !== undefined ? 5000 : Math.min(180_000, Math.max(20_000, expires - Date.now() - 120_000))
    this.renew = window.setTimeout(async () => {
      if (epoch !== this.epoch) return
      try {
        const next = await playback.renew()
        if (epoch === this.epoch) this.scheduleRenew(epoch, playback, next)
      } catch (error) {
        if (epoch !== this.epoch) return
        const since = silentSince ?? performance.now()
        if (mediaRefused(error)) this.mediaFailure('Playback authorization expired')
        else if (performance.now() - since < 100_000) this.scheduleRenew(epoch, playback, expires, since)
        else this.mediaFailure('The media server has stopped answering')
      }
    }, wait)
  }
  private async align(explicit = false) {
    const state = this.state
    if (!state || state.kind === 'image' || !this.playback || this.video.readyState < 1) return
    const now = this.clock.now(performance.now())
    if (now === undefined) { this.video.pause(); return }
    const target = Math.min(mediaPosition(state, now), Number.isFinite(this.video.duration) ? this.video.duration : 86400)
    const adjust = correction(this.video.currentTime, target, state.playing)
    if (adjust.seek && !this.video.seeking) this.video.currentTime = target
    this.video.playbackRate = adjust.rate
    if (!state.playing || target >= this.video.duration) this.video.pause()
    else if (this.video.paused && (explicit || this.video.readyState >= 2)) {
      try { await this.video.play() }
      catch { if (this.state === state) this.message('Press Enable playback to allow browser playback') }
    }
    if (document.activeElement !== this.position) this.position.value = String(Math.round(target * 10) / 10)
  }
}
