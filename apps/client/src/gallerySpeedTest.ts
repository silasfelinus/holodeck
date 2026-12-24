// Runs the Infinite Gallery's speed test (t-032 Phase 5) from one press, in
// the headset or on the flat page. speedTest.ts says what is tried and what
// counts as keeping up; this shows each step, collects the frames, and stops a
// step as soon as it is far too slow. The test brings its own pictures and
// videos, made here in a few seconds, so every device meets the same ones and
// nobody's folders are opened. The result is kept after every step: if the
// browser gives up under the biggest wall, what was measured is still there.
import { Color3, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { Mesh, Scene, TransformNode } from '@babylonjs/core'
import { SPEED_LIBRARY, SPEED_STEPS, TOO_SLOW, displayRate, frameTimes, lateAfter, nextSpeedStep, parseSpeedResult, speedConfig, speedVerdict } from '../../../packages/gallery-core/speedTest.ts'
import type { SpeedEnd, SpeedMeasure, SpeedResult, SpeedStep } from '../../../packages/gallery-core/speedTest.ts'
import type { GalleryConfig } from '../../../packages/gallery-core/screens.ts'
import type { GalleryImage } from '../../../packages/gallery-core/timeline.ts'
import { AWAY_MS } from './galleryPerformance'
import { PictureMaker } from './pictureMaker'
import { Flock } from './huntFlock'
import type { FrameMeter } from './galleryPerformance'
import type { GallerySource, VideoSlot } from './galleryMedia'

const STORE_KEY = 'holodeck:gallery-speed-tests'
const KEPT = 5
/** Each step is given this long to settle, then measured. */
const SETTLE_MS = 2_500
/** ...or longer, until every screen has its picture or video: hanging a whole wall is not what a step is about. At most this long. */
const HANG_MS = 6_000
const MEASURE_MS = 6_000
/** Away for this long and the test ends; back sooner, the step it was on starts again. */
const GIVE_UP_MS = 90_000
/** Longer than a step: a video that starts over has to find its place again, which a visitor's own does once in an hour. */
const CLIP = { width: 1280, height: 720, rate: 30, seconds: 9 }
const CLIP_TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
const PICTURES = 6

/** Soft moving shapes with some grain, so that it costs about what a real video does. Nothing in it flashes. */
function drawClip(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, t: number, w: number, h: number, grain: HTMLCanvasElement) {
  const sky = ctx.createLinearGradient(0, 0, w, h)
  sky.addColorStop(0, 'hsl(' + (200 + 30 * Math.sin(t)) + ' 60% 26%)'); sky.addColorStop(1, 'hsl(' + (290 + 30 * Math.cos(t)) + ' 55% 34%)')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 9; i++) {
    const a = t * 2 * Math.PI / 3 + i * 0.7
    ctx.fillStyle = 'hsl(' + i * 40 + ' 60% 55% / .55)'
    ctx.beginPath(); ctx.arc(w * (0.5 + 0.38 * Math.cos(a + i)), h * (0.5 + 0.34 * Math.sin(a * (i % 2 ? 1 : -1))), h * (0.07 + 0.015 * i), 0, 2 * Math.PI); ctx.fill()
  }
  ctx.globalAlpha = 0.14
  ctx.drawImage(grain, -((t * 97) % 256), -((t * 61) % 256), w + 256, h + 256)
  ctx.globalAlpha = 1
}
/**
 * One picture as a file. An ordinary canvas's toBlob waits in Chrome for the page to be idle, which a page drawing for a
 * headset never is: a dozen of them took over a minute. An offscreen canvas is encoded at once, off the page's own thread.
 */
function picture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => void): Promise<Blob | null> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d', { alpha: false })
    if (ctx) { draw(ctx); return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 }) }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  draw(canvas.getContext('2d', { alpha: false })!)
  return new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85))
}
function grainy(size: number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!
  canvas.width = canvas.height = size
  const data = ctx.createImageData(size, size)
  let seed = 12345
  for (let i = 0; i < data.data.length; i += 4) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; data.data[i] = data.data[i + 1] = data.data[i + 2] = seed >> 16 & 255; data.data[i + 3] = 255 }
  ctx.putImageData(data, 0, 0)
  return canvas
}

