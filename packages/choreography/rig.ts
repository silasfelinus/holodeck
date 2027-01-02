// From a pose to the bones of a rig that already exists (Conductor
// resonance-worlds t-013). It reads how the rig stands as it was made, then
// answers each bone's own turn. Hands and feet are placed and the elbows and
// knees follow, so a planted foot stays planted whatever the hips do, and the
// same dance fits both sisters' different builds. Pure: no renderer.
import { B, LEFT, RIGHT, S } from './pose.ts'
import type { Pose, Side } from './pose.ts'
import { about, add, between, carry, cross, dot, leaning, length, scale, sub, times, turned, undo, unitVec } from './quat.ts'
import type { Quat, Vec } from './quat.ts'

/** The bones a dance moves, by the names both sisters' rigs use, each after its parent. */
export const DANCE_BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] as const
export type DanceBone = typeof DANCE_BONES[number]
/** One bone as the file has it: its place and turn against its parent. */
export type RestBone = { name: string; parent: string | null; position: Vec; rotation: Quat }

type Bone = { parent: number; offset: Vec; rest: Quat; place: Vec }
type Limb = { root: number; upper: number; lower: number; end: number; a: number; b: number; u: Vec; f: Vec; hinge: Vec }

/** A fingertip kept on something that stands still, such as a control on a desk, whatever the rest of her does: its place in metres from
 *  where she stands (her left, up, ahead), the way the fingers point, and how much of the hand is there, 0 to 1. The palm looks down. */
export type Held = { at: Vec; along: Vec; much: number
  /** What it goes along with instead of standing still, such as a microphone with her head; `at`, `along` and `palm` are then against that, as she was made. */
  on?: 'Head' | 'Spine' | 'Hips'
  /** Which way the palm looks. */
  palm?: Vec
  /** How far from the wrist the thing is, in metres: the fingertips (HAND) for a button, nearer for something in the fist. */
  grip?: number }
/** From the wrist to the fingertips, in metres. */
export const HAND = 0.155

