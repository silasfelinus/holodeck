// Simple original shapes for obstacle-machine pieces. Each piece is one merged,
// vertex-coloured mesh plus its moving parts, so a full run stays cheap in a headset.
import { Color3, Color4, FresnelParameters, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, VertexBuffer, Vector3 } from '@babylonjs/core'
import type { InstancedMesh, Scene } from '@babylonjs/core'
import { BALL_RADIUS, BORE, DECK_MOUTH, DECK_TOP, machineOf, tubeLines } from '../../../packages/hidden-worlds/machine-piece.ts'
import type { Coat, Machine, MachineKind, PlacedMachine } from '../../../packages/hidden-worlds/machine-piece.ts'
import { beltWay, deckFunnel, flipperArm, liftFloor } from '../../../packages/hidden-worlds/machine-run.ts'
import type { Body, IdleBall, PieceState } from '../../../packages/hidden-worlds/machine-run.ts'

export type MachineLook = {
  /** The pickable body, named after the piece. */
  mesh: Mesh
  draw: (state: PieceState, seconds: number, reduced: boolean) => void
  /** A clear ball's own mesh, which the run moves about. */
  ball?: Mesh
}
export const MACHINE_REST: PieceState = { phase: 'rest', time: 0, amount: 0 }
export const INK = '#2b2038', CREAM = '#fff2d8', RED = '#e8554f', GOLD = '#f2b53c', TEAL = '#3cb7a5', PLUM = '#3a2f7d'
const GOO: Record<Coat, string> = { mud: '#6b4527', slime: '#7fd13b', soap: '#eef9ff', water: '#7fd0f2' }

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
/** A painted part that can light up. Each one has its own material, so it glows alone. */
function lamp(scene: Scene, name: string, color: string, parts: Mesh[], parent: TransformNode) {
  const mesh = weld(name, parts, scene, parent), mat = new StandardMaterial(name, scene), glow = Color3.FromHexString(color)
  mat.specularColor = new Color3(.1, .1, .1)
  mesh.material = mat
  mesh.onDisposeObservable.addOnce(() => mat.dispose())
  return { mesh, light(level: number) { glow.scaleToRef(level, mat.emissiveColor) } }
}

const SKY = '#58b7e8', PINK = '#f4b6d2'
/** The arch every wash stage hangs its works from. */
function arch(scene: Scene, { id }: PlacedMachine, { size: [w, h, d] }: Machine, color: string, extra: Mesh[] = []): Mesh {
  const x = w / 2 - .012
  return weld(id, [
    box(scene, w - .05, .014, d, { at: [0, .007, 0], color: INK }),
    ...[-1, 1].flatMap(s => [box(scene, .024, h, .05, { at: [s * x, h / 2, d / 2 - .03], color }), box(scene, .024, h, .05, { at: [s * x, h / 2, -d / 2 + .03], color })]),
    box(scene, w, .05, d, { at: [0, h - .02, 0], color }),
    ...[-1, 0, 1].map(i => ball(scene, .04, { at: [i * w * .3, h - .02, -d / 2 - .012], color: CREAM }, 6)),
    // A big-top awning: scallops down both sides, and a cream stripe over the roof.
    box(scene, w + .004, .012, d / 3, { at: [0, h + .006, 0], color: CREAM }),
    ...[-1, 1].flatMap(s => [0, 1, 2].map(i => rod(scene, .012, d / 3, { at: [s * (w / 2 + .004), h + .004 - d / 6, (i - 1) * d / 3], turn: [0, 0, Math.PI / 2], color: i === 1 ? CREAM : color }, 14))),
    ...extra,
  ], scene)
}
/** Loose drops or bubbles for one stage: one shared mesh, drawn many times. */
function shower(scene: Scene, id: string, color: string, alpha: number, count: number, parent: Mesh) {
  const source = MeshBuilder.CreateIcoSphere(id + ' drop', { radius: .5, subdivisions: 2, flat: false }, scene), mat = new StandardMaterial(id + ' drop', scene)
  mat.diffuseColor = Color3.FromHexString(color); mat.emissiveColor = mat.diffuseColor.scale(.35); mat.alpha = alpha
  source.material = mat; source.parent = parent; source.isPickable = false; source.setEnabled(false)
  source.onDisposeObservable.addOnce(() => mat.dispose())
  const drops = Array.from({ length: count }, (_, i) => { const drop = source.createInstance(id + ' drop ' + i); drop.parent = parent; drop.isPickable = false; return drop })
  return { show(level: number, place: (i: number) => [x: number, y: number, z: number, size: number]) {
    const shown = Math.round(level * count)
    for (const [i, drop] of drops.entries()) {
      drop.setEnabled(i < shown)
      if (i >= shown) continue
      const [x, y, z, size] = place(i)
      drop.position.set(x, y, z); drop.scaling.setAll(size)
    }
  } }
}
const scatter = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s) }

