// What packages/alchemy-lab/wonders.ts keeps to itself, drawn: the portrait over the door and the
// room behind it, the four who have moved in, the figures on the ceiling, and the little lights.
// Nothing here costs more than a draw, and nothing is drawn that has not come yet.
import { DynamicTexture, Mesh, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import { AR_LAYER } from './arControl'
import type { Scene, ShaderMaterial } from '@babylonjs/core'
import type { Turn } from '../../../packages/alchemy-lab/globes.ts'
import { yawTurn } from '../../../packages/alchemy-lab/globes.ts'
import { LAB, PLAN, sideYaw } from '../../../packages/alchemy-lab/plan.ts'
import type { Vec3 } from '../../../packages/alchemy-lab/plan.ts'
import { rackPoint } from '../../../packages/alchemy-lab/stage.ts'
import type { Rack } from '../../../packages/alchemy-lab/stage.ts'
import { POSES, PORTRAIT, SKY } from '../../../packages/alchemy-lab/wonders.ts'
import type { Wonders } from '../../../packages/alchemy-lab/wonders.ts'
import type { Familiar } from '../../../packages/alchemy-lab/rules/secrets.ts'
import { Crowd, OUT, placed } from './labCrowd'
import { labArt } from './labPictures'
import type { LabLooks } from './labShaders'
import { boardShape, meshOf } from './labShapes'
import type { Shape } from './labShapes'

type Color = readonly [number, number, number]
/** One felted ball pulled into shape: where, how big, its color, how it leans, and how much its near and far ends sway. */
type Ball = { at: Vec3; size: Vec3; color: Color; lean?: Vec3; sway?: readonly [number, number]; fine?: number }
const empty = (): Shape => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] })
function felted(balls: readonly Ball[]): Shape {
  const out = empty()
  for (const { at, size, color, lean = [0, 0, 0], sway = [0, 0], fine = 1 } of balls) {
    const around = Math.max(6, Math.round(12 * fine)), rings = Math.max(4, Math.round(8 * fine)), first = out.positions.length / 3, [cx, sx] = [Math.cos(lean[0]), Math.sin(lean[0])], [cy, sy] = [Math.cos(lean[1]), Math.sin(lean[1])], [cz, sz] = [Math.cos(lean[2]), Math.sin(lean[2])]
    const turn = ([x, y, z]: Vec3): Vec3 => { const a: Vec3 = [x * cz - y * sz, x * sz + y * cz, z], b: Vec3 = [a[0], a[1] * cx - a[2] * sx, a[1] * sx + a[2] * cx]; return [b[0] * cy + b[2] * sy, b[1], -b[0] * sy + b[2] * cy] }
    for (let j = 0; j <= rings; j++) for (let k = 0; k <= around; k++) { const v = j / rings * Math.PI, a = k / around * Math.PI * 2, n: Vec3 = [Math.sin(v) * Math.sin(a), Math.cos(v), Math.sin(v) * Math.cos(a)], p = turn([n[0] * size[0], n[1] * size[1], n[2] * size[2]]), m = turn([n[0] / size[0], n[1] / size[1], n[2] / size[2]]), l = Math.hypot(...m) || 1; out.positions.push(at[0] + p[0], at[1] + p[1], at[2] + p[2]); out.normals.push(m[0] / l, m[1] / l, m[2] / l); out.colors.push(...color, sway[0] + (sway[1] - sway[0]) * j / rings) }
    for (let j = 0; j < rings; j++) for (let k = 0; k < around; k++) { const a = first + j * (around + 1) + k, b = a + around + 1; if (j) out.indices.push(a, a + 1, b); if (j < rings - 1) out.indices.push(a + 1, b + 1, b) }
  }
  return out
}
const both = (make: (s: 1 | -1) => Ball): Ball[] => [make(1), make(-1)]
const SOOT: Color = [0.085, 0.078, 0.095], AMBER: Color = [0.95, 0.56, 0.10], INK: Color = [0.012, 0.01, 0.015], MOSS: Color = [0.24, 0.44, 0.14], PALE: Color = [0.62, 0.70, 0.36], PLUM: Color = [0.30, 0.13, 0.33], FUR: Color = [0.31, 0.17, 0.09], HIDE: Color = [0.16, 0.085, 0.06], SKYBLUE: Color = [0.17, 0.35, 0.62], RUST: Color = [0.80, 0.34, 0.10], TWIG: Color = [0.24, 0.14, 0.07]
/** Each looks along its own z. The cat and the frog stand on y = 0, the bird's feet are there, and the bat hangs from it. */
const PETS: Readonly<Record<Familiar, readonly Ball[]>> = {
  cat: [
    { at: [0, 0.125, -0.02], size: [0.082, 0.128, 0.098], color: SOOT, lean: [0.16, 0, 0], fine: 1.15 }, { at: [0, 0.17, 0.025], size: [0.058, 0.1, 0.058], color: SOOT },
    { at: [0, 0.29, 0.035], size: [0.07, 0.062, 0.064], color: SOOT, fine: 1.15 }, { at: [0, 0.268, 0.09], size: [0.03, 0.021, 0.024], color: [0.13, 0.12, 0.14], fine: 0.7 }, { at: [0, 0.279, 0.112], size: [0.008, 0.006, 0.006], color: [0.42, 0.17, 0.18], fine: 0.5 },
    ...both(s => ({ at: [s * 0.042, 0.352, 0.03], size: [0.023, 0.042, 0.012], color: SOOT, lean: [-0.1, 0, -s * 0.22], sway: [0.25, 0], fine: 0.7 })), ...both(s => ({ at: [s * 0.041, 0.347, 0.0375], size: [0.013, 0.026, 0.008], color: [0.34, 0.16, 0.18], lean: [-0.1, 0, -s * 0.22], fine: 0.5 })),
    ...both(s => ({ at: [s * 0.029, 0.301, 0.088], size: [0.0145, 0.0145, 0.011], color: AMBER, fine: 0.7 })), ...both(s => ({ at: [s * 0.0295, 0.301, 0.0975], size: [0.0036, 0.011, 0.0036], color: INK, fine: 0.5 })),
    ...both(s => ({ at: [s * 0.034, 0.085, 0.055], size: [0.024, 0.085, 0.024], color: SOOT, fine: 0.7 })), ...both(s => ({ at: [s * 0.035, 0.014, 0.078], size: [0.025, 0.016, 0.036], color: SOOT, fine: 0.7 })), ...both(s => ({ at: [s * 0.062, 0.058, -0.03], size: [0.042, 0.06, 0.066], color: SOOT, fine: 0.8 })),
    ...Array.from({ length: 9 }, (_, i): Ball => { const a = Math.PI - i * 0.31; return { at: [Math.sin(a) * 0.112 + 0.005, 0.021, Math.cos(a) * 0.112 - 0.005], size: [0.021 - i * 0.0004, 0.02, 0.033], color: SOOT, lean: [0, a + Math.PI / 2, 0], sway: [i * 0.12, i * 0.12], fine: 0.6 } }),
  ],
  frog: [
    { at: [0, 0.022, 0], size: [0.125, 0.026, 0.115], color: PLUM, fine: 1.2 }, { at: [0, 0.088, -0.008], size: [0.082, 0.058, 0.08], color: MOSS, fine: 1.15 }, { at: [0, 0.074, 0.03], size: [0.064, 0.042, 0.052], color: PALE },
    { at: [0, 0.13, 0.03], size: [0.064, 0.036, 0.052], color: MOSS }, { at: [0, 0.1175, 0.0405], size: [0.061, 0.022, 0.046], color: PALE }, ...both(s => ({ at: [s * 0.036, 0.162, 0.034], size: [0.022, 0.022, 0.021], color: MOSS, fine: 0.8 })),
    ...both(s => ({ at: [s * 0.038, 0.165, 0.046], size: [0.0155, 0.0155, 0.0125], color: [0.93, 0.68, 0.14], fine: 0.7 })), ...both(s => ({ at: [s * 0.0385, 0.165, 0.0575], size: [0.0095, 0.0045, 0.0035], color: INK, fine: 0.5 })),
    ...both(s => ({ at: [s * 0.076, 0.072, -0.006], size: [0.03, 0.03, 0.056], color: MOSS, lean: [0, s * 0.3, 0], fine: 0.8 })), ...both(s => ({ at: [s * 0.085, 0.05, 0.05], size: [0.025, 0.009, 0.033], color: MOSS, lean: [0, s * 0.5, 0], fine: 0.7 })), ...both(s => ({ at: [s * 0.05, 0.068, 0.068], size: [0.015, 0.034, 0.015], color: MOSS, lean: [-0.2, 0, s * 0.12], fine: 0.6 })),
  ],
  bat: [
    { at: [0, -0.004, 0], size: [0.085, 0.009, 0.01], color: TWIG, fine: 0.6 }, ...both(s => ({ at: [s * 0.018, -0.022, 0], size: [0.006, 0.02, 0.006], color: HIDE, fine: 0.5 })),
    { at: [0, -0.09, 0], size: [0.045, 0.062, 0.04], color: FUR }, { at: [0, -0.168, 0.008], size: [0.037, 0.034, 0.034], color: FUR }, { at: [0, -0.17, 0.042], size: [0.012, 0.01, 0.009], color: [0.46, 0.25, 0.2], fine: 0.5 },
    ...both(s => ({ at: [s * 0.027, -0.207, 0.006], size: [0.017, 0.031, 0.009], color: FUR, lean: [0, 0, s * 0.3], sway: [0, 0.3], fine: 0.7 })), ...both(s => ({ at: [s * 0.0145, -0.178, 0.037], size: [0.0065, 0.0065, 0.005], color: INK, fine: 0.5 })),
    ...both(s => ({ at: [s * 0.038, -0.093, 0.008], size: [0.024, 0.085, 0.036], color: HIDE, lean: [0.05, s * 0.2, -s * 0.12], sway: [0, 0.35], fine: 0.9 })), ...both(s => ({ at: [s * 0.046, -0.02, 0.012], size: [0.008, 0.016, 0.008], color: HIDE, fine: 0.5 })),
  ],
  bird: [
    { at: [0, 0.056, -0.004], size: [0.034, 0.036, 0.046], color: SKYBLUE, lean: [-0.35, 0, 0] }, { at: [0, 0.052, 0.013], size: [0.029, 0.03, 0.033], color: RUST, lean: [-0.35, 0, 0], fine: 0.9 }, { at: [0, 0.098, 0.018], size: [0.027, 0.025, 0.026], color: SKYBLUE },
    { at: [0, 0.095, 0.048], size: [0.006, 0.005, 0.014], color: [0.16, 0.13, 0.1], fine: 0.5 }, ...both(s => ({ at: [s * 0.0185, 0.103, 0.034], size: [0.0055, 0.0055, 0.0045], color: INK, fine: 0.5 })), ...both(s => ({ at: [s * 0.0285, 0.058, -0.014], size: [0.009, 0.022, 0.042], color: [0.10, 0.22, 0.44], lean: [-0.35, 0, 0], fine: 0.7 })),
    { at: [0, 0.03, -0.068], size: [0.013, 0.006, 0.04], color: [0.10, 0.22, 0.44], lean: [-0.45, 0, 0], sway: [0.2, 0.2], fine: 0.7 }, ...both(s => ({ at: [s * 0.011, 0.012, 0.004], size: [0.0032, 0.014, 0.0032], color: TWIG, fine: 0.5 })),
  ],
}
export const petShape = (pet: Familiar) => felted(PETS[pet])

