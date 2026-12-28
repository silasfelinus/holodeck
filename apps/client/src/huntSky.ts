// The sky of a hunt in which stars are joined up (packages/finders-keepers/sky.ts): the
// stars, the lines between them, the pictures that light up, the chart that says which
// two are asked for, and whoever points at one and then at another. All of it hangs on
// one dome round the player's eyes. The dome can be turned; the floor never is.
import { DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, ShaderMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { Vec3 } from '../../../packages/finders-keepers/contract.ts'
import { figureOf } from '../../../packages/finders-keepers/figures.ts'
import type { Figure } from '../../../packages/finders-keepers/figures.ts'
import { answerOf } from '../../../packages/finders-keepers/run.ts'
import type { Placed, Sky } from '../../../packages/finders-keepers/sky.ts'
import { fit, rounded } from './huntBoard'
import type { HuntPaint } from './huntShaders'

type Ctx = CanvasRenderingContext2D
export type SkySide = 'left' | 'right' | 'mouse'
/** How far out each layer is: the pictures behind the lines behind the stars. */
const FAR = { picture: 100, line: 96, star: 92 } as const
/** Degrees: how far off a star may be pointed at, and how large the largest is from its middle to a tip. */
const NEAR = { page: 2.1, headset: 2.7 } as const, BIG = 1.12
const RAD = Math.PI / 180, INK = '#1c1026', PAPER = '#fff1cf', RED = '#e2432f', TEAL = '#1f9a94'
const KITS: readonly Vec3[] = [[1, 0.45, 0.32], [0.3, 0.9, 0.86]]
const FAT = '900 {}px "Cooper Black", "Souvenir", Georgia, "Noto Serif", serif', TYPE = '700 {}px "Courier New", "Cutive Mono", "Noto Sans Mono", monospace'
export const CHART = { width: 640, height: 704, wide: 0.3 } as const

// ---- Drawing a constellation on paper

/** A figure's picture, in its own units round the middle: first a pale edge all round it, as a sticker has, or a line alone would be lost against the night. */
export function drawFigure(ctx: Ctx, figure: Figure, edge = 0) {
  ctx.lineJoin = ctx.lineCap = 'round'
  const strokes = figure.art.map(([fill, path, pen = 4]) => ({ fill, path: new Path2D(path), pen }))
  if (edge) { ctx.strokeStyle = PAPER; for (const { path, pen } of strokes) { ctx.lineWidth = pen + edge * 2; ctx.stroke(path) } }
  for (const { fill, path, pen } of strokes) { if (fill) { ctx.fillStyle = fill; ctx.fill(path) } if (pen) { ctx.strokeStyle = INK; ctx.lineWidth = pen; ctx.stroke(path) } }
}
function starPath(ctx: Ctx, x: number, y: number, r: number) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, d = i % 2 ? r * 0.5 : r; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) } ctx.closePath() }
/** The chart of one: its picture pale, its lines, its stars, and the two that count. Those differ in more than color: one is ringed, the other is boxed. */
export function drawChart(ctx: Ctx, figure: Figure, marks: readonly [number, number], done: boolean, pale = 0.24, pen = 1) {
  ctx.save(); ctx.globalAlpha = done ? 1 : pale; drawFigure(ctx, figure); ctx.restore()
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 3 * pen; ctx.setLineDash([1, 7 * pen]); for (const [a, b] of figure.lines) { ctx.beginPath(); ctx.moveTo(...figure.stars[a]!); ctx.lineTo(...figure.stars[b]!); ctx.stroke() } ctx.restore()
  ctx.save(); ctx.lineJoin = 'round'
  figure.stars.forEach(([x, y], i) => {
    const which = marks.indexOf(i)
    if (which < 0) { starPath(ctx, x, y, 8 * pen); ctx.strokeStyle = INK; ctx.lineWidth = 4 * pen; ctx.stroke(); ctx.fillStyle = '#fffaf0'; ctx.fill(); return }
    const color = which ? TEAL : RED, r = 17 * pen
    ctx.beginPath(); if (which) ctx.rect(x - r, y - r, r * 2, r * 2); else ctx.arc(x, y, r * 1.08, 0, 7)
    ctx.strokeStyle = INK; ctx.lineWidth = 8 * pen; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = 4.4 * pen; ctx.stroke(); ctx.fillStyle = 'rgba(255,250,240,.85)'; ctx.fill()
    starPath(ctx, x, y, 14 * pen); ctx.strokeStyle = INK; ctx.lineWidth = 5 * pen; ctx.stroke(); ctx.fillStyle = color; ctx.fill()
  })
  ctx.restore()
}

