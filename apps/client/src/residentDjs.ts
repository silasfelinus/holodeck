// The sisters at a booth in one of the music worlds (Conductor resonance-worlds
// t-014). Who does what is packages/choreography's residency; this puts them
// there, moves what they touch, and hears whoever points at one of them. A
// world brings the booth itself: where it stands, and how its desk is drawn.
import { Vector3, VertexBuffer } from '@babylonjs/core'
import type { Mesh, Ray } from '@babylonjs/core'
import { DESK, Residency, height, setControls } from '../../../packages/choreography/index.ts'
import type { ControlPart, Slug, Troupe, Visitor } from '../../../packages/choreography/index.ts'
import type { Costume } from '../../../packages/costumes/index.ts'
import { SILENCE, defineEffect, djsFor } from '../../../packages/resonance/index.ts'
import type { EffectRack, Resonance } from '../../../packages/resonance/index.ts'
import type { CompanionFigures } from './companionFigures'

/** How a world dresses the booth. Its still parts are the world's own business; these are what the hands move, as one mesh in booth space. */
export type BoothDesk = { mesh: Mesh; parts: readonly ControlPart[] }
export type Booth = {
  /** The middle of the stage on the ground, in world metres, and which way the desk looks. */
  at: Vector3; yaw: number
  /** Null until the world has been built. */
  desk(): BoothDesk | null
  /** What they wear here; without one they come as they are. */
  costume?: Costume
  /** How near somebody has to be before they come out, where that is not the usual. */
  comes?: number
}
/** How far off a press still finds one of them, and how far off they still move. */
const REACH = 12, AWAKE = 26
const BOTH = ['serendipity', 'sabrina'] as const
const RESIDENT_DJS = defineEffect({
  id: 'resident-djs', label: 'Serendipity and Sabrina play, and come down to dance',
  follows: 'The beat and the bar with their hands on the desk; a long rise winds them up, a new part of the song or a drop changes who is where.',
  // The light in their costumes: it rises with the beat and with a drop, and never goes out.
  channels: { glow: { mix: { beat: 0.55, low: 0.25, surge: 0.35 }, rest: 0.9, peak: 1.5, up: 70, down: 340 } },
  // Both sisters with their hair and a costume each, and the booth.
  cost: { draws: 28, triangles: 71000, particles: 0 },
})