const BUILD: Record<MachineKind, Build> = {
  brush(scene, piece, m) {
    const { size: [w, h, d] } = m, mesh = arch(scene, piece, m, RED), colors = [GOLD, SKY, CREAM]
    const roller = (long: number, wide: number) => [
      rod(scene, long, .03, { color: INK }, 8),
      ...Array.from({ length: Math.round(long / .036) }, (_, i) => dab(MeshBuilder.CreateCylinder('bristles', { height: .03, diameterTop: wide, diameterBottom: wide * .8, tessellation: 7 }, scene), { at: [0, (i + .5) * .036 - long / 2, 0], turn: [0, i * .45, 0], color: colors[i % 3]! })),
    ]
    const spins = [-1, 1].map(s => {
      const node = new TransformNode(piece.id + ' roller', scene)
      node.parent = mesh; node.position.set(s * (w / 2 - .05), h * .45, 0)
      weld(piece.id + ' upright', roller(h * .78, Math.min(.16, d * .5)), scene, node)
      return { node, s }
    })
    const top = new TransformNode(piece.id + ' top', scene), lie = new TransformNode(piece.id + ' lie', scene)
    top.parent = mesh; top.position.set(0, h - .1, 0); top.rotation.z = Math.PI / 2
    lie.parent = top
    weld(piece.id + ' crown', roller(w * .66, Math.min(.15, d * .45)), scene, lie)
    let turn = 0, last = 0
    return { mesh, draw(state, seconds, reduced) {
      const dt = Math.min(.1, Math.max(0, seconds - last)); last = seconds
      turn += dt * state.amount * (reduced ? 3 : 13) * ((state.again ?? 0) > 0 ? -1 : 1)
      for (const { node, s } of spins) node.rotation.y = s * turn
      lie.rotation.y = turn
      top.position.y = h - .1 - state.amount * .03
    } }
  },
  soaper(scene, piece, m) {
    const { size: [w, h, d] } = m
    const mesh = arch(scene, piece, m, PINK, [
      rod(scene, w * .8, .13, { at: [0, h + .05, 0], turn: [0, 0, Math.PI / 2], color: CREAM }, 18), ...[-1, 1].map(s => rod(scene, .03, .15, { at: [s * w * .3, h + .05, 0], turn: [0, 0, Math.PI / 2], color: PINK }, 18)),
      // Foam already hangs from the spout, so it says soap before it starts.
      ...Array.from({ length: 13 }, (_, i) => ball(scene, .05 + .035 * scatter(i), { at: [(i / 12 - .5) * w * .8, h - .07 - .03 * scatter(i + 5), (scatter(i + 9) - .5) * d * .6], color: '#ffffff' }, 6)),
    ])
    const foam = shower(scene, piece.id, '#f2fbff', .8, 18, mesh)
    return { mesh, draw(state, seconds, reduced) {
      foam.show(state.amount, i => {
        const t = reduced ? scatter(i) : (seconds * (.7 + .5 * scatter(i)) + scatter(i + 3)) % 1
        return [(scatter(i + 11) - .5) * w * .76 + (reduced ? 0 : .02 * Math.sin(seconds * 3 + i)), (h - .1) * (1 - t * t) + .03, (scatter(i + 21) - .5) * d * .9, .03 + .05 * scatter(i + 31)]
      })
    } }
  },
  rinse(scene, piece, m) {
    const { size: [w, h, d] } = m
    const nozzles = [-1, 1].flatMap(s => [.25, .5, .75].map(t => [s * (w / 2 - .03), h * t, 0, s] as const))
    const mesh = arch(scene, piece, m, SKY, [
      ...[-1, 1].map(s => rod(scene, h * .8, .03, { at: [s * (w / 2 - .035), h * .45, 0], color: GOLD }, 10)),
      ...nozzles.map(([x, y, z, s]) => dab(MeshBuilder.CreateCylinder('nozzle', { height: .04, diameterTop: .045, diameterBottom: .02, tessellation: 10 }, scene), { at: [x - s * .03, y, z], turn: [0, 0, s * Math.PI / 2], color: GOLD })),
      rod(scene, w * .7, .035, { at: [0, h - .07, 0], turn: [0, 0, Math.PI / 2], color: GOLD }, 10),
    ])
    const water = shower(scene, piece.id, '#9fe0fb', .7, 26, mesh)
    return { mesh, draw(state, seconds, reduced) {
      water.show(state.amount, i => {
        const t = reduced ? scatter(i) : (seconds * 2.1 + scatter(i)) % 1
        if (i % 3 === 0) return [(scatter(i + 7) - .5) * w * .66, (h - .09) * (1 - t) + .02, (scatter(i + 17) - .5) * d * .5, .022]
        const [x, y, , s] = nozzles[i % nozzles.length]!
        return [x - s * (.05 + t * w * .55), y - t * t * .16, (scatter(i + 27) - .5) * d * .55 * t, .02 + .012 * (1 - t)]
      })
    } }
  },
  dryer(scene, piece, m) {
    const { size: [w, h, d] } = m
    const mesh = arch(scene, piece, m, GOLD)
    const horns = [-1, 1].map(s => {
      const horn = new TransformNode(piece.id + ' horn', scene)
      horn.parent = mesh; horn.position.set(s * (w / 2 - .01), h * .8, 0); horn.rotation.z = s * (Math.PI / 2 + .75); horn.scaling.setAll(.8)
      weld(piece.id + ' blower', [
        dab(MeshBuilder.CreateCylinder('horn', { height: .17, diameterTop: .2, diameterBottom: .09, tessellation: 18 }, scene), { at: [0, 0, 0], color: RED }),
        ring(scene, .2, .022, { at: [0, .085, 0], color: CREAM }), ball(scene, .13, { at: [0, -.1, 0], color: RED }, 8), rod(scene, .012, .17, { at: [0, .07, 0], color: INK }, 6),
      ], scene, horn)
      return horn
    })
    // Rings of air: shape shows the wind, not just color.
    const air = MeshBuilder.CreateTorus(piece.id + ' air', { diameter: 1, thickness: .07, tessellation: 18 }, scene), mat = new StandardMaterial(piece.id + ' air', scene)
    mat.diffuseColor = Color3.White(); mat.emissiveColor = new Color3(.6, .6, .55); mat.alpha = .34
    air.material = mat; air.parent = mesh; air.isPickable = false; air.setEnabled(false); air.onDisposeObservable.addOnce(() => mat.dispose())
    const puffs = Array.from({ length: 6 }, (_, i) => { const puff = air.createInstance(piece.id + ' puff ' + i); puff.parent = horns[i % 2]!; puff.isPickable = false; return puff })
    return { mesh, draw(state, seconds, reduced) {
      for (const [i, puff] of puffs.entries()) {
        const t = reduced ? (i >> 1) / 3 : (seconds * 1.9 + (i >> 1) / 3) % 1
        puff.setEnabled(state.amount > .2)
        puff.position.y = .1 + t * w * .42
        puff.scaling.setAll((.08 + t * .13) * state.amount)
      }
      const shake = reduced ? 0 : state.amount * .03 * Math.sin(seconds * 47)
      horns[0]!.rotation.x = shake; horns[1]!.rotation.x = -shake
    } }
  },
  deck(scene, { id }, m) {
    const { size: [w, rail, d] } = m, lip = -d / 2 + DECK_MOUTH.hole, half = Math.min(DECK_MOUTH.half, w / 2), side = w / 2 - half
    const diamonds: Mesh[] = []
    for (let row = 0; row < 5; row++) for (const s of [-1, 0, 1]) {
      const u = s * w * .28 + (row % 2 ? w * .14 : 0), v = lip + .16 + row * (d / 2 - lip - .2) / 5
      if (Math.abs(u) < w / 2 - .12) diamonds.push(box(scene, .1, .003, .1, { at: [u, DECK_TOP + .001, v], turn: [0, Math.PI / 4, 0], color: row % 2 ? '#7565d0' : '#4d3fa3' }))
    }
    const parts = [
      box(scene, w, DECK_TOP, d / 2 - lip, { at: [0, DECK_TOP / 2, (d / 2 + lip) / 2], color: PLUM }), ...diamonds,
      ...side > .02 ? [-1, 1].map(s => box(scene, side, DECK_TOP, DECK_MOUTH.hole, { at: [s * (half + side / 2), DECK_TOP / 2, -d / 2 + DECK_MOUTH.hole / 2], color: PLUM })) : [],
      ...[-1, 1].map(s => box(scene, .04, rail, d + .08, { at: [s * (w / 2 + .02), rail / 2, 0], color: RED })),
      box(scene, w, rail, .04, { at: [0, rail / 2, d / 2 + .02], color: RED }),
      // The front board stands low and padded: it is what every lost ball meets.
      box(scene, w, rail * .72, .05, { at: [0, rail * .36, -d / 2 - .02], color: GOLD }),
      ...[-2, -1, 0, 1, 2].map(i => ball(scene, .05, { at: [i * w * .2, rail * .36, -d / 2 - .045], color: CREAM }, 6)),
      ...deckFunnel({ m }).map(([a, b]) => {
        const dx = b[0] - a[0], dz = b[2] - a[2]
        return box(scene, .04, rail * .7, Math.hypot(dx, dz), { at: [(a[0] + b[0]) / 2, DECK_TOP + rail * .35, (a[2] + b[2]) / 2], turn: [0, Math.atan2(dx, dz), 0], color: GOLD })
      }),
    ]
    return { mesh: weld(id, parts, scene), draw() {} }
  },
  bumper(scene, { id }, { size: [w, h], coat }) {
    const goo = coat ? GOO[coat] : RED
    const mesh = weld(id, [rod(scene, h * .8, w * .62, { at: [0, h * .4, 0], color: CREAM }, 18), rod(scene, .02, w * 1.06, { at: [0, .012, 0], color: INK }, 20)], scene)
    const cap = new TransformNode(id + ' cap', scene)
    cap.parent = mesh; cap.position.y = h * .82
    const lit = lamp(scene, id + ' hat', goo, [
      dab(MeshBuilder.CreateSphere('dome', { diameter: w * 1.25, segments: 12, slice: .5 }, scene), { color: goo }),
      ring(scene, w * 1.15, w * .16, { at: [0, .005, 0], color: coat ? goo : GOLD }),
      // Something is dripping, so you know what you are in for.
      ...coat ? [0, 1, 2, 3, 4].map(i => dab(MeshBuilder.CreateSphere('drip', { diameter: w * .2, segments: 6 }, scene), { at: [Math.cos(i * 1.257) * w * .58, -.025 - (i % 3) * .018, Math.sin(i * 1.257) * w * .58], color: goo })) : [],
    ], cap)
    return { mesh, draw(state, _, reduced) {
      const t = state.amount
      lit.light(.12 + t * .7)
      const fat = reduced ? 1 : 1 + t * .32
      cap.scaling.set(fat, reduced ? 1 : 1 - t * .35, fat)
    } }
  },
  flipper(scene, { id }, m) {
    const { size: [w, h, thick] } = m, { pivot } = flipperArm({ m, state: MACHINE_REST }), long = w - .06
    const mesh = weld(id, [rod(scene, h * .7, thick * 1.9, { at: [pivot[0], h * .35, 0], color: INK }, 18), rod(scene, .02, thick * 1.3, { at: [pivot[0], h * .72, 0], color: GOLD }, 18)], scene)
    const arm = new TransformNode(id + ' arm', scene)
    arm.parent = mesh; arm.position.set(pivot[0], h * .36, 0)
    weld(id + ' paddle', [
      box(scene, long, h * .5, thick, { at: [m.dir * long / 2, 0, 0], color: RED }), box(scene, long * .8, h * .52, thick * .4, { at: [m.dir * long * .48, 0, 0], color: CREAM }),
      rod(scene, h * .5, thick, { at: [m.dir * long, 0, 0], color: RED }, 14),
    ], scene, arm)
    return { mesh, draw(state) { arm.rotation.y = -m.dir * flipperArm({ m, state }).lean } }
  },
  target(scene, { id }, { size: [w, h, d] }) {
    const mesh = weld(id, [-1, 1].map(s => rod(scene, h * .5, .02, { at: [s * w * .3, h * .25, d * .3], color: INK }, 8)), scene)
    const face = { turn: [Math.PI / 2, 0, 0] as [number, number, number] }, up = h * .56
    const lit = lamp(scene, id + ' face', GOLD, [
      ...[[1, RED], [.72, CREAM], [.42, RED]].map(([s, color], i) => rod(scene, d * (.5 + i * .12), Math.min(w, h) * 1.12 * (s as number), { ...face, at: [0, up, -d * .08 * i], color: color as string }, 28)),
    ], mesh)
    const star = new TransformNode(id + ' star', scene)
    star.parent = mesh; star.position.set(0, up, -d * .5)
    const won = weld(id + ' lit', [0, 1, 2].map(i => box(scene, w * .46, w * .1, .012, { turn: [0, 0, i * Math.PI / 3], color: GOLD })), scene, star)
    return { mesh, draw(state, seconds, reduced) {
      const t = state.amount, on = state.phase === 'active'
      lit.light(on ? reduced ? .5 : .42 + .16 * Math.sin(seconds * 7) : .05)
      // Shape as well as light: a star pops out of a target that has been hit.
      won.setEnabled(t > .05)
      star.scaling.setAll(.4 + t * .8)
      if (!reduced) star.rotation.z = seconds * 1.4
    } }
  },
  lane(scene, { id }, m) {
    const { size: [w, h, d], speed } = m
    const mesh = weld(id, [
      box(scene, w - .06, .016, d, { at: [0, .008, 0], color: INK }),
      ...[-1, 1].flatMap(s => [box(scene, .03, h * .6, d, { at: [s * (w / 2 - .015), h * .3, 0], color: PLUM }), dab(MeshBuilder.CreateCylinder('pad', { height: d, diameter: .05, tessellation: 12 }, scene), { at: [s * (w / 2 - .015), h * .66, 0], turn: [Math.PI / 2, 0, 0], color: '#b79cf0' })]),
    ], scene)
    // Chevrons slide along and turn round with the belt.
    const count = Math.max(2, Math.round(d / .22)), gap = d / count
    const marks = Array.from({ length: count }, (_, i) => {
      const node = new TransformNode(id + ' chevron', scene)
      node.parent = mesh
      weld(id + ' mark', [-1, 1].map(s => box(scene, .15, .006, .035, { at: [s * .05, .02, 0], turn: [0, s * .7, 0], color: GOLD })), scene, node)
      return { node, at: i * gap }
    })
    let slide = 0, last = 0
    return { mesh, draw(state, seconds, reduced) {
      const way = beltWay({ state }), dt = Math.min(.1, Math.max(0, seconds - last))
      last = seconds
      if (!reduced) slide = (slide + way * speed * dt + d) % d
      for (const { node, at } of marks) {
        node.position.z = (at + slide) % d - d / 2
        node.scaling.z = way
        node.setEnabled(Math.abs(node.position.z) < d / 2 - .05)
      }
    } }
  },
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
const BITS = 36
/** One shared handful of paper for the good moments: a lit target, and the ball popping open. */
export class Confetti {
  private readonly source: Mesh
  private readonly bits: InstancedMesh[]
  private time = 9
  private from: readonly [number, number, number] = [0, 0, 0]
  constructor(scene: Scene) {
    const mat = new StandardMaterial('confetti', scene)
    mat.emissiveColor = new Color3(.25, .25, .25); mat.specularColor = Color3.Black()
    this.source = MeshBuilder.CreateBox('confetti', { width: .03, height: .004, depth: .018 }, scene)
    this.source.material = mat; this.source.isPickable = false; this.source.setEnabled(false)
    this.source.registerInstancedBuffer('color', 4)
    const colors = [RED, GOLD, CREAM, SKY, PINK].map(c => Color4.FromHexString(c + 'ff'))
    this.source.instancedBuffers.color = colors[0]
    this.bits = Array.from({ length: BITS }, (_, i) => {
      const bit = this.source.createInstance('confetti ' + i)
      bit.instancedBuffers.color = colors[i % colors.length]; bit.isPickable = false; bit.setEnabled(false)
      return bit
    })
  }
  throw(from: readonly [number, number, number]) { this.from = [from[0], from[1], from[2]]; this.time = 0 }
  draw(dt: number, reduced: boolean) {
    if (this.time > 1.8) return
    this.time += dt
    const t = this.time, [x, y, z] = this.from, shown = !reduced && t < 1.8
    for (const [i, bit] of this.bits.entries()) {
      bit.setEnabled(shown)
      if (!shown) continue
      const a = i * 2.4, out = .25 + (i % 7) * .09, up = 1.1 + (i % 5) * .22, drag = (1 - Math.exp(-2.2 * t)) / 2.2
      bit.position.set(x + Math.cos(a) * out * drag * 2, Math.max(.01, y + up * drag * 1.6 - .42 * t * t), z + Math.sin(a) * out * drag * 2)
      bit.rotation.set(t * (5 + i % 4), a, t * (3 + i % 3))
      bit.scaling.setAll(Math.min(1, (1.8 - t) * 3))
    }
  }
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
