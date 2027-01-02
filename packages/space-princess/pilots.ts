// The crew in the round: how a pilot's file is read, and how each of them stands at her own
// console, works it, talks to the captain and takes a win. The models were made with Meshy from
// front views in the look of this game, rigged there, and fitted by tools/space-princess-set.
// The bones are moved by packages/choreography, so a hand on a console stays on it. No renderer.
import { B, LEFT, RIGHT, arm, atEase, blend, body, foot } from '../choreography/pose.ts'
import type { Pose, Side } from '../choreography/pose.ts'
import { DANCE_BONES, DanceRig } from '../choreography/rig.ts'
import type { Held, RestBone } from '../choreography/rig.ts'
import { times, turned } from '../choreography/quat.ts'
import type { Quat, Vec } from '../choreography/quat.ts'
import { opened, readPiece } from './pieces.ts'
import type { Piece } from './pieces.ts'
import { CREW, DECK, EYE } from './plan.ts'

export type PilotId = typeof CREW[number]['id']
/** A model in the axes of this place, facing ahead, with up to four bones to a corner, each a place in DANCE_BONES. */
export type Pilot = Piece & { joints: Float32Array; weights: Float32Array; rest: RestBone[] }
export const pilotFile = (id: PilotId) => `pilot-${id}.glb`

export function readPilot(data: ArrayBuffer): Pilot | null {
  const piece = readPiece(data); if (!piece) return null
  try {
    const { book, has, read } = opened(data), n = piece.positions.length / 3, joints = read(has.JOINTS_0!, 'VEC4', 4, true), weights = read(has.WEIGHTS_0!, 'VEC4', 4), places = (book.extras as { bones: number[][] }).bones
    if (joints.length !== n * 4 || weights.length !== n * 4 || joints.some(j => j >= DANCE_BONES.length) || places.length !== DANCE_BONES.length || !places.flat().every(Number.isFinite)) return null
    // Each bone stands square in the file, so that all there is to say of it is where it is.
    const parent: Record<string, string> = { Spine02: 'Hips', Spine01: 'Spine02', Spine: 'Spine01', neck: 'Spine', Head: 'neck' }
    for (const side of ['Left', 'Right']) Object.assign(parent, { [side + 'Shoulder']: 'Spine', [side + 'Arm']: side + 'Shoulder', [side + 'ForeArm']: side + 'Arm', [side + 'Hand']: side + 'ForeArm', [side + 'UpLeg']: 'Hips', [side + 'Leg']: side + 'UpLeg', [side + 'Foot']: side + 'Leg', [side + 'ToeBase']: side + 'Foot' })
    const rest = DANCE_BONES.map((name, i): RestBone => { const own = places[i]!, from = name === 'Hips' ? [0, 0, 0] : places[DANCE_BONES.indexOf(parent[name] as typeof name)]!; return { name, parent: parent[name] ?? null, position: [0, 1, 2].map(k => own[k]! - from[k]!) as Vec, rotation: [0, 0, 0, 1] } })
    return { ...piece, joints, weights, rest }
  } catch { return null }
}

const wave = (t: number, off = 0) => Math.sin(t + off), ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }
const some = (n: number) => { const s = Math.sin(n * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s) }

