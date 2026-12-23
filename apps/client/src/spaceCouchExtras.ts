// The four extras as they look (owner direction 2026-12-22): furniture that
// stands at home and flies beside the couch, what has come out from between the
// cushions, stray televisions and the planet they lead to, and the comet.
// packages/space-couch/extras.ts says where everything is and what it is for.
import { TransformNode } from '@babylonjs/core'
import type { Mesh } from '@babylonjs/core'
import { CRUMBS, FURNITURE, SIGNALS, ZERO, comet } from '../../../packages/space-couch/extras.ts'
import type { Crumb } from '../../../packages/space-couch/extras.ts'
import { tuned } from '../../../packages/space-couch/cosmos.ts'
import type { Cosmos } from '../../../packages/space-couch/cosmos.ts'
import { clamp, smooth } from '../../../packages/space-couch/sculpt.ts'
import type { Vec3 } from '../../../packages/space-couch/sculpt.ts'
import type { PackedMesh } from '../../../packages/space-couch/sky.ts'
import type { SkyMeshes } from './spaceCouchMeshes'

export type ExtraTools = {
  room: TransformNode; couch: TransformNode; solar: TransformNode
  mesh(name: string, data: PackedMesh, parent: TransformNode): Mesh
  glow(name: string, data: PackedMesh, parent: TransformNode): Mesh
  light(name: string, parent: TransformNode, tone: Vec3): Mesh
  /** Glides a mesh to a spot in the solar system. */
  ease(mesh: Mesh, to: Vec3, facing: number, time: number): void
}
/** Where a hand goes in, couch-local. */
export const GAP: Vec3 = [0.37, 0.5, 0.12]
/** Along the top of the couch's back. */
const shelf = (i: number): Vec3 => [-1.15 + i * 0.21, 1.045, -0.36]

export class CouchExtras {
  readonly #tools: ExtraTools
  readonly #house: { f: (typeof FURNITURE)[number]; mesh: Mesh; light: Mesh }[]
  readonly #crumbs: Map<string, Mesh>
  readonly #strays: { s: (typeof SIGNALS)[number]; mesh: Mesh; light: Mesh }[]
  readonly #zero: Mesh
  readonly #zeroLight: Mesh
  readonly #comet: TransformNode
  readonly #glint: Mesh
  #out: { crumb: Crumb; since: number } | null = null