// ---- In the sky

const STAR = {
  // `color`: how large, where in its twinkle, 1 for one of a constellation, and what is the matter with it.
  vertex: `precision highp float; attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
uniform mat4 worldViewProjection; uniform float time; uniform float still; varying vec2 vAt; varying vec3 vKind;
void main() {
  float lit = color.a, hot = step(0.5, lit) * step(lit, 1.5), chosen = step(1.5, lit) * step(lit, 2.5), waves = step(4.5, lit);
  float size = color.r * (1.0 + still * 0.07 * sin(time * 1.6 + color.g)) * (1.0 + 0.45 * hot + 0.55 * chosen + 0.22 * step(2.5, lit) + waves * (0.35 + 0.35 * sin(time * 3.2)));
  vec3 up = cross(normalize(position), normal), at = position + (normal * uv.x + up * uv.y) * size * ${(Math.tan(BIG * RAD) * FAR.star * 1.45).toFixed(4)};
  vAt = uv * 1.45; vKind = vec3(color.b, lit, color.g); gl_Position = worldViewProjection * vec4(at, 1.0);
}`,
  fragment: `precision highp float; varying vec2 vAt; varying vec3 vKind; uniform float time; uniform float dim;
float star(vec2 p, float n, float inner) { float a = 3.14159 / n, r = length(p), t = mod(atan(p.x, p.y) + a, 2.0 * a) - a; vec2 q = r * vec2(cos(t), abs(sin(t))), tip = vec2(1.0, 0.0), dent = inner * vec2(cos(a), sin(a)), e = dent - tip; float side = (q.x - tip.x) * e.y - (q.y - tip.y) * e.x; return side / length(e); }
void main() {
  float lit = vKind.y, big = vKind.x, d = big > 0.5 ? star(vAt, 5.0, 0.52) - 0.05 : star(vAt, 4.0, 0.36) - 0.02, w = fwidth(d) * 0.9, body = smoothstep(w, -w, d), line = smoothstep(w, -w, d - 0.17);
  vec3 own = big > 0.5 ? mix(vec3(1.0, 0.80, 0.26), vec3(1.0, 0.95, 0.70), smoothstep(-0.05, 0.05, vAt.x * 0.4 + vAt.y * 0.7 + 0.12)) : vec3(0.74, 0.80, 1.0);
  if (lit > 0.5 && lit < 1.5) own = vec3(1.0, 1.0, 0.92);
  if (lit > 1.5 && lit < 2.5) own = vec3(1.0, 0.42, 0.30);
  if (lit > 2.5 && lit < 3.5) own = mix(own, vec3(1.0, 0.45, 0.32), 0.75);
  if (lit > 3.5 && lit < 4.5) own = mix(own, vec3(0.3, 0.9, 0.86), 0.75);
  // What one points at gets a ring as well.
  float r = length(vAt), ring = lit > 0.5 && lit < 2.5 ? smoothstep(w, -w, abs(r - 1.22) - 0.07) : 0.0, glow = (1.0 - smoothstep(0.2, 1.4, r)) * (big > 0.5 ? 0.30 : 0.12);
  vec3 colour = mix(vec3(0.110, 0.063, 0.149), own, max(body, ring)); float a = max(max(line, ring), 0.0);
  colour = mix(vec3(1.0, 0.86, 0.55), colour, a / max(a, max(glow, 0.001)));
  gl_FragColor = vec4(colour, max(a, glow) * dim);
}` }
/** Lines: `color` is what they are drawn with, and how solid; `uv.x` runs along them in dashes where `uv.y` leaves 1. */
const LINE = {
  vertex: `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; uniform mat4 worldViewProjection; varying vec2 vUV; varying vec4 vC; void main() { vUV = uv; vC = color; gl_Position = worldViewProjection * vec4(position, 1.0); }`,
  fragment: `precision highp float; varying vec2 vUV; varying vec4 vC; uniform float dim;
void main() { float e = abs(vUV.y), w = fwidth(vUV.y), a = smoothstep(1.0, 1.0 - w * 1.5, e), core = smoothstep(0.56 + w, 0.56 - w, e); float dash = vUV.x < 0.0 ? 1.0 : smoothstep(0.62, 0.56, abs(fract(vUV.x) - 0.5) * 1.6); if (vC.a > 1.5) gl_FragColor = vec4(mix(vec3(0.110, 0.063, 0.149), vC.rgb, core), a * dash * min(1.0, vC.a - 2.0) * dim); else gl_FragColor = vec4(vC.rgb, a * dash * vC.a * dim); }`,
}
const PICTURES = {
  vertex: `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; uniform mat4 worldViewProjection; varying vec2 vUV; varying vec2 vLit; void main() { vUV = uv; vLit = color.xy; gl_Position = worldViewProjection * vec4(position, 1.0); }`,
  fragment: `precision highp float; varying vec2 vUV; varying vec2 vLit; uniform sampler2D picture; uniform float dim; void main() { vec4 c = texture2D(picture, vUV); vec3 own = c.rgb / max(c.a, 0.001); gl_FragColor = vec4(mix(own, vec3(1.0, 0.96, 0.75), vLit.y), c.a * vLit.x * dim * 0.93); }`,
}
const ATLAS = { across: 4, down: 3, cell: 512, /** Drawing units from the middle of a cell to its edge. */ reach: 126 } as const
const SEGMENTS = 26
type Link = { a: number; b: number; kit: number; age: number; right: boolean }
type Pencil = { /** The star it is at, and the one it started from. */ near: number; from: number; /** Where it points, on the dome. */ at: Vector3 | null; pressed: number }
const pencil = (): Pencil => ({ near: -1, from: -1, at: null, pressed: 0 })
export type SkyDoes = { /** Somebody has drawn a line. */ line(a: number, b: number): void; ting(n: number): void; haptic(side: SkySide, strength: number): void }