/** What sets each of them apart: how quick, how much she sways, how wide she stands, and which hand she talks with: the one that is not next to her cat. */
type Way = { /** How far she leans over her console, and how much nearer to it than its middle she stands, so that her arms are long enough. */ lean: number; close: number; quick: number; sway: number; wide: number; talks: Side; /** How often she looks down at what she is doing. */ busy: number; /** How she stands when nothing needs her hands. */ rest: (pose: Pose, t: number) => void; cheer: (pose: Pose, t: number) => void }
const WAYS: Record<PilotId, Way> = {
  // Straight as a plumb line; her hands plot, the rest of her is still.
  azure: { lean: 0.28, close: 0.10, quick: 0.7, sway: 0.5, wide: -0.02, talks: LEFT, busy: 0.55, rest: () => {}, cheer: (p, t) => { for (const side of [LEFT, RIGHT] as const) arm(p, side, [-0.17 + 0.10 * Math.abs(wave(t * 7)), -0.30, 0.60], [0.9, -0.7, -0.2], 0.1, 0.5); body(p, { hRoll: 0.06 * wave(t * 1.7), smile: 1 }) } },
  // Never quite still: her weight goes from foot to foot.
  maribel: { lean: 0.05, close: 0.03, quick: 1.5, sway: 1.3, wide: 0.05, talks: RIGHT, busy: 0.4, rest: (p, t) => { body(p, { cRoll: 0.05 * wave(t * 0.9) }) }, cheer: (p, t) => { arm(p, LEFT, [0.25, 0.86 + 0.08 * wave(t * 9), 0.2], [0.8, 0.2, -0.2]); arm(p, RIGHT, [0.34, -0.60, 0.12], [1, -0.1, -0.7]); body(p, { air: 0.05 * Math.max(0, wave(t * 9)), cRoll: 0.06, smile: 1 }) } },
  // Planted, and slow to move, because she does not have to hurry.
  solenne: { lean: 0.10, close: 0.06, quick: 0.55, sway: 0.6, wide: 0.09, talks: LEFT, busy: 0.3, rest: p => { body(p, { cPitch: p[B.cPitch]! - 0.03 }) }, cheer: (p, t) => { for (const side of [LEFT, RIGHT] as const) arm(p, side, [0.52, 0.40 + 0.05 * wave(t * 4), 0.26], [1, -0.35, -0.1]); body(p, { cPitch: -0.06, hPitch: -0.10, smile: 1 }) } },
  // There is always a tune, and it is in her hips.
  vivi: { lean: 0.12, close: 0.07, quick: 1.1, sway: 2.6, wide: 0.06, talks: RIGHT, busy: 0.45, rest: (p, t) => { body(p, { hRoll: 0.07 * wave(t * 3.2), hPitch: p[B.hPitch]! + 0.05 * Math.abs(wave(t * 3.2)) }) }, cheer: (p, t) => { const k = wave(t * 6); arm(p, LEFT, [0.34, 0.60 + 0.1 * k, 0.36], [0.9, -0.2, -0.1]); arm(p, RIGHT, [0.34, 0.60 - 0.1 * k, 0.36], [0.9, -0.2, -0.1]); body(p, { px: 0.07 * k, pRoll: -0.08 * k, smile: 1 }) } },
}

