// Black holes, drawn and let loose on the city (packages/superfamous/hole.ts has how
// they pull). One grows in the hand for as long as the trigger is held and is thrown by letting
// go. Cabs, camera drones, foes and whatever lies in the gutter go in and come out again
// in every direction; animals and passers-by never do.
import type { AbstractMesh } from '@babylonjs/core'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import type { Candidate, Grip, Loose } from '../../../packages/superfamous/loose.ts'
import type { Herd } from '../../../packages/superfamous/wild.ts'
import { HOLE, Holes, sizeOf, spat, widthOf } from '../../../packages/superfamous/hole.ts'
import type { ActHost, Side } from './cityActs'

const SIDES = ['left', 'right', 'page'] as const
/** Pieces are made this far up and this large, since nothing is made below the ground (shape.ts). */
const UP = 10, WIDE = 0.075
const part = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 7, ...more })
const HOLE_PARTS: Part[] = [
  part('ball', [0, 0, 0], [2 * UP, 2 * UP, 2 * UP], '#050208', 'glow'),
  part('ring', [0, UP, 0], [3 * UP, 2.6, 0], '#ffd23f', 'glow', { tip: 0.32 }), part('ring', [0, UP, 0], [3.7 * UP, 2.2, 0], '#ff5a2b', 'glow', { tip: 0.36 }), part('ring', [0, UP, 0], [4.6 * UP, 1.5, 0], '#b06cff', 'glow', { tip: 0.42 }),
  part('ring', [0, UP, 0], [2.3 * UP, 0.9, 0], '#ffffff', 'glow', { tip: Math.PI / 2 }),
]
/** What lies about in any gutter. */
const JUNK: Part[][] = [
  [part('tube', [0, 0, 0], [0.2, 0.3, 0.2], '#ff3f5a', 'plate'), part('tube', [0, 0.27, 0], [0.17, 0.04, 0.17], '#cfd6da', 'plate')],
  [part('box', [0, 0, 0], [0.7, 0.09, 0.7], '#e8d8b0', 'plain'), part('ball', [0, 0.05, 0], [0.4, 0.06, 0.4], '#c0392b')],
  [part('cone', [0, 0.05, 0], [0.4, 0.7, 0.4], '#ff7a1f', 'plain', { top: 0.15 }), part('box', [0, 0, 0], [0.52, 0.07, 0.52], '#ff7a1f'), part('tube', [0, 0.3, 0], [0.3, 0.14, 0.3], '#fff0dc', 'plain', { top: 0.8 })],
  [part('box', [0, 0, 0], [0.5, 0.03, 0.7], '#e9e2cc'), part('box', [0, 0.035, 0.12], [0.4, 0.012, 0.2], '#3a3040')],
]
const EACH = 4

