// The ways in to Finders Keepers from the city: a hole in the haystack at Slime City
// Farm, the plughole of the duck behind the circus, the mouth of the curio shop behind
// the cemetery, and the lens of a telescope across from the duck. On the planks beside each hang a
// poster, the medals won so far, the best time and a button to begin at once.
// packages/superfamous/outskirts.ts, pond.ts, curio.ts and observatory.ts keep the room for them.
import { DynamicTexture, Mesh, Ray, Texture, Vector3, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { Panel, Vec3 } from '../../../packages/superfamous/plan.ts'
import type { Entrance } from '../../../packages/superfamous/outskirts.ts'
import type { HuntRoom, Medal } from '../../../packages/finders-keepers/contract.ts'
import { DEPARTMENT, RANKS } from '../../../packages/finders-keepers/words.ts'
import { drawItem, drawMedal, fit, minutes } from './huntBoard'
import { HuntPaint } from './huntShaders'
import { drawFigure } from './huntSky'
import { figureOf } from '../../../packages/finders-keepers/figures.ts'

const SHEET = 1024, INK = '#1c1026', PAPER = '#fff1cf', RED = '#d8402f', GOLD = '#f2bd2e'
const FAT = '900 {}px "Cooper Black", "Souvenir", Georgia, "Noto Serif", serif', TYPE = '700 {}px "Courier New", "Cutive Mono", "Noto Sans Mono", monospace'
type Cell = readonly [number, number, number, number]
const CELLS = { mouth: [0, 0, 512, 512], poster: [512, 0, 512, 700], medals: [0, 512, 512, 216], best: [0, 728, 512, 216], start: [512, 700, 512, 273] } as const satisfies Record<string, Cell>
export type Won = { jobs: readonly { name: string; medal: Medal | null; seconds: number | null }[] }
/** Metres before the mouth at which somebody has walked in. */
const STEP = 1.05

type Pen = { ctx: CanvasRenderingContext2D; room: HuntRoom; item(id: string, tint: number, x: number, y: number, size: number, tilt?: number, looks?: Record<string, string>): void }
/** What is seen through the hole, what is on the poster, and what the board says before anybody has won. */
type Look = { hole(pen: Pen, w: number, h: number): void; fringe(pen: Pen, w: number, h: number): void; rays: readonly [string, string, string]; cast(pen: Pen, w: number): void; wanted: string; /** Its name as the poster has it, where the whole of it does not fit, and in which color. */ name?: string; ink?: string }
const LOOKS: Readonly<Record<string, Look>> = {
  haystack: {
    // Another field at the far end of the hole, where it is morning.
    hole({ ctx, item }, w, h) {
      for (const [color, y] of [['#3a2a66', 0], ['#a04f92', 0.24], ['#e6647e', 0.36], ['#ffa06a', 0.47], ['#8bb253', 0.6]] as const) { ctx.fillStyle = color; ctx.fillRect(0, h * y, w, h) }
      ctx.fillStyle = '#ffd86a'; ctx.beginPath(); ctx.arc(w * 0.4, h * 0.5, 52, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke(); ctx.fillStyle = '#8bb253'; ctx.fillRect(0, h * 0.6, w, h); ctx.beginPath(); ctx.moveTo(0, h * 0.6); ctx.lineTo(w, h * 0.6); ctx.stroke()
      item('small-haystack', 0, w * 0.58, h * 0.62, 190)
    },
    fringe({ ctx }, w, h) { ctx.strokeStyle = '#e8ac36'; ctx.lineWidth = 7; for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, r = 0.8 + 0.12 * Math.sin(i * 3.7); ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * w * 0.49, h * 0.52 + Math.sin(a) * h * 0.48); ctx.lineTo(w / 2 + Math.cos(a + 0.12) * w * 0.48 * r, h * 0.52 + Math.sin(a + 0.12) * h * 0.47 * r); ctx.stroke() } },
    rays: ['#f6a04a', '#ffd86a', '#f07a4a'],
    cast({ item }, w) { item('small-haystack', 0, w / 2, 440, 330); item('grand-needle', 0, w / 2, 340, 350, 0.55); item('horse', 0, 96, 470, 150); item('chicken', 0, w - 92, 476, 140, -0.3) },
    wanted: 'One needle, slightly lost',
  },
  ducks: {
    // Round and down, with the lights of a bathroom at the bottom of it.
    hole({ ctx, item }, w, h) {
      ctx.fillStyle = '#1f6a78'; ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 9; i++) { const r = 250 - i * 24; ctx.fillStyle = ['#2f9f98', '#1f6a78', '#8ae6ff'][i % 3]!; ctx.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2, d = r * (1 + 0.1 * Math.sin(a * 3 + i * 0.9)); ctx.lineTo(w / 2 + Math.cos(a + i * 0.4) * d, h * 0.5 + Math.sin(a + i * 0.4) * d) } ctx.fill() }
      ctx.fillStyle = '#ffe7a8'; ctx.beginPath(); ctx.arc(w / 2, h * 0.47, 74, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke()
      item('duck', 0, w * 0.5, h * 0.45, 124); item('duck', 1, w * 0.24, h * 0.34, 108, 1.4, { face: 'alarmed' }); item('duck', 2, w * 0.76, h * 0.62, 120, -1.2, { face: 'dizzy', coat: 'spotted' })
    },
    fringe({ ctx }, w, h) { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.fillStyle = i % 2 ? '#ffffff' : '#d8eaff'; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * w * 0.41, h * 0.52 + Math.sin(a) * h * 0.4, 24 + i * 5 % 11, 0, 7); ctx.stroke(); ctx.fill() } },
    rays: ['#2f9f98', '#8ae0d2', '#45b8ae'],
    cast({ item }, w) { item('duck', 1, 104, 262, 170, -0.4, { coat: 'striped', face: 'furious', wears: 'party-hat' }); item('duck', 2, w - 104, 262, 170, 0.4, { coat: 'spotted', face: 'lovestruck', wears: 'crown' }); item('duck', 5, 84, 466, 150, 0, { coat: 'checked', face: 'smug', wears: 'shades' }); item('duck', 4, w - 84, 466, 150, 0, { coat: 'starry', face: 'weeping', wears: 'daisy' }); item('duck', 0, w / 2, 400, 330, 0, { face: 'smug', wears: 'monocle' }) },
    wanted: 'Ducks, blue, unlicensed',
  },
  curios: {
    // A passage of shelves, narrower the longer one looks, and at the far end a light somebody has left on.
    hole({ ctx, item }, w, h) {
      ctx.fillStyle = '#241438'; ctx.fillRect(0, 0, w, h); ctx.lineWidth = 6; ctx.strokeStyle = INK
      for (let i = 0; i < 5; i++) { const k = 1 - i * 0.17, a = w * 0.5 * k, b = h * 0.46 * k; ctx.fillStyle = ['#3a2350', '#4a2c60', '#5b3a5c', '#8a5238', '#ffd670'][i]!; ctx.beginPath(); ctx.moveTo(w / 2 - a, h * 0.52 + b); ctx.lineTo(w / 2 - a * 0.94, h * 0.5 - b * 0.7); ctx.quadraticCurveTo(w / 2, h * 0.5 - b * 1.2, w / 2 + a, h * 0.5 - b * 0.66); ctx.lineTo(w / 2 + a * 0.95, h * 0.52 + b); ctx.closePath(); ctx.fill(); ctx.stroke() }
      for (const [x, y, r] of [[0.15, 0.36, 11], [0.24, 0.62, 8], [0.84, 0.44, 10], [0.77, 0.3, 7], [0.88, 0.66, 9]] as const) for (const k of [-1, 1]) { ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.ellipse(w * x + k * r * 1.5, h * y, r, r * 1.15, 0, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(w * x + k * r * 1.5 + 2, h * y + 2, r * 0.42, 0, 7); ctx.fill() }
      item('cat', 0, w * 0.5, h * 0.56, 150)
    },
    fringe({ ctx }, w, h) { ctx.strokeStyle = INK; ctx.lineWidth = 6; for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), long = 0.76 + (i % 3) * 0.05; ctx.fillStyle = '#f2e4c4'; ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a - 0.11) * w * 0.47, h * 0.52 + Math.sin(a - 0.11) * h * 0.46); ctx.lineTo(w / 2 + x * w * 0.47 * long, h * 0.52 + y * h * 0.46 * long); ctx.lineTo(w / 2 + Math.cos(a + 0.11) * w * 0.47, h * 0.52 + Math.sin(a + 0.11) * h * 0.46); ctx.closePath(); ctx.stroke(); ctx.fill() } },
    rays: ['#8a5cc4', '#d8a8ff', '#a878e0'],
    cast({ item }, w) { item('doll', 0, 96, 262, 190, -0.3, { face: 'button', hair: 'red', holds: 'scissors' }); item('clock', 2, w - 96, 256, 190, 0.3, { time: 'face', top: 'antlers', feet: 'legs' }); item('beast', 0, 88, 466, 170, 0, { animal: 'jackalope', wears: 'medal' }); item('jar', 0, w - 88, 462, 170, 0, { eyes: 'crossed', lid: 'chained' }); item('cat', 0, w / 2, 400, 320, 0, { face: 'disapproving', wears: 'ruff' }) },
    wanted: 'Somebody to mind the shop', name: 'The Curio Shop', ink: '#fff1cf',
  },
  stars: {
    // The wrong end of a telescope: a small round night, a long way off, with Gary in it.
    hole({ ctx }, w, h) {
      for (const [k, color] of [[1.1, '#dba63a'], [0.92, '#8a5a2c'], [0.8, '#4a3a6c'], [0.68, '#1f1c4c']] as const) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(w / 2, h * 0.5, w * 0.46 * k, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke() }
      for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * w * 0.28; ctx.fillStyle = i % 5 ? '#cfd8ffbb' : '#ffd65a'; ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * r, h * 0.5 + Math.sin(a) * r, 2 + i % 3, 0, 7); ctx.fill() }
      placed(ctx, 'gary', w * 0.5, h * 0.48, 230)
    },
    fringe({ ctx }, w, h) { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26; ctx.fillStyle = i % 2 ? '#ffd65a' : '#fff1cf'; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); for (let k = 0; k < 10; k++) { const t = k * Math.PI / 5 + i, r = k % 2 ? 11 : 24; ctx.lineTo(w / 2 + Math.cos(a) * w * 0.42 + Math.cos(t) * r, h * 0.52 + Math.sin(a) * h * 0.41 + Math.sin(t) * r) } ctx.closePath(); ctx.stroke(); ctx.fill() } },
    rays: ['#7f93e0', '#2b2a66', '#363a80'],
    cast({ ctx }, w) { placed(ctx, 'spatula', 104, 262, 190, -0.2); placed(ctx, 'trolley', w - 112, 262, 190, 0.1); placed(ctx, 'flamingo', 92, 456, 170); placed(ctx, 'toaster', w - 92, 460, 160, 0.1); placed(ctx, 'gary', w / 2, 400, 300) },
    wanted: 'Constellations, several', ink: '#fff1cf',
  },
}

