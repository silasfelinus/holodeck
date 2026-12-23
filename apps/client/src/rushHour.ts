// Rush Hour on screen: the street pieces, what is in the way, and the numbers in
// the air. The runner stays where they stood and the street comes to them, so
// nobody is moved in the headset and the city is there again when it ends. What
// happens is packages/superfamous/rush.ts.
import { DynamicTexture, Mesh, TransformNode, VertexData } from '@babylonjs/core'
import type { AbstractMesh, Scene } from '@babylonjs/core'
import { dice } from '../../../packages/superfamous/plan.ts'
import type { Panel, Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { RUSH, Rush, THINGS } from '../../../packages/superfamous/rush.ts'
import type { Thing } from '../../../packages/superfamous/rush.ts'
import { BLADES, SHOPS } from '../../../packages/superfamous/brands.ts'
import { paperMaterial } from './cityShaders'
import { AD_CELLS, AD_COUNT, bladeCell, frontCell, signCell } from './cityArt'
import type { Cell, Ctx } from './cityArt'

const LONG = 26, SHOWN = 8, PIECES = 11, EACH = 14
type Make = (name: string, parts: readonly Part[], count: number) => AbstractMesh[]
type Shown = { panel: Panel; cell: Cell }
/** Painted panels as one mesh, from the city's sheet of shop signs, its shop windows or its second sheet of ads. */
type Paper = (name: string, list: readonly Shown[], sheet: 'signs' | 'fronts' | 'ads') => AbstractMesh
const POSTERS = AD_CELLS.slice(0, AD_COUNT).filter(ad => ad.sheet === 1)
const KINDS = Object.keys(THINGS) as Thing[]
const part = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
const NEON = ['#ff4f9a', '#5fe0e6', '#ffd23f', '#b06cff', '#7dff9a', '#ff8a3b'], PAINT = ['#ff9fb0', '#7d5fff', '#5c8dff', '#ffb56b', '#e05a8a', '#4fc0b0', '#f0e2cc', '#8a5ad0']

/** One stretch of street, made up from its number: two rows of shops and towers, and now and then something overhead. */
export function streetPiece(seed: number): { parts: Part[]; signs: Shown[]; fronts: Shown[]; ads: Shown[] } {
  const roll = dice(900 + seed * 31), pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!, parts: Part[] = [], signs: Shown[] = [], fronts: Shown[] = [], ads: Shown[] = []
  parts.push(part('box', [0, -0.4, 0], [10, 0.4, LONG], '#4a3a70'))
  for (let k = 0; k < 4; k++) for (const x of [-1.6, 1.6]) parts.push(part('box', [x, 0, (k - 1.5) * LONG / 4], [0.14, 0.02, 2.6], '#fff0c0', 'glow'))
  for (const s of [-1, 1]) {
    parts.push(part('box', [s * 6.6, -0.4, 0], [3.4, 0.56, LONG], '#8d7ab0'), part('box', [s * 4.95, 0, 0], [0.12, 0.2, LONG], pick(NEON), 'glow'))
    let z = -LONG / 2
    while (z < LONG / 2 - 3) {
      const wide = Math.min(LONG / 2 - z, 7 + roll() * 7), high = 9 + roll() * 30, at = z + wide / 2, color = pick(PAINT), light = pick(NEON), x = s * 12.3
      parts.push(part('box', [x, 4.4, at], [8, high, wide - 0.2], color, pick(['flats', 'glass', 'deco'] as const), { seed: Math.floor(roll() * 60) }))
      parts.push(part('box', [x, 0, at], [8, 4.4, wide - 0.2], '#3a2458'), part('box', [s * 8.24, 0.5, at], [0.1, 2.7, wide - 1.4], pick(['#ffe0a0', '#ffc0dc', '#b8f0ff']), 'glow'))
      parts.push(part('box', [s * 7.7, 3.4, at], [1.4, 0.22, wide - 0.8], light), part('box', [s * 7.9, 3.72, at], [0.3, 1.5, 5.4], '#120626'))

      const shop = Math.floor(roll() * SHOPS.length), panes = Math.max(1, Math.round((wide - 1.4) / 2.9)), pane = (wide - 1.4) / panes
      signs.push({ panel: { at: [s * 7.7, 4.47, at], yaw: -s * Math.PI / 2, width: 5.1, height: 1.27 }, cell: signCell(shop) })
      for (let k = 0; k < panes; k++) fronts.push({ panel: { at: [s * 8.16, 1.85, at + (k - (panes - 1) / 2) * pane], yaw: -s * Math.PI / 2, width: pane - 0.12, height: 2.6 }, cell: frontCell(SHOPS[shop]!.trade, Math.floor(roll() * 8)) })
      if (roll() < 0.7) { const y = 6 + roll() * 5, tall = 5 + roll() * 3; parts.push(part('box', [s * 7.4, y - 0.15, at], [tall / 4 + 0.3, tall + 0.3, 0.3], light, 'glow')); signs.push({ panel: { at: [s * 7.4, y + tall / 2, at - 0.17], yaw: Math.PI, width: tall / 4, height: tall }, cell: bladeCell(Math.floor(roll() * BLADES.length)) }) }
      if (roll() < 0.4) for (const e of [-1, 1]) parts.push(part('cone', [x, 4.4 + high, at + e * wide * 0.28], [3, 2.6, 2], color, 'plain', { top: 0 }))
      else if (roll() < 0.5) parts.push(part('box', [s * 8.9, 5.6 + high * 0.35, at], [0.5, Math.min(7, high * 0.45), wide * 0.72], pick(NEON), 'glow'))
      z += wide
    }
  }
  if (seed % 3 === 0) {
    const light = pick(NEON)
    for (const s of [-1, 1]) parts.push(part('box', [s * 5.6, 0, 0], [0.5, 7.4, 0.5], '#2a1650'))
    parts.push(part('box', [0, 7, 0], [11.7, 1.5, 0.4], '#2a1650'), part('box', [0, 7.2, 0], [11, 1.1, 0.46], light, 'glow'))
    for (const s of [-1, 1]) parts.push(part('cone', [s * 2.4, 8.4, 0], [1.9, 1.7, 0.6], light, 'glow', { top: 0 }))
  } else if (seed % 3 === 1) for (let k = 0; k < 7; k++) { const x = (k - 3) * 1.7; parts.push(part('ball', [x, 6.4 - Math.cos((k - 3) * 0.45) * 0.9, 0], [0.62, 0.74, 0.62], NEON[k % 6]!, 'glow')) }
  else {
    // Wherever you run, somebody is selling something.
    const { cell } = POSTERS[seed % POSTERS.length]!, high = 4.6, wide = Math.min(9.4, high * cell[2] / cell[3])
    for (const s of [-1, 1]) parts.push(part('box', [s * (wide / 2 + 0.3), 0, 0], [0.4, 6 + high, 0.4], '#2a1650'))
    parts.push(part('box', [0, 5.7, 0.1], [wide + 0.5, high + 0.5, 0.4], '#ffd23f', 'glow'))
    ads.push({ panel: { at: [0, 5.95 + high / 2, -0.14], yaw: Math.PI, width: wide, height: high }, cell })
  }
  return { parts, signs, fronts, ads }
}
const LOOKS: Record<Thing, Part[]> = {
  taxi: [
    part('box', [0, 0.3, 0], [1.9, 0.7, 4.2], '#ffc832'), part('box', [0, 1, 0.2], [1.6, 0.62, 2.2], '#3a2c58'), part('box', [0, 1.6, 0.2], [1.5, 0.1, 2], '#ffc832'), part('box', [0, 0.1, 0], [1.5, 0.14, 3.6], '#5fe0e6', 'glow'),
    ...[-1, 1].flatMap(s => [part('cone', [s * 0.5, 1.68, 0.2], [0.5, 0.5, 0.3], '#ffc832', 'plain', { top: 0 }), part('ball', [s * 0.6, 0.45, -2.06], [0.42, 0.34, 0.2], '#fff6d0', 'glow')]),
  ],
  cat: [
    part('ball', [0, 0, 0.1], [1.9, 2.3, 1.7], '#fff4e4'), part('ball', [0, 1.75, 0], [1.75, 1.6, 1.5], '#fff4e4'), part('tube', [0, 1.72, 0], [1.3, 0.22, 1.2], '#ff3b5c'), part('ball', [0, 1.4, -0.62], [0.42, 0.42, 0.3], '#ffd23f', 'glow'),
    ...[-1, 1].flatMap(s => [part('cone', [s * 0.52, 2.95, 0], [0.62, 0.8, 0.4], '#ff8fb4', 'plain', { top: 0 }), part('ball', [s * 0.36, 2.4, -0.68], [0.3, 0.36, 0.14], '#120626')]), part('ball', [0, 2.24, -0.75], [0.2, 0.14, 0.12], '#ff5f8a'), part('ball', [0.82, 2.1, -0.2], [0.55, 1.5, 0.55], '#fff4e4'),
  ],
  fence: [
    part('box', [0, 0.36, 0], [9.2, 0.34, 0.16], '#fff0dc'), ...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map(k => part('box', [k * 1.02, 0.36, -0.02], [0.5, 0.34, 0.18], '#ff3b5c', 'glow')),
    ...[-4.2, -1.4, 1.4, 4.2].flatMap(x => [part('box', [x, 0, 0], [0.12, 0.7, 0.3], '#2a1650'), part('ball', [x, 0.7, 0], [0.2, 0.2, 0.2], '#ffd23f', 'glow')]),
  ],
  banner: [
    part('box', [0, 1.3, 0], [9.2, 1.1, 0.12], '#7d2bd0'), part('box', [0, 1.24, 0], [9.2, 0.12, 0.18], '#ffd23f', 'glow'), part('box', [0, 2.36, 0], [9.2, 0.12, 0.18], '#ffd23f', 'glow'),
    // Arrows that point at the floor: get down.
    ...[-3.4, -1.7, 0, 1.7, 3.4].map(x => part('cone', [x, 1.5, -0.05], [0.8, 0.7, 0.16], '#5fe0e6', 'glow', { top: 0, roll: Math.PI })), ...[-1, 1].map(s => part('tube', [s * 4.8, 0, 0], [0.22, 2.7, 0.22], '#2a1650')),
  ],
  drone: [
    part('ball', [0, 1.3, 0], [0.8, 0.66, 0.8], '#2a2140'), part('ball', [0, 1.44, -0.34], [0.4, 0.4, 0.26], '#ff3b5c', 'glow'), ...[-1, 1].flatMap(s => [-1, 1].map(z => part('tube', [s * 0.5, 1.8, z * 0.5], [0.56, 0.04, 0.56], '#ff4f9a', 'glow'))),
  ],
  crate: [part('box', [0, 0, 0], [1.5, 1.15, 1.5], '#d9a05a', 'brick'), part('box', [0, 0.1, -0.02], [1.1, 0.16, 1.54], '#ffd23f', 'glow'), part('ball', [0, 0.9, 0], [1.1, 0.7, 1.1], '#ff7ac0')],
}

export class RushHour {
  readonly root: TransformNode
  run: Rush | null = null
  private pieces: AbstractMesh[] = []
  private things = new Map<Thing, AbstractMesh[]>()
  private order: number[] = []
  private first = 0
  private readonly sign: { mesh: Mesh; texture: DynamicTexture }
  private drawn = ''
  private readonly work: Generator<void>
  private ready = false
  constructor(scene: Scene, private readonly make: Make, private readonly paper: Paper) {
    this.root = new TransformNode('city-rush', scene)
    const texture = new DynamicTexture('city-rush-sign', { width: 1024, height: 256 }, scene, true), mesh = new Mesh('city-rush-sign', scene), data = new VertexData()
    data.positions = [-3, -0.75, 0, 3, -0.75, 0, 3, 0.75, 0, -3, 0.75, 0]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(mesh)
    const material = paperMaterial(scene, 'rush-sign')
    material.setTexture('picture', texture); material.setVector2('shift', { x: 0, y: 0 } as never)
    mesh.material = material; mesh.parent = this.root; mesh.position.set(0, 5.4, 15); mesh.isPickable = false
    this.sign = { mesh, texture }
    this.work = this.build()
    this.root.setEnabled(false)
  }
  private *build(): Generator<void> {
    const own = (list: AbstractMesh[]) => { for (const mesh of list) { mesh.parent = this.root; mesh.metadata = { seenFrom: 260 }; mesh.setEnabled(false) } return list }
    for (let i = 0; i < PIECES; i++) {
      const { parts, signs, fronts, ads } = streetPiece(i), [piece] = own(this.make('rush-' + i, parts, 1))
      for (const [sheet, list] of [['signs', signs], ['fronts', fronts], ['ads', ads]] as const) if (list.length) { const mesh = this.paper(`rush-${sheet}-${i}`, list, sheet); mesh.parent = piece!; mesh.metadata = { seenFrom: 260 } }
      this.pieces.push(piece!)
      yield
    }
    for (const kind of KINDS) { this.things.set(kind, own(this.make('rush-' + kind, LOOKS[kind], EACH))); yield }
    this.ready = true
  }
  /** A little more of it, in a quiet moment. */
  prepare() { if (!this.ready) this.work.next() }
  begin(seed: number, at: Vec3, yaw: number) {
    while (!this.ready) this.prepare()
    this.run = new Rush(seed)
    this.root.position.set(...at); this.root.rotation.y = yaw
    this.first = 0; this.order = []
    for (const mesh of this.pieces) mesh.setEnabled(false)
    this.root.setEnabled(true)
    this.draw('')
  }
  end() { this.run = null; this.root.setEnabled(false) }
  draw(cry: string) {
    const run = this.run
    if (!run) return
    // Another piece for every one that has gone by, any but those in sight.
    while (this.first * LONG + LONG < run.metres - LONG * 0.5) { const gone = this.order.shift(); if (gone !== undefined) this.pieces[gone]!.setEnabled(false); this.first++ }
    while (this.order.length < SHOWN) { const free = this.pieces.map((_, i) => i).filter(i => !this.order.includes(i)); this.order.push(free[Math.floor(Math.random() * free.length)]!) }
    this.order.forEach((piece, i) => { const mesh = this.pieces[piece]!; mesh.position.z = (this.first + i) * LONG + LONG / 2 - run.metres; if (!mesh.isEnabled(false)) mesh.setEnabled(true) })
    const used = new Map<Thing, number>()
    for (const t of run.things) {
      const list = this.things.get(t.kind)!, n = used.get(t.kind) ?? 0, mesh = list[n]
      if (!mesh) continue
      used.set(t.kind, n + 1)
      mesh.position.set(run.across(t), t.kind === 'drone' ? Math.sin(run.seconds * 4 + t.id) * 0.05 : 0, t.z - run.metres)
      if (!mesh.isEnabled(false)) mesh.setEnabled(true)
    }
    for (const [kind, list] of this.things) for (let i = used.get(kind) ?? 0; i < list.length; i++) if (list[i]!.isEnabled(false)) list[i]!.setEnabled(false)
    const key = `${Math.floor(run.score / 5) * 5}|${run.lives}|${cry}`
    if (key === this.drawn) return
    this.drawn = key
    const c = this.sign.texture.getContext() as Ctx
    c.save(); c.scale(4 / 3, 4 / 3); c.fillStyle = '#120626'; c.fillRect(0, 0, 768, 192); c.strokeStyle = cry ? '#ff4f9a' : '#5fe0e6'; c.lineWidth = 12; c.strokeRect(6, 6, 756, 180)
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#ffd23f'; c.font = '900 120px Impact, "Arial Narrow Bold", sans-serif'; c.fillText(cry || `${Math.floor(run.score / 5) * 5} m`, 40, 102, 470)
    for (let i = 0; i < RUSH.lives; i++) { c.beginPath(); c.fillStyle = i < run.lives ? '#ff4f9a' : '#3a1f70'; const x = 560 + i * 74; c.arc(x, 104, 24, 0, Math.PI * 2); c.moveTo(x - 24, 98); c.lineTo(x - 21, 62); c.lineTo(x - 2, 82); c.moveTo(x + 24, 98); c.lineTo(x + 21, 62); c.lineTo(x + 2, 82); c.fill() }
    c.restore()
    this.sign.texture.update(true)
  }
  dispose() { this.sign.texture.dispose(); this.root.dispose(false, true) }
}
