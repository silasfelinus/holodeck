// The women of Monstrique on one stage (Conductor holodeck t-184): any lineup
// of them, each dancing her own way around whatever is in her hands. Who
// played when is Kind Robots' canon (utils/monstrique/albumHistory.ts) and is
// not repeated here: a lineup is given to a Band, never chosen by it.
import { Company } from './troupe.ts'
import { Dancer } from './dancer.ts'
import type { Style } from './dancer.ts'
import { Counts, LOWERS } from './moves.ts'
import type { Moment, Touch } from './moves.ts'
import { B, LEFT, POSE_SIZE, RIGHT, arm, atEase, body, foot } from './pose.ts'
import type { Pose, Side, Triple } from './pose.ts'
import type { Resonance } from '../resonance/engine.ts'
import { BUILD, GUITAR, HAND_MIC, KEYBOARD, STAND_MIC, freshHands, goesWith, settleArm } from './stagecraft.ts'
import type { Build, Job } from './stagecraft.ts'
import type { Held } from './rig.ts'

export const BAND = ['draculina', 'roxie', 'siobhan', 'francesca', 'cleo', 'vespa', 'laguna', 'coral', 'vixie', 'blobzo', 'albina'] as const
export type Member = typeof BAND[number]

const rise = (at: number, from: number, to: number) => { const t = Math.max(0, Math.min(1, (at - from) / (to - from))); return t * t * (3 - 2 * t) }
const held = (at: number, up = 0.14, off = 0.82) => rise(at, 0, up) * (1 - rise(at, off, 1))
const to = (a: Triple, b: Triple, t: number): Triple => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const HIP: Triple = [0.02, -0.63, 0.06], HIP_ELBOW: Triple = [1, -0.1, -0.35], REST: Triple = [0.2, -0.8, 0.25]
const EASE = atEase()
const NOBODY = { serendipity: 0, sabrina: 0 }
const mark = (id: string, counts: number, draw: Moment['draw'], frees?: readonly Side[]): Moment => ({ id, counts, likes: NOBODY, draw, ...(frees ? { frees, handed: true as const } : {}) })

