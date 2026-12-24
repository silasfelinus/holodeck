// A stand-in trainee, for finding out whether a shift can be got through. This one has a mouse
// and knows nothing: it goes where it is pointed, does what it is shown, and repeats the
// tunes it hears. If it can finish, the hints are enough. It can also be let loose for a
// while first, to make as much of a mess as somebody with a mouse can.
import type { Bare, Game, Heard, PointerIn } from './game.ts'
import { Dice, about, add, dist, facing, len, mix3, scale, slerp, still, sub, turn, unit, within } from './math.ts'
import type { Quat, Vec3 } from './math.ts'
import { BLOOM } from './places.ts'
import { hook } from './ward.ts'
import { SCALE } from './game.ts'
import { KEYS, TIP, TOOLS } from './tools.ts'
import type { Tool } from './tools.ts'

export type Frame = { eyes: Vec3; look: Vec3; pointer: PointerIn }
export const EYES: Vec3 = [0, 1.55, -0.35]
type Place = Vec3 | (() => Vec3)
const of = (p: Place): Vec3 => typeof p === 'function' ? p() : p
export class Trainee {
  readonly game: Game; private readonly dice: Dice; private aimed: Vec3 = [0, 0, 1]; private down = false; private bare: Bare = 'tickle'; eyes: Vec3 = [...EYES]
  /** Tunes heard, by who hummed them. */
  readonly tunes: Record<string, number[]> = {}; private last: Record<string, number> = {}
  readonly log: string[] = []; time = 0
  constructor(game: Game, seed = 1) { this.game = game; this.dice = new Dice(seed) }
  get frame(): Frame { return { eyes: this.eyes, look: this.aimed, pointer: { from: this.eyes, ahead: this.aimed, down: this.down, bare: this.bare } } }
  /** One frame of the game, at sixty a second. Hands back what was heard. */
  private *wait(frames: number, at?: Place): Generator<void> { for (let i = 0; i < frames; i++) { if (at) this.aimed = unit(mix3(this.aimed, unit(sub(of(at), this.eyes)), 0.35)); yield } }
  private *over(at: Place): Generator<void> { for (let i = 0; i < 40; i++) { const to = unit(sub(of(at), this.eyes)); if (dist(this.aimed, to) < 0.004) return; this.aimed = unit(mix3(this.aimed, to, 0.4)); yield } }
  private *click(at: Place, bare: Bare = 'stimulate'): Generator<void> { this.bare = bare; yield* this.over(at); this.down = true; yield* this.wait(3, at); this.down = false; yield* this.wait(8, at) }
  private *press(at: Place, seconds: number, bare: Bare = 'tickle', until?: () => boolean): Generator<void> { this.bare = bare; yield* this.over(at); this.down = true; for (let i = 0; i < seconds * 60 && !until?.(); i++) { this.aimed = unit(sub(of(at), this.eyes)); yield } this.down = false; yield* this.wait(6) }
  private *drag(from: Place, to: Place, seconds: number, until: () => boolean): Generator<void> { this.bare = 'pull'; yield* this.over(from); this.down = true; yield* this.wait(3, from); for (let i = 0; i < seconds * 60 && !until(); i++) { this.aimed = unit(mix3(this.aimed, unit(sub(of(to), this.eyes)), 0.08)); yield } this.down = false; yield* this.wait(10) }
  private *take(tool: Tool): Generator<void> {
    const g = this.game, t = g.tools[TOOLS.indexOf(tool)]!
    for (let tries = 0; tries < 6 && !g.holding(tool); tries++) { if (g.mouse.held) { g.putBack(); yield* this.wait(50) } if (t.where === 'stolen') { yield* this.wait(30); return } yield* this.click(() => t.where === 'hatch' || t.where === 'tray' ? t.at : [t.at[0], t.at[1], t.at[2]]); yield* this.wait(6) }
  }
  private hear() {
    for (const h of this.game.heard) if (h.what.startsWith('hum-')) { const who = h.what.slice(4), n = SCALE.indexOf(h.note as 0) + 1; if (this.time - (this.last[who] ?? -9) > 1.4) this.tunes[who] = []; (this.tunes[who] ??= []).push(n); this.last[who] = this.time }
  }
  /** Goes by the hints alone. */
  *follow(): Generator<void> {
    const g = this.game; let step = ''
    while (g.shift.step !== 'party') {
      if (g.shift.step !== step) { step = g.shift.step; this.log.push(`${this.time.toFixed(0)}s ${step}`) }
      const h = g.hintSpot(); if (!h) { yield* this.wait(10); continue }
      const at = () => g.shift.step === step ? g.hintSpot()?.at ?? h.at : h.at
      if (h.tool && !g.holding(h.tool)) { yield* this.take(h.tool); continue }
      if (!h.tool && h.how !== 'put' && g.mouse.held) { g.putBack(); yield* this.wait(40); continue }
      if (!h.tool && h.how === 'put' && g.mouse.held?.kind === 'tool') { g.putBack(); yield* this.wait(40); continue }
      const same = () => g.shift.step !== step
      if (h.setting) { for (let i = 0; i < 3 && g.tools[1]!.works.setting !== h.setting; i++) { g.switch_(); yield* this.wait(10) } }
      if (h.how === 'play') { const who = step === 'scale' ? 'dennis' : step === 'tune' ? 'egg' : 'mother', want = step === 'scale' ? 8 : step === 'tune' ? 3 : 4; for (let i = 0; i < 60 * 14 && !((this.tunes[who]?.length ?? 0) >= want && this.time - this.last[who]! > 0.8); i++) yield; for (const n of this.tunes[who]?.slice(0, want) ?? []) { g.play(n); yield* this.wait(16) } this.tunes[who] = []; yield* this.wait(20); continue }
      if (h.to) { yield* this.drag(at, () => h.to!, 5, () => !g.mouse.held); continue }
      if (h.how === 'put' && !h.tool) { const had = !!g.mouse.held; if (had && step === 'pour') yield* this.press(at, 4, 'pull', same); else yield* this.click(at, 'pull'); yield* this.wait(had ? 20 : 6); continue }
      if (h.how === 'tickle' || h.how === 'pull') yield* this.press(at, 2.5, h.how, same); else yield* this.click(at, h.how === 'punch' ? 'punch' : 'stimulate')
      yield* this.wait(12)
    }
    this.log.push(`${this.time.toFixed(0)}s party`)
  }
  /** Does anything at all to everything. */
  *mischief(seconds: number): Generator<void> {
    const g = this.game, bares: readonly Bare[] = ['stimulate', 'pull', 'tickle', 'punch'], end = this.time + seconds
    while (this.time < end) {
      const spots = g.everything(), spot = spots[this.dice.below(spots.length)]!, bare = bares[this.dice.below(4)]!, what = this.dice.next(), at: Place = () => spot.at
      if (what < 0.12) g.putBack(); else if (what < 0.22) g.switch_(); else if (what < 0.30 && g.holding('resonator')) { for (let i = 0; i < 6; i++) { g.play(1 + this.dice.below(8)); yield* this.wait(8) } }
      else if (what < 0.62) yield* this.click(at, bare); else if (what < 0.82) yield* this.press(at, this.dice.between(0.2, 2), bare); else { const other = spots[this.dice.below(spots.length)]!; yield* this.drag(at, () => other.at, this.dice.between(0.3, 1.4), () => false) }
    }
    this.down = false; g.putBack(); yield
  }
  /** Plays until the script ends or patience does. True if it ended. */
  run(script: Generator<void>, seconds: number, each?: (heard: readonly Heard[]) => void): boolean {
    const end = this.time + seconds
    while (this.time < end) { if (script.next().done) return true; this.game.heard.length = 0; this.game.felt.length = 0; this.game.update(1 / 60, this.frame); this.time += 1 / 60; this.hear(); each?.(this.game.heard) }
    return false
  }
}