const UP: Vec = [0, 1, 0], RIGHTWARD: Vec = [1, 0, 0]
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export class DanceRig {
  /** Each bone's turn against its parent, in the order of DANCE_BONES, after `solve`. */
  readonly turns: Quat[] = DANCE_BONES.map(() => [0, 0, 0, 1])
  /** Where the hips are against their parent, after `solve`. */
  readonly hips: Vec = [0, 0, 0]
  /** Every bone's place, in metres, after `solve`. */
  readonly places: Vec[] = DANCE_BONES.map(() => [0, 0, 0])
  private readonly bones: Bone[]
  private readonly whole: Quat[] = DANCE_BONES.map(() => [0, 0, 0, 1])
  private readonly arms: [Limb, Limb]
  private readonly legs: [Limb, Limb]
  private readonly unit: number
  /** Her own size against a hip height of a metre, so that a step is as long as her legs. */
  readonly size: number

  /** Null where a rig lacks a bone the dances need. `unit` is how many metres one of its lengths is. */
  static read(rest: readonly RestBone[], unit: number): DanceRig | null {
    const known = new Map(rest.map(bone => [bone.name, bone]))
    if (!DANCE_BONES.every(name => known.has(name))) return null
    // Every parent has to be one of the bones moved here, or the hips would not carry it.
    for (const name of DANCE_BONES.slice(1)) if (!(DANCE_BONES as readonly string[]).includes(known.get(name)!.parent ?? '')) return null
    return new DanceRig(DANCE_BONES.map(name => known.get(name)!), unit)
  }

  private constructor(rest: RestBone[], unit: number) {
    this.unit = unit
    this.bones = []
    for (const bone of rest) {
      const parent = DANCE_BONES.indexOf(bone.parent as DanceBone), above = this.bones[parent]
      const offset = scale(bone.position, unit)
      const long = Math.hypot(...bone.rotation) || 1, own = bone.rotation.map(v => v / long) as Quat
      this.bones.push({ parent, offset, rest: above ? times(above.rest, own) : own,
        place: above ? add(above.place, turned(above.rest, offset)) : offset })
    }
    const limb = (root: DanceBone, upper: DanceBone, lower: DanceBone, end: DanceBone): Limb => {
      const [r, u, l, e] = [root, upper, lower, end].map(name => DANCE_BONES.indexOf(name)) as [number, number, number, number]
      const up = sub(this.bones[l]!.place, this.bones[u]!.place), down = sub(this.bones[e]!.place, this.bones[l]!.place)
      return { root: r, upper: u, lower: l, end: e, a: length(up), b: length(down), u: unitVec(up), f: unitVec(down), hinge: unitVec(cross(up, down)) }
    }
    this.arms = [limb('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand'), limb('RightShoulder', 'RightArm', 'RightForeArm', 'RightHand')]
    this.legs = [limb('Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'), limb('Hips', 'RightUpLeg', 'RightLeg', 'RightFoot')]
    this.size = this.bones[0]!.place[1]
  }

  /** A bone turned by `turn` from the way it was made. */
  private set(bone: number, turn: Quat) {
    const { parent, offset, rest } = this.bones[bone]!
    const whole = times(turn, rest)
    this.whole[bone] = whole
    if (parent < 0) { this.turns[bone] = whole; return }
    this.turns[bone] = times(undo(this.whole[parent]!), whole)
    this.places[bone] = add(this.places[parent]!, turned(this.whole[parent]!, offset))
  }
  /** Upper and lower part of an arm or leg so that its end reaches `target`, bending toward `bend`. */
  private reach(limb: Limb, target: Vec, bend: Vec): { lower: Quat; hinge: Vec; along: Vec } {
    const { parent, offset } = this.bones[limb.upper]!
    const from = add(this.places[parent]!, turned(this.whole[parent]!, offset))
    const line = sub(target, from), far = clamp(length(line), (limb.a + limb.b) * 0.3, (limb.a + limb.b) * 0.992)
    const toward = unitVec(line)
    let out = sub(bend, scale(toward, dot(bend, toward)))
    if (length(out) < 1e-3) out = cross(toward, RIGHTWARD)
    out = unitVec(out)
    const cos = clamp((limb.a ** 2 + far ** 2 - limb.b ** 2) / (2 * limb.a * far), -1, 1), sin = Math.sqrt(1 - cos * cos)
    const joint = add(scale(toward, limb.a * cos), scale(out, limb.a * sin))
    const u = unitVec(joint), f = unitVec(sub(scale(toward, far), joint)), hinge = unitVec(cross(toward, out)).map(v => -v) as Vec
    const lower = carry(limb.f, limb.hinge, f, hinge)
    this.set(limb.upper, carry(limb.u, limb.hinge, u, hinge))
    this.set(limb.lower, lower)
    return { lower, hinge, along: f }
  }

  /** `narrow` is how far each foot stands in from the way the rig was made, in metres. `held` keeps a hand on something, left then right. */
  solve(pose: Pose, held: readonly (Held | null)[] = [], narrow = 0.09) {
    const n = (name: DanceBone) => DANCE_BONES.indexOf(name), k = this.size
    const facing = about(UP, pose[B.turn]!)
    const pelvis = times(facing, leaning(pose[B.pYaw]!, pose[B.pPitch]!, pose[B.pRoll]!))
    const chest = times(facing, leaning(pose[B.cYaw]!, pose[B.cPitch]!, pose[B.cRoll]!))
    const air = pose[B.air]! * k
    // Feet first: the hips may not rise out of their reach.
    const feet = ([LEFT, RIGHT] as const).map(side => this.footing(pose, side, facing, narrow))
    const place = add(turned(facing, [this.bones[0]!.place[0] + pose[B.px]! * k, 0, this.bones[0]!.place[2] + pose[B.pz]! * k]), [0, this.bones[0]!.place[1] + pose[B.py]! * k, 0])
    for (const [side, footing] of feet.entries()) {
      const limb = this.legs[side]!, joint = add(place, turned(pelvis, sub(this.bones[limb.upper]!.place, this.bones[0]!.place)))
      const across = Math.hypot(footing.ankle[0] - joint[0], footing.ankle[2] - joint[2]), leg = (limb.a + limb.b) * 0.985
      const most = footing.ankle[1] - air + Math.sqrt(Math.max(0.01, leg ** 2 - across ** 2))
      if (joint[1] > most) place[1] -= joint[1] - most
    }
    place[1] += air
    this.places[0] = place
    for (let i = 0; i < 3; i++) this.hips[i] = place[i]! / this.unit
    this.set(0, pelvis)
    // Her ribs stay nearer the middle than her hips do.
    const ribs = clamp(-pose[B.px]! * 1.9, -0.32, 0.32)
    const waist = (t: number) => times(facing, times(about([0, 0, 1], -ribs), times(undo(facing), between(pelvis, chest, t))))
    this.set(1, waist(0.3)); this.set(2, waist(0.65)); this.set(3, chest)
    const head = times(facing, leaning(pose[B.hYaw]!, pose[B.hPitch]!, pose[B.hRoll]!))
    this.set(4, between(chest, head, 0.45)); this.set(5, head)

    for (const side of [LEFT, RIGHT] as const) {
      const limb = this.arms[side], sign = side === LEFT ? 1 : -1, get = (name: Parameters<typeof S>[0]) => pose[S(name, side)]!
      const whole = limb.a + limb.b
      const out: Vec = [sign * get('hx') * whole, get('hy') * whole, get('hz') * whole]
      // A hand on its way past her shoulder goes round in front of it, not through.
      const near = 0.4 * whole, close = length(out)
      if (close < near) { const round = Math.sqrt(near * near - close * close); out[0] += sign * 0.45 * round; out[2] += 0.89 * round }
      // The collarbone goes along with a raised or reaching hand.
      const lift = clamp(get('shrug') + 0.42 * Math.max(0, get('hy') + 0.1), -0.25, 0.75), ahead = clamp(0.28 * Math.max(0, get('hz') - 0.25), 0, 0.3)
      this.set(limb.root, times(chest, times(about([0, 0, 1], sign * lift), about(UP, -sign * ahead))))
      const free = add(add(this.places[3]!, turned(chest, sub(this.bones[limb.upper]!.place, this.bones[3]!.place))), turned(chest, out)), hold = held[side], much = hold?.much ?? 0
      const on = hold?.on ? n(hold.on) : -1, goes = hold?.on === 'Head' ? head : hold?.on === 'Hips' ? pelvis : chest
      const way = on < 0 ? hold?.along : turned(goes, hold!.along), palm = on < 0 ? hold?.palm : turned(goes, hold!.palm ?? [0, -1, 0])
      const spot = on < 0 ? hold?.at : add(this.places[on]!, turned(goes, hold!.at))
      const target = much > 0 ? add(scale(free, 1 - much), scale(sub(spot!, scale(way!, hold!.grip ?? HAND)), much)) : free
      const { lower, hinge, along } = this.reach(limb, target, turned(chest, [sign * get('ex'), get('ey'), get('ez')]))
      const twist = about(along, sign * get('twist'))
      this.set(limb.lower, times(about(along, sign * get('twist') * 0.5), lower))
      const loose = times(about(hinge, -get('wrist')), times(twist, lower))
      this.set(limb.end, much > 0 ? between(loose, flat(limb.f, sign, way!, palm), much) : loose)

      const leg = this.legs[side], step = feet[side]!
      const knee = turned(facing, [sign * Math.sin(step.yaw + 0.1), 0, Math.cos(step.yaw + 0.1)])
      this.reach(leg, step.ankle, knee)
      this.set(leg.end, step.foot); this.set(n(side === LEFT ? 'LeftToeBase' : 'RightToeBase'), step.toes)
    }
  }
  /** Where a foot is and how it is turned. A raised heel rolls over the ball of the foot, raised toes over the heel. */
  private footing(pose: Pose, side: Side, facing: Quat, narrow: number) {
    const get = (name: Parameters<typeof S>[0]) => pose[S(name, side)]!, sign = side === LEFT ? 1 : -1, k = this.size
    const ankle = this.bones[this.legs[side].end]!.place, ball = this.bones[this.legs[side].end + 1]!.place
    const yaw = get('fYaw'), pitch = get('fPitch')
    const pivot: Vec = pitch >= 0 ? [ball[0], 0, ball[2]] : [ankle[0], 0, ankle[2] - 0.04]
    const swing = times(facing, about(UP, sign * yaw))
    // Toes point a little outward as the rig stands, so the foot tips over its own line.
    const line = unitVec([ball[0] - ankle[0], 0, ball[2] - ankle[2]]), tip = about(cross(UP, line), pitch)
    const foot = times(swing, tip)
    const heel: Vec = [ankle[0], 0, ankle[2]]
    const moved: Vec = [ankle[0] + sign * (get('fx') - narrow) * k, 0, ankle[2] + get('fz') * k]
    // Turning happens on the spot under the ankle; tipping about the pivot.
    const place = add(turned(facing, moved), add(turned(swing, sub(pivot, heel)), turned(foot, sub(ankle, pivot))))
    place[1] += (get('fy') + pose[B.air]!) * k
    const bent = pitch >= 0 ? clamp(1 - get('fy') * 12, 0, 1) : 0
    return { ankle: place, foot, toes: between(foot, swing, bent), yaw: yaw + Math.atan2(Math.abs(line[0]), line[2]) * 0.8 }
  }
}
/** The turn that lays a hand flat, fingers `along`. The rigs were made with their arms out and down and the palms toward the body. */
function flat(rest: Vec, sign: number, along: Vec, looks: Vec = [0, -1, 0]): Quat {
  const palm = unitVec(scale(cross(rest, [0, 0, 1]), sign)), down = unitVec(sub(looks, scale(along, dot(looks, along))))
  return carry(rest, palm, along, down)
}