// ---- What is hers alone ----
/** From each woman's own cut-out rig or character sheet; a drop sets it off, and so can anything else. */
export const SIGNATURES: Record<Member, Moment> = {
  // A queenly little wave, then a look over her collar.
  draculina: mark('queen-wave', 8, (p, at, c) => {
    const wave = rise(at, 0.02, 0.14) * (1 - rise(at, 0.52, 0.62)), look = rise(at, 0.58, 0.68)
    body(p, { px: -0.03, pYaw: -0.12, cYaw: -0.12 - 0.5 * look, cRoll: -0.03, hYaw: 0.1 + 0.25 * look, hPitch: -0.07 + 0.2 * look, hRoll: 0.07 * wave, smile: 0.35 + 0.35 * look, brow: 0.7 * look })
    arm(p, LEFT, to(HIP, [0.52, 0.34, 0.34], wave), to(HIP_ELBOW, [0.5, -0.9, 0], wave), 0.15 * wave, 0.34 * wave * c.wave(1))
    arm(p, RIGHT, [0.05, -0.6, 0.3], [0.9, -0.4, -0.3])
    return held(at, 0.08, 0.9)
  }),
  // The right arm goes all the way round, three times, and comes down on the strings.
  roxie: mark('windmill', 8, (p, at, c) => {
    const round = 2 * Math.PI * (c.t / 2), down = 0.5 + 0.5 * Math.cos(round)
    body(p, { py: -0.09, pz: -0.02, cPitch: 0.06 + 0.08 * down, cRoll: 0.06, hPitch: -0.12 + 0.14 * down, hYaw: 0.18, smile: 1, brow: 0.6 })
    foot(p, LEFT, 0.11, 0.03, 0, 0.15); foot(p, RIGHT, 0.11, -0.03, 0, 0.2)
    arm(p, RIGHT, [0.42, -0.08 - 0.72 * Math.cos(round), 0.3 + 0.3 * Math.sin(round)], [0.8, -0.3, -0.5])
    return held(at, 0.1, 0.9)
  }, [RIGHT]),
  // Her whole mane on every count, and a fist in the air.
  siobhan: mark('headbang', 8, (p, at, c) => {
    const down = c.down(), last = rise(at, 0.8, 0.88)
    body(p, { py: -0.06 - 0.035 * down, pPitch: 0.06, cPitch: (0.06 + 0.24 * down) * (1 - last) - 0.1 * last, hPitch: (-0.1 + 0.68 * down) * (1 - last) - 0.3 * last, hYaw: 0.08 * c.wave(4), smile: 0.8, brow: 0.4 })
    foot(p, LEFT, 0.1, 0.02, 0, 0.1); foot(p, RIGHT, 0.1, -0.02, 0, 0.1)
    arm(p, LEFT, [0.16, 0.9 - 0.12 * down, 0.2], [0.9, 0.1, 0.1]); arm(p, RIGHT, [0.12, -0.3, 0.5], [0.8, -0.6, -0.1])
    return held(at, 0.08, 0.92)
  }),
  // Stop everything: one finger up, and the lightning flickers.
  francesca: mark('eureka', 4, (p, at) => {
    const up = rise(at, 0.1, 0.26)
    body(p, { py: -0.05 + 0.05 * up, cPitch: 0.14 - 0.2 * up, hPitch: 0.16 - 0.34 * up, hYaw: 0.1 * up, smile: 0.3 + 0.6 * up, brow: up })
    arm(p, RIGHT, to([0.1, -0.3, 0.55], [0.2, 0.84, 0.3], up), [0.9, -0.2, 0.1]); arm(p, LEFT, HIP, HIP_ELBOW)
    foot(p, LEFT, 0, 0, 0, 0, 0.45 * up); foot(p, RIGHT, 0, 0, 0, 0, 0.45 * up)
    return held(at)
  }, [RIGHT]),
  // The mummy's reach, until she remembers that she is royalty and waves you away.
  cleo: mark('mummy-reach', 8, (p, at, c) => {
    const reach = rise(at, 0.02, 0.3), away = rise(at, 0.62, 0.72), sway = 0.05 * c.wave(4)
    body(p, { px: sway, pPitch: 0.05 * reach * (1 - away), cPitch: 0.1 * reach - 0.16 * away, cYaw: -0.3 * away, hPitch: -0.04 - 0.16 * away, hYaw: -0.45 * away, smile: 0.1 + 0.2 * away, brow: 0.8 * away })
    arm(p, LEFT, to(to(REST, [0, 0.06, 0.93], reach), HIP, away), to([0.6, -0.7, 0], HIP_ELBOW, away), 0.25 * reach)
    arm(p, RIGHT, to(to(REST, [0, 0.1, 0.93], reach), [0.55, 0.1, 0.55], away), [0.6, -0.8, 0], 0.25 * reach - 0.9 * Math.sin(Math.PI * rise(at, 0.66, 0.84)))
    return held(at, 0.1, 0.9)
  }, [LEFT, RIGHT]),
  // Ladies and gentlemen! Her wings are still buzzing after the arm has stopped.
  vespa: mark('host-flourish', 4, (p, at, c) => {
    const go = rise(at, 0.06, 0.3), buzz = go * (1 - rise(at, 0.5, 0.8)) * c.wave(0.25)
    body(p, { cYaw: -0.35 + 0.6 * go + 0.02 * buzz, cPitch: -0.06, hYaw: 0.1 * (1 - go), hPitch: 0.04 - 0.1 * go, hRoll: 0.16 * go, smile: 0.95, brow: go, py: -0.03 })
    arm(p, LEFT, to([-0.1, 0.05, 0.6], [0.86, 0.26, 0.24], go), [0.5, -0.8, -0.2], 0.3 * go); arm(p, RIGHT, [0.05, -0.55, 0.35], [0.9, -0.3, -0.3])
    return held(at, 0.12, 0.84)
  }, [LEFT]),
  // The hose, to one side of her neck and then the back of it. Better.
  laguna: mark('hose-down', 8, (p, at, c) => {
    const ease = rise(at, 0.1, 0.5), turn = 0.05
    body(p, { py: -0.03 - 0.03 * ease, px: 0.03, pRoll: -0.06, cPitch: -0.05 * ease, hRoll: 0.24 * rise(at, 0.06, 0.2), hYaw: 0.16, hPitch: -0.16 * ease, smile: 0.3 + 0.4 * ease, brow: 0.2 })
    arm(p, RIGHT, [0.16 + turn * c.wave(1), 0.34 + turn * c.wave(1, 0.25), 0.38], [0.9, -0.3, 0.1], -0.3); arm(p, LEFT, [0.1, -0.6, 0.28], [0.8, -0.5, -0.3])
    return held(at, 0.12, 0.86)
  }, [RIGHT]),
  // A showgirl's gloved arm, presented to the house, and then, when she thinks nobody looks, a gill that has to go back on.
  coral: mark('glove-sweep', 8, (p, at) => {
    const sweep = rise(at, 0.08, 0.42), fix = rise(at, 0.56, 0.66), press = Math.sin(Math.PI * rise(at, 0.68, 0.8))
    body(p, { px: 0.04, pRoll: -0.07, cYaw: (-0.15 + 0.35 * sweep) * (1 - fix), cRoll: -0.06, hYaw: 0.35 * sweep * (1 - fix) - 0.3 * fix, hPitch: -0.06 + 0.1 * fix, hRoll: -0.1 * fix, smile: 0.9 - 0.5 * fix, brow: 0.3 + 0.6 * fix })
    arm(p, LEFT, to(to([-0.12, 0.1, 0.62], [0.86, 0.24, 0.28], sweep), [0.16, 0.33 - 0.03 * press, 0.36], fix), to([0.6, -0.8, 0], [0.9, -0.5, 0], fix), 0.3 * sweep * (1 - fix))
    arm(p, RIGHT, REST)
    return held(at, 0.1, 0.9)
  }),
  // Peace sign by the eye, on the mark, exactly as rehearsed.
  vixie: mark('idol-pose', 4, (p, at) => {
    const go = rise(at, 0.04, 0.16), nerve = Math.sin(Math.PI * rise(at, 0.55, 0.78))
    body(p, { px: 0.045, pRoll: -0.09, py: -0.02, pYaw: -0.15, cYaw: -0.1, hRoll: 0.2 * go, hYaw: 0.05 + 0.3 * nerve, hPitch: 0.02, smile: 1 - 0.5 * nerve, brow: 0.5 + 0.5 * nerve })
    arm(p, RIGHT, [0.32, 0.36, 0.44], [0.9, -0.5, 0.1], 0, 0.4); arm(p, LEFT, HIP, HIP_ELBOW)
    foot(p, RIGHT, 0.02, -0.09, 0.06 * go, 0, 0.9)
    return held(at, 0.12, 0.84)
  }),
  // It starts at the bottom and runs to the top.
  blobzo: mark('jiggle', 4, (p, at) => {
    const ring = (from: number) => { const t = Math.max(0, at - from); return Math.sin(2 * Math.PI * t * 5) * Math.min(1, t * 8) * Math.exp(-t * 3.2) }
    body(p, { py: -0.1 * ring(0), px: 0.06 * ring(0.04), pRoll: -0.14 * ring(0.04), cRoll: 0.16 * ring(0.12), cPitch: 0.05 * ring(0.1), hRoll: -0.24 * ring(0.2), hPitch: -0.2 * rise(at, 0.45, 0.6), smile: 1, brow: rise(at, 0.5, 0.6) })
    for (const side of [LEFT, RIGHT] as const) arm(p, side, [0.62, -0.25 + 0.16 * ring(0.14), 0.3], [0.7, -0.6, -0.2], 0.3 * ring(0.18))
    return held(at, 0.08, 0.86)
  }),
  // To the back row, and then a bow for the applause she can already hear.
  albina: mark('diva-fling', 8, (p, at) => {
    const fling = rise(at, 0.06, 0.24), bow = rise(at, 0.64, 0.8)
    body(p, { pz: 0.02 * fling, cPitch: 0.1 - 0.24 * fling + 0.5 * bow, pPitch: 0.12 * bow, hPitch: 0.1 - 0.34 * fling + 0.5 * bow, hYaw: 0.12 * fling * (1 - bow), smile: 0.9, brow: fling * (1 - bow) })
    arm(p, LEFT, to(to([-0.05, 0.02, 0.5], [0.78, 0.5, 0.2], fling), [0.8, -0.25, 0.1], bow), [0.6, -0.6, -0.3], 0.3 * fling)
    arm(p, RIGHT, to(to([-0.05, 0.02, 0.5], [0.78, 0.5, 0.2], fling), [-0.15, -0.12, 0.5], bow), [0.8, -0.5, -0.1], 0.3 * fling)
    return held(at, 0.1, 0.9)
  }, [LEFT, RIGHT]),
}