export class SkyDome {
  /** What turns: the stars, and whatever else is painted on the night. */
  readonly dome: TransformNode
  /** The chart in the hand. */
  readonly card: Mesh
  private readonly paper: DynamicTexture
  private readonly scene: Scene
  private readonly do_: SkyDoes
  private readonly materials: ShaderMaterial[] = []
  private readonly starry: ShaderMaterial; private readonly lined: ShaderMaterial; private readonly pictured: ShaderMaterial
  private stars: Mesh | null = null; private lines: Mesh | null = null; private pictures: Mesh | null = null
  private readonly links: Mesh; private readonly linkAt = new Float32Array(SEGMENTS * 12); private readonly linkUV = new Float32Array(SEGMENTS * 8); private readonly linkColor = new Float32Array(SEGMENTS * 16)
  private atlas: DynamicTexture | null = null
  private sky: Sky | null = null
  private withLines = false
  /** Color of every star, four corners of four numbers each. */
  private paint = new Float32Array(0); private pictureLit = new Float32Array(0)
  private drawn: Link[] = []
  private lit: number[] = []
  /** Which chart is up, and which the player may see. */
  chart = 0
  private mine: readonly number[] = []
  /** Charts found, by whose kit, and how long ago. */
  private readonly found = new Map<number, { kit: number; age: number }>()
  private readonly pencils: Record<SkySide, Pencil> = { left: pencil(), right: pencil(), mouse: pencil() }
  /** The hand that draws; the other one has the chart. */
  drawing: 'left' | 'right' = 'right'
  private grips: { side: SkySide; turn: Quaternion; sky: Quaternion } | null = null
  readonly turn = Quaternion.Identity()
  private time = 0
  private painted = ''
  private readonly look = new Vector3(); private readonly inverse = new Quaternion()

