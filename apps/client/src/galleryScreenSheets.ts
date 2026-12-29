// The gallery's pictures, drawn together (t-032 Phase 5). A plane, a material
// and a texture for every screen cost the headset one draw call a screen for
// each eye: 400 for the 200-screen wall. Here every screen of one size and
// shape is a layer of one texture array and an instance of one mesh, so any
// number of them is a single draw call. A new picture comes as bytes, smaller
// copies and all (pictureMaker.ts), is handed over a piece a frame, and is
// faded in by the graphics chip from a spare layer. Cards with words are
// painted here. A screen with a live video steps out and
// shows its decoder's own texture (galleryRoom.ts).
import { Constants, Matrix, Mesh, MeshBuilder, Quaternion, RawTexture2DArray, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core'
import type { Engine, Observer, Scene, ThinEngine, TransformNode, WebGLHardwareTexture } from '@babylonjs/core'
import type { SurfacePose } from '../../../packages/gallery-core/screens.ts'
import { levelCount, levelSize, nextPart } from '../../../packages/gallery-core/pictureLevels.ts'
import type { Picture, PicturePart } from '../../../packages/gallery-core/pictureLevels.ts'
import { frameJob } from './galleryPerformance'

/** Layers kept free in each sheet for pictures that are fading in; a sheet of one screen needs only one. */
const SPARE = 3
const FADE_MS = 400
/** Painting stops for this frame once it has taken this long; the rest follow in the next ones. */
const PAINT_MS = 3
/** Bytes of new pictures handed over in one frame: a headset has room for little, and a frame it misses is seen. */
const BYTES = { headset: 192 * 1024, page: 4 * 1024 * 1024 }
/** Copying a picture on into its layer happens inside the graphics chip: counted as this much of handing it over. */
const COPY = 0.25

export type Paint = (context: CanvasRenderingContext2D, width: number, height: number) => void
type Waiting = { paint?: Paint; picture?: Picture; fade: boolean; hung?: boolean }
/** The picture being handed over: its desk is taken until all of it is in its layer. */
type Job = { slot: Slot; layer: number; spare: boolean; picture: Picture; part?: PicturePart }
type Slot = { sheet: Sheet; layer: number; next: number; mix: number; pose?: SurfacePose; shown: boolean; mirrored: boolean; hung: boolean }
type Sheet = {
  width: number; height: number; levels: number; layers: number; free: number[]
  /**
   * Where a picture lands first. The array is drawn from in every frame, so only the graphics chip writes to it, in its own
   * time; and the browser hands a canvas straight to a flat texture, but reads it back for an array.
   */
  desk?: WebGLTexture
  texture: RawTexture2DArray; mesh: Mesh; material: ShaderMaterial; canvas: HTMLCanvasElement; context: CanvasRenderingContext2D
  slots: Slot[]
  /** What is drawn: the screens themselves, then those the floor shows. */
  drawn: Slot[]; upright: number; values: Float32Array; moved: boolean; faded: boolean
}

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec2 uv; attribute vec4 sheet;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec2 vUV; varying vec4 vSheet; varying float vHeight;
void main() {
#include<instancesVertex>
  vec4 at = finalWorld * vec4(position, 1.0);
  gl_Position = viewProjection * at;
  vUV = uv; vSheet = sheet; vHeight = at.y;
}`
const FRAGMENT = `precision highp float; precision highp sampler2DArray;
uniform sampler2DArray pictures;
varying vec2 vUV; varying vec4 vSheet; varying float vHeight;
void main() {
  // The floor's picture of a screen: soft, from the smaller copies, and fainter the deeper it lies.
  if (vSheet.w > 0.0) { gl_FragColor = vec4(textureLod(pictures, vec3(vUV, floor(vSheet.y + 0.5)), 3.2).rgb * vSheet.w * exp(vHeight * 0.2), 1.0); return; }
  vec3 now = texture(pictures, vec3(vUV, floor(vSheet.x + 0.5))).rgb;
  if (vSheet.z > 0.0) now = mix(now, texture(pictures, vec3(vUV, floor(vSheet.y + 0.5))).rgb, vSheet.z);
  gl_FragColor = vec4(now, 1.0);
}`

export class ScreenSheets {
  #scene: Scene
  #parent: TransformNode
  #sheets: Sheet[] = []
  #slots = new Map<string, Slot>()
  #queue = new Map<string, Waiting>()
  #job?: Job
  #from?: WebGLFramebuffer
  #restored: Observer<ThinEngine> | null
  /** The screens stand on a floor that shows them: each is drawn a second time below it, in the same draw call. */
  #mirror = 0
  /** The browser took the graphics memory back and gave it again: every picture has to be painted anew. */
  onLost: () => void = () => {}

  constructor(scene: Scene, parent: TransformNode) {
    this.#scene = scene; this.#parent = parent
    this.#restored = scene.getEngine().onContextRestoredObservable.add(() => {
      this.#from = undefined; this.#job = undefined
      for (const slot of this.#slots.values()) slot.hung = false
      for (const s of this.#sheets) this.#store(s)
      this.onLost()
    }) as unknown as Observer<ThinEngine>
  }
  /** Graphics memory held by the pictures and their smaller copies, and the desk of each sheet. */
  get bytes() { return this.#sheets.reduce((sum, s) => sum + s.width * s.height * 4 * (s.layers + 1) * 4 / 3, 0) }

  /** One entry a screen: the size its picture is drawn at. Same size, same sheet. */
  build(screens: readonly { id: string; width: number; height: number }[]) {
    this.#clear()
    const sizes = new Map<string, string[]>()
    for (const s of screens) { const key = s.width + 'x' + s.height; sizes.set(key, [...sizes.get(key) ?? [], s.id]) }
    const most = this.#engine.getCaps().texture2DArrayMaxLayerCount || 256
    for (const [key, ids] of sizes) for (let from = 0; from < ids.length; from += most - SPARE) {
      const [width, height] = key.split('x').map(Number) as [number, number], here = ids.slice(from, from + most - SPARE)
      const sheet = this.#sheet(width, height, here.length)
      here.forEach((id, layer) => { const slot: Slot = { sheet, layer, next: layer, mix: 0, shown: false, mirrored: false, hung: false }; sheet.slots.push(slot); this.#slots.set(id, slot) })
    }
  }
  get #engine() { return this.#scene.getEngine() as Engine }

  #sheet(width: number, height: number, count: number): Sheet {
    const scene = this.#scene, spare = Math.min(SPARE, count), layers = count + spare, name = 'gallery-sheet-' + width + 'x' + height
    const texture = new RawTexture2DArray(null, 1, 1, 1, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
    const material = new ShaderMaterial(name, scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'uv', 'sheet'], uniforms: ['world', 'viewProjection'], samplers: ['pictures'] })
    material.backFaceCulling = false
    material.setTexture('pictures', texture)
    const mesh = MeshBuilder.CreatePlane(name, { size: 1 }, scene)
    mesh.parent = this.#parent; mesh.material = material
    mesh.isPickable = false; mesh.checkCollisions = false; mesh.alwaysSelectAsActiveMesh = true
    mesh.setEnabled(false)
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const sheet: Sheet = {
      width, height, layers, levels: levelCount(width, height), free: Array.from({ length: spare }, (_, i) => count + i),
      texture, mesh, material, canvas, context: canvas.getContext('2d', { alpha: false })!, slots: [], drawn: [], upright: 0, values: new Float32Array(0), moved: true, faded: false,
    }
    this.#store(sheet)
    this.#sheets.push(sheet)
    return sheet
  }
  /**
   * Room for the pictures, of a size that never changes. Babylon's own array can be resized, and Chrome then moves
   * all of it about as its layers are filled; so Babylon keeps a tiny one, and this takes its place.
   */
  #store(sheet: Sheet) {
    const engine = this.#engine, gl = engine._gl, texture = sheet.texture.getInternalTexture()
    const held = texture?._hardwareTexture as WebGLHardwareTexture | null | undefined
    if (!texture || !held) return
    const settle = (target: number) => {
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }
    gl.deleteTexture(held.underlyingResource)
    held.set(gl.createTexture()!)
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, texture, true, true)
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, sheet.levels + 1, gl.RGBA8, sheet.width, sheet.height, sheet.layers)
    settle(gl.TEXTURE_2D_ARRAY)
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, null)
    sheet.desk = gl.createTexture()!
    this.#withDesk(sheet, () => {
      gl.texStorage2D(gl.TEXTURE_2D, sheet.levels + 1, gl.RGBA8, sheet.width, sheet.height)
      settle(gl.TEXTURE_2D)
    })
  }
  /** Work on a sheet's desk, on a texture unit of our own choosing, and leave Babylon's idea of it true. */
  #withDesk(sheet: Sheet, work: () => void) {
    const engine = this.#engine, gl = engine._gl
    engine._bindTextureDirectly(gl.TEXTURE_2D, null, true, true)
    gl.bindTexture(gl.TEXTURE_2D, sheet.desk!)
    work()
    gl.bindTexture(gl.TEXTURE_2D, null)
  }

  /** How strongly the floor shows the screens; 0 not at all. */
  set mirror(strength: number) { if (strength === this.#mirror) return; this.#mirror = strength; for (const s of this.#sheets) s.moved = true }
  get mirror() { return this.#mirror }
  /** Where a screen hangs, whether its picture is to be seen, and whether the floor may show it: also while a video stands in for its still. */
  place(id: string, pose: SurfacePose, shown: boolean, mirrored = shown) {
    const slot = this.#slots.get(id)
    if (!slot || (slot.pose === pose && slot.shown === shown && slot.mirrored === mirrored)) return
    slot.pose = pose; slot.shown = shown; slot.mirrored = mirrored
    slot.sheet.moved = true
  }
  /** Paint a screen's picture soon: at once over what is there, or faded in. The last one asked for wins. */
  paint(id: string, paint: Paint, fade = false, hung = false) { if (this.#slots.has(id)) this.#queue.set(id, { paint, fade, hung }) }
  /** Hang a picture made for this screen's size: faded in over what is there. The last one asked for wins. */
  hang(id: string, picture: Picture) {
    const sheet = this.#slots.get(id)?.sheet
    if (sheet && picture.width === sheet.width && picture.height === sheet.height) this.#queue.set(id, { picture, fade: true })
  }
  /** A picture hangs there, or is fading in. */
  hung(id: string) { return !!this.#slots.get(id)?.hung }

  /**
   * In a headset (`steady`) a frame takes a piece of a picture or one card: a browser hands the work on, so the clock here
   * cannot see what more would cost.
   */
  update(deltaMs: number, steady = false) {
    const started = performance.now()
    let bytes = steady ? BYTES.headset : BYTES.page
    if (this.#job) bytes = this.#carryOn(this.#job, bytes)
    if (bytes > 0) for (const [id, { paint, picture, fade, hung }] of this.#queue) {
      const slot = this.#slots.get(id)!, spare = fade && slot.shown
      // Fading already, or nowhere to paint the next one yet: its turn comes.
      if (slot.next !== slot.layer || (spare && !slot.sheet.free.length)) continue
      this.#queue.delete(id)
      const layer = spare ? slot.sheet.free.shift()! : slot.layer
      if (picture) bytes = this.#carryOn({ slot, layer, spare, picture }, bytes)
      else {
        this.#upload(slot.sheet, layer, paint!)
        this.#show(slot, layer, spare, !!hung)
        if (steady) bytes = 0
      }
      if (bytes <= 0 || performance.now() - started > PAINT_MS) break
    }
    for (const sheet of this.#sheets) {
      for (const slot of sheet.slots) if (slot.next !== slot.layer) {
        slot.mix += deltaMs / FADE_MS
        sheet.faded = true
        if (slot.mix >= 1) { sheet.free.push(slot.layer); slot.layer = slot.next; slot.mix = 0 }
      }
      if (sheet.moved) this.#arrange(sheet)
      else if (sheet.faded) { this.#values(sheet); sheet.mesh.thinInstanceBufferUpdated('sheet') }
      sheet.faded = false
    }
  }
  #values(sheet: Sheet) { sheet.drawn.forEach((slot, i) => { sheet.values[i * 4] = slot.layer; sheet.values[i * 4 + 1] = slot.next; sheet.values[i * 4 + 2] = slot.mix; sheet.values[i * 4 + 3] = i < sheet.upright ? 0 : this.#mirror }) }
  #arrange(sheet: Sheet) {
    sheet.moved = false
    const upright = sheet.slots.filter(s => s.shown && s.pose)
    sheet.upright = upright.length
    sheet.drawn = this.#mirror > 0 ? [...upright, ...sheet.slots.filter(s => s.mirrored && s.pose)] : upright
    const n = sheet.drawn.length
    sheet.mesh.setEnabled(n > 0)
    if (!n) return
    const matrices = new Float32Array(n * 16), size = new Vector3(), at = new Vector3(), turn = new Quaternion(), matrix = new Matrix()
    sheet.drawn.forEach(({ pose }, i) => {
      size.copyFromFloats(pose!.width, pose!.height, 1); at.copyFromFloats(...pose!.position)
      Quaternion.RotationYawPitchRollToRef(pose!.yaw, -pose!.pitch, 0, turn)
      Matrix.ComposeToRef(size, turn, at, matrix)
      matrix.copyToArray(matrices, i * 16)
      // Upside down below the floor, which lies at height 0.
      if (i >= sheet.upright) for (const k of [1, 5, 9, 13]) matrices[i * 16 + k] = -matrices[i * 16 + k]!
    })
    sheet.values = new Float32Array(n * 4)
    this.#values(sheet)
    sheet.mesh.thinInstanceSetBuffer('matrix', matrices, 16, true)
    sheet.mesh.thinInstanceSetBuffer('sheet', sheet.values, 4, false)
  }

  #show(slot: Slot, layer: number, spare: boolean, hung: boolean) {
    slot.hung = hung
    if (spare) { slot.next = layer; slot.mix = 0; slot.sheet.faded = true }
  }
  /**
   * Hand over as much of a picture as there is room for; what room is left, 0 while it is not all there. Once it lies on the
   * desk whole it is copied into its layer.
   */
  #carryOn(job: Job, bytes: number): number {
    const { sheet } = job.slot, { width, height, levels } = job.picture, parts: PicturePart[] = []
    this.#job = undefined
    if (!sheet.desk) return bytes
    frameJob('pictures')
    let part = nextPart(width, height, job.part, bytes)
    while (part && bytes > 0) { parts.push(job.part = part); bytes -= part.bytes; part = nextPart(width, height, part, bytes) }
    const engine = this.#engine, gl = engine._gl
    if (parts.length) this.#withDesk(sheet, () => {
      engine._unpackFlipY(false)
      for (const { level, row, rows } of parts) {
        const w = levelSize(width, height, level)[0]
        gl.texSubImage2D(gl.TEXTURE_2D, level, 0, row, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, levels[level]!, row * w * 4)
      }
    })
    if (part || bytes <= 0) { this.#job = job; return 0 }
    this.#copy(sheet, job.layer)
    this.#show(job.slot, job.layer, job.spare, true)
    return bytes - levels.reduce((sum, l) => sum + l.length, 0) * COPY
  }

  /** Paint a card on the desk, make its smaller copies there, and copy them all into one layer. */
  #upload(sheet: Sheet, layer: number, paint: Paint) {
    const engine = this.#engine, gl = engine._gl
    if (!sheet.desk) return
    frameJob('cards')
    sheet.context.save()
    try { paint(sheet.context, sheet.width, sheet.height) } finally { sheet.context.restore() }
    this.#withDesk(sheet, () => {
      engine._unpackFlipY(true)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sheet.canvas)
      gl.generateMipmap(gl.TEXTURE_2D)
    })
    this.#copy(sheet, layer)
  }
  /** What lies on the desk, into one layer. */
  #copy(sheet: Sheet, layer: number) {
    const engine = this.#engine, gl = engine._gl, texture = sheet.texture.getInternalTexture()
    if (!texture) return
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.#from ??= gl.createFramebuffer()!)
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, texture, true)
    for (let level = 0; level <= sheet.levels; level++) {
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet.desk!, level)
      gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, layer, 0, 0, Math.max(1, sheet.width >> level), Math.max(1, sheet.height >> level))
    }
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, null)
    // Let go of the desk, and leave drawing where the engine thinks it is.
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, engine._currentFramebuffer)
  }

  #clear() {
    for (const s of this.#sheets) { s.mesh.dispose(); s.material.dispose(); s.texture.dispose(); if (s.desk) this.#engine._gl?.deleteTexture(s.desk) }
    this.#sheets = []; this.#slots.clear(); this.#queue.clear(); this.#job = undefined
  }
  dispose() {
    this.#clear()
    this.#scene.getEngine().onContextRestoredObservable.remove(this.#restored as never)
    if (this.#from) this.#engine._gl?.deleteFramebuffer(this.#from)
  }
}
