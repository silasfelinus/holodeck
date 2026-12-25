// What the plankton makes of somebody's hands (Conductor resonance-worlds t-011, t-019). The
// ribbons, sparks and spirals of every world (motionMagic.ts) are here too; this is the sea's own
// answer beside them, with the specks that drift there already, so that it adds no drawing:
// they stream to hands held together and burst from them, turn in a whirl where a circle was
// drawn, and run out in a ring before a push. A pointed finger leads a school. Pure: the
// rack hands it what the shared recogniser saw, and abyssShaders.ts draws the numbers.
import { aimPoint, handColor } from '../resonance/motionEffects.ts'
import { defineEffect } from '../resonance/effects.ts'
import type { EffectFrame, EffectRack } from '../resonance/effects.ts'
import type { WorldColor } from '../resonance/worldColor.ts'
import type { Palette, Rgb } from '../resonance/color.ts'
import { smooth } from '../space-couch/sculpt.ts'
import type { Vec3 } from './plan.ts'

export const SEA_FOLLOWS_HANDS = defineEffect({
  id: 'abyss-sea-follows-hands', label: 'Plankton streams to two hands held together and bursts from them, whirls where a circle was drawn, and runs before a push; a school goes where a finger points',
  follows: 'Hands: together, apart, round, and pointing.', channels: { still: { mix: { still: 1 } } }, cost: { draws: 0, triangles: 0, particles: 0 },
})
/** Seconds that each lasts, and then takes until its specks are back where they drifted. */
export const BURST_LIFE = 2.6, RING_LIFE = 2.2, WHIRL_LIFE = 11, BACK = 0.9
/** How far off a finger leads a school. */
const LEADS = 6
export type SeaGesture = 'gather' | 'burst' | 'whirl' | 'ring' | 'lead'
const gone = () => ({ at: [0, -99, 0] as Vec3, age: Infinity, strength: 0 })

export class SeaHands {
  /** Where specks gather, and how many of those that do have come, 0 to 1. */
  readonly pull = { at: [0, -99, 0] as Vec3, amount: 0 }
  readonly burst = gone()
  readonly ring = { ...gone(), way: [0, 0, 1] as Vec3 }
  /** `turn`: how far round it is, in radians; it slows as it goes. */
  readonly whirl = { ...gone(), way: [0, 1, 0] as Vec3, radius: 1, amount: 0, turn: 0 }
  readonly tone: Rgb = [0.6, 1, 0.94]
  /** Where a finger leads, in the sanctuary's own metres. */
  lead: Vec3 | null = null
  readonly did: Partial<Record<SeaGesture, number>> = {}
  /** Reduced flashing: nothing begins at once. */
  soft = false
  private readonly origin: Vec3
  private readonly colors: Pick<WorldColor, 'voices' | 'amount'>
  private readonly palette: () => Palette
  private away: (() => void) | null = null
  private clock = 0
  private power = 0
  private holding = false
  constructor(origin: Vec3, colors: Pick<WorldColor, 'voices' | 'amount'>, palette: () => Palette) { this.origin = origin; this.colors = colors; this.palette = palette }

