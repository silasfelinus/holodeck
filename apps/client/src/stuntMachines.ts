// Simple original shapes for obstacle-machine pieces. Each piece is one merged,
// vertex-coloured mesh plus its moving parts, so a full run stays cheap in a headset.
import { Color3, Color4, FresnelParameters, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, VertexBuffer, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { BALL_RADIUS, BORE, machineOf, tubeLines } from '../../../packages/hidden-worlds/machine-piece.ts'
import type { Machine, MachineKind, PlacedMachine } from '../../../packages/hidden-worlds/machine-piece.ts'
import { liftFloor } from '../../../packages/hidden-worlds/machine-run.ts'
import type { Body, IdleBall, PieceState } from '../../../packages/hidden-worlds/machine-run.ts'

export type MachineLook = {
  /** The pickable body, named after the piece. */
  mesh: Mesh
  draw: (state: PieceState, seconds: number, reduced: boolean) => void
  /** A clear ball's own mesh, which the run moves about. */
  ball?: Mesh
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
/** Clear in the middle, bright at the edges, so whoever is inside stays readable. */
function glass(scene: Scene, name: string, tint: string, clear: number, edge: number): StandardMaterial {
  const known = scene.getMaterialByName(name) as StandardMaterial | null
  if (known) return known
  const mat = new StandardMaterial(name, scene)
  mat.diffuseColor = Color3.FromHexString(tint)
  mat.emissiveColor = Color3.FromHexString(tint).scale(.3)
  mat.specularColor = new Color3(.7, .7, .7); mat.specularPower = 90
  mat.alpha = clear
  const rim = mat.opacityFresnelParameters = new FresnelParameters()
  rim.leftColor = new Color3(edge, edge, edge); rim.rightColor = Color3.Black()
  rim.power = 2.2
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

/** A clear pipe along one or two centre lines, with painted hoops at the ends and along the way. */
function pipe(scene: Scene, { id, kind }: PlacedMachine, m: Machine): Mesh {
  const lines = tubeLines(kind, m).map(line => line.map(p => new Vector3(...p))), hoops: Mesh[] = []
  const shells = lines.map((path, branch) => {
    for (let i = 0; i < path.length; i++) {
      const end = i === 0 || i === path.length - 1, every = Math.max(2, Math.round(.3 / (Vector3.Distance(path[0]!, path[path.length - 1]!) / (path.length - 1))))
      if (!end && (i % every || i > path.length - 3 || (branch && i < path.length / 2))) continue
      const way = path[Math.min(path.length - 1, i + 1)]!.subtract(path[Math.max(0, i - 1)]!).normalize()
      const hoop = ring(scene, BORE * 2 - .012, end ? .026 : .011, { color: end ? GOLD : CREAM }, 26)
      hoop.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), way, new Quaternion())
      hoop.position.copyFrom(path[i]!)
      hoops.push(hoop)
    }
    return MeshBuilder.CreateTube('shell', { path, radius: BORE - .004, tessellation: 22 }, scene)
  })
  const mesh = weld(id, hoops, scene)
  const shell = Mesh.MergeMeshes(shells, true, true)!
  shell.name = id + ' glass'; shell.parent = mesh; shell.isPickable = false
  shell.material = glass(scene, 'tube glass', '#9fdcf0', .1, .42)
  return mesh
}
const plainPipe: Build = (scene, piece, m) => ({ mesh: pipe(scene, piece, m), draw() {} })

type Build = (scene: Scene, piece: PlacedMachine, m: Machine) => MachineLook
const BUILD: Record<MachineKind, Build> = {
  tube: plainPipe, slope: plainPipe, bend: plainPipe,
  fork(scene, piece, m) {
    const mesh = pipe(scene, piece, m), { size: [, h, d] } = m
    // The signpost leans the way the fork is set, so nobody has to guess.
    const post = new TransformNode(piece.id + ' pointer', scene)
    post.parent = mesh
    post.position.set(0, h + .03, -d * .5 + .05)
    const arrow = dab(MeshBuilder.CreateCylinder('tip', { height: .13, diameterTop: 0, diameterBottom: .13, tessellation: 3 }, scene), { at: [.16, .06, 0], turn: [0, 0, -Math.PI / 2], color: RED })
    weld(piece.id + ' arrow', [box(scene, .17, .05, .03, { at: [.03, .06, 0], color: RED }), arrow, ball(scene, .05, { color: GOLD }, 6)], scene, post)
    let shown = m.dir as number
    return { mesh, draw(state, _, reduced) {
      const want = state.side ?? 1
      shown = reduced ? want : shown + (want - shown) * .25
      post.scaling.x = Math.abs(shown) < .08 ? .08 : shown
    } }
  },
  ball(scene, { id }) {
    // Only its stand: the ball itself goes wherever the run says it is.
    const mesh = weld(id, [ring(scene, .3, .022, { at: [0, .01, 0], color: GOLD }), ring(scene, .2, .012, { at: [0, .008, 0], color: RED })], scene)
    const rest = ballMesh(scene, id + ' ball')
    rest.parent = mesh; rest.position.y = BALL_RADIUS
    return { mesh, draw() {}, ball: rest }
  },
  lift(scene, { id }, m) {
    const { size: [w, h, d] } = m, x = w / 2 - .025, z = d / 2 - .025
    const posts = [[-x, -z], [x, -z], [-x, z], [x, z]].flatMap(([px, pz]) => post(scene, px!, pz!, h, [TEAL, CREAM]))
    const mesh = weld(id, [
      ...posts,
      ...[-1, 1].flatMap(s => [box(scene, w, .04, .04, { at: [0, h, s * z], color: RED }), box(scene, .04, .04, d, { at: [s * x, h, 0], color: RED })]),
      box(scene, .03, .03, d, { at: [0, h + .03, 0], color: GOLD }),
    ], scene)
    const floor = weld(id + ' floor', [
      rod(scene, .03, w - .1, { at: [0, -.015, 0], color: RED }, 24), rod(scene, .034, w * .5, { at: [0, -.015, 0], color: CREAM }, 5),
    ], scene, mesh)
    const wheel = new TransformNode(id + ' wheel', scene)
    wheel.parent = mesh; wheel.position.set(0, h + .06, 0)
    weld(id + ' winch', [ring(scene, .2, .025, { turn: [0, 0, Math.PI / 2], color: GOLD }), box(scene, .02, .18, .03, { color: RED }), box(scene, .02, .03, .18, { color: RED })], scene, wheel)
    const rope = weld(id + ' rope', [-1, 1].map(s => rod(scene, 1, .012, { at: [s * (w / 2 - .07), .5, 0], color: CREAM }, 6)), scene, mesh)
    return { mesh, draw(state, seconds, reduced) {
      const y = liftFloor({ m, state }), jolt = !reduced && state.phase === 'windup' ? .006 * Math.sin(seconds * 60) : 0
      floor.position.y = y + jolt
      wheel.rotation.x = state.amount * 14
      rope.position.y = y; rope.scaling.y = Math.max(.01, h - y)
    } }
  },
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

/** The clear ball: a shell with stripes, so you can see it turn. */
function ballMesh(scene: Scene, name: string): Mesh {
  const mesh = weld(name, [
    ring(scene, BALL_RADIUS * 2 - .008, .012, { color: RED }, 40), ring(scene, BALL_RADIUS * 2 - .008, .012, { turn: [Math.PI / 2, 0, 0], color: GOLD }, 40),
    ...[-1, 1].map(s => rod(scene, .01, .1, { at: [s * (BALL_RADIUS - .006), 0, 0], turn: [0, 0, Math.PI / 2], color: TEAL }, 16)),
  ], scene)
  mesh.rotationQuaternion = Quaternion.Identity()
  mesh.isPickable = false
  const shell = MeshBuilder.CreateSphere(name + ' shell', { diameter: BALL_RADIUS * 2, segments: 18 }, scene)
  shell.material = glass(scene, 'ball glass', '#d5f4ff', .09, .5)
  shell.parent = mesh; shell.isPickable = false
  return mesh
}
const spinAxis = new Vector3(), spin = new Quaternion()
/** Put each clear ball where the run has it, and roll the one in play. */
export function drawBalls(looks: ReadonlyMap<string, MachineLook>, idle: readonly IdleBall[], body: Body | undefined, dt: number) {
  for (const [id, { ball, mesh }] of looks) {
    if (!ball) continue
    const mine = body?.ball === id ? body : undefined, parked = idle.find(b => b.id === id)
    ball.setEnabled(!!(mine || parked))
    const at = mine?.p ?? parked?.at
    if (!at) continue
    if (ball.parent) { ball.parent = null; mesh.onDisposeObservable.addOnce(() => ball.dispose()) }
    ball.position.set(...at)
    if (!mine) continue
    const [x, , z] = mine.v, pace = Math.hypot(x, z)
    if (pace < .01) continue
    spinAxis.set(z / pace, 0, -x / pace)
    Quaternion.RotationAxisToRef(spinAxis, Math.hypot(...mine.v) / mine.r * dt, spin)
    spin.multiplyToRef(ball.rotationQuaternion!, ball.rotationQuaternion!)
  }
}

/** Build, place and pose one piece at rest. */
export function machineLook(scene: Scene, piece: PlacedMachine): MachineLook {
  const m = machineOf(piece), look = BUILD[piece.kind](scene, piece, m)
  look.mesh.position.set(piece.x, piece.y, piece.z)
  look.mesh.rotation.set(-m.pitch * Math.PI / 180, piece.turn * Math.PI / 2, 0)
  look.draw(MACHINE_REST, 0, true)
  return look
}