// ---- How each of them dances ----
const ALL = LOWERS.map(move => move.id)
/** The steps a costume leaves room for, measured on Serendipity's legs (Conductor MONSTRIQUE-BAND-3D.md). */
const COAT = ['knee-bounce', 'hip-sway', 'slow-circle', 'hip-hits', 'the-twist', 'pony', 'heel-digs', 'rock-step', 'jazz-box', 'strut', 'deep-dip']
const GOWN = ['knee-bounce', 'hip-sway', 'slow-circle', 'hip-hits', 'heel-digs'], PUDDLE = ['knee-bounce', 'hip-sway', 'slow-circle']
type Way = { touch: Touch; steps: readonly string[]; /** 1 likes what Serendipity likes, 0 what Sabrina does. */ wild: number; most?: number; late?: number; job: Job | null
  /** What she does more of, or never. */
  but?: Record<string, number> }
const touch = (hold: number, spring: number, bounce: number, hips: number, step: number): Touch => ({ hold, spring, bounce, hips, step })
export const WAYS: Record<Member, Way> = {
  // Still and exact; she has all the time in the world.
  draculina: { touch: touch(0.46, 0.05, 0.2, 0.9, 0.7), steps: COAT, wild: 0.1, most: 0.7, job: STAND_MIC, but: { 'velvet-arms': 2, 'grand-reveal': 1.8, 'shimmy': 0, 'pony': 0, 'hands-on-hips': 1.6 } },
  // Wide, heavy and pleased with it.
  roxie: { touch: touch(0.18, 0.16, 1, 1.5, 1.2), steps: ALL, wild: 0.6, job: GUITAR, but: { 'strut': 2, 'side-lunge': 1.8, 'pony': 0.2 } },
  // The biggest bounce in the band.
  siobhan: { touch: touch(0.24, 0.22, 1.5, 1.1, 1.15), steps: ALL, wild: 1, job: HAND_MIC, but: { 'spring': 2, 'high-knees': 1.6, 'velvet-arms': 0, 'frame-the-face': 0, 'raise-the-roof': 2 } },
  // Quick and impatient, already thinking about the next bar.
  francesca: { touch: touch(0.34, 0.12, 0.8, 0.7, 0.85), steps: COAT, wild: 0.8, job: KEYBOARD, but: { 'robot': 2, 'slow-circle': 0.1 } },
  // The slowest of them. She hardly leaves her spot.
  cleo: { touch: touch(0.05, 0, 0.15, 1.1, 0.6), steps: GOWN, wild: 0, most: 0.5, job: null, but: { 'velvet-arms': 2.2, 'slow-circle': 2, 'heel-digs': 0.1 } },
  // Precise, head first, a little too fast to be a person.
  vespa: { touch: touch(0.48, 0.2, 0.6, 0.7, 0.9), steps: ALL, wild: 0.7, job: null, but: { 'robot': 2.4, 'frame-the-face': 1.6, 'slow-circle': 0 } },
  // Weight low, no hurry. She never jumps.
  laguna: { touch: touch(0.05, 0.03, 0.35, 1.2, 0.5), steps: GOWN, wild: 0.2, most: 0.5, job: GUITAR, but: { 'hip-sway': 2 } },
  // A showgirl by the book, and the book is a moment ahead of her.
  coral: { touch: touch(0.2, 0.08, 0.6, 1.2, 0.7), steps: GOWN, wild: 0.3, most: 0.75, late: 0.12, job: HAND_MIC, but: { 'grand-reveal': 2, 'frame-the-face': 1.8 } },
  // Every mark is hit, a little too hard.
  vixie: { touch: touch(0.48, 0.02, 1, 0.9, 1), steps: ALL, wild: 0.9, job: null, but: { 'frame-the-face': 2, 'point-it-out': 2, 'step-touch': 2, 'slow-circle': 0 } },
  // Squash and stretch.
  blobzo: { touch: touch(0.04, 0.3, 1.6, 1.4, 0.3), steps: PUDDLE, wild: 0.8, job: null },
  // Opera. The tail follows when it is ready.
  albina: { touch: touch(0.08, 0.04, 0.25, 0.8, 0.3), steps: PUDDLE, wild: 0.1, most: 0.6, job: STAND_MIC, but: { 'grand-reveal': 2.4, 'overhead-sway': 1.6, 'robot': 0 } },
}
/** Her style with this in her hands. */
export function memberStyle(who: Member, job: Job | null = WAYS[who].job): Style {
  const way = WAYS[who], mine = SIGNATURES[who], steps = new Set(way.steps), feet = new Set(ALL)
  return { id: who, touch: way.touch, drops: [mine], ...(way.most ? { most: way.most } : {}), ...(way.late ? { late: way.late } : {}),
    likes: move => move === mine ? 1 : (feet.has(move.id) && !steps.has(move.id)) || !goesWith(job, move.id) ? 0
      : way.but?.[move.id] ?? Math.max(0.1, way.wild * move.likes.serendipity + (1 - way.wild) * move.likes.sabrina) }
}

