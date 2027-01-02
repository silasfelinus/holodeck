// Simple original shapes for obstacle-machine pieces. Each piece is one merged,
// vertex-coloured mesh plus its moving parts, so a full run stays cheap in a headset.
import { Color3, Color4, Mesh, MeshBuilder, StandardMaterial, TransformNode, VertexBuffer, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { machineOf } from '../../../packages/hidden-worlds/machine-piece.ts'
import type { Machine, MachineKind, PlacedMachine } from '../../../packages/hidden-worlds/machine-piece.ts'
import type { PieceState } from '../../../packages/hidden-worlds/machine-run.ts'

export type MachineLook = {
  /** The pickable body, named after the piece. */
  mesh: Mesh
  draw: (state: PieceState, seconds: number, reduced: boolean) => void
}
export const MACHINE_REST: PieceState = { phase: 'rest', time: 0, amount: 0 }
export const INK = '#2b2038', CREAM = '#fff2d8', RED = '#e8554f', GOLD = '#f2b53c', TEAL = '#3cb7a5'

type Spot = { at?: [number, number, number]; turn?: [number, number, number]; color: string }
/** One material for every painted part in the stage; colour lives in the vertices. */
export function paint(scene: Scene): StandardMaterial {
  const known = scene.getMaterialByName('machine paint') as StandardMaterial | null
  if (known) return known
  const mat = new StandardMaterial('machine paint', scene)
  mat.specularColor = new Color3(.12, .12, .12)
  mat.specularPower = 32
  return mat
}
export function dab(mesh: Mesh, { at, turn, color }: Spot): Mesh {
  if (turn) mesh.rotation.set(...turn)
  if (at) mesh.position.set(...at)
  const c = Color4.FromHexString(color + 'ff'), n = mesh.getTotalVertices(), colors = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b, 1], i * 4)
  mesh.setVerticesData(VertexBuffer.ColorKind, colors)
  return mesh
}
export function weld(name: string, parts: Mesh[], scene: Scene, parent?: TransformNode): Mesh {
  const mesh = Mesh.MergeMeshes(parts, true, true)!
  mesh.name = name
  mesh.material = paint(scene)
  if (parent) { mesh.parent = parent; mesh.isPickable = false }
  return mesh
}
const box = (scene: Scene, w: number, h: number, d: number, spot: Spot) => dab(MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene), spot)
const rod = (scene: Scene, height: number, diameter: number, spot: Spot, tessellation = 14) => dab(MeshBuilder.CreateCylinder('c', { height, diameter, tessellation }, scene), spot)
const ball = (scene: Scene, diameter: number, spot: Spot, segments = 8) => dab(MeshBuilder.CreateSphere('s', { diameter, segments }, scene), spot)
const ring = (scene: Scene, diameter: number, thickness: number, spot: Spot, tessellation = 20) => dab(MeshBuilder.CreateTorus('t', { diameter, thickness, tessellation }, scene), spot)
const coil = (scene: Scene, length: number, radius: number, turns: number, color: string) => dab(MeshBuilder.CreateTube('spring', {
  path: Array.from({ length: turns * 9 + 1 }, (_, i) => {
    const a = i / 9 * Math.PI * 2
    return new Vector3(Math.cos(a) * radius, Math.sin(a) * radius, i / (turns * 9) * length)
  }), radius: .011, tessellation: 6, cap: Mesh.CAP_ALL,
}, scene), { color })
/** A barber-striped post standing on y = 0. */
function post(scene: Scene, x: number, z: number, h: number, colors = [RED, CREAM]): Mesh[] {
  const bands = Math.max(3, Math.round(h / .09)), tall = h / bands
  return Array.from({ length: bands }, (_, i) => rod(scene, tall, .06, { at: [x, (i + .5) * tall, z], color: colors[i % colors.length]! }, 10))
}

