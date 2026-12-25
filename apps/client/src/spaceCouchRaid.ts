// A planetary mission as the rider sees it (owner direction 2026-12-22): one
// place, laid round wherever the rider's head already is, so nobody is moved.
// packages/space-couch/skirmish.ts decides what happens; this draws it. All of
// it hangs off the couch's own spot and is gone again when the mission ends.
import { bindings } from './rebind.ts'
import { TransformNode } from '@babylonjs/core'
import type { InstancedMesh, Mesh, Scene } from '@babylonjs/core'
import { COVER, LOW, NAP, TALL, callOut, canMoveUp, crown, moveUp, raidStep, startRaid } from '../../../packages/space-couch/skirmish.ts'
import type { Aim, ArenaId, Raid, RaidNews } from '../../../packages/space-couch/skirmish.ts'
import { RAIDS } from '../../../packages/space-couch/raids.ts'
import { shotMesh } from '../../../packages/space-couch/fleet.ts'
import { packed } from '../../../packages/space-couch/sky.ts'
import type { PackedMesh } from '../../../packages/space-couch/sky.ts'
import { clamp, smooth, toward } from '../../../packages/space-couch/sculpt.ts'
import type { Vec3 } from '../../../packages/space-couch/sculpt.ts'
import type { RaidPicture } from './spaceCouchScreens'
import type { SkyMeshes } from './spaceCouchMeshes'

export type RaidTools = {
  scene: Scene; parent: TransformNode; couch: Mesh | undefined
  mesh(name: string, data: PackedMesh, parent: TransformNode): Mesh
  /** A soft light that always faces whoever looks at it. */
  light(name: string, parent: TransformNode, tone: Vec3): Mesh
}
/** Eyes this far off the floor when nobody is ducking, however tall the chair is. */
const EYES = 1.5, DIP = 0.74
type Copy = Mesh | InstancedMesh

export class SpaceCouchRaid {
  readonly root: TransformNode
  readonly #rest: Vec3
  readonly #foes: Copy[]
  readonly #boss: Mesh
  readonly #mates: readonly Mesh[]
  readonly #snores: Copy[]
  readonly #ours: Copy[]
  readonly #theirs: Copy[]
  readonly #puffs: { mesh: Mesh; age: number; size: number }[]
  readonly #mark: Mesh
  raid: Raid
  #dip = 0
  #clock = 0
  #hurt = 0
  #sure = 0

