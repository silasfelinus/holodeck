// The gallery's pictures, drawn together (t-032 Phase 5). A plane, a material
// and a texture for every screen cost the headset one draw call a screen for
// each eye: 400 for the 200-screen wall. Here every screen of one size and
// shape is a layer of one texture array and an instance of one mesh, so any
// number of them is a single draw call. A new picture is painted into a spare
// layer and faded in by the graphics chip: one upload where the old crossfade
// took four, and no canvas kept for each screen. A screen with a live video steps out and
// shows its decoder's own texture (galleryRoom.ts).
import { Constants, Matrix, Mesh, MeshBuilder, Quaternion, RawTexture2DArray, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core'
import type { Engine, Observer, Scene, ThinEngine, TransformNode } from '@babylonjs/core'
import type { SurfacePose } from '../../../packages/gallery-core/screens.ts'

/** Layers kept free in each sheet for pictures that are fading in; a sheet of one screen needs only one. */
const SPARE = 3
const FADE_MS = 400
/** Painting stops for this frame once it has taken this long; the rest follow in the next ones. */
const PAINT_MS = 3
/** Smaller copies made of each picture, so that far screens do not shimmer. */
const LEVELS = 5

export type Paint = (context: CanvasRenderingContext2D, width: number, height: number) => void
type Slot = { sheet: Sheet; layer: number; next: number; mix: number; pose?: SurfacePose; shown: boolean }
type Sheet = {
  width: number; height: number; levels: number; layers: number; free: number[]
  texture: RawTexture2DArray; mesh: Mesh; material: ShaderMaterial; canvas: HTMLCanvasElement; context: CanvasRenderingContext2D
  slots: Slot[]; drawn: Slot[]; values: Float32Array; moved: boolean; faded: boolean
}

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec2 uv; attribute vec3 sheet;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec2 vUV; varying vec3 vSheet;
void main() {
#include<instancesVertex>
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0);
  vUV = uv; vSheet = sheet;
}`
const FRAGMENT = `precision highp float; precision highp sampler2DArray;
uniform sampler2DArray pictures;
varying vec2 vUV; varying vec3 vSheet;
void main() {
  vec3 now = texture(pictures, vec3(vUV, floor(vSheet.x + 0.5))).rgb;
  if (vSheet.z > 0.0) now = mix(now, texture(pictures, vec3(vUV, floor(vSheet.y + 0.5))).rgb, vSheet.z);
  gl_FragColor = vec4(now, 1.0);
}`

export class ScreenSheets {
  #scene: Scene
  #parent: TransformNode
  #sheets: Sheet[] = []
  #slots = new Map<string, Slot>()
  #queue = new Map<string, { paint: Paint; fade: boolean }>()
  #targets?: [WebGLFramebuffer, WebGLFramebuffer]
  #restored: Observer<ThinEngine> | null
  /** The browser took the graphics memory back and gave it again: every picture has to be painted anew. */
  onLost: () => void = () => {}

  constructor(scene: Scene, parent: TransformNode) {
    this.#scene = scene; this.#parent = parent
    this.#restored = scene.getEngine().onContextRestoredObservable.add(() => {
      this.#targets = undefined
      for (const s of this.#sheets) this.#limit(s)
      this.onLost()
    }) as unknown as Observer<ThinEngine>
  }
  /** Graphics memory held by the pictures and their smaller copies. */
  get bytes() { return this.#sheets.reduce((sum, s) => sum + s.width * s.height * 4 * s.layers * 4 / 3, 0) }

  /** One entry a screen: the size its picture is drawn at. Same size, same sheet. */
  build(screens: readonly { id: string; width: number; height: number }[]) {
    this.#clear()
    const sizes = new Map<string, string[]>()
    for (const s of screens) { const key = s.width + 'x' + s.height; sizes.set(key, [...sizes.get(key) ?? [], s.id]) }
    const most = this.#engine.getCaps().texture2DArrayMaxLayerCount || 256
    for (const [key, ids] of sizes) for (let from = 0; from < ids.length; from += most - SPARE) {
      const [width, height] = key.split('x').map(Number) as [number, number], here = ids.slice(from, from + most - SPARE)
      const sheet = this.#sheet(width, height, here.length)
      here.forEach((id, layer) => { const slot: Slot = { sheet, layer, next: layer, mix: 0, shown: false }; sheet.slots.push(slot); this.#slots.set(id, slot) })
    }
  }
  get #engine() { return this.#scene.getEngine() as Engine }

  #sheet(width: number, height: number, count: number): Sheet {
    const scene = this.#scene, spare = Math.min(SPARE, count), layers = count + spare, name = 'gallery-sheet-' + width + 'x' + height
    const texture = new RawTexture2DArray(null, width, height, layers, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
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
      width, height, layers, levels: Math.min(LEVELS, Math.floor(Math.log2(Math.max(width, height)))), free: Array.from({ length: spare }, (_, i) => count + i),
      texture, mesh, material, canvas, context: canvas.getContext('2d', { alpha: false })!, slots: [], drawn: [], values: new Float32Array(0), moved: true, faded: false,
    }
    this.#limit(sheet)
    this.#sheets.push(sheet)
    return sheet
  }
  /** Only as many smaller copies are looked at as are made. */
  #limit(sheet: Sheet) {
    const engine = this.#engine, gl = engine._gl
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, sheet.texture.getInternalTexture(), true)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, sheet.levels)
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, null)
  }

  /** Where a screen hangs, and whether its picture is to be seen. */
  place(id: string, pose: SurfacePose, shown: boolean) {
    const slot = this.#slots.get(id)
    if (!slot || (slot.pose === pose && slot.shown === shown)) return
    slot.pose = pose; slot.shown = shown
    slot.sheet.moved = true
  }
  /** Paint a screen's picture soon: at once over what is there, or faded in. The last one asked for wins. */
  paint(id: string, paint: Paint, fade = false) { if (this.#slots.has(id)) this.#queue.set(id, { paint, fade }) }
  /** Pictures still to be painted. */
  get waiting() { return this.#queue.size }

  update(deltaMs: number) {
    const started = performance.now()
    for (const [id, { paint, fade }] of this.#queue) {
      const slot = this.#slots.get(id)!, spare = fade && slot.shown
      // Fading already, or nowhere to paint the next one yet: its turn comes.
      if (slot.next !== slot.layer || (spare && !slot.sheet.free.length)) continue
      this.#queue.delete(id)
      const layer = spare ? slot.sheet.free.shift()! : slot.layer
      this.#upload(slot.sheet, layer, paint)
      if (spare) { slot.next = layer; slot.mix = 0; slot.sheet.faded = true }
      if (performance.now() - started > PAINT_MS) break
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
  #values(sheet: Sheet) { sheet.drawn.forEach((slot, i) => { sheet.values[i * 3] = slot.layer; sheet.values[i * 3 + 1] = slot.next; sheet.values[i * 3 + 2] = slot.mix }) }
  #arrange(sheet: Sheet) {
    sheet.moved = false
    sheet.drawn = sheet.slots.filter(s => s.shown && s.pose)
    const n = sheet.drawn.length
    sheet.mesh.setEnabled(n > 0)
    if (!n) return
    const matrices = new Float32Array(n * 16), size = new Vector3(), at = new Vector3(), turn = new Quaternion(), matrix = new Matrix()
    sheet.drawn.forEach(({ pose }, i) => {
      size.copyFromFloats(pose!.width, pose!.height, 1); at.copyFromFloats(...pose!.position)
      Quaternion.RotationYawPitchRollToRef(pose!.yaw, -pose!.pitch, 0, turn)
      Matrix.ComposeToRef(size, turn, at, matrix)
      matrix.copyToArray(matrices, i * 16)
    })
    sheet.values = new Float32Array(n * 3)
    this.#values(sheet)
    sheet.mesh.thinInstanceSetBuffer('matrix', matrices, 16, true)
    sheet.mesh.thinInstanceSetBuffer('sheet', sheet.values, 3, false)
  }

  /** Paint one layer and make its smaller copies, touching no other. */
  #upload(sheet: Sheet, layer: number, paint: Paint) {
    const engine = this.#engine, gl = engine._gl, texture = sheet.texture.getInternalTexture()
    if (!texture) return
    sheet.context.save()
    try { paint(sheet.context, sheet.width, sheet.height) } finally { sheet.context.restore() }
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, texture, true)
    engine._unpackFlipY(true)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, sheet.width, sheet.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, sheet.canvas)
    engine._bindTextureDirectly(gl.TEXTURE_2D_ARRAY, null)
    const [from, to] = this.#targets ??= [gl.createFramebuffer()!, gl.createFramebuffer()!], source = texture._hardwareTexture!.underlyingResource as WebGLTexture
    const scissor = gl.isEnabled(gl.SCISSOR_TEST)
    if (scissor) gl.disable(gl.SCISSOR_TEST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to)
    const at = (level: number) => [Math.max(1, sheet.width >> level), Math.max(1, sheet.height >> level)] as const
    for (let level = 1; level <= sheet.levels; level++) {
      const [w, h] = at(level - 1), [x, y] = at(level)
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, source, level - 1, layer)
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, source, level, layer)
      gl.blitFramebuffer(0, 0, w, h, 0, 0, x, y, gl.COLOR_BUFFER_BIT, gl.LINEAR)
    }
    // Let go of the texture, and leave drawing where the engine thinks it is.
    gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, null, 0, 0); gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, null, 0, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, engine._currentFramebuffer)
    if (scissor) gl.enable(gl.SCISSOR_TEST)
  }

  #clear() {
    for (const s of this.#sheets) { s.mesh.dispose(); s.material.dispose(); s.texture.dispose() }
    this.#sheets = []; this.#slots.clear(); this.#queue.clear()
  }
  dispose() {
    this.#clear()
    this.#scene.getEngine().onContextRestoredObservable.remove(this.#restored as never)
    const gl = this.#engine._gl
    for (const target of this.#targets ?? []) gl?.deleteFramebuffer(target)
  }
}