export class ResidentDjs {
  readonly residency: Residency
  private readonly booth: Booth
  private readonly figures: CompanionFigures
  private readonly canvas: HTMLCanvasElement
  private rest: { positions: Float32Array; normals: Float32Array } | null = null
  private readonly out = { positions: new Float32Array(0), normals: new Float32Array(0) }
  private away: (() => void) | null = null
  private sound: Resonance = SILENCE
  private wants: Slug[] = []
  private said = ''
  private wears = ''
  constructor(booth: Booth, figures: CompanionFigures, troupe: Troupe, canvas: HTMLCanvasElement) {
    this.booth = booth; this.figures = figures; this.canvas = canvas; this.residency = new Residency(troupe); if (booth.comes) this.residency.comes = booth.comes
  }
  /** On the rack while somebody is in this world. Sabrina works only for an account that allows mature content. */
  listen(rack: EffectRack, on: boolean, mature: () => boolean) {
    if (on === !!this.away) return
    // Changed before anybody sees them, on the way in and on the way out.
    for (const slug of BOTH) this.figures.costume(slug, on ? this.booth.costume?.[slug] ?? null : null)
    if (on) { this.away = rack.mount(RESIDENT_DJS, ({ sound, profile, values }) => { this.sound = sound; this.wants = djsFor(profile.settings, mature()); for (const slug of BOTH) this.figures.glow(slug, values.glow) }); return }
    this.away!(); this.away = null
    this.residency.close(); this.show()
  }
  private local(p: Vector3): Visitor {
    const { at, yaw } = this.booth, x = p.x - at.x, z = p.z - at.z, s = Math.sin(yaw), c = Math.cos(yaw)
    return { x: x * c - z * s, z: x * s + z * c, y: p.y - at.y }
  }
  /** Once a frame while somebody is in this world, before the figures move. */
  update(eyes: Vector3 | undefined, deltaMs: number) {
    if (!this.away) return
    const { residency, booth } = this
    if (booth.desk()) residency.book(this.wants.filter(slug => this.figures.ready(slug) || residency.residents[slug].place !== 'away'))
    for (const slug of BOTH) { const { leg, size } = this.figures.build(slug), r = residency.residents[slug]; r.leg = leg; r.size = size }
    residency.update(this.sound, eyes ? this.local(eyes) : null, deltaMs / 1000)
    this.show(); this.work()
  }
  /** Where each of them is, for the figures and for anyone who asks. */
  private show() {
    const { at, yaw } = this.booth, sin = Math.sin(yaw), cos = Math.cos(yaw), words: string[] = [], worn: string[] = []
    // The near edge of the desk, for whatever hangs on whoever stands behind it.
    const near = DESK.near - 0.005, edge = { x: at.x + near * sin, z: at.z + near * cos, nx: -sin, nz: -cos }
    for (const r of Object.values(this.residency.residents)) {
      if (!this.away) { this.figures.station(r.slug, null); continue }
      const { x, z, yaw: turn } = r.walker
      this.figures.station(r.slug, r.place === 'away' ? 'away' : { x: at.x + x * cos + z * sin, y: at.y + height(x, z), z: at.z - x * sin + z * cos, yaw: yaw + turn, pose: r.pose, held: r.held, much: r.much, awake: Math.max(AWAKE, (this.booth.comes ?? 0) + 3), wall: z < near && Math.abs(x) < DESK.half + 0.2 ? edge : null })
      if (r.place !== 'away') worn.push(r.slug + ':' + this.figures.dressedAs(r.slug))
      words.push(r.slug + ':' + (r.place === 'desk' && !r.working ? 'walking' : r.place === 'floor' && !r.walker.arrived ? 'walking' : r.place))
    }
    const wears = worn.join(', '); if (this.away && wears !== this.wears) { this.wears = wears; this.canvas.dataset.djCostumes = wears }
    const said = words.join(' '); if (said !== this.said) { this.said = said; this.canvas.dataset.djs = said }
  }
  /** What is on the desk goes where their hands have put it. */
  private work() {
    const desk = this.booth.desk()
    if (!desk) return
    const { mesh, parts } = desk
    if (!this.rest) {
      this.rest = { positions: Float32Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!), normals: Float32Array.from(mesh.getVerticesData(VertexBuffer.NormalKind)!) }
      this.out.positions = this.rest.positions.slice(); this.out.normals = this.rest.normals.slice()
      mesh.setVerticesData(VertexBuffer.PositionKind, this.out.positions, true); mesh.setVerticesData(VertexBuffer.NormalKind, this.out.normals, true)
    }
    setControls(parts, this.residency.desk, this.rest, this.out)
    mesh.updateVerticesData(VertexBuffer.PositionKind, this.out.positions); mesh.updateVerticesData(VertexBuffer.NormalKind, this.out.normals)
  }
  /** Which of them a ray meets first, if any. */
  private find(ray: Ray): Slug | null {
    if (!this.away) return null
    let best: Slug | null = null, least = REACH
    for (const r of Object.values(this.residency.residents)) {
      if (r.place === 'away' || r.leaving) continue
      const at = this.figures.whereabouts(r.slug)
      for (const up of [1.55, 1.25, 0.9, 0.5]) {
        const to = new Vector3(at.x, at.y + up, at.z).subtractInPlace(ray.origin), along = Vector3.Dot(to, ray.direction)
        if (along > 0.2 && along < least && to.subtractInPlace(ray.direction.scale(along)).length() < 0.26) { least = along; best = r.slug }
      }
    }
    return best
  }
  /** Pointed at and pressed, she comes down to dance, or goes back to work. True when it was one of them. */
  press(ray: Ray): boolean {
    const slug = this.find(ray)
    if (!slug) return false
    this.residency.press(slug)
    this.canvas.dataset.djAsked = slug + ':' + (Number(this.canvas.dataset.djAsked?.split(':')[1] ?? 0) + 1)
    return true
  }
}