  constructor(scene: Scene, root: TransformNode, paint: HuntPaint, does: SkyDoes) {
    this.scene = scene; this.do_ = does
    this.dome = new TransformNode('hunt-dome', scene); this.dome.parent = root; this.dome.rotationQuaternion = this.turn
    const make = (name: string, { vertex, fragment }: { vertex: string; fragment: string }, attributes: string[], samplers: string[] = []) => {
      const material = new ShaderMaterial('hunt-sky-' + name, scene, { vertexSource: vertex, fragmentSource: fragment }, { attributes, uniforms: ['worldViewProjection', 'time', 'still', 'dim'], samplers, needAlphaBlending: true })
      material.backFaceCulling = false; material.disableDepthWrite = true; material.setFloat('time', 0); material.setFloat('still', 1); material.setFloat('dim', 1); this.materials.push(material)
      return material
    }
    this.starry = make('stars', STAR, ['position', 'normal', 'uv', 'color']); this.lined = make('lines', LINE, ['position', 'uv', 'color']); this.pictured = make('pictures', PICTURES, ['position', 'uv', 'color'], ['picture'])
    this.links = this.mesh('links', this.linkAt, this.linkUV, this.linkColor, SEGMENTS, this.lined, 12, true)
    this.paper = new DynamicTexture('hunt-chart', { width: CHART.width, height: CHART.height }, scene, true, Texture.TRILINEAR_SAMPLINGMODE); this.paper.hasAlpha = true; this.paper.anisotropicFilteringLevel = 8
    this.card = MeshBuilder.CreatePlane('hunt-chart', { width: CHART.wide, height: CHART.wide * CHART.height / CHART.width }, scene); this.card.material = paint.picture('chart', this.paper); this.card.parent = root; this.card.isPickable = false; this.card.rotationQuaternion = Quaternion.Identity(); this.card.alwaysSelectAsActiveMesh = true; this.card.setEnabled(false)
  }
  private mesh(name: string, positions: ArrayLike<number>, uvs: ArrayLike<number>, colors: ArrayLike<number>, quads: number, material: ShaderMaterial, order: number, moves: boolean, normals?: ArrayLike<number>): Mesh {
    const mesh = new Mesh('hunt-sky-' + name, this.scene), data = new VertexData(), indices: number[] = []
    for (let i = 0; i < quads; i++) indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    data.positions = positions as Float32Array; data.uvs = uvs as Float32Array; data.colors = colors as Float32Array; data.indices = indices; if (normals) data.normals = normals as Float32Array
    data.applyToMesh(mesh, true); if (!moves) mesh.setVerticesBuffer(new VertexBuffer(this.scene.getEngine(), positions as Float32Array, VertexBuffer.PositionKind, false))
    mesh.material = material; mesh.parent = this.dome; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.hasVertexAlpha = false; mesh.alphaIndex = order
    return mesh
  }
  /** Another sky, with nothing found in it. `mine`: the charts this player is shown. */
  lay(sky: Sky, withLines: boolean, mine: readonly number[]) {
    for (const mesh of [this.stars, this.lines, this.pictures]) mesh?.dispose()
    this.atlas?.dispose(); this.sky = sky; this.withLines = withLines; this.drawn = []; this.lit = []; this.found.clear(); this.painted = ''; this.level(); this.drop(); this.mine = mine; this.chart = mine[0] ?? 0
    const n = sky.stars.length, positions = new Float32Array(n * 12), normals = new Float32Array(n * 12), uvs = new Float32Array(n * 8); this.paint = new Float32Array(n * 16)
    sky.stars.forEach((star, i) => {
      const at = new Vector3(...star.at), side = Vector3.Cross(Math.abs(at.y) > 0.99 ? Vector3.Right() : Vector3.Up(), at).normalize(), top = Vector3.Cross(at, side), roll = (star.of >= 0 ? 0.35 : 0.5) * Math.sin(i * 12.9), right = side.scale(Math.cos(roll)).addInPlace(top.scale(Math.sin(roll)))
      for (let k = 0; k < 4; k++) { positions.set([at.x * FAR.star, at.y * FAR.star, at.z * FAR.star], (i * 4 + k) * 3); normals.set([right.x, right.y, right.z], (i * 4 + k) * 3); uvs.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? -1 : 1], (i * 4 + k) * 2); this.paint.set([star.size, i * 2.4, star.of >= 0 ? 1 : 0, 0], (i * 4 + k) * 4) }
    })
    this.stars = this.mesh('stars', positions, uvs, this.paint, n, this.starry, 14, false, normals)
    this.layLines(); this.layPictures(); this.show()
  }
  /** What the sky itself joins up. */
  private layLines() {
    const { sky } = this, at: number[] = [], uv: number[] = [], color: number[] = []
    this.lines?.dispose(); this.lines = null
    for (const placed of sky!.placed) {
      const done = placed.chart >= 0 && !placed.forged && this.found.has(placed.chart)
      if (!this.withLines && !done) continue
      for (const [a, b] of figureOf(placed.figure).lines) this.segment(at, uv, color, sky!.stars[placed.stars[a]!]!.at, sky!.stars[placed.stars[b]!]!.at, done ? 0.2 : 0.17, done ? [1, 0.9, 0.55] : [0.66, 0.72, 1], done ? 0.9 : 0.72, 1.5, false)
    }
    if (at.length) this.lines = this.mesh('lines', new Float32Array(at), new Float32Array(uv), new Float32Array(color), at.length / 12, this.lined, 11, false)
  }
  /** One straight line between two directions, `wide` degrees to either side, leaving `gap` degrees free at both ends. Solid over 1 has a pen line round it. */
  private segment(at: number[], uv: number[], color: number[], a: Vec3, b: Vec3, wide: number, paint: Vec3, solid: number, gap: number, dashed: boolean) {
    const p = new Vector3(...a), q = new Vector3(...b), way = q.subtract(p), long = way.length(), g = Math.min(long * 0.4, gap * RAD); way.scaleInPlace(1 / long)
    const from = p.add(way.scale(g)).scaleInPlace(FAR.line), to = q.subtract(way.scale(g)).scaleInPlace(FAR.line), side = Vector3.Cross(p.add(q), way).normalize().scaleInPlace(Math.tan(wide * RAD) * FAR.line), dashes = dashed ? Math.round(long / RAD / 1.7) + 0.5 : -1
    for (const [end, k] of [[from, -1], [to, -1], [to, 1], [from, 1]] as const) { at.push(end.x + side.x * k, end.y + side.y * k, end.z + side.z * k); uv.push(dashed ? end === from ? 0.25 : dashes : -1, k); color.push(...paint, solid) }
  }
  /** Every picture that can light up, on one sheet. */
  private layPictures() {
    const { sky } = this, { across, cell, down, reach } = ATLAS, charts = sky!.charts, n = charts.length, sheet = this.atlas = new DynamicTexture('hunt-figures', { width: across * cell, height: down * cell }, this.scene, true, Texture.TRILINEAR_SAMPLINGMODE), ctx = sheet.getContext() as unknown as Ctx
    const at: number[] = [], uv: number[] = []; this.pictureLit = new Float32Array(n * 16)
    ctx.clearRect(0, 0, across * cell, down * cell)
    charts.forEach((chart, i) => {
      const cx = i % across, cy = Math.floor(i / across), own = sky!.placed.find(p => p.chart === i && !p.forged)!
      ctx.save(); ctx.beginPath(); ctx.rect(cx * cell, cy * cell, cell, cell); ctx.clip(); ctx.translate((cx + 0.5) * cell, (cy + 0.5) * cell); ctx.scale(cell / 2 / reach, cell / 2 / reach); drawFigure(ctx, figureOf(chart.figure), 5); ctx.restore()
      for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) { const p = flat(own, x * reach, y * reach); at.push(...p.map(v => v * FAR.picture)); uv.push((cx + 0.5 + x * 0.496) / across, 1 - (cy + 0.5 + y * 0.496) / down) }
    })
    sheet.hasAlpha = true; sheet.update(true, true); sheet.anisotropicFilteringLevel = 4; this.pictured.setTexture('picture', sheet)
    this.pictures = this.mesh('pictures', new Float32Array(at), new Float32Array(uv), this.pictureLit, n, this.pictured, 10, false)
  }
  /** Which charts are whose may change while a hunt is on. */
  share(mine: readonly number[]) { if (mine.join() === this.mine.join()) return; this.mine = mine; if (!mine.includes(this.chart)) this.next(); this.painted = '' }
  /** The next chart that has not been found, or the one before. */
  next(step = 1) {
    const { mine } = this, from = Math.max(0, mine.indexOf(this.chart))
    for (let i = 1; i <= mine.length; i++) { const c = mine[(from + i * step + mine.length * i) % mine.length]!; if (!this.found.has(c)) { this.chart = c; return } }
  }
  get left() { return this.mine.filter(c => !this.found.has(c)).length }
  /** What was found before this page knew of it. */
  has(chart: number, kit: number, fresh = false) {
    if (this.found.has(chart)) return
    const { pair } = this.sky!.charts[chart]!
    this.found.set(chart, { kit, age: fresh ? 0 : 9 }); this.drawn = this.drawn.filter(l => answerOf(l.a, l.b) !== answerOf(...pair)); this.drawn.push({ a: pair[0], b: pair[1], kit, age: fresh ? 0 : 9, right: true }); this.layLines(); this.painted = ''
  }
  /** Somebody has drawn a line that was wrong. */
  wrong(a: number, b: number, kit: number) { this.drawn.push({ a, b, kit, age: 0, right: false }) }
  /** The constellation a pair of stars is in, if both are in one. */
  among(a: number, b: number): Placed | null { const { sky } = this, of = sky!.stars[a]!.of; return of >= 0 && of === sky!.stars[b]!.of ? sky!.placed[of]! : null }

  // ---- Turning it

  get turned() { return Math.abs(this.turn.w) < 0.9999 }
  /** About the upright, and about whatever is to the right of whoever looks. */
  spin(round: number, tip: number, ahead: Vector3) {
    const flat_ = new Vector3(ahead.z, 0, -ahead.x); if (flat_.length() < 0.05) flat_.set(1, 0, 0); flat_.normalize()
    if (round) this.lean(Quaternion.RotationAxis(Vector3.UpReadOnly as Vector3, round)); if (tip) this.lean(Quaternion.RotationAxis(flat_, tip))
  }
  private lean(by: Quaternion) { by.multiplyToRef(this.turn, this.turn); this.turn.normalize() }
  level() { this.turn.copyFromFloats(0, 0, 0, 1); this.grips = null }
  /** A hand has hold of the night: it turns as the hand does. */
  hold(side: SkySide, on: boolean, hand: Quaternion) {
    if (!on) { if (this.grips?.side === side) this.grips = null; return }
    if (this.grips?.side !== side) { this.grips = { side, turn: hand.clone(), sky: this.turn.clone() }; return }
    // A wrist goes round less far than a sky.
    const by = hand.multiply(this.grips.turn.invert()); if (by.w < 0) by.scaleInPlace(-1)
    const twice = by.multiply(by); twice.multiplyToRef(this.grips.sky, this.turn); this.turn.normalize()
  }
  get held() { return this.grips?.side ?? null }

  // ---- Pointing

  /** Where in this location's own directions a star is. */
  toward(id: number): Vector3 { return new Vector3(...this.sky!.stars[id]!.at).applyRotationQuaternion(this.turn) }
  /** Points a hand or a mouse. `shut`: something is in between, or it is not the time. */
  point(side: SkySide, ahead: Vector3 | null, shut: boolean) {
    const p = this.pencils[side], was = p.near
    p.near = -1; p.at = null
    if (!ahead || !this.sky) { p.from = -1; return }
    Quaternion.InverseToRef(this.turn, this.inverse); ahead.normalizeToRef(this.look).applyRotationQuaternionInPlace(this.inverse); p.at = this.look.clone()
    if (shut) return
    let best = Math.cos((side === 'mouse' ? NEAR.page : NEAR.headset) * RAD); const { x, y, z } = this.look
    for (const star of this.sky.stars) { const d = star.at[0] * x + star.at[1] * y + star.at[2] * z; if (d > best) { best = d; p.near = star.id } }
    if (p.near >= 0 && p.near !== was) { this.do_.haptic(side, 0.12); if (p.from >= 0 || side !== 'mouse') this.do_.ting(p.near) }
  }
  near(side: SkySide) { return this.pencils[side].near }
  from(side: SkySide) { return this.pencils[side].from }
  /** Presses on whatever it is at: the first star, or the second. Answers whether that was anything. */
  press(side: SkySide): boolean {
    const p = this.pencils[side]
    if (p.near < 0) { const had = p.from >= 0; p.from = -1; return had }
    this.do_.haptic(side, 0.5)
    if (p.from < 0) { p.from = p.near; p.pressed = this.time; this.do_.ting(p.near + 7) }
    else if (p.from === p.near) p.from = -1
    else { const a = p.from; p.from = -1; this.do_.line(a, p.near) }
    return true
  }
  /** Lets go: over another star that is the second one, and over the first or the empty sky, soon, nothing yet. */
  release(side: SkySide) {
    const p = this.pencils[side]
    if (p.from < 0) return
    if (p.near >= 0 && p.near !== p.from) { const a = p.from; p.from = -1; this.do_.haptic(side, 0.5); this.do_.line(a, p.near) } else if (p.near < 0 && this.time - p.pressed > 0.45) p.from = -1
  }
  drop() { for (const p of Object.values(this.pencils)) { p.from = p.near = -1; p.at = null } this.grips = null }

  // ---- Every frame

  /** `hint`: a chart whose two stars wave, for somebody who has looked long enough. `dim`: how much of the night is out. */
  update(dt: number, eyes: Vector3, { gentle, hint, dim }: { gentle: boolean; hint: number; dim: number }) {
    this.time += dt; this.dome.position.copyFrom(eyes)
    if (!this.sky || !this.stars) return
    for (const material of this.materials) { material.setFloat('time', this.time); material.setFloat('still', gentle ? 0 : 1); material.setFloat('dim', dim) }
    // What is the matter with every star that something is the matter with.
    const now = new Map<number, number>()
    if (hint >= 0) for (const id of this.sky.charts[hint]!.pair) now.set(id, 5)
    for (const { a, b, kit, right } of this.drawn) if (right) { now.set(a, 3 + kit); now.set(b, 3 + kit) }
    for (const p of Object.values(this.pencils)) { if (p.near >= 0) now.set(p.near, 1); if (p.from >= 0) now.set(p.from, 2) }
    let stale = false
    const put = (id: number, value: number) => { if (this.paint[id * 16 + 3] === value) return; for (let k = 0; k < 4; k++) this.paint[id * 16 + k * 4 + 3] = value; stale = true }
    for (const id of this.lit) if (!now.has(id)) put(id, 0)
    for (const [id, value] of now) put(id, value)
    this.lit = [...now.keys()]; if (stale) this.stars.updateVerticesData(VertexBuffer.ColorKind, this.paint)
    // Lines that somebody has drawn, or is drawing.
    const at: number[] = [], uv: number[] = [], color: number[] = []
    this.drawn = this.drawn.filter(l => (l.age += dt) < 1.5 || l.right)
    for (const l of this.drawn) { const on = l.right ? 3 : 2 + Math.min(1, (1.5 - l.age) * 1.6), [a, b] = [this.sky.stars[l.a]!.at, this.sky.stars[l.b]!.at]; this.segment(at, uv, color, a, b, l.right ? 0.4 : 0.3, l.right ? KITS[l.kit]! : [0.62, 0.58, 0.7], on, 1.25, !l.right) }
    for (const p of Object.values(this.pencils)) if (p.from >= 0 && p.at) { const a = this.sky.stars[p.from]!.at, b: Vec3 = p.near >= 0 ? this.sky.stars[p.near]!.at : [p.at.x, p.at.y, p.at.z]; if ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 > 0.0012 && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > -0.8) this.segment(at, uv, color, a, b, 0.3, [1, 0.62, 0.42], 3, p.near >= 0 ? 1.4 : 1.2, false) }
    const n = Math.min(SEGMENTS * 12, at.length); this.linkAt.fill(0); this.linkAt.set(at.slice(0, n)); this.linkUV.set(uv.slice(0, n / 12 * 8)); this.linkColor.set(color.slice(0, n / 12 * 16))
    this.links.setEnabled(n > 0); if (n) { this.links.updateVerticesData(VertexBuffer.PositionKind, this.linkAt); this.links.updateVerticesData(VertexBuffer.UVKind, this.linkUV); this.links.updateVerticesData(VertexBuffer.ColorKind, this.linkColor) }
    // Pictures, coming up behind their stars.
    let fresh = false
    for (const [chart, f] of this.found) { const before = f.age; f.age += dt; if (before < 3 || this.pictureLit[chart * 16] === 0) { fresh = true; for (let k = 0; k < 4; k++) this.pictureLit.set([Math.min(1, f.age * 1.6), Math.max(0, 0.9 - f.age * 1.1), 0, 0], chart * 16 + k * 4) } }
    if (fresh) this.pictures!.updateVerticesData(VertexBuffer.ColorKind, this.pictureLit)
  }
  /** Paints the chart that is up. */
  private show() {
    const { sky, chart, mine } = this, says = [chart, this.found.has(chart), mine.join(), this.left].join('/')
    if (!sky || says === this.painted) return
    this.painted = says
    const ctx = this.paper.getContext() as unknown as Ctx, { width: W, height: H } = CHART, one = sky.charts[chart], done = this.found.has(chart)
    ctx.clearRect(0, 0, W, H); if (!one) { this.paper.update(); return }
    const figure = figureOf(one.figure)
    ctx.fillStyle = INK; rounded(ctx, 6, 8, W - 12, H - 14, 34); ctx.fill(); ctx.fillStyle = PAPER; rounded(ctx, 14, 14, W - 28, H - 30, 28); ctx.fill()
    ctx.fillStyle = '#cfe0ec'; rounded(ctx, 34, 122, W - 68, H - 210, 20); ctx.fill(); ctx.strokeStyle = 'rgba(47,96,136,.22)'; ctx.lineWidth = 2; for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.moveTo(34 + i * 63.5, 122); ctx.lineTo(34 + i * 63.5, H - 88); ctx.moveTo(34, 122 + i * 55); ctx.lineTo(W - 34, 122 + i * 55); ctx.stroke() }
    ctx.fillStyle = INK; fit(ctx, figure.name, FAT, [40, 28, W - 80, 88], 48, 'center')
    ctx.save(); ctx.translate(W / 2, 122 + (H - 210) / 2); ctx.scale(2.02, 2.02); drawChart(ctx, figure, one.marks, done); ctx.restore()
    ctx.fillStyle = done ? TEAL : '#7a5f6e'; fit(ctx, done ? 'Filed.' : 'Chart ' + (mine.indexOf(chart) + 1) + ' of ' + mine.length + '. Join the two colored stars.', TYPE, [40, H - 80, W - 80, 46], 27, 'center')
    this.paper.update()
  }
  /** Puts the chart where it can be read: `up` is what is up on it. */
  hang(at: Vector3 | null, eyes: Vector3, up: Vector3, scale = 1) {
    const on = !!at && !!this.sky; if (this.card.isEnabled(false) !== on) this.card.setEnabled(on)
    if (!at || !this.sky) return
    this.show(); this.card.position.copyFrom(at); this.card.scaling.setAll(scale)
    const z = at.subtract(eyes).normalize(), x = Vector3.Cross(up, z); if (x.length() < 0.05) return
    x.normalize(); Quaternion.RotationQuaternionFromAxisToRef(x, Vector3.Cross(z, x), z, this.card.rotationQuaternion!)
  }
  /** Whether a ray falls on the chart. */
  onCard(origin: Vector3, ahead: Vector3) {
    if (!this.card.isEnabled(false)) return false
    const m = Matrix.Compose(this.card.scaling, this.card.rotationQuaternion!, this.card.position).invert(), o = Vector3.TransformCoordinates(origin, m), d = Vector3.TransformNormal(ahead, m), far = -o.z / d.z
    return far > 0 && Math.abs(o.x + d.x * far) < CHART.wide / 2 && Math.abs(o.y + d.y * far) < CHART.wide * CHART.height / CHART.width / 2
  }
  /** For tests and pictures. */
  peek(eyes: Vector3) {
    const out = (id: number) => { const v = this.toward(id).scaleInPlace(20).addInPlace(eyes); return [v.x, v.y, v.z] as Vec3 }
    return { chart: this.chart, turned: this.turned, near: Object.fromEntries(Object.entries(this.pencils).map(([side, p]) => [side, [p.near, p.from]])), charts: this.sky?.charts.map((c, i) => ({ name: figureOf(c.figure).name, a: out(c.pair[0]), b: out(c.pair[1]), ids: c.pair, found: this.found.has(i) })) ?? [], loose: this.sky?.stars.filter(s => s.of < 0).slice(0, 6).map(s => out(s.id)) ?? [], forged: this.sky?.placed.filter(p => p.forged).map(p => p.stars.map(out)) ?? [] }
  }
  dispose() { for (const mesh of [this.stars, this.lines, this.pictures, this.links, this.card]) mesh?.dispose(); this.atlas?.dispose(); this.paper.dispose(); for (const m of this.materials) m.dispose(); this.dome.dispose() }
}
/** A corner of a picture: on the flat sheet that touches the sky at its middle, as its stars are. */
function flat({ at, right, up, size }: Placed, x: number, y: number): Vec3 { const k = Math.tan(size * RAD) / 100; return [0, 1, 2].map(i => at[i]! + (right[i]! * x - up[i]! * y) * k) as Vec3 }
