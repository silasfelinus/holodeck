// What hands do at the decks (Conductor resonance-worlds t-014), written like
// the dances: poses on counts, eight to a move. What is new is that a hand can
// be kept on a control, wherever the hips take the rest of her. Everything here
// is written for whoever has the deck on her left; the other side is a mirror.
//
// The hands follow the music and the desk follows the hands. The music does not
// follow the desk: the player beside the booth is what plays it.
import { DECKS, DESK, MIXER } from './booth.ts'
import { HIP, HIP_ELBOW } from './moves.ts'
import type { Counts, Moment, Slug } from './moves.ts'
import { LEFT, RIGHT, arm, body } from './pose.ts'
import type { Pose, Side, Triple } from './pose.ts'

/** A fingertip on the desk: a place in booth space, measured from the top of the stage, the way the fingers point, and how much of the hand is there. */
export type Touch3 = { at: [number, number, number]; along: [number, number, number]; much: number }
const DOWN: Triple = [0, -0.42, 0.91]
const TOP = DESK.top + 0.025

/** Both hands, and what they do to the desk. */
export class Hands {
  readonly on: [Touch3, Touch3] = [0, 1].map(() => ({ at: [0, TOP, DESK.near], along: [...DOWN], much: 0 })) as unknown as [Touch3, Touch3]
  /** What she sets, 0 to 1, or null for what she leaves alone. `scratch` is how far she has turned her platter by hand, in radians. */
  channel: number | null = null
  knob: number | null = null
  cross: number | null = null
  scratch: number | null = null
  clear() { for (const hand of this.on) hand.much = 0; this.channel = this.knob = this.cross = this.scratch = null }
  put(side: Side, at: Triple, much = 1, along: Triple = DOWN) { const hand = this.on[side]; hand.at[0] = at[0]; hand.at[1] = at[1]; hand.at[2] = at[2]; const l = Math.hypot(...along); for (let i = 0; i < 3; i++) hand.along[i] = along[i]! / l; hand.much = Math.max(0, Math.min(1, much)) }
  /** The hand on the deck's side, on the near half of the platter, turned with it by `turn`; `lift` holds it off, in metres. */
  deck(turn = 0, lift = 0, much = 1, spins = false) {
    const a = 0.35 - turn, r = DECKS.radius * 0.72
    this.put(LEFT, [-DECKS.x + Math.sin(a) * r, TOP + 0.02 + lift, DECKS.z - Math.cos(a) * r], much, [0.12, -0.42, 0.9])
    if (spins && lift < 0.02) this.scratch = turn
  }
  /** The other hand, on her own fader, her own knob or the one across. */
  fader(value: number, much = 1, lift = 0) { this.channel = value; this.put(RIGHT, [-MIXER.channel.x, TOP + 0.02 + lift, MIXER.channel.from + (MIXER.channel.to - MIXER.channel.from) * value], much, [-0.1, -0.42, 0.9]) }
  turnKnob(value: number, much = 1) { this.knob = value; this.put(RIGHT, [-MIXER.knob.x + 0.012 * Math.sin(value * 5), TOP + 0.035, MIXER.knob.z], much, [-0.16, -0.5, 0.86]) }
  across(value: number, much = 1, lift = 0) { this.cross = value; this.put(RIGHT, [(value - 0.5) * 2 * MIXER.cross.reach, TOP + 0.02 + lift, MIXER.cross.z], much, [0, -0.5, 0.86]) }
  /** Both flat on the near edge, to lean on. */
  edge(at: number, much = 1, only: Side | null = null) { for (const [side, x] of [[LEFT, at - 0.26], [RIGHT, at + 0.26]] as const) if (only === null || only === side) this.put(side, [Math.max(-DESK.half + 0.05, x), TOP, DESK.near + 0.09], much, [side === LEFT ? 0.25 : -0.25, -0.12, 0.96]) }
  /** Goes over to other hands as far as `share`. A hand that comes from nowhere comes from where it is going. */
  toward(other: Hands, share: number) {
    for (const side of [LEFT, RIGHT] as const) {
      const into = this.on[side], next = other.on[side], a = into.much * (1 - share), b = next.much * share, part = a + b > 0 ? b / (a + b) : 0
      for (let i = 0; i < 3; i++) { into.at[i]! += (next.at[i]! - into.at[i]!) * part; into.along[i]! += (next.along[i]! - into.along[i]!) * part }
      into.much = a + b
    }
    if (share > 0.5) { this.channel = other.channel; this.knob = other.knob; this.cross = other.cross; this.scratch = other.scratch }
  }
  mirror() {
    const [a, b] = this.on, was = { at: [...a.at], along: [...a.along], much: a.much }
    Object.assign(a.at, b.at); Object.assign(a.along, b.along); a.much = b.much
    Object.assign(b.at, was.at); Object.assign(b.along, was.along); b.much = was.much
    for (const hand of this.on) { hand.at[0] *= -1; hand.along[0] *= -1 }
    if (this.scratch !== null) this.scratch *= -1
    if (this.cross !== null) this.cross = 1 - this.cross
  }
}

