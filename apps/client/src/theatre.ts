// Theatre screens in a music world (Conductor resonance-worlds t-020): one big one, three
// beside each other, or six all round, for films, music videos, concerts and pictures from the
// visitor's own library. They show what the one film player shows (sharedMediaPanel.ts), so its
// subtitles, volume, resuming and the tablet's own controls are the ones there always were;
// with no film they show the cover of the music that plays. Where they hang and what the film
// does to the place is packages/resonance/screens.ts; the frames are the Infinite Gallery's.
// Local only: a room is sent nothing about it.
import { Constants, DynamicTexture, Matrix, Mesh, Quaternion, ShaderMaterial, Texture, TransformNode, Vector2, Vector3, Vector4, VertexData, VideoTexture } from '@babylonjs/core'
import type { Ray, Scene } from '@babylonjs/core'
import { buildFrames } from '../../../packages/gallery-core/frames.ts'
import type { SurfacePose } from '../../../packages/gallery-core/screens.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import type { EffectWorld, ResolvedSettings } from '../../../packages/resonance/profiles.ts'
import { FilmLight, LOOKS, SCREEN_HALO, SCREEN_SPARKS, SPARKS, projectionScreens, hereSpot, hushOf, meetsScreen, spotFor } from '../../../packages/resonance/screens.ts'
import type { Vec3 } from '../../../packages/resonance/screens.ts'
import { captionLines } from './cinemaLayout'
import type { CinemaFrame } from './cinemaScreen'
import { pagePoint } from './posterWall'
import type { StereoPlacement } from './stereoScreen'
import { canMirrorStereo, eyeAspect, isFlatVideo, isImmersive } from './stereoVideo'
import type { ShowLight } from './theatreLight'

const SLATE = [1280, 720] as const, WORDS = [1024, 192] as const
/** How often the colours of a film are looked at. */
const LOOK_MS = 160
/** From how far off a press on a screen still counts. */
const REACH = 60
const NEAR = 2
/** The halo reaches this share of the picture's height beyond its edge. */
const HALO = 0.62

export type NowPlaying = { key: string; title: string; detail: string; cover: () => Promise<string | undefined> }
export type TheatreInput = {
  world: EffectWorld
  /** The middle of that world. */
  origin: Vec3
  settings: ResolvedSettings
  /** What the film player shows, and which film it is; a new one opens the screen by itself. */
  frame: CinemaFrame | undefined
  film: string | null
  paused: boolean
  /** In a private room, whose library is their own. */
  joined?: boolean
  music: NowPlaying | null
  ground?: (x: number, z: number) => number
  deltaMs: number
}