/** The test's pictures and videos, standing in for the visitor's library. */
export class SpeedMedia implements GallerySource {
  readonly available = true
  #small: Blob[] = []
  #large: Blob[] = []
  #clip?: string
  readonly #maker = new PictureMaker()
  /** How the video was encoded; empty when this browser cannot make one. */
  video = ''
  /** Milliseconds each picture took from being asked for until it was decoded. */
  pictureTimes: number[] = []

  async make() {
    const grain = grainy(256)
    const made = (width: number, height: number) => Promise.all(Array.from({ length: PICTURES }, (_, i) =>
      picture(width, height, ctx => drawClip(ctx, i * 0.45, width, height, grain)).catch(() => null)))
    const [small, large] = await Promise.all([made(360, 240), made(1600, 1000)])
    this.#small = small.filter(b => !!b); this.#large = large.filter(b => !!b)
    await this.#record(grain).catch(() => { /* no videos in this browser: the result says so */ })
  }
  async #record(grain: HTMLCanvasElement) {
    if (typeof MediaRecorder === 'undefined') return
    const canvas = document.createElement('canvas')
    if (typeof canvas.captureStream !== 'function') return
    canvas.width = CLIP.width; canvas.height = CLIP.height
    const ctx = canvas.getContext('2d', { alpha: false })!
    drawClip(ctx, 0, CLIP.width, CLIP.height, grain)
    const player = document.createElement('video')
    const type = CLIP_TYPES.find(t => MediaRecorder.isTypeSupported(t) && player.canPlayType(t))
    if (!type) return
    const stream = canvas.captureStream(CLIP.rate), recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 }), parts: Blob[] = []
    recorder.addEventListener('dataavailable', e => { if (e.data.size) parts.push(e.data) })
    const ended = new Promise<void>((done, failed) => { recorder.addEventListener('stop', () => done()); recorder.addEventListener('error', () => failed(Error('Recording failed'))) })
    const started = performance.now()
    recorder.start()
    // A timer, not the display's own beat: that belongs to the headset while it is worn.
    await new Promise<void>(done => {
      const timer = setInterval(() => {
        const t = (performance.now() - started) / 1000
        drawClip(ctx, Math.min(t, CLIP.seconds), CLIP.width, CLIP.height, grain)
        if (t >= CLIP.seconds) { clearInterval(timer); done() }
      }, 1000 / CLIP.rate)
    })
    recorder.stop()
    await Promise.race([ended, new Promise((_, failed) => setTimeout(() => failed(Error('Recording did not end')), 5_000))])
    for (const track of stream.getTracks()) track.stop()
    const blob = new Blob(parts, { type: type.split(';')[0]! })
    if (blob.size < 10_000) return
    this.#clip = URL.createObjectURL(blob)
    this.video = CLIP.width + 'x' + CLIP.height + ' ' + type.replace('video/', '').replace(/["']/g, '')
  }
  get plays() { return !!this.#clip }
  items(folders: readonly { folderId: string }[], kind: 'image' | 'video'): Promise<GalleryImage[]> {
    const n = kind === 'video' ? 24 : 240
    return Promise.resolve(folders.length ? Array.from({ length: n }, (_, i) => ({ libraryId: SPEED_LIBRARY, itemId: (kind === 'video' ? 'b' : 'a') + i.toString(16).padStart(63, '0') })) : [])
  }
  async picture(item: GalleryImage, large: boolean, width: number, height: number) {
    const list = large ? this.#large : this.#small, started = performance.now()
    const blob = list[parseInt(item.itemId.slice(-8), 16) % Math.max(1, list.length)]
    if (!blob) return undefined
    // Decoded anew each time, as a picture nobody has seen yet would be.
    const picture = await this.#maker.make(blob, width, height)
    if (picture) this.pictureTimes.push(performance.now() - started)
    return picture
  }
  clearImages() { /* the test keeps its own few */ }
  decoder(): VideoSlot | undefined {
    const clip = this.#clip
    if (!clip) return undefined
    const video = document.createElement('video')
    video.muted = true; video.playsInline = true; video.preload = 'auto'
    return {
      video,
      async open() { video.loop = true; video.src = clip; await video.play().catch(() => {}) },
      async stop() { video.pause(); video.removeAttribute('src'); video.load() },
    }
  }
  dispose() {
    this.#maker.rest()
    if (this.#clip) URL.revokeObjectURL(this.#clip)
    this.#clip = undefined
  }
}

/** Test scenery: separate pieces of one shape all round, each with its own draw call, drawn wherever the visitor looks. */
class Pieces {
  #scene: Scene
  #parent: TransformNode
  #meshes: Mesh[] = []
  #material?: StandardMaterial
  constructor(scene: Scene, parent: TransformNode) { this.#scene = scene; this.#parent = parent }
  show(count: number) {
    while (this.#meshes.length > count) this.#meshes.pop()!.dispose()
    if (count && !this.#material) {
      this.#material = new StandardMaterial('gallery-speed-piece', this.#scene)
      this.#material.disableLighting = true
      this.#material.diffuseColor = Color3.Black(); this.#material.specularColor = Color3.Black(); this.#material.emissiveColor = Color3.FromHexString('#5c6bb8')
    }
    while (this.#meshes.length < count) {
      const i = this.#meshes.length, turn = i * 2.39996
      // 50 by 50 squares: 5,000 triangles, PIECE_TRIANGLES.
      const mesh = i ? this.#meshes[0]!.clone('gallery-speed-piece-' + i) : MeshBuilder.CreateTorus('gallery-speed-piece-0', { diameter: 1.6, thickness: 0.5, tessellation: 50 }, this.#scene)
      mesh.parent = this.#parent; mesh.material = this.#material!
      mesh.position.set(Math.sin(turn) * (20 + i % 5), 1.5 + (i * 1.7) % 9, Math.cos(turn) * (20 + i % 5))
      mesh.rotation.set(turn, turn * 2, 0)
      mesh.isPickable = false; mesh.checkCollisions = false; mesh.alwaysSelectAsActiveMesh = true
      this.#meshes.push(mesh)
    }
  }
  dispose() { this.show(0); this.#material?.dispose(); this.#material = undefined }
}

/** What the test needs of the gallery. */
export type SpeedHost = {
  readonly config: GalleryConfig
  readonly meter: FrameMeter
  /** Swap the test's own media in and hold back everything that would be saved. */
  beginTest(source: GallerySource): void
  showTest(config: GalleryConfig, videos: number): void
  /** Every screen shows its picture or its video. */
  hung(): boolean
  endTest(): void
  textureMB(): number
  decoders(): { live: number; frames: number }
  device(): { name: SpeedResult['device']; immersive: boolean; rate?: number; pixels: [number, number]; build: string }
}
/** `before` is what the step before this one made, in frames a second. Nothing here changes while a step is measured: whatever shows it would be redrawn, and be measured too. */
export type SpeedView = { state: 'idle' | 'preparing' | 'running'; step: SpeedStep | null; at: number; of: number; before: number | null; target: number; result: SpeedResult | null }

export class GallerySpeedTest {
  onChange: () => void = () => {}
  /** A test ended, whichever way: the result to keep. */
  onResult: (result: SpeedResult) => void = () => {}
  #host: SpeedHost
  #media?: SpeedMedia
  #pieces: Pieces
  #flock: Flock
  #state: SpeedView['state'] = 'idle'
  #run = 0
  #result: SpeedResult | null = null
  #results: SpeedResult[]
  #step: SpeedStep | null = null
  #since = 0
  #measuring = false
  /** How long this step took to settle. */
  #settled = 0
  #intervals: number[] = []
  #script: number[] = []
  #jobs: number[] = []
  #gpu: number[] = []
  #recent: number[] = []
  #framesFrom = 0
  #restarts = 0
  #heartbeat?: ReturnType<typeof setInterval>
  #lastFrame = 0

  constructor(scene: Scene, parent: TransformNode, host: SpeedHost) {
    this.#host = host
    this.#pieces = new Pieces(scene, parent)
    this.#flock = new Flock(scene, parent)
    this.#results = this.#restore()
  }
  #restore(): SpeedResult[] {
    try {
      const list = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as unknown[]
      return list.flatMap(r => { try { return [parseSpeedResult(r)] } catch { return [] } }).slice(0, KEPT)
    } catch { return [] }
  }
  #store() { try { localStorage.setItem(STORE_KEY, JSON.stringify(this.#results)) } catch { /* private mode: kept until the page closes */ } }
  /** Newest first, this device's own. */
  get results(): readonly SpeedResult[] { return this.#results }
  get running() { return this.#state !== 'idle' }
  /** The result being shown after a test; null once it is closed. */
  get shown() { return this.#state === 'idle' ? this.#result : null }
  close() { this.#result = null; this.onChange() }
  get view(): SpeedView {
    return { state: this.#state, step: this.#step, at: this.#step ? SPEED_STEPS.indexOf(this.#step) + 1 : 0, of: SPEED_STEPS.length, before: this.#state === 'running' ? this.#result?.steps.at(-1)?.fps ?? null : null, target: this.#result?.target ?? 0, result: this.shown }
  }

  async start() {
    if (this.running) return
    const run = ++this.#run
    this.#state = 'preparing'; this.#result = null; this.#step = null; this.#recent = []
    this.#lastFrame = performance.now()
    // Nothing draws while the headset is off or the tab is away, so a timer notices.
    this.#heartbeat = setInterval(() => { if (performance.now() - this.#lastFrame > GIVE_UP_MS) this.stop('stopped') }, 5_000)
    this.onChange()
    const media = new SpeedMedia()
    await media.make()
    if (run !== this.#run) { media.dispose(); return }
    this.#media = media
    const device = this.#host.device()
    this.#host.meter.watch(true)
    this.#result = {
      version: 1, id: crypto.randomUUID(), at: new Date().toISOString(), build: device.build, device: device.name, immersive: device.immersive,
      target: displayRate(device.rate, this.#recent), pixels: device.pixels, performance: { ...this.#host.config.performance }, video: media.video, end: 'interrupted', steps: [],
    }
    this.#state = 'running'
    this.#host.beginTest(media)
    this.#next()
  }
  stop(end: SpeedEnd = 'stopped') {
    if (!this.running) return
    this.#run++
    clearInterval(this.#heartbeat)
    const testing = this.#state === 'running', result = this.#result
    this.#state = 'idle'; this.#step = null
    this.#pieces.dispose(); this.#flock.dispose()
    if (testing) this.#host.endTest()
    this.#host.meter.watch(false)
    this.#media?.dispose(); this.#media = undefined
    if (result && testing && result.steps.length) { result.end = end; this.#keep(result); this.onResult(result) } else this.#result = null
    this.onChange()
  }
  #keep(result: SpeedResult) { this.#results = [structuredClone(result), ...this.#results.filter(r => r.id !== result.id)].slice(0, KEPT); this.#store() }

  #next() {
    const step = nextSpeedStep(this.#result!.steps)
    if (!step) { this.stop('finished'); return }
    this.#step = step; this.#restarts = 0
    this.#begin()
    this.onChange()
  }
  #begin() {
    const step = this.#step!, videos = this.#media!.plays ? step.videos : 0
    this.#host.showTest(speedConfig({ ...step, videos }, this.#result!.performance), videos)
    this.#pieces.show(step.pieces)
    this.#flock.show(step.ducks ?? 0)
    this.#since = performance.now(); this.#measuring = false; this.#settled = 0
    this.#intervals = []; this.#jobs = []; this.#script = []; this.#gpu = []; this.#recent = []
  }

  /** After every frame: how long since the one before, or undefined after a pause. */
  frame(interval: number | undefined) {
    if (!this.running) return
    const now = performance.now()
    this.#lastFrame = now
    if (interval === undefined) {
      if (this.#state !== 'running') return
      // Someone looked away, or a single frame took over a second. Once is forgiven; a wall that does it again and again is too much.
      if (++this.#restarts > 2) { this.#intervals = [AWAY_MS]; this.#finish('stopped', this.#settled) } else this.#begin()
      return
    }
    this.#recent.push(interval)
    let recent = this.#recent.reduce((a, b) => a + b, 0)
    while (this.#recent.length > 1 && recent - this.#recent[0]! > TOO_SLOW.seconds * 1000) recent -= this.#recent.shift()!
    if (this.#state !== 'running') return
    const elapsed = now - this.#since, meter = this.#host.meter, target = this.#result!.target
    if (!this.#settled) { if (elapsed < SETTLE_MS || (elapsed < HANG_MS && !this.#host.hung())) return; this.#settled = elapsed; this.#recent = [interval]; recent = interval }
    // Far too slow for long enough: nobody should have to stand in this. A new wall is given a moment to be built.
    if (recent >= TOO_SLOW.seconds * 900 && 1000 * this.#recent.length / recent < target * TOO_SLOW.share) {
      if (!this.#intervals.length) { this.#intervals = [...this.#recent]; this.#framesFrom = this.#host.decoders().frames }
      this.#finish('stopped', elapsed)
      return
    }
    if (!this.#measuring) { this.#measuring = true; this.#framesFrom = this.#host.decoders().frames; this.#media!.pictureTimes = []; return }
    this.#intervals.push(interval); this.#jobs.push(meter.jobs)
    this.#script.push(meter.script.last)
    if (meter.gpu.last) this.#gpu.push(meter.gpu.last)
    if (elapsed >= this.#settled + MEASURE_MS) this.#finish(undefined, elapsed)
  }
  #finish(stopped: 'stopped' | undefined, elapsed: number) {
    const result = this.#result!, step = this.#step!, times = frameTimes(this.#intervals, result.target), { live, frames } = this.#host.decoders(), meter = this.#host.meter
    const middle = (list: number[]) => list.length ? Math.round([...list].sort((a, b) => a - b)[list.length >> 1]! * 10) / 10 : 0
    const seconds = Math.max(0.5, (elapsed - this.#settled) / 1000), pictures = this.#media!.pictureTimes
    const measure: SpeedMeasure = {
      id: step.id, verdict: stopped ?? speedVerdict(times, result.target), ...times, script: this.#script.length ? middle(this.#script) : Math.round(meter.script.mean * 10) / 10, gpu: this.#gpu.length ? middle(this.#gpu) : meter.gpu.last ? Math.round(meter.gpu.mean * 10) / 10 : null,
      drawCalls: meter.drawCalls, triangles: meter.triangles, textureMB: Math.round(this.#host.textureMB() * 10) / 10,
      videosWanted: step.videos, videosLive: live, videoFps: live ? Math.round(Math.max(0, frames - this.#framesFrom) / live / seconds * 10) / 10 : 0,
      pictureMs: middle(pictures), pictureSlowMs: pictures.length ? Math.round(Math.max(...pictures)) : 0,
      ...(this.#jobs.length === this.#intervals.length ? { after: lateAfter(this.#intervals, this.#jobs, result.target) } : {}),
    }
    result.steps.push(measure)
    this.#keep(result)
    this.#next()
  }
  dispose() { this.stop('left'); this.#pieces.dispose(); this.#flock.dispose() }
}