export type DeskMove = {
  id: string
  from: number
  to: number
  likes: Record<Slug, number>
  fast?: number
  /** `x` is where she stands, on the side this is written for. */
  draw: (p: Pose, c: Counts, h: Hands, x: number) => void
}
const nod = (p: Pose, c: Counts, much = 1) => body(p, { hPitch: 0.16 + 0.1 * much * c.down(), cPitch: 0.1 + 0.035 * much * c.down() })
const sky: Triple = [0.24, 0.9, 0.16]

/** For whoever has the set. */
export const DESK_MOVES: readonly DeskMove[] = [
  { id: 'ride-the-fader', from: 0, to: 0.85, likes: { serendipity: 0.9, sabrina: 1.1 }, draw(p, c, h) {
    // Up in steps, held, and brought back down.
    nod(p, c); body(p, { cYaw: -0.1, hYaw: -0.12, cRoll: 0.05 * c.hit([1, -1], 2), smile: 0.45 })
    h.deck(); h.fader(c.hit([0.35, 0.5, 0.65, 0.8, 0.95, 0.95, 0.7, 0.5]))
  } },
  { id: 'scratch', from: 0.35, to: 1, likes: { serendipity: 1.5, sabrina: 0.4 }, fast: 118, draw(p, c, h) {
    // Out and back, cut by the other hand; two quick ones to finish.
    const turn = c.t % 8 < 6 ? c.hit([0, 0.8, 0, -0.5]) : c.hit([0, 0.7, 0, 0.7], 0.5)
    nod(p, c, 1.4); body(p, { cPitch: 0.17, cYaw: 0.14 + 0.05 * turn, hYaw: 0.24, hRoll: 0.08, cRoll: 0.05 * turn, brow: 0.35, smile: 0.7 })
    h.deck(turn, 0, 1, true); h.across(c.hit([0.15, 0.8]))
  } },
  { id: 'sweep-the-knob', from: 0.15, to: 1, likes: { serendipity: 0.8, sabrina: 1.2 }, draw(p, c, h) {
    // One hand brings the sound up out of the desk and the other shows how high.
    const up = 0.5 - 0.5 * Math.cos(2 * Math.PI * c.t / 8)
    body(p, { cPitch: 0.1 - 0.12 * up, cRoll: -0.1 * up, hPitch: 0.1 - 0.24 * up, hYaw: 0.16 * up, cYaw: 0.06, smile: 0.4 + 0.4 * up, brow: 0.6 * up })
    arm(p, LEFT, [0.34 - 0.08 * up, -0.4 + 1.25 * up, 0.42 - 0.26 * up], [0.9, -0.4, -0.1], 0.4 - 0.6 * up)
    h.turnKnob(0.15 + 0.75 * up)
  } },
  { id: 'one-ear', from: 0, to: 0.7, likes: { serendipity: 1, sabrina: 1 }, draw(p, c, h) {
    // Listening for the next one, a hand to her ear, while the other finds the place.
    body(p, { cPitch: 0.09, cRoll: 0.06, hRoll: 0.24, hPitch: 0.12 + 0.07 * c.down(), hYaw: -0.1, cYaw: -0.05, smile: 0.25, brow: 0.3 })
    arm(p, LEFT, [0.1, 0.36, 0.2], [1, -0.35, 0.05], 0.5, 0.3, 0.12)
    h.fader(c.hit([0.2, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9, 0.9]))
  } },
  { id: 'drop-the-needle', from: 0, to: 0.9, likes: { serendipity: 1, sabrina: 0.9 }, draw(p, c, h) {
    // Held over it, down on the five, one push, and the hand leaves with a flourish.
    const down = c.hit([0, 0, 0, 0, 1, 1, 0, 0]), off = c.hit([0, 0, 0, 0, 0, 0, 1, 0.4])
    body(p, { cPitch: 0.17 - 0.12 * off, cYaw: 0.12 + 0.14 * off, hPitch: 0.24 - 0.26 * off, hYaw: 0.2 - 0.3 * off, brow: 0.6 * (1 - down), smile: 0.3 + 0.6 * off })
    arm(p, LEFT, [0.62, 0.3, 0.3], [0.7, -0.7, -0.1], 0.4)
    h.deck(0.9 * c.hit([0, 0, 0, 0, 0, 1, 1, 0]), 0.09 * (1 - down), 1 - off, true); h.fader(c.hit([0, 0, 0, 0, 0.3, 0.75, 0.95, 0.95]))
  } },
  { id: 'hand-to-the-sky', from: 0.4, to: 1, likes: { serendipity: 1.4, sabrina: 0.7 }, draw(p, c, h) {
    // On the beat over her head, and the other stays at the desk.
    const beat = c.down()
    body(p, { cRoll: -0.09, cPitch: 0.03, hPitch: -0.1 + 0.12 * beat, hYaw: 0.14, smile: 0.95, brow: 0.5 })
    arm(p, LEFT, [sky[0], sky[1] - 0.34 * beat, sky[2]], [0.9, -0.2, 0.1], 0.2)
    h.turnKnob(0.5 + 0.12 * c.hit([1, -1]))
  } },
  { id: 'lean-on-it', from: 0, to: 0.75, likes: { serendipity: 0.5, sabrina: 1.6 }, draw(p, c, h, x) {
    // Both hands flat on the edge, and her shoulders do it.
    const s = c.wave(2), look = c.hit([1, 1, 1, 1, -0.7, -0.7, -0.7, -0.7])
    body(p, { cPitch: 0.2, cYaw: 0.13 * s, hPitch: 0.0 + 0.05 * c.down(), hYaw: 0.34 * look, hRoll: 0.1 * look, smile: 0.5, brow: 0.45 })
    arm(p, LEFT, [0.3, -0.7, 0.4], [1, 0.1, -0.5], 0, 0, 0.16 * Math.max(0, s)); arm(p, RIGHT, [0.3, -0.7, 0.4], [1, 0.1, -0.5], 0, 0, 0.16 * Math.max(0, -s))
    h.edge(x)
  } },
  { id: 'this-one-is-for-you', from: 0.25, to: 1, likes: { serendipity: 1.1, sabrina: 0.9 }, draw(p, c, h) {
    // A finger along the whole floor.
    const out = c.hit([0, 1, 1, 1, 1, 1, 0.2, 0]), along = c.hit([0, 0, 0.35, 0.7, 1, 1, 0.5, 0])
    body(p, { cYaw: -0.2 + 0.4 * along, cPitch: 0.08, hYaw: -0.2 + 0.45 * along, hPitch: 0.02, smile: 0.85, brow: 0.4 * out })
    arm(p, LEFT, [-0.1 + 0.62 * along, -0.3 + 0.36 * out, 0.45 + 0.42 * out], [0.8, -0.6, -0.1], 0, 0.5 * out)
    h.fader(0.7)
  } },
  { id: 'two-hands', from: 0.3, to: 1, likes: { serendipity: 1.1, sabrina: 0.9 }, fast: 126, draw(p, c, h) {
    // One and then the other, quick and light.
    const s = c.hit([1, -1])
    nod(p, c, 1.2); body(p, { cYaw: 0.1 * s, cRoll: 0.04 * s, hYaw: 0.1 * s, smile: 0.55 })
    h.deck(0.25 * c.hit([0, 1]), 0.05 * Math.max(0, -s)); h.fader(0.62 + 0.2 * c.hit([0, 1, 0.3, 1]), 1, 0.05 * Math.max(0, s))
  } },
]
/** When the music climbs: both hands turn it up, and she goes down with it. */
export const WIND_UP: DeskMove = { id: 'wind-it-up', from: 0, to: 1, likes: { serendipity: 1, sabrina: 1 }, draw(p, c, h) {
  const shake = c.wave(0.5)
  body(p, { cPitch: 0.24 + 0.015 * shake, hPitch: 0.08, cYaw: 0.03 * shake, brow: 0.9, smile: 0.75 })
  h.deck(0.1 * shake, 0.01); h.turnKnob(Math.min(1, 0.1 + (c.t % 8) / 8))
} }
/** For whoever keeps her company. */
export const SIDE_MOVES: readonly DeskMove[] = [
  DESK_MOVES.find(m => m.id === 'lean-on-it')!,
  { id: 'watch-her-work', from: 0, to: 0.8, likes: { serendipity: 0.8, sabrina: 1.2 }, draw(p, c, h, x) {
    // A hand on her hip and one on the desk, turned to her sister.
    body(p, { cYaw: -0.32, cRoll: -0.05 * c.hit([1, -1], 2), hYaw: -0.62, hPitch: 0.06 + 0.06 * c.down(), hRoll: 0.08 * c.hit([1, -1], 2), smile: 0.7 })
    arm(p, LEFT, HIP, HIP_ELBOW); h.edge(x, 1, RIGHT)
  } },
]
/** With nothing playing. Counts go by at a walking pace. */
export const IDLES: readonly DeskMove[] = [
  { id: 'wait', from: 0, to: 1, likes: { serendipity: 1, sabrina: 1 }, draw(p, c, h, x) {
    const s = c.wave(8), look = c.hit([0, 0, 1, 1, 0.2, 0.2, -1, -1])
    body(p, { px: 0.035 * s, pRoll: -0.06 * s, cPitch: 0.12, cRoll: 0.03 * s, hYaw: 0.3 * look, hPitch: 0.02, hRoll: 0.05 * s, smile: 0.4 })
    h.edge(x)
  } },
  { id: 'tidy-the-desk', from: 0, to: 1, likes: { serendipity: 1.1, sabrina: 0.7 }, draw(p, c, h) {
    const s = c.wave(8)
    body(p, { px: -0.02 * s, cPitch: 0.15, cYaw: -0.08, hPitch: 0.26, hYaw: -0.16, hRoll: 0.06 * s, smile: 0.3 })
    arm(p, LEFT, HIP, HIP_ELBOW); h.turnKnob(0.5 + 0.16 * c.hit([0, 1, 1, 0, 0, -0.7, -0.7, 0]))
  } },
  { id: 'turn-one-by-hand', from: 0, to: 1, likes: { serendipity: 1.2, sabrina: 0.8 }, draw(p, c, h) {
    const turn = 0.5 * c.wave(8)
    body(p, { cPitch: 0.16, cYaw: 0.1, hPitch: 0.24, hYaw: 0.24, hRoll: 0.12, pRoll: 0.05, px: -0.03, smile: 0.4 })
    h.deck(turn, 0, 1, true); h.edge(-0.3, 1, RIGHT)
  } },
  { id: 'look-at-her-nails', from: 0, to: 1, likes: { serendipity: 0.1, sabrina: 1.4 }, draw(p, c, h, x) {
    // The night is young.
    const up = c.hit([0, 1, 1, 1, 1, 1, 0.2, 0]), away = c.hit([0, 0, 0, 0, 1, 1, 0, 0])
    body(p, { px: 0.05, pRoll: -0.1, cRoll: 0.07, cPitch: 0.05, hPitch: 0.2 * up - 0.2 * away, hYaw: 0.18 * up - 0.4 * away, hRoll: 0.12 * up, smile: 0.35, brow: 0.5 * away })
    arm(p, LEFT, [0.16 + 0.06 * up, -0.6 + 0.52 * up, 0.42 + 0.1 * up], [0.8, -0.9, -0.1], 0.7 * up, 0.9 * up); h.edge(x, 1, RIGHT)
  } },
]

