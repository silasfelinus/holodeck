// What a performer's hands are busy with while the rest of her dances
// (Conductor holodeck t-184): a microphone in the fist or on a stand, a guitar
// on its strap, a keyboard. A job is a function of counts, like a move, so it
// fits any song. It takes over the hands it needs and leaves the others to the
// dance. Lengths are for hips a metre from the floor and are scaled to hers.
// Where an instrument goes is here too, so a prop and the hands on it agree.
import { B, LEFT, RIGHT, S, arm, atEase } from './pose.ts'
import type { Pose, Side, Triple } from './pose.ts'
import { LOWERS, UPPERS } from './moves.ts'
import type { Counts } from './moves.ts'
import { about, add, cross, leaning, scale, times, turned, unitVec } from './quat.ts'
import type { Vec } from './quat.ts'
import type { DanceRig, Held } from './rig.ts'
import { DANCE_BONES } from './rig.ts'

/** What a job has to know of her, in metres: the height of her hips, where the joint at the base of her skull is, where her lips are from it,
 *  how far her front stands out from her spine, which a guitar hangs in front of, and how far in from the way she was made each foot stands,
 *  for DanceRig.solve. */
export type Build = { hips: number; skull: number; ahead: number; lips: Vec; front: number; narrow: number }
export const BUILD: Build = { hips: 1, skull: 1.5, ahead: 0, lips: [0, 0.035, 0.1], front: 0.17, narrow: 0.09 }
/** How far from her middle a foot stands at ease, for hips a metre up. Most of the band were made with their feet about there; the sisters, with
 *  their feet far apart, keep the most that `solve` was written to bring them in. */
const STANCE = 0.095
/** Hers, read from her own rig. `lips` is further out on a muzzle, and both are measured on her model. */
export function buildOf(rig: DanceRig, lips: Vec = BUILD.lips, front = BUILD.front): Build {
  rig.solve(atEase(), [], 0)
  const at = (bone: typeof DANCE_BONES[number]) => rig.places[DANCE_BONES.indexOf(bone)]!, head = at('Head'), feet = (at('LeftFoot')[0] - at('RightFoot')[0]) / 2 / rig.size
  return { hips: rig.size, skull: head[1], ahead: head[2], lips, front, narrow: Math.min(BUILD.narrow, feet - STANCE) }
}

/** A prop's place and how it is turned: `along` is its long side (a mic's head, a guitar's neck), `front` its face. */
export type Prop = { at: Vec; along: Vec; front: Vec; on?: Held['on'] }
export type Job = {
  id: 'hand-mic' | 'stand-mic' | 'guitar' | 'keys'
  /** The hands it has for its own. */
  busy: readonly Side[]
  /** She stays where the instrument stands. */
  rooted: boolean
  /** Puts her hands to it at the count in `c`. `size` is how big she is dancing, 0 to 1. */
  play: (hands: [Held, Held], c: Counts, build: Build, size: number) => void
  /** Roughly where each busy hand is, as a move would say it, so that shoulder and elbow go with it. */
  rest: Partial<Record<Side, { hand: Triple; elbow: Triple }>>
  /** `hands` as `play` left them: a mic in the fist goes where the fist goes. */
  prop: (build: Build, hands: readonly [Held, Held]) => Prop
}

const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
const put = (held: Held, much: number, at: Vec, along: Vec, palm: Vec, grip: number, on?: Held['on']) => { held.at = at; held.along = unitVec(along); held.palm = unitVec(palm); held.grip = grip; held.on = on; held.much = much }
/** 1 while she sings and 0 while she takes a breath: the last `rest` counts of every `of`. */
const singing = (t: number, of: number, rest: number) => { const at = ((t % of) + of) % of; return smooth((at + 0.001) / 1.5) * (1 - smooth((at - (of - rest)) / 1.5)) }

