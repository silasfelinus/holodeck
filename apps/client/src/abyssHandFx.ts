import { Color3, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { InstancedMesh, Mesh, Scene, TransformNode } from '@babylonjs/core'
import type { HandMagicEvent, HandMagicKind } from '../../../packages/abyssal/handMagic.ts'

const LIMIT = 12, GENTLE_LIMIT = 6
const LIFE: Record<HandMagicKind, number> = { trail: 1.15, gather: 1.8, ring: 1.6, vortex: 2.3, fish: 1.6, still: 2.6 }
const TAU = 2 * Math.PI
type Mark = { event: HandMagicEvent; from: number; nodes: InstancedMesh[] }

/** Small, self-lit marks on a bounded pair of materials. No lights, particles or audio. */
export class AbyssHandFx {
  private readonly dot: Mesh
  private readonly hoop: Mesh
  private readonly materials: StandardMaterial[]
  private readonly spare: [InstancedMesh[], InstancedMesh[]] = [[], []]
  private readonly marks: Mark[] = []
  private used = 0
  private gentle = false
  private lastTrail = -Infinity

  private readonly root: TransformNode

  constructor(scene: Scene, root: TransformNode) {
    this.root = root
    this.dot = MeshBuilder.CreateSphere('abyss-motion-mote', { diameter: 1, segments: 4 }, scene)
    this.hoop = MeshBuilder.CreateTorus('abyss-motion-hoop', { diameter: 1, thickness: 0.035, tessellation: 24 }, scene)
    this.materials = [this.dot, this.hoop].map((mesh, i) => {
      const paint = new StandardMaterial(mesh.name + '-paint', scene)
      paint.disableLighting = true
      paint.emissiveColor = Color3.FromHexString(i ? '#70D6D0' : '#B7FFE4')
      paint.alpha = i ? 0.46 : 0.66
      mesh.material = paint
      mesh.isPickable = false
      mesh.parent = root
      mesh.isVisible = false
      return paint
    })
  }

  private take(shape: 0 | 1) {
    const node = this.spare[shape].pop() ?? (shape ? this.hoop : this.dot).createInstance('abyss-motion-mark')
    node.parent = this.root
    node.isPickable = false
    node.isVisible = true
    node.rotationQuaternion = null
    node.rotation.setAll(0)
    node.setEnabled(true)
    return node
  }

  add(event: HandMagicEvent, now: number) {
    if (event.kind === 'trail' && now - this.lastTrail < (this.gentle ? 0.22 : 0.045)) return
    const count = event.kind === 'gather' ? (this.gentle ? 2 : 3) : event.kind === 'vortex' ? (this.gentle ? 2 : 3) : event.kind === 'fish' || event.kind === 'still' ? (this.gentle ? 1 : 2) : 1
    const limit = this.gentle ? GENTLE_LIMIT : LIMIT
    if (this.used + count > limit) {
      if (event.kind === 'trail') return
      while (this.used + count > limit && this.marks.length) this.putBack(this.marks.shift()!)
    }
    if (event.kind === 'trail') this.lastTrail = now
    const shape = event.kind === 'ring' ? 1 : 0
    const nodes = Array.from({ length: count }, () => this.take(shape))
    if (shape) {
      const d = new Vector3(...(event.direction ?? [0, 0, 1]))
      if (d.lengthSquared() > 0.00001) {
        nodes[0]!.rotationQuaternion = Quaternion.Identity()
        Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, d.normalize(), nodes[0]!.rotationQuaternion)
      }
    }
    this.used += nodes.length
    this.marks.push({ event, from: now, nodes })
    this.step(now, this.gentle)
  }

  private putBack({ event, nodes }: Mark) {
    for (const node of nodes) {
      node.setEnabled(false)
      this.spare[event.kind === 'ring' ? 1 : 0].push(node)
    }
    this.used -= nodes.length
  }

  step(now: number, gentle: boolean) {
    this.gentle = gentle
    while (gentle && this.used > GENTLE_LIMIT && this.marks.length) this.putBack(this.marks.shift()!)
    for (let k = this.marks.length - 1; k >= 0; k--) {
      const mark = this.marks[k]!, { event: { kind, at, direction }, nodes } = mark
      const t = Math.max(0, (now - mark.from) / LIFE[kind])
      if (t >= 1) { this.putBack(mark); this.marks.splice(k, 1); continue }
      const glow = Math.min(1, t * 9 + 0.13) * (1 - t) ** 0.8
      nodes.forEach((mesh, i) => {
        const angle = (i / nodes.length + t * (gentle ? 0.12 : 0.7)) * TAU
        let x = 0, y = 0, z = 0, size = 0.075 * glow
        if (kind === 'trail') { y = t * 0.08; size *= 0.8 }
        else if (kind === 'gather') { const r = 0.32 * (1 - t); x = Math.cos(angle) * r; z = Math.sin(angle) * r; y = 0.08 * Math.sin(i * 2.3) }
        else if (kind === 'ring') {
          const advance = t * (gentle ? 0.45 : 1.5), d = direction ?? [0, 0, 1]
          mesh.position.set(at[0] + d[0] * advance, at[1] + d[1] * advance, at[2] + d[2] * advance)
          const radius = (0.26 + t * (gentle ? 0.52 : 1.32)) * Math.min(1, (1 - t) * 5)
          mesh.scaling.set(radius, Math.max(0.01, radius * glow), radius)
          return
        } else if (kind === 'vortex') { const r = 0.08 + (i / nodes.length) * (gentle ? 0.17 : 0.36); x = Math.cos(angle) * r; y = Math.sin(angle) * r; z = (i / nodes.length - 0.5) * 0.4 }
        else if (kind === 'fish') { const d = direction ?? [0, 0, 1], reach = (i + 1) * 0.23; x = d[0] * reach; y = d[1] * reach; z = d[2] * reach; size *= 1.25 - i * 0.18 }
        else { x = Math.cos(angle) * 0.15; z = Math.sin(angle) * 0.15; y = 0.07 * i + t * 0.18; size *= 1.25 }
        mesh.position.set(at[0] + x, at[1] + y, at[2] + z)
        mesh.scaling.setAll(Math.max(0.001, size))
      })
    }
  }

  reset() {
    for (const mark of this.marks) this.putBack(mark)
    this.marks.length = 0
    this.lastTrail = -Infinity
  }

  dispose() {
    this.reset()
    for (const pool of this.spare) { for (const node of pool) node.dispose(); pool.length = 0 }
    this.dot.dispose()
    this.hoop.dispose()
    for (const paint of this.materials) paint.dispose()
  }
}