/** One of the constellations, as a sticker. */
function placed(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, tilt = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(size / 210, size / 210); drawFigure(ctx, figureOf(id), 5); ctx.restore() }

export class HuntDoor {
  private mesh: Mesh | null = null
  private paint: HuntPaint | null = null
  private sheet: DynamicTexture | null = null
  private told = ''
  private lit = false
  private readonly scene: Scene
  private readonly room: HuntRoom
  readonly entrance: Entrance
  private readonly place: (local: Vec3) => Vec3
  constructor(scene: Scene, room: HuntRoom, entrance: Entrance, place: (local: Vec3) => Vec3) { this.scene = scene; this.room = room; this.entrance = entrance; this.place = place }

  /** `feet`: where they are in the city, or null when they are not there. True once they have stepped in. */
  update(feet: Vec3 | null, won: () => Won): boolean {
    const [x, , z] = this.entrance.mouth.at, far = feet ? Math.hypot(feet[0] - x, feet[2] - z) : Infinity
    if (far > 70) { this.mesh?.setEnabled(false); return false }
    if (!this.mesh) this.build()
    this.mesh!.setEnabled(true)
    if (far < 30) this.write(won())
    // Before what shuts it, a step further out on the side it faces, and a hand's breadth to either side.
    const { min, max } = this.entrance.shut, out = [Math.sin(this.entrance.mouth.yaw), 0, Math.cos(this.entrance.mouth.yaw)], reach = (i: 0 | 2, way: 1 | -1) => out[i]! * way > 0.5 ? STEP : Math.abs(out[i]!) > 0.5 ? 0 : 0.1
    return !!feet && feet[1] < 2.4 && ([0, 2] as const).every(i => feet[i] > min[i] - reach(i, -1) && feet[i] < max[i] + reach(i, 1))
  }
  /** What a ray points at: the hole, the button, or nothing. */
  aim(ray: Ray): 'in' | 'start' | null {
    if (!this.mesh?.isEnabled()) return null
    for (const [what, name] of [['in', 'mouth'], ['in', 'poster'], ['start', 'start']] as const) if (this.hits(ray, this.entrance[name])) return what
    return null
  }
  /** The button lights up while it is pointed at. */
  glow(on: boolean) { if (on !== this.lit) { this.lit = on; this.told = '' } }
  private hits(ray: Ray, { at, yaw, width, height }: Panel) {
    const [x, y, z] = this.place(at), n = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), down = Vector3.Dot(ray.direction, n)
    if (down > -0.05) return false
    const far = Vector3.Dot(new Vector3(x, y, z).subtract(ray.origin), n) / down, hit = ray.origin.add(ray.direction.scale(far))
    return far > 0 && far < 20 && Math.abs(hit.y - y) < height / 2 && Math.abs((hit.x - x) * n.z - (hit.z - z) * n.x) < width / 2
  }
  private build() {
    const { scene, entrance } = this, data = new VertexData(), positions: number[] = [], uvs: number[] = [], indices: number[] = []
    for (const [name, [cx, cy, cw, ch]] of Object.entries(CELLS)) {
      const { at, yaw, width, height } = entrance[name as keyof typeof CELLS], s = Math.sin(yaw), c = Math.cos(yaw), first = positions.length / 3, off = name === 'mouth' ? 0.02 : 0.03
      // Its right, as somebody facing it sees it, is the far side of its own x.
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { const a = -(u - 0.5) * width; positions.push(...this.place([at[0] + c * a + s * off, at[1] + (0.5 - v) * height, at[2] - s * a + c * off])); uvs.push((cx + u * cw) / SHEET, 1 - (cy + v * ch) / SHEET) }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
    data.positions = positions; data.uvs = uvs; data.indices = indices
    this.mesh = new Mesh('hunt-door-' + this.room.id, scene); data.applyToMesh(this.mesh)
    this.sheet = new DynamicTexture('hunt-door-' + this.room.id, { width: SHEET, height: SHEET }, scene, true, Texture.TRILINEAR_SAMPLINGMODE); this.sheet.hasAlpha = true; this.sheet.anisotropicFilteringLevel = 8
    this.paint = new HuntPaint(scene); this.mesh.material = this.paint.picture('door', this.sheet); this.mesh.isPickable = false; this.mesh.freezeWorldMatrix()
  }
  private write(won: Won) {
    const told = JSON.stringify(won) + this.lit
    if (told === this.told || !this.sheet) return
    this.told = told
    const ctx = this.sheet.getContext() as unknown as CanvasRenderingContext2D
    ctx.clearRect(0, 0, SHEET, SHEET); ctx.lineJoin = 'round'
    const inCell = (cell: Cell, draw: (w: number, h: number) => void) => { ctx.save(); ctx.translate(cell[0], cell[1]); ctx.beginPath(); ctx.rect(0, 0, cell[2], cell[3]); ctx.clip(); draw(cell[2], cell[3]); ctx.restore() }
    const card = (w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(8, 8, w - 16, h - 16, 18); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke() }
    const { room } = this, look = LOOKS[room.id]!, item: Pen['item'] = (id, tint, x, y, size, tilt = 0, looks = {}) => { const it = room.items.find(i => i.id === id)!; drawItem(ctx, it, tint, x, y, size, tilt, it.traits?.map(t => Math.max(0, t.options.findIndex(o => o.id === looks[t.id])))) }, pen: Pen = { ctx, room, item }
    inCell(CELLS.mouth, (w, h) => {
      const hole = (k: number) => { ctx.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI * 2, r = k * (0.94 + 0.05 * Math.sin(i * 5.3)); ctx.lineTo(w / 2 + Math.cos(a) * w * 0.49 * r, h * 0.52 + Math.sin(a) * h * 0.48 * r) } ctx.closePath() }
      ctx.fillStyle = INK; hole(1); ctx.fill(); ctx.save(); hole(0.82); ctx.clip()
      look.hole(pen, w, h); ctx.restore(); look.fringe(pen, w, h)
      ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.fillStyle = PAPER; ctx.beginPath(); ctx.roundRect(w * 0.27, h * 0.8, w * 0.46, 62, 14); ctx.stroke(); ctx.fill(); ctx.fillStyle = INK; fit(ctx, 'WALK IN', FAT, [w * 0.28, h * 0.8, w * 0.44, 62], 44, 'center')
    })
    inCell(CELLS.poster, (w, h) => {
      card(w, h, look.rays[0]); ctx.save(); ctx.beginPath(); ctx.rect(14, 150, w - 28, 400); ctx.clip(); ctx.translate(w / 2, 400); for (let i = 0; i < 18; i++) { ctx.fillStyle = look.rays[1 + i % 2]!; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 480, i * Math.PI / 9, (i + 1) * Math.PI / 9); ctx.fill() } ctx.restore()
      look.cast(pen, w)
      ctx.fillStyle = INK; fit(ctx, 'FINDERS KEEPERS', FAT, [26, 24, w - 52, 70], 58, 'center'); ctx.fillStyle = look.ink ?? RED; fit(ctx, look.name ?? room.name, FAT, [26, 92, w - 52, 54], 44, 'center')
      ctx.fillStyle = INK; ctx.fillRect(14, 556, w - 28, h - 570); ctx.fillStyle = PAPER; fit(ctx, room.tagline, TYPE, [34, 566, w - 68, 66], 27, 'center'); ctx.fillStyle = GOLD; fit(ctx, DEPARTMENT.name, TYPE, [34, 640, w - 68, 34], 22, 'center')
    })
    inCell(CELLS.medals, (w, h) => { card(w, h, PAPER); won.jobs.forEach((job, i) => drawMedal(ctx, job.medal, w * (i + 0.5) / won.jobs.length, h * 0.42, 38)) })
    inCell(CELLS.best, (w, h) => {
      card(w, h, PAPER); const done = won.jobs.filter(j => j.medal), top = done.filter(j => j.seconds !== null).at(-1)
      ctx.fillStyle = RED; fit(ctx, top ? 'Personal best' : 'Personnel wanted', TYPE, [30, 26, w - 60, 40], 32, 'center'); ctx.fillStyle = INK; fit(ctx, top ? minutes(top.seconds!) : look.wanted, FAT, [30, 66, w - 60, 78], 66, 'center'); fit(ctx, top ? top.name + '. ' + RANKS[top.medal!] : 'No experience needed', TYPE, [30, 146, w - 60, 48], 25, 'center')
    })
    inCell(CELLS.start, (w, h) => { ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(8, 16, w - 16, h - 24, 40); ctx.fill(); ctx.fillStyle = this.lit ? '#ffe27a' : RED; ctx.beginPath(); ctx.roundRect(8, 8, w - 16, h - 40, 40); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke(); ctx.fillStyle = this.lit ? INK : PAPER; fit(ctx, 'START', FAT, [30, 20, w - 60, h - 66], 120, 'center') })
    this.sheet.update()
  }
  dispose() { this.mesh?.dispose(); this.sheet?.dispose(); this.paint?.dispose() }
}