const PICTURE_VERTEX = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world; uniform mat4 viewProjection; varying vec2 vUV; void main() { vUV = uv; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const PICTURE = `precision highp float;
uniform sampler2D picture; uniform sampler2D words; uniform vec4 crop; uniform vec4 box; uniform float lit;
varying vec2 vUV;
void main() {
  vec3 c = texture2D(picture, crop.xy + vUV * crop.zw).rgb;
  if (box.w > 0.0) { vec2 q = (vUV - box.xy) / box.zw; if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { vec4 w = texture2D(words, q); c = mix(c, w.rgb / max(w.a, 0.001), w.a); } }
  gl_FragColor = vec4(c * lit, 1.0);
}`
/** The frames have their colours in their corners, and shine a little with the picture they hold. */
const FRAME_VERTEX = `precision highp float; attribute vec3 position; attribute vec4 color; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vC; void main() { vC = color.rgb; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const FRAME = `precision highp float; uniform vec4 tone; varying vec3 vC; void main() { gl_FragColor = vec4(vC * tone.w + (vC * 0.7 + 0.06) * tone.rgb, 1.0); }`
/** Behind each screen a card larger than it: light at the edges, and nothing where the picture is. */
const HALO_VERTEX = `precision highp float; attribute vec3 position; attribute vec4 own; uniform mat4 world; uniform mat4 viewProjection; varying vec4 vO; void main() { vO = own; gl_Position = viewProjection * world * vec4(position, 1.0); }`
const HALO_PAINT = `precision highp float;
uniform vec3 edges[4]; uniform float glow;
varying vec4 vO;
void main() {
  vec2 out_ = max(abs(vO.xy) - vO.zw, 0.0); float reach = vO.w * ${(HALO * 2).toFixed(2)}, d = length(out_) / reach; if (d <= 0.0 || d >= 1.0) discard;
  // Each side has the colour of its own edge of the picture, and a corner of both.
  vec2 at = vO.xy / vO.zw; float side = out_.x / max(out_.x + out_.y, 0.0001);
  vec3 c = mix(mix(edges[3], edges[2], smoothstep(-0.8, 0.8, at.y)), mix(edges[0], edges[1], smoothstep(-0.8, 0.8, at.x)), side);
  float soft = (1.0 - d) * (1.0 - d); gl_FragColor = vec4(c * soft * glow, 1.0);
}`
/** Lights that leave the edge of the big screen. \`own\`: which corner of the speck; \`seed\`: where along the edge, how fast, how large, and when. */
const SPARK_VERTEX = `precision highp float;
attribute vec3 position; attribute vec2 own; attribute vec4 seed;
uniform mat4 world; uniform mat4 viewProjection; uniform vec2 half_; uniform float phase; uniform vec3 across; uniform vec3 above; uniform vec3 edges[4]; uniform float shine;
varying vec2 vU; varying vec3 vC;
void main() {
  float around = seed.x * 2.0 * (half_.x + half_.y) * 2.0, t = fract(phase * (0.55 + 0.9 * seed.y) + seed.w); vec2 p, out_; vec3 c;
  if (around < 2.0 * half_.x) { p = vec2(-half_.x + around, half_.y); out_ = vec2(0.0, 1.0); c = edges[2]; }
  else if (around < 2.0 * half_.x + 2.0 * half_.y) { p = vec2(half_.x, half_.y - (around - 2.0 * half_.x)); out_ = vec2(1.0, 0.0); c = edges[1]; }
  else if (around < 4.0 * half_.x + 2.0 * half_.y) { p = vec2(half_.x - (around - 2.0 * half_.x - 2.0 * half_.y), -half_.y); out_ = vec2(0.0, -1.0); c = edges[3]; }
  else { p = vec2(-half_.x, -half_.y + (around - 4.0 * half_.x - 2.0 * half_.y)); out_ = vec2(-1.0, 0.0); c = edges[0]; }
  float far = half_.y * (0.06 + 0.85 * t), sway = sin(t * 5.0 + seed.w * 40.0) * half_.y * 0.07 * t;
  p += out_ * far + vec2(-out_.y, out_.x) * sway;
  vec4 at = world * vec4(p, -half_.y * 0.5 * t * (seed.y - 0.3), 1.0);
  float size = half_.y * (0.008 + 0.016 * seed.z * seed.z) * (1.0 - 0.4 * t); at.xyz += (across * own.x + above * own.y) * size;
  vC = (c * 0.75 + 0.25) * smoothstep(0.0, 0.08, t) * (1.0 - t) * shine; vU = own;
  gl_Position = viewProjection * at;
}`
const SPARK = `precision highp float; varying vec2 vU; varying vec3 vC; void main() { float r = dot(vU, vU); if (r > 1.0) discard; gl_FragColor = vec4(vC * (1.0 - r) * (1.0 - r), 1.0); }`

type Showing = 'film' | 'photo' | 'cover' | 'card'

export class Theatre {
  readonly root: TransformNode
  readonly light = new FilmLight()
  /** Where a film in 3D is shown for each eye (stereoScreen.ts), while the big screen is up. */
  stage: StereoPlacement | undefined
  stereoMirror: StereoPlacement | undefined
  private projecting: CinemaFrame['stereo']
  private readonly scene: Scene
  private readonly canvas: HTMLCanvasElement
  private readonly host: { /** Pause, or play on. */ toggle(): void; /** The library, to choose something. */ library(): void; change(patch: Partial<ResolvedSettings>): void }
  private readonly face: Mesh
  private readonly frames: Mesh
  private readonly halo: Mesh
  private readonly sparks: Mesh
  private readonly paint: ShaderMaterial
  private readonly wood: ShaderMaterial
  private readonly glow: ShaderMaterial
  private readonly speck: ShaderMaterial
  private readonly slate: DynamicTexture
  private readonly words: DynamicTexture
  private video: { texture: VideoTexture; source: HTMLVideoElement; size: string; time: number } | null = null
  private poses: SurfacePose[] = []
  private hungAs = ''
  private slateAs = ''
  private slateBitmap?: ImageBitmap
  private wordsAs = ''
  private lastFilm: string | null = null
  private wasIn = ''
  private lookedAt = -Infinity
  private looking = false
  private still = false
  private readonly peep: CanvasRenderingContext2D | null
  private away: (() => void)[] = []
  private pulse = 0
  private flow = 0
  private phase = 0
  private origin = new Vector3()
  private said = ''
  private saidAt = -Infinity
  private showing: Showing = 'card'
  private aspect = 16 / 9
  /** Counts pictures that were painted, so that an old cover never lands on a newer slate. */
  private turn = 0

  constructor(scene: Scene, canvas: HTMLCanvasElement, host: Theatre['host']) {
    this.scene = scene; this.canvas = canvas; this.host = host
    this.root = new TransformNode('theatre', scene)
    const shader = (name: string, vertexSource: string, fragmentSource: string, attributes: string[], uniforms: string[], samplers: string[] = [], light = false) => {
      const m = new ShaderMaterial('theatre-' + name, scene, { vertexSource, fragmentSource }, { attributes, uniforms: ['world', 'viewProjection', ...uniforms], samplers, needAlphaBlending: light })
      m.backFaceCulling = !light
      if (light) { m.alphaMode = Constants.ALPHA_ONEONE; m.disableDepthWrite = true }
      return m
    }
    const mesh = (name: string, material: ShaderMaterial, alphaIndex = 0) => {
      const m = new Mesh('theatre-' + name, scene); m.parent = this.root; m.material = material; m.isPickable = false; m.checkCollisions = false; m.alwaysSelectAsActiveMesh = true; m.applyFog = false; m.alphaIndex = alphaIndex
      m.metadata = { seenFrom: 400 }
      return m
    }
    this.slate = new DynamicTexture('theatre-slate', { width: SLATE[0], height: SLATE[1] }, scene, true)
    this.words = new DynamicTexture('theatre-words', { width: WORDS[0], height: WORDS[1] }, scene, false); this.words.hasAlpha = true
    for (const t of [this.slate, this.words]) { t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.update() } // one never painted counts as still loading, and nothing would be drawn
    this.paint = shader('picture', PICTURE_VERTEX, PICTURE, ['position', 'uv'], ['crop', 'box', 'lit'], ['picture', 'words'])
    this.paint.setTexture('picture', this.slate); this.paint.setTexture('words', this.words); this.paint.setVector4('crop', new Vector4(0, 0, 1, 1)); this.paint.setVector4('box', Vector4.Zero()); this.paint.setFloat('lit', 0)
    this.wood = shader('frames', FRAME_VERTEX, FRAME, ['position', 'color'], ['tone'])
    this.glow = shader('halo', HALO_VERTEX, HALO_PAINT, ['position', 'own'], ['edges', 'glow'], [], true)
    this.speck = shader('sparks', SPARK_VERTEX, SPARK, ['position', 'own', 'seed'], ['half_', 'phase', 'across', 'above', 'edges', 'shine'], [], true)
    this.face = mesh('picture', this.paint); this.frames = mesh('frames', this.wood); this.halo = mesh('halo', this.glow, 12); this.sparks = mesh('sparks', this.speck, 31)
    this.strew()
    const small = document.createElement('canvas'); small.width = LOOKS[0]; small.height = LOOKS[1]
    this.peep = small.getContext('2d', { willReadFrequently: true })
    this.root.setEnabled(false)
    canvas.dataset.theatre = '{"on":false}'
  }

  /** The big screen's own light, for the shaders of the world it hangs in. */
  get lamp(): ShowLight { return { pose: this.poses[0] && this.light.showing > 0 ? this.poses[0] : null, on: this.light.showing, down: this.light.showing * this.dark, tone: this.light.tone } }
  /** The big screen while it is up, in the metres of its world: the guide hangs its bar under it (guideBoard.ts). */
  get big(): SurfacePose | null { return this.isUp ? this.poses[0] ?? null : null }
  private dark = 0
  private pressed = 0
  /** How much everything else here does meanwhile: less of it, so that the film is what one looks at. Pictures and covers go with music, and leave it as it is. */
  get hush() { return this.showing === 'film' ? hushOf(this.dark, this.light.showing) : 1 }
  /** A film plays on a screen here: it is what one listens to in this place, so the effects listen to it too. */
  get playsFilm() { return this.light.showing > 0 && this.showing === 'film' }
  /** Whether the screen itself draws this: all but a film in 3D, which has a picture for each eye. */
  draws(frame: CinemaFrame | undefined) { return this.isUp && isFlatVideo(frame?.stereo) }
  get isUp() { return this.root.isEnabled(false) }

  /** Specks that wait at the edge, all in one mesh. */
  private strew() {
    const positions: number[] = [], own: number[] = [], seed: number[] = [], indices: number[] = [], lose = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }
    for (let i = 0; i < SPARKS; i++) {
      const four = [(i + 0.5) / SPARKS, lose(i * 3), lose(i * 5 + 1), lose(i * 7 + 2)], n = i * 4
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(0, 0, 0); own.push(x, y); seed.push(...four) }
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
    const data = new VertexData(); data.positions = positions; data.indices = indices; data.applyToMesh(this.sparks); this.sparks.setVerticesData('own', own, false, 2); this.sparks.setVerticesData('seed', seed, false, 4)
  }

  /** Hangs the screens anew when anything about where, how many, how large or of what shape has changed. */
  private hang(input: TheatreInput, aspect: number, stereo: boolean, mirror: boolean) {
    const { world, settings } = input, screens = world.screens!, spot = spotFor(screens, world.id, settings.screenSpot)
    const shape = Math.round(aspect * 100) / 100, as = [world.id, spot.id, spot.at, settings.screen, settings.screenShape, settings.screenSize, shape, stereo, mirror].join('|')
    if (as === this.hungAs) return
    this.hungAs = as; this.aspect = shape
    this.poses = projectionScreens(screens, spot, settings, shape, input.ground, stereo && !mirror)
    this.origin.set(...input.origin); this.root.position.copyFrom(this.origin)
    const m = new Matrix(), at = new Vector3()
    const lay = (mesh: Mesh, out: (p: SurfacePose) => { x: number; y: number }, back: (i: number) => number, own = false) => {
      const positions: number[] = [], uvs: number[] = [], more: number[] = [], indices: number[] = []
      this.poses.forEach((p, i) => {
        const { x, y } = out(p)
        Matrix.ComposeToRef(Vector3.OneReadOnly, Quaternion.RotationYawPitchRoll(p.yaw, -p.pitch, 0), new Vector3(...p.position), m)
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { Vector3.TransformCoordinatesFromFloatsToRef(sx * x, sy * y, back(i), m, at); positions.push(at.x, at.y, at.z); uvs.push((sx + 1) / 2, (sy + 1) / 2); more.push(sx * x, sy * y, p.width / 2, p.height / 2) }
        indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
      })
      const data = new VertexData(); data.positions = positions; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
      if (own) mesh.setVerticesData('own', more, false, 4)
    }
    lay(this.face, p => ({ x: p.width / 2, y: p.height / 2 }), () => 0)
    lay(this.halo, p => ({ x: p.width / 2 + p.height * HALO, y: p.height / 2 * (1 + 2 * HALO) }), i => i ? 0.12 * this.poses[i]!.width + 0.4 : 0.12, true) // the others' light goes behind the big one
    const kit = buildFrames(this.poses, { choice: 'matched', layout: 'floating-dreamscape', environment: screens.frame, spacing: 0.3 }, true), data = new VertexData()
    data.positions = kit.positions; data.colors = kit.colors; data.indices = kit.indices; data.applyToMesh(this.frames); this.frames.hasVertexAlpha = false
    const big = this.poses[0]!, position = this.origin.add(new Vector3(...big.position)), rotation = Quaternion.RotationYawPitchRoll(big.yaw, -big.pitch, 0)
    this.sparks.position.set(...big.position); this.sparks.rotationQuaternion = rotation.clone()
    this.speck.setVector2('half_', new Vector2(big.width / 2, big.height / 2))
    this.stage = { position, rotation, room: { width: big.width, height: big.height } }
    const extra = mirror && screens.fixedSpot ? this.poses[1] : undefined
    this.stereoMirror = extra ? {
      position: this.origin.add(new Vector3(...extra.position)),
      rotation: Quaternion.RotationYawPitchRoll(extra.yaw, -extra.pitch, 0),
      room: { width: extra.width, height: extra.height },
    } : undefined
  }

  /** Once a frame. Takes the screens down where there are none, and says what the film's place is. */
  update(input: TheatreInput) {
    const { world, settings, film, deltaMs } = input, here = !!world.screens
    // Coming in with a film already on is no reason to open a screen that somebody left shut.
    const mode = input.frame ? input.frame.stereo : film !== null && film === this.filmed ? this.projecting : undefined
    const fixed = !!world.screens?.fixedSpot && (isFlatVideo(mode) || canMirrorStereo(mode))
    const stagePlaying = fixed && (!!input.frame || !!input.music || film !== null)
    if (here && !fixed && film !== null && film !== this.lastFilm && this.wasIn === world.id && !settings.screen) this.host.change({ screen: true })
    this.lastFilm = film; this.wasIn = world.id
    const on = here && (settings.screen || stagePlaying)
    if (on) {
      this.show(input)
      if (!this.isUp) { this.root.setEnabled(true); this.light.showing = 0 }
    }
    this.dark = on ? settings.screenDark : this.dark
    this.light.update(on, settings.soft, deltaMs)
    if (!on && this.isUp && (!here || this.light.showing === 0)) this.down()
    if (this.isUp) this.dress(deltaMs)
    this.say(on, world.id)
  }
  /** Which film was on it last. */
  private filmed: string | null = null
  private down() {
    this.root.setEnabled(false); this.release(); this.hungAs = this.slateAs = ''; this.poses = []; this.stage = this.stereoMirror = undefined; this.projecting = undefined; this.light.showing = 0; this.showing = 'card'
  }
  private show(input: TheatreInput) {
    const { frame, music, paused } = input, now = performance.now()
    // A film between two pictures, as after a jump or while more of it comes, is still that film, with its last picture up: it may end just then, and the next one follows only a film.
    if (!frame && this.showing === 'film' && input.film !== null && input.film === this.filmed) return
    const film = frame && frame.source instanceof HTMLVideoElement
    this.showing = frame ? film ? 'film' : 'photo' : music ? 'cover' : 'card'; this.filmed = film ? input.film : null; this.projecting = frame?.stereo
    const stereo = !!frame && !isFlatVideo(frame.stereo)
    const shape = !frame || frame.fit === 'cover' && !stereo ? 16 / 9 : stereo ? isImmersive(frame.stereo) ? 16 / 9 : film ? eyeAspect(frame.width, frame.height, frame.stereo!.layout) : frame.width / (2 * frame.height) : frame.width / frame.height
    // One upload per frame; stationary SBS may use the same pair of eye crops twice.
    this.hang(stereo ? { ...input, settings: { ...input.settings, screenShape: 'one' } } : input, shape, stereo, canMirrorStereo(frame?.stereo))
    // Its per-eye pictures come from stereoScreen.ts, not the flat surface.
    this.face.setEnabled(!stereo)
    if (film && frame && !stereo) this.film(frame)
    else { if (!film || stereo) this.release(); if (!stereo) this.still_(frame, music, input.joined !== false) }
    this.write(film ? frame?.caption || (paused ? 'Paused' : '') : '')
    if (now - this.lookedAt >= LOOK_MS && !(this.still && !film)) this.look(film ? frame!.source as HTMLVideoElement : this.slate.getContext().canvas as HTMLCanvasElement, !film)
  }

  /** The film straight from its player to the graphics chip, only when it has moved on: 24 times a second, not 72. */
  private film(frame: CinemaFrame) {
    const source = frame.source as HTMLVideoElement, size = source.videoWidth + 'x' + source.videoHeight
    if (this.video?.source !== source || this.video.size !== size) {
      this.release()
      // Babylon would make the element ask without its sign-in, and stop it with the texture: see stereoScreen.ts.
      const cors = source.crossOrigin, texture = new VideoTexture('theatre-film', source, this.scene, false, false, Texture.BILINEAR_SAMPLINGMODE, { autoPlay: false, autoUpdateTexture: false, independentVideoSource: true })
      source.crossOrigin = cors; texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
      this.video = { texture, source, size, time: -1 }; this.slateAs = ''; this.still = false
    }
    const { texture } = this.video!
    if (texture.getInternalTexture() && source.readyState >= 2 && source.currentTime !== this.video!.time) { this.video!.time = source.currentTime; texture.updateTexture(true) }
    this.paint.setTexture('picture', texture)
    const zoom = Math.max(1, frame.zoom), wide = frame.width / frame.height, w = (frame.fit === 'cover' ? Math.min(1, 16 / 9 / wide) : 1) / zoom, h = (frame.fit === 'cover' ? Math.min(1, wide / (16 / 9)) : 1) / zoom
    this.paint.setVector4('crop', new Vector4((1 - w) / 2, (1 - h) / 2, w, h))
  }
  private release() {
    const { video } = this
    if (!video) return
    this.video = null
    const resize = (video.texture as unknown as { _resizeInternalTexture?: EventListener })._resizeInternalTexture
    if (resize) video.source.removeEventListener('resize', resize)
    this.paint.setTexture('picture', this.slate); this.paint.setVector4('crop', new Vector4(0, 0, 1, 1))
    video.texture.dispose()
  }

  /** What hangs there with no film: a photo, the cover of the music, or a word on how to begin. */
  private still_(frame: CinemaFrame | undefined, music: NowPlaying | null, joined: boolean) {
    const image = frame?.source as HTMLImageElement | undefined, as = image ? 'photo:' + image.src + ':' + frame!.fit + frame!.zoom : music ? 'cover:' + music.key + music.title : 'card' + joined
    this.paint.setTexture('picture', this.slate); this.paint.setVector4('crop', new Vector4(0, 0, 1, 1))
    if (as === this.slateAs && frame?.bitmap === this.slateBitmap) return
    this.slateAs = as; this.slateBitmap = frame?.bitmap; this.still = false; this.lookedAt = -Infinity
    const turn = ++this.turn, c = this.slate.getContext() as unknown as CanvasRenderingContext2D, [W, H] = SLATE, done = () => { this.slate.update(); this.still = false; this.lookedAt = -Infinity }
    if (image && frame) { fill(c, frame.bitmap ?? image, frame.width, frame.height, W, H, frame!.fit === 'cover' ? 'cover' : 'whole', frame!.zoom); done(); return }
    if (!music) { card(c, W, H, joined); done(); return }
    cover(c, W, H, music, null); done()
    void music.cover().then(async url => {
      if (!url || turn !== this.turn) return
      const picture = new Image(); picture.src = url; await picture.decode()
      if (turn === this.turn) { cover(c, W, H, music, picture); done() }
    }).catch(() => { /* it hangs without its picture */ })
  }

  private write(text: string) {
    if (text === this.wordsAs) return
    this.wordsAs = text
    if (!text) { this.paint.setVector4('box', Vector4.Zero()); return }
    const c = this.words.getContext() as unknown as CanvasRenderingContext2D, [W, H] = WORDS
    c.clearRect(0, 0, W, H); c.font = '600 44px sans-serif'
    const lines = captionLines(text, line => c.measureText(line).width, W - 80, 3), wide = Math.min(W, Math.max(...lines.map(line => c.measureText(line).width)) + 44), high = lines.length * 54 + 18
    c.fillStyle = 'rgba(0,0,0,0.72)'; c.fillRect((W - wide) / 2, H - high, wide, high); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'top'
    lines.forEach((line, i) => c.fillText(line, W / 2, H - high + 13 + i * 54, W - 40)); this.words.update()
    const span = Math.min(0.9, 1.2 / this.aspect * 1.2)
    this.paint.setVector4('box', new Vector4((1 - span) / 2, 0.04, span, span * this.aspect * H / W))
  }

  /** A handful of its points, taken aside so that nothing waits for them. */
  private look(source: HTMLVideoElement | HTMLCanvasElement, once: boolean) {
    this.lookedAt = performance.now()
    if (this.looking || !this.peep || (source instanceof HTMLVideoElement && source.readyState < 2)) return
    this.looking = true
    if (once) this.still = true
    createImageBitmap(source, { resizeWidth: LOOKS[0], resizeHeight: LOOKS[1], resizeQuality: 'low' }).then(small => {
      this.peep!.drawImage(small, 0, 0); small.close()
      this.light.sees(this.peep!.getImageData(0, 0, ...LOOKS).data)
    }).catch(() => { /* a frame that cannot be looked at throws no light */ }).finally(() => { this.looking = false })
  }

  private dress(deltaMs: number) {
    const { light, scene } = this, eyes = scene.activeCamera?.getWorldMatrix(), edges = light.edges.flat()
    this.paint.setFloat('lit', Math.min(1, light.showing * 1.6))
    this.wood.setVector4('tone', new Vector4(...light.tone, 1 - 0.4 * this.dark * light.showing))
    this.glow.setArray3('edges', edges); this.speck.setArray3('edges', edges)
    this.glow.setFloat('glow', light.showing * (0.34 + 0.5 * this.pulse))
    this.phase = (this.phase + deltaMs / 1000 * (0.02 + 0.16 * this.flow)) % 1000
    this.speck.setFloat('phase', this.phase); this.speck.setFloat('shine', light.showing * (0.12 + 1.1 * this.flow))
    if (eyes) { this.speck.setVector3('across', Vector3.TransformNormal(Vector3.RightReadOnly, eyes)); this.speck.setVector3('above', Vector3.TransformNormal(Vector3.UpReadOnly, eyes)) }
  }
  /** Its two effects stand on the rack while a screen is up. */
  listen(rack: EffectRack) {
    if (this.isUp === this.away.length > 0) return
    if (this.isUp) this.away = [
      rack.mount(SCREEN_HALO, ({ values }) => { this.pulse = values.glow }),
      rack.mount(SCREEN_SPARKS, ({ values }) => { this.flow = values.flow }),
    ]
    else { for (const gone of this.away) gone(); this.away = []; this.pulse = this.flow = 0 }
  }

  /** A click, a trigger or a pinch on a screen: a film pauses or goes on, and an empty one opens the library. */
  press(ray: Ray): boolean {
    if (!this.hits(ray)) return false
    this.pressed++
    // A film that is only between two pictures, as while it loads or starts again, is still the film.
    if (this.showing === 'card' && !this.lastFilm) this.host.library(); else this.host.toggle()
    return true
  }
  /** While aiming, keep the screen from becoming a motion-magic target. */
  hits(ray: Ray): boolean { return this.isUp && this.meets(ray) < REACH }
  /** How far along a ray the nearest screen is: nothing behind it is what they point at. */
  far(ray: Ray): number { return this.isUp ? this.meets(ray) : Infinity }
  private meets(ray: Ray) {
    const from = ray.origin.subtract(this.origin).asArray() as Vec3, way = ray.direction.asArray() as Vec3
    return Math.min(Infinity, ...this.poses.map(p => meetsScreen(p, from, way)))
  }
  /** Where the film's sound comes from for somebody whose eyes are there: from the screen, but never from further off than a room is wide, or it would be faint. */
  speaker(eyes: Vector3): Vector3 | undefined {
    if (!this.stage || !this.playsFilm) return
    const way = this.stage.position.subtract(eyes), far = way.length()
    return eyes.add(way.scaleInPlace(Math.min(1, NEAR / Math.max(far, 0.01))))
  }
  /** Hangs it before somebody, where they are and look now, and switches it on. */
  bring(world: EffectWorld, origin: Vec3, eyes: Vector3, look: Vector3) {
    if (!world.screens) return
    this.host.change({ screen: true, screenSpot: hereSpot(world.id, [eyes.x - origin[0], eyes.y - origin[1], eyes.z - origin[2]], Math.atan2(look.x, look.z)) })
  }

  /** For the browser smoke and support. */
  private say(on: boolean, world: string) {
    const now = performance.now()
    if (now - this.saidAt < 250) return
    this.saidAt = now
    const big = this.poses[0], point = big && this.isUp ? pagePoint(this.scene, this.canvas, Matrix.Translation(this.origin.x, this.origin.y, this.origin.z), new Vector3(...big.position)) : ''
    const mirrors = this.isUp && this.poses.length > 1 ? this.poses.slice(1).map(p => pagePoint(this.scene, this.canvas, Matrix.Translation(this.origin.x, this.origin.y, this.origin.z), new Vector3(...p.position))) : []
    const said = JSON.stringify({ on, world, mirrors, up: this.isUp, screens: this.poses.length, showing: this.showing, wide: big ? Math.round(big.width * 10) / 10 : 0, aspect: this.aspect, effects: this.away.length, pressed: this.pressed, point,
      tone: this.light.tone.map(v => Math.round(v * 100) / 100), broken: [this.paint, this.wood, this.glow, this.speck].filter(m => m.getEffect()?.getCompilationError()).map(m => m.name).join() })
    if (said !== this.said) this.canvas.dataset.theatre = this.said = said
  }
  dispose() { for (const gone of this.away) gone(); this.release(); for (const m of [this.face, this.frames, this.halo, this.sparks]) m.dispose(); for (const m of [this.paint, this.wood, this.glow, this.speck]) m.dispose(); this.slate.dispose(); this.words.dispose(); this.root.dispose() }
}

/** A picture over the whole slate, or as large as it fits; its screen has its shape, so that leaves nothing bare. */
function fill(c: CanvasRenderingContext2D, image: CanvasImageSource, w: number, h: number, W: number, H: number, how: 'cover' | 'whole', zoom = 1) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H)
  // Whole: stretched to the slate, which is stretched back by the screen.
  if (how === 'whole') { const sw = w / zoom, sh = h / zoom; c.drawImage(image, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H); return }
  const k = Math.max(W / w, H / h) * zoom; c.drawImage(image, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k)
}
const shorter = (c: CanvasRenderingContext2D, text: string, most: number) => { let t = text; while (t.length > 1 && c.measureText(t).width > most) t = t.slice(0, -2).trimEnd() + '…'; return t }
/** The album: its cover, large, before itself, larger and out of focus. */
function cover(c: CanvasRenderingContext2D, W: number, H: number, { title, detail }: NowPlaying, picture: HTMLImageElement | null) {
  const back = c.createLinearGradient(0, 0, W, H); back.addColorStop(0, '#14323f'); back.addColorStop(1, '#2b1740'); c.fillStyle = back; c.fillRect(0, 0, W, H)
  const side = H * 0.7, x = W * 0.075, y = (H - side) / 2
  if (picture) {
    // Out of focus by way of a very small one, which every browser can do.
    const tiny = document.createElement('canvas'); tiny.width = 24; tiny.height = 14; const t = tiny.getContext('2d')!; t.drawImage(picture, 0, picture.naturalHeight * 0.2, picture.naturalWidth, picture.naturalHeight * 0.58, 0, 0, 24, 14)
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.globalAlpha = 0.75; c.drawImage(tiny, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1); c.globalAlpha = 1
    c.fillStyle = 'rgba(4,10,20,0.34)'; c.fillRect(0, 0, W, H); c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 50; c.drawImage(picture, x, y, side, side); c.restore()
  } else { c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x, y, side, side); c.fillStyle = 'rgba(255,255,255,0.4)'; c.font = '220px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♪', x + side / 2, y + side / 2) }
  const left = x + side + W * 0.05, most = W - left - W * 0.05; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#ffffff'; c.font = '700 58px sans-serif'
  const lines = captionLines(title, line => c.measureText(line).width, most, 3).map(line => shorter(c, line, most)), top = H / 2 - (lines.length * 68 + 60) / 2 + 50
  lines.forEach((line, i) => c.fillText(line, left, top + i * 68)); c.fillStyle = 'rgba(255,255,255,0.78)'; c.font = '400 36px sans-serif'; c.fillText(shorter(c, detail, most), left, top + lines.length * 68 + 6)
}
/** Nothing yet: what to do about it. */
function card(c: CanvasRenderingContext2D, W: number, H: number, joined: boolean) {
  const back = c.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H / 2, W * 0.62); back.addColorStop(0, '#1d4a5c'); back.addColorStop(0.55, '#10283c'); back.addColorStop(1, '#080f20'); c.fillStyle = back; c.fillRect(0, 0, W, H)
  c.strokeStyle = 'rgba(190,240,240,0.7)'; c.lineWidth = 6; c.beginPath(); c.arc(W / 2, H * 0.36, 74, 0, 7); c.stroke()
  c.fillStyle = 'rgba(210,250,245,0.9)'; c.beginPath(); c.moveTo(W / 2 - 24, H * 0.36 - 38); c.lineTo(W / 2 + 42, H * 0.36); c.lineTo(W / 2 - 24, H * 0.36 + 38); c.fill()
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#f2fbfa'; c.font = '700 56px sans-serif'; c.fillText('Press to choose something to watch', W / 2, H * 0.66)
  c.fillStyle = 'rgba(214,238,240,0.78)'; c.font = '400 34px sans-serif'; c.fillText(joined ? 'Music videos, concerts, films and slideshows from your library play here.' : 'Sign in to your private room first to play your own films and music here.', W / 2, H * 0.75); c.fillText('With music on, the album’s cover hangs here.', W / 2, H * 0.82)
}