/** The figures that have been found, on their own side of the ceiling: a small square for every star and a thin strip for every line. uv: across it, and 2 more for a line; color: which figure, and its own number. */
export function skyShape(found: readonly string[], overhead?: (figure: number, x: number, y: number) => Vec3): Shape {
  const out = empty(), lean = Math.atan2(PLAN.crown - PLAN.wall, LAB.apothem)
  for (const [which, { figure, side, out: far, size }] of SKY.entries()) {
    if (!found.includes(figure.id)) continue
    // On the panel: right along the wall, up toward the crown, a little below the boards.
    const s = Math.sin(sideYaw(side)), c = Math.cos(sideYaw(side)), height = PLAN.crown - far * Math.tan(lean) - 0.07, newest = figure.id === found.at(-1) ? 1 : 0
    const on = (x: number, y: number): Vec3 => { if (overhead) return overhead(which, x, y); const inward = far - y * size * Math.cos(lean), h = height + y * size * Math.sin(lean); return [s * inward + c * x * size, h, c * inward - s * x * size] }
    const quad = (p: readonly (readonly [number, number])[], uv: readonly (readonly [number, number])[], number: number) => { const f = out.positions.length / 3; p.forEach(([x, y], i) => { out.positions.push(...on(x, y)); out.uvs.push(...uv[i]!); out.colors.push(newest, number % 1, 0, 1) }); out.indices.push(f, f + 1, f + 2, f, f + 2, f + 3) }
    for (const [a, b] of figure.lines) { const [x0, y0] = figure.stars[a]!, [x1, y1] = figure.stars[b]!, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * 0.022, ny = (x1 - x0) / l * 0.022; quad([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], [[2, 1], [3, 1], [3, 0], [2, 0]], 0) }
    figure.stars.forEach(([x, y], i) => { const r = 0.12 + 0.05 * ((i * 7 + side) % 3); quad([[x - r, y - r], [x - r, y + r], [x + r, y + r], [x + r, y - r]], [[0, 0], [0, 1], [1, 1], [1, 0]], 0.137 + i * 0.3819 + side * 0.21) })
  }
  return out
}