// ---- A microphone in the fist ----
/** From the lips down to her fist, against her head. */
const MIC: Vec = unitVec([-0.2, -0.74, 0.64])
const MIC_ALONG: Vec = unitVec([0.52, 0.4, 0.62]), MIC_PALM: Vec = unitVec(cross(MIC_ALONG, MIC))
const micGrip = (b: Build): Vec => add(add(b.lips, [0, -0.01, 0.045]), scale(MIC, 0.12))
export const HAND_MIC: Job = {
  id: 'hand-mic', busy: [RIGHT], rooted: false,
  play(hands, c, b) {
    // It stays near her mouth, and dips a little between lines.
    const up = singing(c.t, 16, 3), grip = micGrip(b)
    put(hands[RIGHT], 1, add(grip, scale([-0.05, -0.16, 0.07], 1 - up)), MIC_ALONG, MIC_PALM, 0.075, 'Head')
  },
  rest: { [RIGHT]: { hand: [0.1, 0.12, 0.42], elbow: [0.62, -0.75, 0.1] } },
  prop: (_, hands) => ({ at: hands[RIGHT].at, along: scale(MIC, -1), front: [0, 0, 1], on: 'Head' }),
}

// ---- A microphone on a stand ----
const STAND_AHEAD = 0.1
/** Just under her lips, so that they can be seen. */
const standMic = (b: Build): Vec => [0, b.skull + b.lips[1] - 0.055, b.ahead + b.lips[2] + STAND_AHEAD]
export const STAND_MIC: Job = {
  id: 'stand-mic', busy: [RIGHT], rooted: true,
  play(hands, c, b) {
    const mic = standMic(b), at = ((c.t % 32) + 32) % 32
    put(hands[RIGHT], 1, [mic[0], mic[1] - 0.17 * b.hips, mic[2] + 0.02], [0.5, 0.12, 0.85], [0.86, 0, -0.5], 0.075)
    // The last line of a verse gets both hands.
    const both = smooth((at - 22) / 2) * (1 - smooth((at - 30) / 2))
    put(hands[LEFT], both, [mic[0], mic[1] - 0.09 * b.hips, mic[2] + 0.02], [-0.5, 0.2, 0.85], [-0.86, 0, -0.5], 0.075)
  },
  rest: { [RIGHT]: { hand: [0, -0.1, 0.62], elbow: [0.75, -0.6, -0.1] }, [LEFT]: { hand: [0, 0, 0.62], elbow: [0.75, -0.6, -0.1] } },
  prop: b => ({ at: standMic(b), along: [0, 0.35, -0.94], front: [0, 1, 0] }),
}

// ---- A guitar on its strap ----
/** Where the strings cross the bridge, against the top of her spine, and the way the neck goes: to her left and up. */
const bridge = (b: Build): Vec => [-0.13 * b.hips, -0.27 * b.hips, b.front + 0.05], NECK: Vec = unitVec([0.9, 0.36, 0.06]), ACROSS: Vec = unitVec([-0.36, 0.9, 0])
/** Where on the neck her hand is, from the bridge in metres, one chord a bar. */
const CHORDS = [0.55, 0.47, 0.51, 0.42]
export const GUITAR: Job = {
  id: 'guitar', busy: [LEFT, RIGHT], rooted: false,
  play(hands, c, b, size) {
    const k = b.hips, from = bridge(b), fret = c.hit(CHORDS, 4)
    put(hands[LEFT], 1, add(add(from, scale(NECK, fret * k)), [0, 0, -0.025]), [-0.1, 0.94, 0.2], [0, -0.2, 0.98], 0.08, 'Spine')
    // Down on the count and up between; the upstroke lets go of the strings.
    const stroke = Math.cos(2 * Math.PI * c.t), up = Math.max(0, Math.sin(2 * Math.PI * (c.t + 0.5)))
    const over = add(add(from, scale(NECK, 0.1 * k)), scale(ACROSS, (0.035 + 0.045 * size) * stroke))
    put(hands[RIGHT], 1, add(over, [0, 0, 0.03 + 0.02 * up]), [0.8, -0.58, -0.1], [-0.05, 0, -1], 0.13, 'Spine')
  },
  rest: { [LEFT]: { hand: [0.45, -0.35, 0.5], elbow: [0.45, -0.9, -0.1] }, [RIGHT]: { hand: [-0.1, -0.5, 0.35], elbow: [0.9, -0.3, -0.35] } },
  prop: b => ({ at: bridge(b), along: NECK, front: [0, 0, 1], on: 'Spine' }),
}