  listen(rack: EffectRack, on: boolean) {
    if (on && !this.away) this.away = rack.mount(SEA_FOLLOWS_HANDS, frame => this.step(frame))
    else if (!on && this.away) { this.away(); this.away = null; this.reset() }
  }
  private here([x, y, z]: readonly [number, number, number]): Vec3 { return [x - this.origin[0], y - this.origin[1], z - this.origin[2]] }
  private say(gesture: SeaGesture) { this.did[gesture] = (this.did[gesture] ?? 0) + 1 }
  private step({ motion, profile: { reacting, strength, settings }, deltaMs }: EffectFrame) {
    const dt = deltaMs / 1000, { me } = motion, { pull, burst, ring, whirl } = this, mine = motion.marks.filter(m => m.who === 'me'), on = reacting
    this.clock += deltaMs; this.soft = settings.soft; this.power = on && settings.motion > 0 ? Math.min(1, 0.3 + strength) : 0
    burst.age += dt; ring.age += dt; whirl.age += dt
    const wear = (side: 'left' | 'right', at: readonly [number, number, number]) => { const tone = handColor(settings.handColor, side, at as [number, number, number], me.eyes, me.yaw, this.colors, this.palette(), this.clock); for (let i = 0; i < 3; i++) this.tone[i] = tone[i]! }
    // What was thrown is gone from between them, though the hands are only just parting.
    const holds = on && settings.sparks && burst.age > 0.8 ? me.levels.gather * (0.3 + 0.7 * me.charge) * Math.min(1, strength * 1.3) : 0
    if (holds > 0.05) { pull.at = this.here(me.middle); if (!this.holding) { wear('right', me.middle); this.say('gather') } }
    this.holding = holds > (this.holding ? 0.01 : 0.05)
    pull.amount += (holds - pull.amount) * (1 - Math.exp(-dt / (holds > pull.amount ? 0.35 : 0.9))); if (pull.amount < 0.004 && holds < 0.004) pull.amount = 0
    for (const mark of on ? mine : []) {
      if (mark.kind === 'apart' && settings.fields) { Object.assign(burst, { at: this.here(mark.at), age: 0, strength: mark.strength * strength }); pull.amount = 0; this.say('burst') }
      if (mark.kind === 'circle' && settings.spirals) {
        // Out beyond the hand, where whoever drew it sees all of it. Drawn again where one turns already, it grows and goes on.
        const way = mark.at.map((v, i) => v - me.eyes[i]!), long = Math.hypot(...way) || 1, radius = Math.max(0.8, mark.radius * 3.6), at = this.here(mark.at.map((v, i) => v + way[i]! / long * radius * 1.7) as Vec3)
        const near = whirl.amount > 0.1 && Math.hypot(...at.map((v, i) => v - whirl.at[i]!)) < 1.6
        // It opens toward them, whichever way about they drew it.
        const sign = mark.normal[0] * way[0]! + mark.normal[1] * way[1]! + mark.normal[2] * way[2]! > 0 ? -1 : 1
        Object.assign(whirl, { at, way: mark.normal.map(v => v * sign), age: 0, strength, radius: Math.min(2.6, near ? whirl.radius * 1.2 : radius) }); wear(mark.side, mark.at); this.say('whirl')
      }
    }
    const turns = whirl.age < WHIRL_LIFE ? whirl.strength * smooth(WHIRL_LIFE, WHIRL_LIFE - 3, whirl.age) : 0
    whirl.amount += (turns - whirl.amount) * (1 - Math.exp(-dt / 0.7)); if (whirl.amount < 0.004 && !turns) whirl.amount = 0
    whirl.turn = (whirl.turn + dt * (0.6 + 1.7 * whirl.amount)) % (Math.PI * 2000)
    const to = on && settings.guides ? aimPoint(me, LEADS) : null
    if (to && !this.lead) this.say('lead')
    this.lead = to && this.here(to)
  }
  /** A push sends a ring; what a push is, handMagic.ts says. */
  push(at: Vec3, way: Vec3) { if (this.power) { Object.assign(this.ring, { at: [...at], way: [...way], age: 0, strength: this.power }); this.say('ring') } }
  reset() { this.pull.amount = this.whirl.amount = 0; for (const one of [this.burst, this.ring, this.whirl]) { one.age = Infinity; one.strength = 0 }; this.holding = false; this.lead = null }
}
/** Metres that what was thrown has gone, and how brightly it still shines. */
export const flungAt = (age: number) => 4.4 * (1 - Math.exp(-age * 1.15))
export const flungLit = (age: number, soft = false) => age < BURST_LIFE ? smooth(0, soft ? 0.7 : 0.05, age) * (1 - age / BURST_LIFE) ** 1.2 : 0
/** How far before the hand a ring is, and how wide. */
export const ringGoes = (age: number) => 6.5 * (1 - Math.exp(-age * 0.8))
export const ringWide = (age: number) => 0.16 + 1.5 * (1 - Math.exp(-age * 0.75))
export const ringLit = (age: number, soft = false) => age < RING_LIFE ? smooth(0, soft ? 0.7 : 0.06, age) * (1 - age / RING_LIFE) : 0
/** 1 while specks drift as ever, 0 while they are somebody's, and back again after. */
export const drifting = (age: number, life: number) => age > life + BACK ? 1 : smooth(life, life + BACK, age)