/** Another, in a headset: two hands, and legs to go where they do not reach. */
export class Surgeon {
  readonly game: Game; private readonly dice: Dice; eyes: Vec3 = [0, 1.6, 0]; time = 0; readonly log: string[] = []
  readonly right = grip('right', [0.25, 1.1, 0.35]); readonly left = grip('left', [-0.25, 1.1, 0.35])
  readonly tunes: Record<string, number[]> = {}; private last: Record<string, number> = {}
  /** How far from where the shift began it ever had to stand. */
  strayed = 0
  constructor(game: Game, seed = 1) { this.game = game; this.dice = new Dice(seed) }
  private get frame() { return { eyes: this.eyes, look: unit(sub(this.right.at, this.eyes)), hands: [this.left, this.right] } }
  private hear() { for (const h of this.game.heard) if (h.what.startsWith('hum-')) { const who = h.what.slice(4), n = SCALE.indexOf(h.note as 0) + 1; if (this.time - (this.last[who] ?? -9) > 1.4) this.tunes[who] = []; (this.tunes[who] ??= []).push(n); this.last[who] = this.time } }
  private step() { const mid = scale(add(this.left.at, this.right.at), 0.5); for (const h of [this.right, this.left]) { const off = sub(h.at, [this.eyes[0], h.at[1], this.eyes[2]]), far = Math.hypot(off[0], off[2]); if (far > 0.68) { const k = (far - 0.68) / far; this.eyes = [this.eyes[0] + off[0] * k, 1.6, this.eyes[2] + off[2] * k]; const other = h === this.right ? this.left : this.right; other.at = add(other.at, [off[0] * k, 0, off[2] * k]) } } void mid; this.strayed = Math.max(this.strayed, Math.hypot(this.eyes[0], this.eyes[2])) }
  private *wait(frames: number): Generator<void> { for (let i = 0; i < frames; i++) yield }
  /** The hand goes there, at the pace of a hand. */
  private *go(h: HandIn2, to: Place, turned: Readonly<Quat> = still, speed = 1.0, most = 4): Generator<void> { for (let i = 0; i < most * 60; i++) { const off = sub(of(to), h.at), far = len(off); h.turn = slerp(h.turn, turned as Quat, 0.2); if (far < 0.006) return; h.at = add(h.at, scale(off, Math.min(1, speed / 60 / far))); yield } }
  /** The end of what is in the right hand, there. */
  private *tip(end: Vec3, to: Place, turned: Readonly<Quat>): Generator<void> { yield* this.go(this.right, () => sub(of(to), turn(turned, end)), turned) }
  private *hang(): Generator<void> { const h = this.game.right.held; if (h?.kind === 'tool') yield* this.go(this.right, hook(h.tool.index), still, 1.6); this.right.grip = false; this.right.trigger = false; yield* this.wait(8) }
  private *take(tool: Tool): Generator<void> { const g = this.game, t = g.tools[TOOLS.indexOf(tool)]!; if (g.right.held) yield* this.hang(); yield* this.wait(34); if (t.where === 'stolen') return; yield* this.go(this.right, () => sub(t.at, [0, 0, 0]), still, 1.4); this.right.grip = true; yield* this.wait(6); if (!g.holding(tool)) { this.right.grip = false; yield* this.wait(10) } }
  private *grab(h: HandIn2, at: Place): Generator<void> { h.grip = false; yield* this.wait(3); yield* this.go(h, () => add(of(at), [0, 0, -0.06]), still, 1.6, 2.5); h.grip = true; yield* this.wait(4) }
  *follow(): Generator<void> {
    const g = this.game, r = this.right; let step = ''
    while (g.shift.step !== 'party') {
      if (g.shift.step !== step) { step = g.shift.step; this.log.push(`${this.time.toFixed(0)}s ${step}`) }
      const h = g.hintSpot(); if (!h) { yield* this.wait(10); continue }
      const at = () => g.shift.step === step ? g.hintSpot()?.at ?? h.at : h.at, same = () => g.shift.step !== step, held = g.right.held
      if (h.tool && !g.holding(h.tool)) { yield* this.take(h.tool); continue }
      if (!h.tool && held?.kind === 'tool') { yield* this.hang(); continue }
      if (h.setting) for (let i = 0; i < 3 && g.tools[1]!.works.setting !== h.setting; i++) { yield* this.go(r, [this.eyes[0] + 0.1, 1.2, this.eyes[2] + 0.3]); r.trigger = true; yield* this.wait(3); r.trigger = false; yield* this.wait(6) }
      if (h.how === 'play') {
        const who = step === 'scale' ? 'dennis' : step === 'tune' ? 'egg' : 'mother', want = step === 'scale' ? 8 : step === 'tune' ? 3 : 4; yield* this.go(r, [this.eyes[0] + 0.1, 1.2, this.eyes[2] + 0.35])
        for (let i = 0; i < 60 * 14 && !((this.tunes[who]?.length ?? 0) >= want && this.time - this.last[who]! > 0.8); i++) yield
        for (const n of this.tunes[who]?.slice(0, want) ?? []) { const bulb = () => sub(within(g.tools[6]!, KEYS[n - 1]!), [0, 0, 0.12]); yield* this.go(this.left, () => add(bulb(), [0, 0, -0.08]), still, 1.6); yield* this.go(this.left, bulb, still, 1.0); yield* this.wait(3); yield* this.go(this.left, () => add(bulb(), [0, 0, -0.08]), still, 1.6) }
        this.tunes[who] = []; yield* this.wait(20); continue
      }
      if (h.tool) {
        const way = facing(unit(sub(h.at, [this.eyes[0], this.eyes[1] - 0.35, this.eyes[2]]))), end: Vec3 = h.tool === 'grabulator' ? [0, 0.03, 0.10 + g.tools[4]!.works.long] : h.tool === 'encourager' ? [0, 0.03, 0.17] : TIP[h.tool]
        yield* this.tip(end, at, way)
        if (h.tool === 'speculator') { r.trigger = true; yield* this.wait(4); r.trigger = false; r.grip = !!g.right.held }
        else if (h.tool === 'tickle') { for (let i = 0; i < 150 && !same(); i++) { r.at = add(r.at, [0.006 * Math.sin(i * 0.4), 0, 0]); yield } }
        else if (h.tool === 'grabulator' && step === 'egg') { r.trigger = true; yield* this.wait(5); for (let i = 0; i < 60 && !same(); i++) { r.at = add(r.at, turn(way, [0, 0, -0.007])); yield } r.trigger = false }
        else if (h.tool === 'extractoplasm') { r.trigger = true; yield* this.wait(8); r.trigger = false; yield* this.wait(34) }
        else { r.trigger = true; yield* this.wait(5); r.trigger = false; yield* this.wait(8) }
        if (!g.right.held) r.grip = false
        yield* this.wait(10); continue
      }
      if (h.how === 'stimulate') { if (step === 'open') { yield* this.grab(r, at); r.grip = false; yield* this.wait(6) } else { yield* this.go(r, () => add(at(), [0, 0, -0.2])); yield* this.go(r, () => add(at(), [0, 0, -0.06]), still, 0.5); yield* this.wait(10) } continue }
      if (h.how === 'tickle') { yield* this.go(r, () => add(at(), [0, 0, -0.06])); for (let i = 0; i < 150 && !same(); i++) { r.at = add(r.at, [0.010 * Math.sin(i * 0.4), 0, 0]); yield } continue }
      if (h.how === 'pull') {
        yield* this.grab(r, at)
        if (step === 'twist') { for (let i = 0; i < 80 && !same(); i++) { r.turn = about([0, 1, 0], i * 0.03); yield } }
        else if (h.to) { yield* this.go(r, h.to, still, 1.2); for (let i = 0; i < 120 && !same() && g.right.held; i++) yield }
        else for (let i = 0; i < 40 && !same(); i++) yield
        r.grip = false; yield* this.wait(8); continue
      }
      // Something from here to there.
      if (!held) { yield* this.grab(r, at); if (!g.right.held) { r.grip = false; yield* this.wait(4) } continue }
      if (step === 'pour') { const over = about([1, 0, 0], 1.75); yield* this.go(r, () => sub(add(BLOOM, [0.05, 0.42, -0.36]), turn(still, [-0.2, -0.22, 0.06])), still, 1.0); yield* this.go(r, () => sub(add(BLOOM, [0.03, 0.25, -0.34]), turn(over, [-0.2, -0.22, 0.06])), over, 0.8); for (let i = 0; i < 260 && !same(); i++) yield; r.grip = false; continue }
      if (step === 'load') { yield* this.go(r, () => add(at(), [0.1, 0.3, 0.2]), still, 1.0, 3); for (let i = 0; i < 400 && !same(); i++) yield; r.grip = false; continue }
      yield* this.go(r, () => add(at(), [0, 0.02, -0.1]), still, 1.4, 3); r.grip = false; yield* this.wait(14)
    }
    this.log.push(`${this.time.toFixed(0)}s party`)
  }
  /** Flails. */
  *mischief(seconds: number): Generator<void> {
    const g = this.game, end = this.time + seconds
    while (this.time < end) {
      const h = this.dice.next() < 0.5 ? this.left : this.right, spots = g.everything(), spot = spots[this.dice.below(spots.length)]!
      if (this.dice.next() < 0.45) h.grip = !h.grip
      yield* this.go(h, () => spot.at, about([this.dice.between(-1, 1), this.dice.between(-1, 1), 0.2], this.dice.between(0, 1.2)), this.dice.between(0.5, 4), 1.2)
      if (this.dice.next() < 0.5) { h.trigger = true; yield* this.wait(this.dice.below(30) + 2); h.trigger = false }
      if (this.dice.next() < 0.3) { for (let i = 0; i < 20; i++) { h.at = add(h.at, [0.02 * Math.sin(i), 0.02 * Math.cos(i * 1.3), 0]); yield } }
    }
    for (const h of [this.left, this.right]) { h.grip = false; h.trigger = false } yield* this.wait(10)
  }
  run(script: Generator<void>, seconds: number, each?: (heard: readonly Heard[]) => void): boolean {
    const end = this.time + seconds
    while (this.time < end) { if (script.next().done) return true; this.step(); this.game.heard.length = 0; this.game.felt.length = 0; this.game.update(1 / 60, this.frame); this.time += 1 / 60; this.hear(); each?.(this.game.heard) }
    return false
  }
}
type HandIn2 = { id: 'left' | 'right'; at: Vec3; turn: Quat; grip: boolean; trigger: boolean }
const grip = (id: 'left' | 'right', at: Vec3): HandIn2 => ({ id, at, turn: [0, 0, 0, 1], grip: false, trigger: false })
