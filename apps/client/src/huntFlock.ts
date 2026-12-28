// Rubber ducks by the hundred and nothing else: the gallery's speed test stands a
// visitor in the middle of more and more of them, to learn how many a headset
// draws in time. They are What the Duck?!'s own, drawn the way it draws them, as near
// and as many-sided as the ones that lie on top there.
import { DynamicTexture, Matrix, Mesh, Quaternion, Texture, Vector3, VertexData } from '@babylonjs/core'
import type { Material, Scene, TransformNode } from '@babylonjs/core'
import type { Shape } from '../../../packages/finders-keepers/contract.ts'
import { DUCKS } from '../../../packages/finders-keepers/rooms/ducks.ts'
import { build } from '../../../packages/finders-keepers/shape.ts'
import type { Geometry } from '../../../packages/finders-keepers/shape.ts'
import { Batch } from './huntBatch'
import { HuntPaint } from './huntShaders'
import { SKINS, paintSkins } from './huntSkins'

/** A sheet of coats and faces, painted once: the ducks', or another kind's by its name. */
export function skinSheet(scene: Scene, which?: string): DynamicTexture {
  const sheet = new DynamicTexture('hunt-skins', { width: SKINS.size, height: SKINS.size }, scene, true, Texture.TRILINEAR_SAMPLINGMODE); sheet.hasAlpha = true; sheet.anisotropicFilteringLevel = 4
  paintSkins(sheet.getContext() as unknown as CanvasRenderingContext2D, which); sheet.update(true, true)
  return sheet
}
/** One mesh of the hunts' own kind: paint and light in the shader, nothing to pick. */
export function huntMesh(name: string, g: Geometry, material: Material, scene: Scene, parent: TransformNode): Mesh {
  const mesh = new Mesh('hunt-' + name, scene), data = new VertexData()
  data.positions = g.positions; data.normals = g.normals; data.colors = g.colors; data.indices = g.indices; data.applyToMesh(mesh)
  mesh.material = material; mesh.parent = parent; mesh.isPickable = false; mesh.hasVertexAlpha = false
  return mesh
}

/** Metres between two of them, and where the first ring stands. */
const APART = 0.12, NEAR = 1.05, LOW = 0.16, HIGH = 1.4
export class Flock {
  private readonly scene: Scene
  private readonly parent: TransformNode
  private paint: HuntPaint | null = null
  private sheet: DynamicTexture | null = null
  private batches: Batch[] = []
  constructor(scene: Scene, parent: TransformNode) { this.scene = scene; this.parent = parent }
  /** This many, all round whoever looks, each looking back. */
  show(count: number) {
    for (const batch of this.batches) batch.mesh.dispose(); this.batches = []
    if (!count) return
    const { scene, parent } = this, paint = this.paint ??= new HuntPaint(scene), sheet = this.sheet ??= skinSheet(scene), duck = DUCKS.items[0]!, [coats, faces, wears] = duck.traits!, eyes = scene.activeCamera?.globalPosition ?? parent.absolutePosition
    parent.computeWorldMatrix(true); const middle = Vector3.TransformCoordinates(eyes, parent.getWorldMatrix().clone().invert())
    const bodies = new Batch(huntMesh('flock', build(duck.model as Shape[]), paint.skinned(duck.id, duck, sheet), scene, parent), count, true), worn = wears!.options.map(option => option.model ? new Batch(huntMesh('flock-' + option.id, build(option.model), paint.things, scene, parent), count) : null)
    const tints = duck.tints!.map(({ color }) => [1, 3, 5].map(j => parseInt(color.slice(j, j + 2), 16) / 255) as [number, number, number]), at = new Matrix(), turn = new Quaternion(), one = Vector3.One()
    for (let i = 0, layer = 0, y = LOW, round = 0; i < count; i++) {
      const far = NEAR + layer * APART + y * 0.22, a = round / far + layer * 0.7 + y
      Quaternion.RotationYawPitchRollToRef(a + Math.PI + (i * 37 % 11 - 5) * 0.12, 0, 0, turn); Matrix.ComposeToRef(one, turn, new Vector3(middle.x + Math.sin(a) * far, y, middle.z + Math.cos(a) * far), at)
      const tint = tints[i * 5 % tints.length]!, wear = (i * 7 + layer) % worn.length
      bodies.put(i, at, tint, false, coats!.options[i * 3 % coats!.options.length]!.cell!, faces!.options[(i * 5 + 3) % faces!.options.length]!.cell!)
      if (i % 2) worn[wear]?.put(i, at, tint, false)
      round += APART; if (round > far * Math.PI * 2 - APART) { round = 0; y += APART * 0.95; if (y > HIGH) { y = LOW; layer++ } }
    }
    this.batches = [bodies, ...worn.filter(b => b !== null)]; for (const batch of this.batches) batch.flush()
  }
  dispose() { this.show(0); this.sheet?.dispose(); this.sheet = null; this.paint?.dispose(); this.paint = null }
}