type Build = (scene: Scene, piece: PlacedMachine, m: Machine) => MachineLook
const BUILD: Record<MachineKind, Build> = {
  launcher(scene, { id }, { size: [w, h, d], delay }) {
    const back = -d / 2
    const parts = [
      box(scene, w, .03, d, { at: [0, .015, 0], color: INK }),
      box(scene, w, h, .05, { at: [0, h / 2, back + .025], color: RED }),
      ring(scene, h * .8, .03, { at: [0, h * .5, back + .055], turn: [Math.PI / 2, 0, 0], color: GOLD }),
      ...[-1, 1].map(s => box(scene, .03, .07, d * .24, { at: [s * (w / 2 - .015), .06, d * .36], color: RED })),
      // Chevrons say which way it throws.
      ...[.02, .12].flatMap(z => [-1, 1].map(s => box(scene, .12, .008, .03, { at: [s * .042, .034, z], turn: [0, s * .7, 0], color: GOLD }))),
    ]
    const mesh = weld(id, parts, scene)
    const arm = new TransformNode(id + ' plunger', scene)
    arm.parent = mesh
    arm.position.set(0, h * .5, back + .05)
    const spring = weld(id + ' spring', [coil(scene, 1, .05, 6, '#cdd6e0')], scene, arm)
    const pad = weld(id + ' pad', [
      rod(scene, .05, h * .72, { turn: [Math.PI / 2, 0, 0], color: CREAM }, 22),
      rod(scene, .056, h * .4, { turn: [Math.PI / 2, 0, 0], color: RED }, 22),
    ], scene, arm)
    return { mesh, draw(state, seconds, reduced) {
      const wind = state.phase === 'windup' ? Math.min(1, state.time / Math.max(.1, delay)) : 0
      const shake = reduced ? 0 : wind * .006 * Math.sin(seconds * 70)
      const reach = .05 + state.amount * (d - .12) - wind * .03
      spring.scaling.z = Math.max(.01, reach)
      pad.position.set(shake, 0, reach + .02)
    } }
  },
  gate(scene, { id }, { size: [w, h, d] }) {
    const parts = [
      ...[-1, 1].flatMap(s => [...post(scene, s * (w / 2 - .03), 0, h - .06), ball(scene, .085, { at: [s * (w / 2 - .03), h - .04, 0], color: GOLD })]),
      box(scene, w - .06, .07, d * .6, { at: [0, h - .085, 0], color: TEAL }),
      ...[-2, -1, 0, 1, 2].map(i => ball(scene, .032, { at: [i * w * .15, h - .085, -d * .3], color: CREAM }, 6)),
    ]
    const mesh = weld(id, parts, scene)
    const leaf = w / 2 - .065, tall = h - .18
    const doors = [-1, 1].map(s => {
      const hinge = new TransformNode(id + ' hinge', scene)
      hinge.parent = mesh
      hinge.position.set(s * (w / 2 - .06), 0, 0)
      weld(id + ' door', [
        box(scene, leaf, tall, .035, { at: [-s * leaf / 2, tall / 2 + .03, 0], color: RED }),
        ...[.3, .72].map(y => box(scene, leaf, .05, .04, { at: [-s * leaf / 2, tall * y + .03, 0], color: GOLD })),
        ...[-1, 1].map(face => ball(scene, .05, { at: [-s * (leaf - .035), tall * .52, face * .022], color: CREAM }, 6)),
      ], scene, hinge)
      return { hinge, s }
    })
    return { mesh, draw(state) {
      const t = state.amount, swing = t * t * (3 - 2 * t) * 1.72
      for (const { hinge, s } of doors) hinge.rotation.y = s * swing
    } }
  },
}

/** Build, place and pose one piece at rest. */
export function machineLook(scene: Scene, piece: PlacedMachine): MachineLook {
  const m = machineOf(piece), look = BUILD[piece.kind](scene, piece, m)
  look.mesh.position.set(piece.x, piece.y, piece.z)
  look.mesh.rotation.set(-m.pitch * Math.PI / 180, piece.turn * Math.PI / 2, 0)
  look.draw(MACHINE_REST, 0, true)
  return look
}