/** One of them on stage. `job` is what she plays; left out it is her own, null leaves her hands free. */
export type Booking = { who: Member; job?: Job | null; build?: Build }

export class Performer {
  readonly who: Member
  readonly job: Job | null
  readonly dancer: Dancer
  /** From her own model, as soon as it is here. */
  build: Build
  /** How she stands, and what each hand is on, left then right, for DanceRig.solve. */
  readonly pose: Pose = atEase()
  readonly hands: [Held, Held] = freshHands()
  private readonly counts: Counts
  private readonly spare = new Float64Array(POSE_SIZE)
  private readonly busy: [number, number] = [0, 0]

  constructor({ who, job = WAYS[who].job, build = BUILD }: Booking, seed: number) {
    this.who = who; this.job = job; this.build = build
    this.dancer = new Dancer(memberStyle(who, job), seed); this.counts = new Counts(WAYS[who].touch)
  }
  /** What she is known for, now, and not only on a drop. */
  sign(start: number, level = 1) { this.dancer.flourish(start, level, SIGNATURES[this.who], false) }

  /** Once a frame, after she has danced. `much` is how much of her is performing. */
  play(count: number, size: number, much: number, deltaMs: number) {
    const { pose, hands, job, counts, spare, busy, dancer } = this
    // Between songs she stands at ease; nothing else moves her bones.
    for (let i = 0; i < pose.length; i++) pose[i] = EASE[i]! + (dancer.pose[i]! - EASE[i]!) * much
    for (const hand of hands) hand.much = 0
    if (!job) return
    counts.t = count - (dancer.style.late ?? 0)
    job.play(hands, counts, this.build, Math.min(size, dancer.style.most ?? 1))
    const frees = dancer.marking(count)?.moment.frees
    for (const side of [LEFT, RIGHT] as const) {
      // A hand lets go and comes back at the speed of a hand.
      const want = frees?.includes(side) ? 0 : 1
      busy[side] += Math.max(-deltaMs / 420, Math.min(deltaMs / 420, want - busy[side]))
      const at = busy[side], on = at * at * (3 - 2 * at) * hands[side].much
      // What is in her hand stays in it when the music stops, and hangs a little lower.
      if (hands[side].on === 'Head') hands[side].at = [hands[side].at[0] - 0.03 * (1 - much), hands[side].at[1] - 0.17 * (1 - much), hands[side].at[2] + 0.05 * (1 - much)]
      hands[side].much = on
      settleArm(pose, job, side, on, spare)
    }
    // A microphone that stands still wants a mouth that does nearly the same.
    if (job.id === 'stand-mic') {
      const near = hands[RIGHT].much
      for (const [i, keep] of [[B.px, 0.45], [B.pz, 0.4], [B.cYaw, 0.5], [B.cPitch, 0.5], [B.cRoll, 0.5], [B.hYaw, 0.5], [B.hPitch, 0.6]] as const) pose[i]! *= 1 - (1 - keep) * near
    }
  }
}

/** A lineup on one clock. The first of them leads. */
export class Band extends Company {
  readonly performers: readonly Performer[]
  constructor(lineup: readonly Booking[], seed = Math.floor(Math.random() * 2 ** 31)) {
    const performers = lineup.map((booking, i) => new Performer(booking, (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0))
    super(performers.map(p => p.dancer), seed)
    this.performers = performers
  }
  override update(sound: Resonance, reacting: boolean, deltaMs: number) {
    super.update(sound, reacting, deltaMs)
    for (const p of this.performers) p.play(this.clock.count, this.size, this.dancing, Math.max(0, Math.min(250, deltaMs || 0)))
  }
}
