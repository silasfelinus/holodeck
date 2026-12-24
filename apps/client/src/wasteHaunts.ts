// Draws what haunts.ts decides: scarecrows that are never caught turning, somebody at
// the end of an alley, a head at a window, a shadow with nobody in front of it, and
// the grain where something goes through.
import { Mesh, MeshBuilder, Vector4, VertexData } from '@babylonjs/core'
import type { InstancedMesh, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import { castThing } from '../../../packages/wasteland/cast.ts'
import type { Cast, Lamp, Vec3 } from '../../../packages/wasteland/cast.ts'
import { grain, tall } from '../../../packages/wasteland/grain.ts'
import { DUMMIES, Haunts, scarecrow } from '../../../packages/wasteland/haunts.ts'
import type { Pane, Sight } from '../../../packages/wasteland/haunts.ts'
import { Shootout } from '../../../packages/wasteland/shootout.ts'
import { Gallery } from '../../../packages/wasteland/gallery.ts'
import { Solids } from '../../../packages/superfamous/solids.ts'
import type { Solid } from '../../../packages/superfamous/plan.ts'
import { wasteGrain, wasteShade } from './wasteMaterials'
import type { WasteSound } from './wasteSound'

/** How large the one that stands there is. */
const PARTED = new Vector4(), HIGH = 2.7, WIDE = 1.75
type Host = { scene: Scene; root: TransformNode; eyed: ShaderMaterial[]; sound: WasteSound; meshOf(cast: Cast, name: string): Mesh; still(mesh: Mesh): void; calm: boolean }

export class WasteHaunts {
  readonly rules: Haunts
  private readonly crows: (Mesh | InstancedMesh)[] = []
  private readonly shades: { mesh: Mesh; material: ShaderMaterial }[] = []
  private field!: ShaderMaterial
  private readonly host: Host
  private readonly panes: readonly Pane[]
  private seconds = 0
  constructor(host: Host, solids: readonly Solid[], panes: readonly Pane[]) {
    this.host = host; this.panes = panes
    // Only what is wide enough to hide behind hides anything.
    const all = new Solids(solids), walls = new Solids(solids.filter(({ min, max }) => max[1] - min[1] > 2.4 && Math.max(max[0] - min[0], max[2] - min[2]) > 2.2))
    this.rules = new Haunts({
      free: (x, z) => all.free([x, 1, z], 0.55), clear: (a, b) => !walls.trace(a, b), tall,
      // Nobody is haunted while they shoot, or indoors with Mags.
      quiet: (x, z) => Shootout.inside([x, 1, z]) || Gallery.inside([x, 1, z]) || (x > -18 && x < -8.6 && z > -14 && z < -3),
    }, panes)
  }
  *make(lamps: readonly Lamp[]): Generator<void> {
    const { scene, root, eyed } = this.host, field = this.field = wasteGrain(scene); eyed.push(field)
    for (const { positions, lights, sway, indices } of grain(lamps)) {
      const mesh = new Mesh('waste-grain', scene), data = new VertexData(); data.positions = positions; data.indices = indices; data.applyToMesh(mesh)
      mesh.setVerticesData('lights', lights, false, 4); mesh.setVerticesData('sway', sway, false, 2); mesh.parent = root; mesh.isPickable = false; mesh.material = field; mesh.metadata = { seenFrom: 95 }; this.host.still(mesh)
      yield
    }
    const first = new Map<string, Mesh>()
    for (const { kind } of this.rules.crows) {
      const model = first.get(kind)
      if (model) { const one = model.createInstance('waste-crow'); one.parent = root; one.isPickable = false; one.metadata = { seenFrom: 90 }; this.crows.push(one) }
      else { const mesh = this.host.meshOf(castThing('crow-' + DUMMIES.indexOf(kind), scarecrow(kind)), 'waste-crow'); mesh.metadata = { seenFrom: 90 }; first.set(kind, mesh); this.crows.push(mesh); yield }
    }
    const { shapes, watchers } = this.rules
    for (let i = 0; i < shapes.length + 1 + watchers.length; i++) {
      const material = wasteShade(scene, i < shapes.length ? 0 : i === shapes.length ? 1 : 2), mesh = MeshBuilder.CreatePlane('waste-shade', { size: 1 }, scene)
      mesh.parent = root; mesh.isPickable = false; mesh.material = material; mesh.metadata = { seenFrom: 70 }; mesh.setEnabled(false); eyed.push(material); this.shades.push({ mesh, material })
    }
    this.place()
  }
  update(dt: number, here: Vec3, gaze: Vec3, wide: number) {
    this.seconds += dt
    const sight: Sight = { eyes: here, gaze, wide }, { run } = this.rules
    for (const { kind, at } of this.rules.update(dt, sight)) this.host.sound.haunt(kind, at, here)
    this.field.setFloat('blow', this.host.calm ? this.seconds * 0.25 : this.seconds); this.field.setVector4('parted', PARTED.set(run.at[0], run.at[1], run.wide, 0))
    this.host.sound.grain(tall(here[0], here[2]) || [2, -2].some(k => tall(here[0] + k, here[2]) || tall(here[0], here[2] + k)) ? 1 : 0)
    this.place()
  }
  private place() {
    const { crows, shapes, shadow, watchers } = this.rules
    crows.forEach(({ at, yaw }, i) => { const mesh = this.crows[i]!; mesh.position.set(...at); mesh.rotation.y = yaw })
    const show = (i: number, here: number, put: (mesh: Mesh) => void) => { const { mesh, material } = this.shades[i]!; mesh.setEnabled(here > 0); if (here > 0) { material.setFloat('here', here); put(mesh) } }
    shapes.forEach((shape, i) => show(i, shape.here, mesh => { mesh.scaling.set(WIDE, HIGH, 1); mesh.position.set(shape.at[0], shape.at[1] + HIGH / 2, shape.at[2]); mesh.rotation.set(0, shape.yaw + Math.PI, 0) }))
    show(shapes.length, shadow.dark, mesh => { mesh.scaling.set(2.6, 6, 1); mesh.position.set(shadow.at[0], 0.03, shadow.at[2] - 1.5); mesh.rotation.set(Math.PI / 2, shadow.yaw, 0) })
    watchers.forEach((one, i) => show(shapes.length + 1 + i, one.on ? 1 : 0, mesh => { const { at, yaw, width, height } = this.panes[one.pane]!; mesh.scaling.set(width, height * 0.92, 1); mesh.position.set(at[0] + Math.sin(yaw) * 0.012, at[1] + height * 0.46, at[2] + Math.cos(yaw) * 0.012); mesh.rotation.set(0, yaw + Math.PI, 0); this.shades[shapes.length + 1 + i]!.material.setFloat('who', 2 + one.who) }))
  }
}