/** One of the crew at her console. `update` leaves each bone as three rows of a matrix, in the axes of this place, for a shader to lean on. */
export class AtWork {
  readonly rows = new Float32Array(DANCE_BONES.length * 12)
  private readonly rig: DanceRig; private readonly way: Way; private readonly places: Vec[] = []; private readonly top: number; private readonly up: number; private readonly seed: number
  private readonly pose = atEase(); private readonly other = atEase(); private talking = 0; private won = 0
  constructor(id: PilotId, rest: RestBone[]) {
    const c = CREW.find(c => c.id === id)!, rig = DanceRig.read(rest, 1); if (!rig) throw Error('These are not bones to stand on')
    this.rig = rig; this.way = WAYS[id]; this.seed = CREW.indexOf(c) * 31; this.top = c.foot + 0.19
    for (const bone of rest) { const from = rest.findIndex(b => b.name === bone.parent); this.places.push(from < 0 ? [...bone.position] : bone.position.map((v, k) => v + this.places[from]![k]!) as Vec) }
    // Up to the captain's eyes, or down to them.
    this.up = Math.atan2(DECK + this.places[5]![1] + 0.1 - EYE, c.far)
    this.update(0, 0)
  }
  /** `talks` is whether the line on the screen is hers, and `calm` leaves out all but the smallest of it. */
  update(time: number, seconds: number, talks = false, won = false, calm = false) {
    const { pose, other, way, rig } = this, own = time * way.quick + this.seed, near = (v: number, to: number, k: number) => v + (to - v) * (1 - Math.exp(-seconds * k)); this.talking = near(this.talking, talks ? 1 : 0, 5); this.won = near(this.won, won && !calm ? 1 : 0, 3)
    const less = calm ? 0.35 : 1, sway = way.sway * less, breath = wave(time * 1.25 + this.seed), side = wave(own * 0.62)
    atEase(pose); for (const s of [LEFT, RIGHT] as const) foot(pose, s, way.wide, s === LEFT ? 0.02 : -0.02, 0, 0.12)
    // Down at her work for a while, and then up at the captain.
    const turn = own * 0.16, down = ease((way.busy - some(Math.floor(turn))) * 30) * ease((turn % 1) * 9) * ease((1 - turn % 1) * 9) * (1 - this.talking) * (1 - this.won)
    body(pose, { px: 0.016 * sway * side, pRoll: -0.022 * sway * side, cRoll: 0.012 * sway * side, pPitch: way.lean * 0.35, cPitch: 0.03 + way.lean + 0.012 * breath + 0.07 * down, cYaw: 0.03 * less * wave(own * 0.31), hPitch: this.up + 0.42 * down + 0.02 * wave(own * 0.9), hYaw: (0.05 * wave(own * 0.37) + 0.22 * down * wave(own * 0.5)) * less, hRoll: 0.03 * less * wave(own * 0.43) })
    way.rest(pose, time * less)
    if (this.talking > 0.002) {
      atEase(other); other.set(pose); const s = way.talks, beat = wave(time * 5.2) * 0.5 + wave(time * 3.1 + 1) * 0.5
      arm(other, s, [0.34 + 0.05 * beat, -0.22 + 0.09 * beat, 0.56], [0.6, -0.8, -0.1], 0.2, 0.9); body(other, { hPitch: this.up + 0.07 * beat, hRoll: 0.06 * wave(time * 2.3), cPitch: 0.07 + way.lean * 0.4, cYaw: (s === LEFT ? -0.1 : 0.1) + 0.03 * beat, smile: 0.7 }); blend(pose, other, this.talking * (calm ? 0.5 : 1))
    }
    if (this.won > 0.002) { other.set(pose); body(other, { pPitch: 0, cPitch: 0 }); way.cheer(other, time); blend(pose, other, this.won) }
    // Each hand goes from one key to the next and presses it, unless it is busy saying something.
    const held = ([LEFT, RIGHT] as const).map((s): Held => {
      const sign = s === LEFT ? 1 : -1, clock = own * 0.55 + s * 0.5, n = Math.floor(clock), part = clock - n, spot = (k: number): Vec => [sign * (0.20 + 0.13 * some(k * 2 + s + this.seed)), this.top, 0.37 + 0.05 * some(k * 2 + s + 50 + this.seed)], a = spot(n - 1), b = spot(n), go = ease(part * 3.2), lift = 0.045 * Math.sin(Math.PI * go) + 0.016 * (1 - Math.max(0, Math.sin((part - 0.4) * 21)) * (part > 0.4 && part < 0.85 ? 1 : 0))
      return { at: [a[0] + (b[0] - a[0]) * go, a[1] + lift, a[2] + (b[2] - a[2]) * go - way.close], along: [-sign * 0.22, -0.34, 0.91], much: (1 - this.won) * (1 - (s === way.talks ? ease(this.talking) : 0)) }
    })
    rig.solve(pose, held, 0.02); this.write()
  }
  /** From the rig's own axes, where her left is first, to the axes of this place, where right is. */
  private write() {
    const { rig, rows, places, way } = this, whole: Quat[] = []
    DANCE_BONES.forEach((name, i) => {
      const from = PARENT[i]!, own = rig.turns[i]!, q = whole[i] = from < 0 ? own : times(whole[from]!, own), x = turned(q, [1, 0, 0]), y = turned(q, [0, 1, 0]), z = turned(q, [0, 0, 1]), at = rig.places[i]!, was = places[i]!
      for (let k = 0; k < 3; k++) { const flip = k === 0 ? -1 : 1, o = i * 12 + k * 4; rows[o] = -flip * x[k]!; rows[o + 1] = flip * y[k]!; rows[o + 2] = flip * z[k]!; rows[o + 3] = flip * (at[k]! - x[k]! * was[0] - y[k]! * was[1] - z[k]! * was[2]) + (k === 2 ? way.close : 0) }
    })
  }
}
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