  constructor(tools: ExtraTools, kit: SkyMeshes) {
    this.#tools = tools
    const { solar, couch } = tools, far = (mesh: Mesh) => { mesh.alwaysSelectAsActiveMesh = true; return mesh }
    this.#house = FURNITURE.map(f => { const mesh = tools.mesh('space-couch-house-' + f.id, kit.take('house-' + f.id), solar), light = tools.light('lost-' + f.id, solar, [1, 0.75, 0.42]); mesh.setEnabled(false); light.setEnabled(false); return { f, mesh, light } })
    this.#crumbs = new Map(CRUMBS.map((c, i) => { const mesh = tools.mesh('space-couch-crumb-' + c.id, kit.take('crumb-' + c.id), couch); mesh.position.copyFromFloats(...shelf(i)); mesh.setEnabled(false); return [c.id, mesh] }))
    this.#strays = SIGNALS.map((s, i) => { const mesh = i ? far(this.#strayFrom!.clone('space-couch-stray-' + s.id, solar)) : this.#strayFrom = far(tools.mesh('space-couch-stray-' + s.id, kit.take('stray'), solar)); mesh.position.copyFromFloats(...s.at); return { s, mesh, light: tools.light('stray-' + s.id, solar, [0.6, 0.85, 1]) } })
    this.#zero = far(tools.mesh('space-couch-zero', kit.take('zero'), solar)); this.#zero.position.copyFromFloats(...ZERO.at)
    this.#zeroLight = tools.light('light-zero', solar, [0.7, 0.95, 1]); this.#zeroLight.position.set(ZERO.at[0], ZERO.at[1] + 12, ZERO.at[2])
    this.#comet = new TransformNode('space-couch-comet', solar.getScene()); this.#comet.parent = solar
    far(tools.mesh('space-couch-comet-head', kit.take('comet'), this.#comet)); far(tools.glow('space-couch-comet-tail', kit.take('tail'), this.#comet))
    const halo = tools.light('comet-halo', this.#comet, [0.55, 0.85, 1]); halo.scaling.setAll(12)
    this.#glint = tools.light('gap', couch, [1, 0.85, 0.5]); this.#glint.position.set(GAP[0], GAP[1] + 0.05, GAP[2])
  }
  #strayFrom: Mesh | null = null

  #towed: Mesh | null = null
  /** Where whatever is on the beam is now, in the solar system. */
  towedAt(): Vec3 | null { const p = this.#towed?.position; return p ? [p.x, p.y + 0.6, p.z] : null }
  /** Out it comes. */
  show(crumb: Crumb, clock: number) { this.#out = { crumb, since: clock } }

  /** `flying` is out among the planets; otherwise the room is wherever it is. */
  update(c: Cosmos, now: { flying: boolean; atHome: boolean; at: Vec3; yaw: number; clock: number; still: boolean; near: (offset: Vec3) => Vec3; rushed: boolean }) {
    const { room, solar, ease } = this.#tools, { flying, at, clock: t } = now, move = now.still ? 0 : 1, away = (to: Vec3) => Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2])
    this.#towed = null
    this.#house.forEach(({ f, mesh, light }, i) => {
      const mine = c.ledger.house.includes(f.id), towed = c.towing === f.id
      light.setEnabled(false)
      if (mine && !flying) { mesh.parent = room; mesh.setEnabled(true); mesh.position.copyFromFloats(...f.home); mesh.rotation.set(0, f.yaw, 0); return }
      if (mesh.parent !== solar) { mesh.parent = solar; mesh.position.set(0, 0, 0) }
      if (!flying) { mesh.setEnabled(false); return }
      if (mine || towed) {
        if (towed) this.#towed = mesh
        // A fight, or a comet: everything keeps its head down behind you.
        const [x, y, z] = towed ? [3.9, 0.9, 7.5] : f.beside, spot = now.near([x, y + 0.16 * Math.sin(t * 0.8 + i * 1.7) * move, now.rushed ? -4 - Math.abs(x) : z])
        ease(mesh, spot, now.yaw + Math.PI - Math.sign(x) * 0.35 + 0.12 * Math.sin(t * 0.5 + i), towed ? 0.9 : 0.55)
        mesh.rotation.x = 0.05 * Math.sin(t * 0.7 + i * 2) * move; mesh.rotation.z = 0.06 * Math.sin(t * 0.6 + i) * move
        return
      }
      const far = away(f.at)
      mesh.setEnabled(far < 120)
      mesh.position.set(f.at[0], f.at[1] - 0.8 + 0.25 * Math.sin(t * 0.6 + i) * move, f.at[2]); mesh.rotation.set(0.25 * Math.sin(t * 0.21 + i) * move, t * 0.24 * move + i, 0.3 * Math.sin(t * 0.17 + i * 2) * move)
      light.setEnabled(far < 105 && far > 9); light.position.set(f.at[0], f.at[1] + 1.6, f.at[2]); light.scaling.setAll(clamp(far * 0.03, 0.8, 3) * (0.8 + 0.2 * Math.sin(t * 1.7 + i)))
    })
    // The shelf, and whatever is on its way there.
    if (this.#out && t - this.#out.since > 8) this.#out = null
    CRUMBS.forEach((item, i) => {
      const mesh = this.#crumbs.get(item.id)!, out = this.#out?.crumb.id === item.id ? t - this.#out.since : null, alive = item.alive && move ? 1 : 0
      mesh.setEnabled(out !== null || c.ledger.crumbs.includes(item.id))
      const home = shelf(i)
      if (out === null) { mesh.scaling.setAll(1.15); mesh.position.set(home[0], home[1] + alive * 0.012 * Math.abs(Math.sin(t * 2.3 + i)), home[2]); mesh.rotation.set(-0.25, 0.3 * alive * Math.sin(t * 0.9 + i), 0); return }
      const up = smooth(0, 1.1, out), back = smooth(6.6, 8, out), mid: Vec3 = [0.42, 1.02, 0.78], k = (a: number, b: number, w: number) => a + (b - a) * w
      mesh.position.set(k(k(GAP[0], mid[0], up), home[0], back), k(k(GAP[1], mid[1], up), home[1] + 0, back) + 0.25 * Math.sin(Math.PI * back), k(k(GAP[2], mid[2], up), home[2], back))
      mesh.scaling.setAll(k(k(0.5, 1.8, up), 1.15, back)); mesh.rotation.set(-0.3, (alive ? 0.5 * Math.sin(t * 2.2) : t * 1.1) * (1 - back), alive * 0.15 * Math.sin(t * 5) * (1 - back))
    })
    this.#glint.setEnabled(now.atHome && c.ledger.rummage); this.#glint.scaling.setAll(0.2 + 0.07 * Math.sin(t * 3.1))
    for (const { s, mesh, light } of this.#strays) { const far = away(s.at), on = flying && !c.ledger.flags.includes(s.id) && far < 95; mesh.setEnabled(on); light.setEnabled(on && far > 6); if (!on) continue; mesh.position.y = s.at[1] + 0.2 * Math.sin(t * 0.7) * move; mesh.rotation.y = Math.atan2(s.at[0] - at[0], s.at[2] - at[2]) + 0.3 * Math.sin(t * 0.4); light.position.copyFrom(mesh.position); light.scaling.setAll(clamp(far * 0.03, 1.4, 3) * (move ? 0.6 + 0.4 * Math.abs(Math.sin(t * 9) * Math.sin(t * 5.3)) : 0.8)) }
    const found = tuned(c.ledger), zero = away(ZERO.at)
    this.#zero.setEnabled(found && zero < 260); this.#zero.rotation.y = t * 0.03 * move
    this.#zeroLight.setEnabled(found && flying && zero > 45); this.#zeroLight.scaling.setAll(clamp(zero * 0.04, 2, 8) * (0.85 + 0.15 * Math.sin(t * 2)))
    const head = comet(t)
    this.#comet.position.copyFromFloats(...head.at); this.#comet.rotation.y = head.yaw
  }
}