const rise = (at: number, from: number, to: number) => { const t = Math.max(0, Math.min(1, (at - from) / (to - from))); return t * t * (3 - 2 * t) }
const held = (at: number, up: number, off: number) => rise(at, 0, up) * (1 - rise(at, off, 1))
/** What a visitor gets: hello, thanks for dancing, and see you. */
export type Greeting = 'hello' | 'cheer' | 'bye'
export const GREETINGS: Record<Greeting, Record<Slug, Moment>> = {
  hello: {
    serendipity: { id: 'big-wave', counts: 5, likes: { serendipity: 1, sabrina: 0 }, draw(p, at, c) {
      const wave = Math.sin(2 * Math.PI * c.t * 1.1)
      body(p, { cRoll: -0.12, cPitch: -0.02, hRoll: 0.16, hPitch: -0.03, smile: 1, brow: 0.8, py: -0.02 + 0.012 * wave })
      arm(p, LEFT, [0.42 + 0.17 * wave, 0.82, 0.18], [0.9, -0.4, 0], 0.1, 0.35 * wave)
      return held(at, 0.16, 0.8)
    } },
    sabrina: { id: 'slow-hello', counts: 6, likes: { serendipity: 0, sabrina: 1 }, draw(p, at) {
      // Two fingers from her brow, and a look that stays a little longer.
      const out = rise(at, 0.34, 0.56)
      body(p, { cRoll: -0.06, cYaw: 0.12 * out, hRoll: 0.18, hPitch: 0.1 - 0.16 * out, hYaw: 0.06, smile: 0.5 + 0.35 * out, brow: 0.7 * out })
      arm(p, LEFT, [0.08 + 0.42 * out, 0.4 + 0.12 * out, 0.34 + 0.3 * out], [1, -0.4, 0], 0.3 * out, 0.5)
      return held(at, 0.22, 0.78)
    } },
  },
  cheer: {
    serendipity: { id: 'yes-you', counts: 6, likes: { serendipity: 1, sabrina: 0 }, draw(p, at, c) {
      const beat = c.down()
      body(p, { cPitch: -0.04 + 0.06 * beat, hPitch: -0.04 + 0.08 * beat, smile: 1, brow: 0.9, py: -0.03 - 0.03 * beat })
      for (const side of [LEFT, RIGHT] as const) arm(p, side, [0.3 - 0.36 * beat, 0.86, 0.3], [0.95, -0.1, 0.1], 0.3)
      return held(at, 0.14, 0.84)
    } },
    sabrina: { id: 'very-good', counts: 6, likes: { serendipity: 0, sabrina: 1 }, draw(p, at, c) {
      const clap = c.hit([0, 1])
      body(p, { cYaw: 0.16, cRoll: 0.05, hRoll: 0.2, hPitch: -0.04 + 0.05 * clap, smile: 0.85, brow: 0.6 })
      for (const side of [LEFT, RIGHT] as const) arm(p, side, [0.12 - 0.3 * clap, 0.16 + (side === LEFT ? 0.05 : 0), 0.58], [0.9, -0.6, 0], 0.4)
      return held(at, 0.16, 0.82)
    } },
  },
  bye: {
    serendipity: { id: 'both-hands-goodbye', counts: 5, likes: { serendipity: 1, sabrina: 0 }, draw(p, at, c) {
      const wave = Math.sin(2 * Math.PI * c.t * 1.2)
      body(p, { hRoll: 0.12 * wave, hPitch: -0.05, smile: 0.9, brow: 0.6 })
      arm(p, LEFT, [0.4 + 0.12 * wave, 0.72, 0.3], [0.9, -0.4, 0], 0.1, 0.3 * wave); arm(p, RIGHT, [0.4 - 0.12 * wave, 0.72, 0.3], [0.9, -0.4, 0], 0.1, -0.3 * wave)
      return held(at, 0.16, 0.8)
    } },
    sabrina: { id: 'fingertips', counts: 5, likes: { serendipity: 0, sabrina: 1 }, draw(p, at) {
      const out = rise(at, 0.3, 0.6)
      body(p, { cRoll: 0.06, hRoll: 0.2, hPitch: 0.06 - 0.12 * out, smile: 0.7, brow: 0.3 })
      arm(p, LEFT, [0 + 0.24 * out, 0.12 + 0.12 * out, 0.42 + 0.34 * out], [0.8, -0.8, 0], 0.7 - 1.1 * out)
      return held(at, 0.22, 0.76)
    } },
  },
}