type Bit = { at: Vec3; kind: number; spin: number }
export class CityHoles {
  readonly holes = new Holes()
  private readonly brews: Record<Side, { since: number; at: Vec3; way: Vec3 } | null> = { left: null, right: null, page: null }
  private readonly pulled = new Map<Loose, { hole: number; eaten: boolean }>()
  private readonly bits: Bit[] = []
  private readonly swallowed = new Map<number, number>()
  private meshes?: { holes: AbstractMesh[]; junk: AbstractMesh[][] }
  private nextBit = 0
  constructor(private readonly host: ActHost) {}
  build(off: (list: AbstractMesh[]) => AbstractMesh[]) { this.meshes = { holes: off(this.host.thing('hole', HOLE_PARTS, HOLE.most + 4)), junk: JUNK.map((parts, i) => off(this.host.thing('junk-' + i, parts, EACH))) } }
  /** A hand with this power: held, one grows; let go, it flies the way the hand went. */
  hand(side: Side, held: boolean, was: boolean, at: Vec3, way: Vec3, push: Vec3, now: number, herding: boolean) {
    const { host } = this, brew = this.brews[side]
    if (held && !was) { this.brews[side] = { since: now, at, way }; host.audio.brew(); return }
    if (!brew) return
    brew.at = at; brew.way = way
    if (held) { if (side !== 'page') host.haptic(side, 0.1 + 0.3 * Math.min(1, now - brew.since)); return }
    this.brews[side] = null
    const hard = Math.hypot(...push), goes = side === 'page' || hard < 0.8 ? way : way.map((v, i) => v * 0.45 + push[i]! / hard * 0.55) as Vec3, speed = 13 + Math.min(10, hard * 2.5)
    this.holes.throw([at[0] + way[0] * 0.4, at[1] + way[1] * 0.4, at[2] + way[2] * 0.4], goes.map(v => v * speed) as Vec3, sizeOf(now - brew.since), now, herding ? HOLE.herd : HOLE.lasts)
    host.audio.cast(1); if (side !== 'page') host.haptic(side, 0.9)
  }
  /** One frame of whatever is open. `near` is all that may be loose, without animals. */
  run(now: number, seconds: number, near: () => Candidate[], grip: Grip, herd: Herd | null) {
    const { host, holes } = this
    if (!holes.holes.length && !this.pulled.size) { this.bits.length = 0; return }
    for (const { kind, hole } of holes.step(now, seconds, host.solids)) {
      if (kind === 'opens') { host.audio.hole(hole.size); host.quake([hole.at[0], 0, hole.at[2]], 0.15); host.haptic('left', 0.4); host.haptic('right', 0.4) }
      else if (kind === 'merges') { host.audio.hole(hole.size); host.say('Two for the price of one.', 1.6); for (const p of this.pulled.values()) if (!holes.holes.some(h => h.id === p.hole)) p.hole = hole.id }
      else if (kind === 'burps') host.audio.belly()
      else this.burst(hole.id, hole.at, hole.size, now, grip)
    }
    for (const thing of [...this.pulled.keys()]) if (!grip.things.includes(thing) || thing.gone !== null) this.pulled.delete(thing)
    // Whatever is loose, not in anybody's hand, and in sight of it.
    if (holes.holes.some(h => h.mood === 'open')) for (const one of near()) {
      if (grip.away(one.kind, one.index)) continue
      const by = holes.over(one.at)
      if (by && !host.solids.trace(by.at, one.at)?.solid) this.pulled.set(grip.take(one), { hole: by.id, eaten: false })
    }
    for (const [thing, state] of this.pulled) {
      const hole = holes.holes.find(h => h.id === state.hole)
      if (!hole) { this.pulled.delete(thing); if (thing.held) { thing.held = false; thing.shrink = 1 } continue }
      if (state.eaten) { thing.at = [...hole.at]; continue }
      const far = Math.hypot(thing.at[0] - hole.at[0], thing.at[1] - hole.at[1], thing.at[2] - hole.at[2])
      thing.spin += seconds * 7; thing.shrink = Math.max(0.12, Math.min(1, far / 4))
      if (!holes.drag(hole, thing.at, seconds, thing.kind === 'taxi' ? 1.5 : 1)) continue
      state.eaten = true; thing.shrink = 0.02; hole.eaten++; this.swallowed.set(hole.id, (this.swallowed.get(hole.id) ?? 0) + 1)
      host.audio.gulp(thing.kind === 'taxi'); if (thing.kind === 'drone') host.field.hits++
      host.famous(0.04)
    }
    if (herd) herd.rats.forEach((rat, i) => { const by = holes.over(rat.at); if (by && holes.drag(by, rat.at, seconds)) { herd.catch(i); by.eaten++; host.audio.squeak(); host.audio.gulp(false) } })
    this.litter(now, seconds)
    host.scene.getEngine().getRenderingCanvas()?.setAttribute('data-superfamous-holes', String(holes.holes.length))
  }
  /** Cans, boxes and yesterday's news come up out of the gutter. */
  private litter(now: number, seconds: number) {
    const { holes, bits, host } = this, open = holes.holes.filter(h => h.mood === 'open')
    if (open.length && now > this.nextBit && bits.length < JUNK.length * EACH) {
      this.nextBit = now + 0.09
      const hole = open[Math.floor(Math.random() * open.length)]!, a = Math.random() * 6.28, r = HOLE.reach * hole.size * (0.35 + Math.random() * 0.5), x = hole.at[0] + Math.sin(a) * r, z = hole.at[2] + Math.cos(a) * r, y = host.solids.under(x, z, hole.at[1])
      const kind = Math.floor(Math.random() * JUNK.length)
      if (bits.filter(b => b.kind === kind).length < EACH && host.solids.free([x, y + 0.6, z], 0.3)) bits.push({ at: [x, y + 0.2, z], kind, spin: Math.random() * 6 })
    }
    for (let i = bits.length - 1; i >= 0; i--) { const bit = bits[i]!, by = holes.over(bit.at); bit.spin += seconds * 8; if (!by || holes.drag(by, bit.at, seconds, 0.9)) bits.splice(i, 1) }
    for (const hole of open) for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.28, r = hole.size * (1.6 + Math.random() * 3), s = Math.sin(a), c = Math.cos(a)
      host.spark([hole.at[0] + s * r, hole.at[1] + s * r * 0.36, hole.at[2] + c * r], [c * 7 - s * r * 2.4, -s * r, -s * 7 - c * r * 2.4], i % 2 ? [1, 0.55, 0.2] : [0.7, 0.42, 1], 0.05 + 0.05 * hole.size, 0.38)
    }
  }
  /** Too much of a good thing. */
  private burst(id: number, at: Vec3, size: number, now: number, grip: Grip) {
    const { host } = this, mine = [...this.pulled].filter(([, s]) => s.hole === id).map(([thing]) => thing), count = this.swallowed.get(id) ?? 0
    this.swallowed.delete(id)
    mine.forEach((thing, i) => { this.pulled.delete(thing); thing.held = false; thing.shrink = 1; thing.at = [...at]; thing.way = spat(i, mine.length) })
    host.audio.burp(size); host.quake([at[0], 0, at[2]], 0.5); host.haptic('left', 1); host.haptic('right', 1)
    for (let i = 0; i < 46; i++) { const a = i * 2.39996, up = 1 - 2 * (i + 0.5) / 46, r = Math.sqrt(1 - up * up), v = 9 + (i % 4) * 4; host.spark([...at], [Math.cos(a) * r * v, up * v * 0.8 + 2, Math.sin(a) * r * v], i % 3 ? [0.7, 0.42, 1] : [1, 0.75, 0.25], 0.16 + 0.1 * size, 0.9, 1) }
    for (const drone of host.field.drones) if (now >= drone.downUntil && !grip.away('drone', drone.id) && Math.hypot(drone.at[0] - at[0], drone.at[1] - at[1], drone.at[2] - at[2]) < 6) { drone.downUntil = now + 9; host.field.hits++ }
    if (count) host.say(count > 3 ? `BURP. That was ${count} of them.` : 'BURP.', 2)
  }
  /** How small a foe has got on its way in. */
  shrunk(kind: string, index: number): number { for (const thing of this.pulled.keys()) if (thing.kind === kind && thing.index === index) return thing.shrink ?? 1; return 1 }
  rest() { for (const side of SIDES) this.brews[side] = null }
  clear(grip: Grip) { this.rest(); this.holes.clear(); for (const thing of this.pulled.keys()) if (grip.things.includes(thing)) { thing.held = false; thing.shrink = 1 } this.pulled.clear(); this.bits.length = 0 }
  show(now: number) {
    const m = this.meshes
    if (!m) return
    const set = (mesh: AbstractMesh, on: boolean) => { if (mesh.isEnabled(false) !== on) mesh.setEnabled(on) }
    const all: { at: Vec3; wide: number }[] = this.holes.holes.map(h => ({ at: h.at, wide: widthOf(h, now) }))
    for (const side of SIDES) { const b = this.brews[side]; if (b) { const wide = 0.08 + 0.13 * sizeOf(now - b.since), off = side === 'page' ? 0.9 : 0.24; all.push({ at: [b.at[0] + b.way[0] * off, b.at[1] + b.way[1] * off, b.at[2] + b.way[2] * off], wide: wide * (1 + Math.sin(now * 30) * 0.05) }) } }
    m.holes.forEach((mesh, i) => { const one = all[i]; set(mesh, !!one); if (!one) return; const k = one.wide * WIDE; mesh.position.set(one.at[0], one.at[1] - UP * k, one.at[2]); mesh.scaling.setAll(k); mesh.rotation.y = now * 3 })
    m.junk.forEach((list, kind) => { const mine = this.bits.filter(b => b.kind === kind); list.forEach((mesh, i) => { const bit = mine[i]; set(mesh, !!bit); if (bit) { mesh.position.set(...bit.at); mesh.rotation.set(bit.spin, bit.spin * 0.7, 0) } }) })
  }
}