  /** `rest` is where the rider's eyes are now, from the couch. */
  constructor(tools: RaidTools, id: ArenaId, kit: SkyMeshes, rest: Vec3, health: number, seed: number) {
    const { scene } = tools, root = this.root = new TransformNode('space-couch-raid', scene)
    root.parent = tools.parent; this.#rest = rest; this.raid = startRaid(id, health, seed)
    const make = (name: string, data: PackedMesh) => { const m = tools.mesh('space-couch-raid-' + name, data, root); m.alwaysSelectAsActiveMesh = true; return m }
    const pool = (name: string, data: PackedMesh, count: number) => { const first = make(name, data), list: Copy[] = [first]; for (let i = 1; i < count; i++) { const m = first.createInstance(first.name + i); m.parent = root; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; list.push(m) } for (const m of list) m.setEnabled(false); return list }
    make('place', kit.take('place'))
    this.#foes = pool('foe', kit.take('foe'), 9); this.#boss = make('boss', kit.take('boss')); this.#boss.setEnabled(false)
    this.#mates = [make('marjoram', kit.take('marjoram')), make('bix', kit.take('bix'))]
    this.#snores = pool('snore', kit.take('snore'), 6)
    this.#ours = pool('ours', packed(shotMesh(true)), 24); this.#theirs = pool('theirs', packed(shotMesh(false)), 24)
    this.#puffs = Array.from({ length: 10 }, () => { const mesh = tools.light('raid-puff', root, [0.85, 0.95, 1]); mesh.setEnabled(false); return { mesh, age: Infinity, size: 1 } })
    this.#mark = tools.light('raid-mark', root, [1, 0.8, 0.25]); this.#mark.scaling.setAll(0.4)
    // You came by couch.
    const couch = tools.couch?.clone('space-couch-raid-couch', root)
    if (couch) { couch.position.set(-rest[0], 0, -2.3); couch.setEnabled(true) }
    this.place()
  }
  /** Where the floor's own origin is, from the couch. */
  private place() { const { stand } = this.raid.arena.stages[this.raid.stage]!; this.root.position.set(this.#rest[0] - stand[0], this.#rest[1] - EYES + DIP * smooth(0, 1, this.#dip), this.#rest[2] - stand[2]) }
  private inside(at: Vec3): Vec3 { const o = this.root.position; return [at[0] - o.x, at[1] - o.y, at[2] - o.z] }
  /** On top of the cover, laid back: its middle, from the couch. */
  get dial(): Vec3 { const { stand } = this.raid.arena.stages[this.raid.stage]!, o = this.root.position; return [o.x + stand[0] - 0.3, o.y + COVER.height + 0.11, o.z + stand[2] + COVER.ahead + 0.02] }
  get ducked() { return this.#dip > 0.5 }

  /** One frame. Eyes and guns are from the couch; `go` is one push forward. */
  step(s: number, now: { eyes: Vec3; look: Vec3; guns: readonly Aim[]; duck: boolean; go: boolean; still: boolean; rate: number; power: number }): { news: { what: RaidNews; at: Vec3 }[]; moved: boolean } {
    this.#clock += s; this.#hurt = Math.max(0, this.#hurt - s * 2); this.#sure = Math.max(0, this.#sure - s)
    this.#dip = now.still ? (now.duck ? 1 : 0) : toward(this.#dip, now.duck ? 1 : 0, s / 0.26)
    let moved = false
    if (now.go) {
      if (canMoveUp(this.raid)) { this.raid = moveUp(this.raid); moved = true }
      else this.raid = callOut(this.raid, this.inside(now.eyes), now.look)
    }
    this.place()
    const { raid, news } = raidStep(this.raid, { head: this.inside(now.eyes), guns: now.guns.map(g => ({ ...g, from: this.inside(g.from) })), rate: now.rate, power: now.power, seconds: s })
    this.raid = raid
    for (const it of news) if (it.what !== 'fired' && it.what !== 'squad' && it.what !== 'clear') this.puff(it.at, it.what === 'nap' ? 1.5 : it.what === 'hurt' ? 0.7 : it.what === 'thud' ? 0.35 : 0.6)
    if (news.some(it => it.what === 'hurt')) this.#hurt = 1
    this.draw(s, this.inside(now.eyes))
    return { news, moved }
  }
  private puff(at: Vec3, size: number) { const p = this.#puffs.reduce((a, b) => a.age > b.age ? a : b); p.age = 0; p.size = size; p.mesh.position.copyFromFloats(...at) }
  private draw(s: number, head: Vec3) {
    const { foes, mates, bolts, focus } = this.raid, t = this.#clock
    const pose = (mesh: Copy, at: Vec3, up: number, down: number, yaw: number, scale: number) => {
      const lie = smooth(0, 0.45, down)
      mesh.setEnabled(true); mesh.scaling.setAll(scale)
      mesh.position.set(at[0], (-(TALL - LOW) * (1 - up) * (1 - lie) + 0.16 * lie) * scale, at[2]); mesh.rotation.set(lie * Math.PI / 2, yaw, 0)
    }
    let small = 0, snore = 0, big = false
    for (const foe of foes) {
      const mesh = foe.boss ? this.#boss : this.#foes[small++]
      if (!mesh) continue
      if (foe.boss) big = true
      pose(mesh, foe.at, foe.up, foe.asleep, Math.atan2(foe.at[0] - head[0], foe.at[2] - head[2]), foe.boss ? 1.3 : 1)
      if (foe.hit) mesh.rotation.z = 0.12 * foe.hit * Math.sin(t * 55)
      if (foe.asleep > 0.4 && snore < this.#snores.length) { const z = this.#snores[snore++]!; z.setEnabled(true); z.position.set(foe.at[0] + 0.12 * Math.sin(t * 2), 1.05 + 0.32 * foe.asleep, foe.at[2]); z.scaling.setAll(foe.boss ? 1.6 : 1.05) }
    }
    for (let i = small; i < this.#foes.length; i++) this.#foes[i]!.setEnabled(false)
    for (let i = snore; i < this.#snores.length; i++) this.#snores[i]!.setEnabled(false)
    if (!big) this.#boss.setEnabled(false)
    const marked = foes.find(f => f.id === focus && !f.asleep)
    this.#mark.setEnabled(!!marked); if (marked) this.#mark.position.set(marked.at[0], crown(marked) + 0.3 + 0.04 * Math.sin(t * 6), marked.at[2])
    mates.forEach((mate, i) => { const f = foes.find(x => x.id === focus) ?? foes.find(x => !x.asleep), yaw = f ? Math.atan2(mate.at[0] - f.at[0], mate.at[2] - f.at[2]) : Math.PI; pose(this.#mates[i]!, mate.at, mate.up, mate.rest ? Math.min(1, (9 - mate.rest)) : 0, yaw, 1) })
    const show = (pool: readonly Copy[], mine: boolean) => { const list = bolts.filter(b => (b.whose !== 'them') === mine); pool.forEach((mesh, i) => { const b = list[i]; mesh.setEnabled(!!b); if (!b) return; mesh.position.copyFromFloats(...b.at); mesh.scaling.setAll(mine ? 0.34 : 0.32); mesh.rotation.set(-Math.asin(clamp(b.going[1] / (Math.hypot(...b.going) || 1), -1, 1)), Math.atan2(b.going[0], b.going[2]), 0) }) }
    show(this.#ours, true); show(this.#theirs, false)
    for (const p of this.#puffs) { p.age += s; const on = p.age < 0.45; p.mesh.setEnabled(on); if (on) { p.mesh.scaling.setAll(p.size * (0.4 + 1.4 * Math.sqrt(p.age / 0.45))); p.mesh.visibility = 1 - p.age / 0.45 } }
  }
  /** What the dial says. */
  picture(hands: boolean): RaidPicture {
    const r = this.raid, story = RAIDS[r.arena.id], boss = r.foes.find(f => f.boss && !f.asleep), up = canMoveUp(r), left = r.waiting + r.foes.filter(f => !f.asleep && !f.boss).length
    return {
      line: up ? (hands ? 'Clear. Stick forward to move up' : 'Clear. W to move up') : boss ? story.boss : r.bossDue && !left ? 'Something is getting up' : left === 1 ? 'One left' : left + ' ' + story.foes + ' left',
      hint: hands ? 'Duck, or stick back. Forward: squad, that one' : bindings.words('couch', 'Mouse or F fires. Hold S to duck. W: squad, that one'),
      health: r.health, most: r.most, stage: r.stage + 1, of: r.arena.stages.length, boss: boss ? boss.health / NAP.boss : null, hurt: this.#hurt > 0.1, go: up, sure: this.#sure > 0, leave: hands ? 'Leave' : 'Leave: X',
    }
  }
  /** The way out is asked for twice, because the trigger is busy. */
  leave(): boolean { if (this.#sure > 0) return true; this.#sure = 3; return false }
  dispose() { for (const p of [...this.#puffs.map(x => x.mesh), this.#mark]) p.material?.dispose(); this.root.dispose() }
}
/** Where the page holds its one blaster, from the eyes. */
export const FLAT_GUN: Vec3 = [0.3, -0.2, 0.5]