/** How many spots a ball of mirrors throws about a real room. */
const SPOTS = 60
const ART = { wide: 448, high: 576, room: [896, 512] } as const
type Light = (at: Vec3, size: number, kind: 2 | 3, tint: Color, much: number) => void

export class LabWonders {
  private readonly scene: Scene; private readonly wonders: Wonders; private readonly looks: LabLooks; private readonly root: TransformNode
  private readonly hinge: TransformNode; private readonly niche: Mesh; private readonly page: DynamicTexture; private readonly behind: DynamicTexture; private readonly portrait: ShaderMaterial; private readonly pets = new Map<Familiar, Crowd>(); private sky: Mesh | null = null; private readonly skyLook: ShaderMaterial; private drawn = ''; private since = 99
  private readonly poses: (ImageBitmap | null)[] = POSES.map(() => null); private pose = -1; private gone = false
  /** Lights that run along a shelf which has just been filled. */
  private party: { alcove: number; t: number } | null = null

  constructor(scene: Scene, root: TransformNode, looks: LabLooks, wonders: Wonders) {
    this.scene = scene; this.root = root; this.looks = looks; this.wonders = wonders
    const page = (name: string, w: number, h: number) => { const t = new DynamicTexture('alchemy-lab-' + name, { width: w, height: h }, scene, true), c = t.getContext() as CanvasRenderingContext2D, g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.8); g.addColorStop(0, '#4a3a28'); g.addColorStop(1, '#171210'); c.fillStyle = g; c.fillRect(0, 0, w, h); t.update(false); return t }
    const { wide, high } = PORTRAIT, deep = 0.024, board = (name: string, look: 'portrait' | 'niche', picture: DynamicTexture, w: number, h: number, d: number) => { const m = looks.make(look, name); m.setTexture('page', picture); m.setVector3('size', new Vector3(w, h, 0)); const mesh = meshOf(scene, name, boardShape(w, h, d, -h / 2), m); return { mesh, m } }
    this.page = page('portrait', ART.wide, ART.high); this.behind = page('niche', ...ART.room)
    // It hangs on its left side, in front of a box as deep as the wall allows.
    this.hinge = new TransformNode('alchemy-lab-hinge', scene); this.hinge.parent = root
    const front = board('portrait', 'portrait', this.page, wide, high, deep); front.mesh.parent = this.hinge; front.mesh.position.set(wide / 2, 0, -deep); this.portrait = front.m; front.m.backFaceCulling = false
    const box = board('niche', 'niche', this.behind, wide - 0.012, high - 0.012, 0.14); box.mesh.parent = root; this.niche = box.mesh; this.lay()
    this.skyLook = looks.make('sky', 'sky'); void this.fetch()
  }
  private async fetch() {
    await Promise.all(POSES.map(async (_, i) => { const picture = await labArt('ui/portrait-' + i).then(createImageBitmap).catch(() => null); if (this.gone) picture?.close(); else { this.poses[i] = picture; if (i === this.pose) this.pose = -1 } }))
    const room = await labArt('ui/chamber').then(createImageBitmap).catch(() => null); if (room && !this.gone) { (this.behind.getContext() as CanvasRenderingContext2D).drawImage(room, 0, 0, ...ART.room); this.behind.update(false) } room?.close()
  }
  /** Everything goes where the room has a place for it now. */
  lay() {
    const { portrait } = this.wonders.nook, deep = 0.024; this.hinge.setEnabled(!!portrait); this.niche.setEnabled(!!portrait); if (this.drawn) this.drawn = '-'
    if (!portrait) return
    const { at, yaw, wide } = portrait, s = Math.sin(yaw), c = Math.cos(yaw); this.hinge.position.set(at[0] - c * wide / 2 + s * deep, at[1], at[2] + s * wide / 2 + c * deep); this.hinge.rotation.y = yaw; this.niche.position.set(at[0] + s * (deep + 0.004), at[1], at[2] + c * (deep + 0.004)); this.niche.rotation.y = yaw
  }
  /** A collection is complete. */
  celebrate(alcove: number) { this.party = { alcove, t: 0 } }

  /** Before the little lights are written down, and with the way to add some. */
  update(dt: number, time: number, calm: boolean, pointed: (pet: Familiar | 'portrait') => boolean, full: readonly Rack[], light: Light) {
    const { wonders } = this
    if (wonders.pose !== this.pose) { const picture = this.poses[wonders.pose]; this.pose = wonders.pose; if (picture) { (this.page.getContext() as CanvasRenderingContext2D).drawImage(picture, 0, 0, ART.wide, ART.high); this.page.update(false) } }
    const e = wonders.open, ease = e * e * (3 - 2 * e); this.hinge.rotation.y = (wonders.nook.portrait?.yaw ?? 0) + ease * 1.9; this.portrait.setFloat('glow', pointed('portrait') ? 1 : 0)
    // Who has moved in.
    for (const pet of wonders.company) if (!this.pets.has(pet)) { const mesh = meshOf(this.scene, 'pet-' + pet, petShape(pet), this.looks.make('felt', 'pet-' + pet)); mesh.parent = this.root; this.pets.set(pet, new Crowd(mesh, 1, ['state'])) }
    for (const [pet, crowd] of this.pets) { crowd.begin(); if (wonders.company.includes(pet)) { const { at, yaw } = wonders.nook.perches[pet], happy = wonders.happy?.pet === pet ? wonders.happy.t : 1, hop = calm || happy >= 0.6 || pet === 'bat' ? 0 : Math.sin(happy / 0.6 * Math.PI) * 0.045, sway = pet === 'bat' ? [Math.sin(time * 0.9) * 0.06, Math.cos(time * 0.9) * 0.06] : null; placed([at[0], at[1] + hop, at[2]], sway ? leaning(yaw, sway[0]!) : yawTurn(yaw), 1); crowd.add(OUT, 0, [pointed(pet) ? 1 : 0, happy < 1 ? 1 - happy : 0, pet.length * 1.7, 0]) } crowd.end() }
    // The ceiling.
    const sky = wonders.sky, key = sky.join(); this.since += dt
    if (key !== this.drawn) { this.sky?.dispose(); this.sky = null; if (sky.length) { const shape = skyShape(newestLast(sky, this.drawn.split(',')), wonders.nook.sky), data = new VertexData(); data.positions = shape.positions; data.uvs = shape.uvs; data.colors = shape.colors; data.indices = shape.indices; const mesh = new Mesh('alchemy-lab-sky', this.scene); data.applyToMesh(mesh); mesh.hasVertexAlpha = false; mesh.material = this.skyLook; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.parent = this.root; mesh.layerMask |= AR_LAYER; mesh.alphaIndex = 5; this.sky = mesh } this.since = this.drawn === '-' || this.drawn === '' && sky.length > 1 ? 99 : 0; this.drawn = key }
    this.skyLook.setFloat('born', calm ? 1 : Math.min(1, this.since / 3))
    // A string of lights over every shelf that is full, and a wave along it when it has just become so.
    if (this.party && (this.party.t += dt) > 7) this.party = null
    for (const rack of full) { const { alcove } = rack, t = this.party?.alcove === alcove ? this.party.t : null; for (let i = 0; i < 11; i++) { const x = (i - 5) * 0.148, sag = 0.035 * Math.cos((i % 5) / 5 * Math.PI * 2), wave = t === null ? 0 : Math.max(0, 1 - Math.abs(t * 2.2 % 2 - 1 - x) * 3) * Math.min(1, 7 - t); light(rackPoint(rack, 0.29, x, 2.05 + sag), (0.1 + wave * 0.07) * rack.size, 2, HUES[(i + alcove) % HUES.length]!, 0.84 + wave * 0.16 + (calm ? 0 : 0.12 * Math.sin(time * 2.1 + i * 1.9 + alcove))) } }
    const at = wonders.lightAt(); if (at) { const fade = Math.min(1, wonders.light! * 12, (1 - wonders.light!) * 12); light(at, 0.34, 2, [0.72, 0.9, 1], fade); light(at, 0.11, 2, [1, 1, 0.94], fade); for (let i = 1; i < 5; i++) { const was = wonders.lightAt(wonders.light! - i * 0.006); if (was) light([was[0], was[1] - i * 0.008, was[2]], 0.1 - i * 0.014, 2, [0.6, 0.8, 1], fade * (0.6 - i * 0.12)) } }
    const snow = wonders.strength('snow'); if (snow > 0) { const { out: far, top, floor: low } = wonders.nook.snow ?? { out: 2.7, top: 3.1, floor: 0 }, n = Math.round((calm ? 34 : 120) * Math.min(1, snow * 1.5)); for (let i = 0; i < n; i++) { const r = Math.sqrt((i * 0.618034) % 1) * far, a = i * 2.39996, fall = (time * (0.085 + (i % 7) * 0.008) + i * 0.137) % 1; light([Math.sin(a) * r + 0.12 * Math.sin(time * 0.8 + i), low + (top - low) * (1 - fall), Math.cos(a) * r + 0.12 * Math.cos(time * 0.7 + i * 1.3)], 0.03 + (i % 3) * 0.012, 3, [0.95, 0.98, 1], Math.min(1, fall * 12, (1 - fall) * 14) * snow * 0.95) } }
    // Nobody paints on somebody's own walls: there the mirrors throw real spots of light.
    const disco = wonders.strength('disco'), { mirror } = wonders.nook; if (disco > 0 && mirror) for (let i = 0; i < SPOTS; i++) { const at = mirror(i, calm ? 0 : time); if (at) light(at, 0.085 + (i % 3) * 0.02, 3, HUES[i % HUES.length]!, disco * (calm ? 0.55 : 0.6 + 0.25 * Math.sin(time * 3 + i))) }
  }
  dispose() { this.gone = true; for (const p of this.poses) p?.close(); this.page.dispose(); this.behind.dispose(); this.sky?.dispose() }
}
const HUES: readonly Color[] = [[1, 0.72, 0.3], [1, 0.45, 0.35], [0.5, 0.9, 0.5], [0.45, 0.75, 1], [0.85, 0.55, 1]]
/** Hanging, and swinging a little to one side and the other. */
function leaning(yaw: number, a: number): Turn { const s = Math.sin(a / 2), c = Math.cos(a / 2), sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2); return [sy * s, sy * c, cy * s, cy * c] }
const newestLast = (now: readonly string[], before: readonly string[]) => [...now.filter(id => before.includes(id)), ...now.filter(id => !before.includes(id))]