// ---- Standing keys ----
const KEYS: Vec = [0, 0.98, 0.36]
/** Where each hand is along the keys on each count, in metres from the middle. */
const LOW = [0.24, 0.24, 0.17, 0.24, 0.3, 0.3, 0.22, 0.26], HIGH = [-0.12, -0.12, -0.18, -0.18, -0.24, -0.2, -0.14, -0.1]
export const KEYBOARD: Job = {
  id: 'keys', busy: [LEFT, RIGHT], rooted: true,
  play(hands, c, b, size) {
    const k = b.hips, lift = (late: number) => (0.025 + 0.045 * size) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (c.t - late)))
    put(hands[LEFT], 1, scale([c.hit(LOW), KEYS[1] + lift(0), KEYS[2]], k), [0.02, -0.22, 1], [0, -1, 0], 0.155)
    put(hands[RIGHT], 1, scale([c.hit(HIGH), KEYS[1] + lift(0.5), KEYS[2]], k), [-0.02, -0.22, 1], [0, -1, 0], 0.155)
  },
  rest: { [LEFT]: { hand: [0.1, -0.6, 0.5], elbow: [0.55, -0.7, -0.5] }, [RIGHT]: { hand: [0.1, -0.6, 0.5], elbow: [0.55, -0.7, -0.5] } },
  prop: b => ({ at: scale(KEYS, b.hips), along: [1, 0, 0], front: [0, 1, 0] }),
}

/** What she can do with her feet while she has to stay put. */
export const ROOTED: readonly string[] = ['knee-bounce', 'hip-sway', 'slow-circle', 'hip-hits', 'heel-digs']
/** What would take her head or her feet away from it. */
const ROAMING = ['spin', 'hair-toss', 'sink-and-rise']
const PAIRED = new Set(UPPERS.filter(move => move.pair).map(move => move.id)), STEPS = new Set(LOWERS.map(move => move.id))
/** Whether a move leaves the job alone. */
export const goesWith = (job: Job | null, id: string) => !job || !(PAIRED.has(id) || (job.rooted && (ROAMING.includes(id) || (STEPS.has(id) && !ROOTED.includes(id)))))

export const freshHands = (): [Held, Held] => [0, 1].map((): Held => ({ at: [0, 1, 0.3], along: [0, 0, 1], much: 0 })) as [Held, Held]
const ARM_FROM = S('hx', LEFT), ARM_STEP = S('hx', RIGHT) - ARM_FROM
/** Lets her shoulder and elbow go with a hand that is busy. */
export function settleArm(pose: Pose, job: Job, side: Side, much: number, spare: Pose) {
  const rest = job.rest[side]
  if (!rest || !much) return
  arm(spare, side, rest.hand, rest.elbow)
  const from = side * ARM_STEP + ARM_FROM
  for (let i = from; i < from + 9; i++) pose[i]! += (spare[i]! - pose[i]!) * much
}
/** Where the prop is once she has been solved, against where she stands: what goes along with her head or her back is turned with it. */
export function propPlace(job: Job, build: Build, hands: readonly [Held, Held], pose: Pose, rig: DanceRig): Prop {
  const prop = job.prop(build, hands)
  if (!prop.on || prop.on === 'Hips') return prop
  const [yaw, pitch, roll] = prop.on === 'Head' ? [B.hYaw, B.hPitch, B.hRoll] : [B.cYaw, B.cPitch, B.cRoll]
  const way = times(about([0, 1, 0], pose[B.turn]!), leaning(pose[yaw]!, pose[pitch]!, pose[roll]!)), from = rig.places[DANCE_BONES.indexOf(prop.on)]!
  return { at: add(from, turned(way, prop.at)), along: turned(way, prop.along), front: turned(way, prop.front) }
}
