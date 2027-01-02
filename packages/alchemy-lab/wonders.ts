// What the laboratory does that no recipe asks for: the portrait that will not sit still, what
// is behind it, the four who have moved in, the light that goes by, and three globes that change
// the whole room. What sets each off and what it says are Kind Robots' (rules/secrets.ts); where
// it is, in this tower, is here. No engine and no clock of its own, like the rest of the game.
import { PAGE, ballAt, boardAt } from './lab.ts'
import type { Laboratory } from './lab.ts'
import { LAB, along } from './plan.ts'
import type { Vec3 } from './plan.ts'
import { FAMILIARS, FIGURES, SPELLS, SPELL_WORDS, familiarsOf, secretOf, secretsDue, spellStrength } from './rules/secrets.ts'
import type { Familiar, Figure, Spell } from './rules/secrets.ts'

/** Over the door, behind whoever stands at the cauldron. */
export const PORTRAIT = { at: along(6, LAB.apothem - 0.17, 0, 2.31), wide: 0.42, high: 0.54, side: 6 } as const
export const POSES = ['Somebody in a heavy coat, sitting up straight.', 'Somebody in a heavy coat, fast asleep.', 'Somebody in a heavy coat, having tea.', 'Somebody in a heavy coat, holding up a globe.', 'An empty chair, and a hat.'] as const
/** Where each of them has settled, and which way it looks. `reach` is how big it is to a hand or a ray. */
export const PERCHES: Readonly<Record<Familiar, { at: Vec3; yaw: number; reach: number }>> = {
  cat: { at: [0.98, 0, 0.62], yaw: Math.PI + 0.55, reach: 0.2 },
  frog: { at: [-0.58, 0.085, -0.33], yaw: Math.PI - 0.54, reach: 0.13 },
  bat: { at: [1.18, 2.47, 0.32], yaw: Math.PI + 0.7, reach: 0.15 },
  bird: { at: [PAGE.at[0] + PAGE.up[0] * 0.285, PAGE.at[1] + PAGE.up[1] * 0.285, PAGE.at[2] + PAGE.up[2] * 0.285], yaw: -0.98 + Math.PI, reach: 0.1 },
}
/** Where all of this is in one room. Somebody's own room may have nowhere to hang a portrait. */
export type Nook = {
  portrait: { at: Vec3; /** The way somebody looks who faces it. */ yaw: number; wide: number; high: number } | null
  perches: Readonly<Record<Familiar, { at: Vec3; yaw: number; reach: number }>>
  /** The round that the light makes, and the floor below it. */
  light: { out: number; floor: number }
  /** A point of a figure overhead, by its own right and up, from -1 to 1; the tower's ceiling unless it is said. */
  sky?(figure: number, x: number, y: number): Vec3
  /** How far about it snows, from where, and down to what. */
  snow?: { out: number; top: number; floor: number }
  /** Where one of the spots from a ball of mirrors falls just now, in a room whose own walls nobody paints. */
  mirror?(spot: number, time: number): Vec3 | null
  /** Who is not to be seen just now. */
  hidden?: ReadonlySet<Familiar>
}
export const TOWER_NOOK: Nook = { portrait: { at: PORTRAIT.at, yaw: Math.PI, wide: PORTRAIT.wide, high: PORTRAIT.high }, perches: PERCHES, light: { out: 1.75, floor: 0 } }
/** Twelve figures on the twelve sides of the ceiling, and two nearer its crown. */
export const SKY: readonly { figure: Figure; side: number; out: number; size: number }[] = FIGURES.map((figure, i) => i < 12 ? { figure, side: i, out: 2.3, size: 0.33 } : { figure, side: i === 12 ? 0 : 6, out: 1.42, size: 0.2 })

export type Curio = { kind: 'portrait' } | { kind: 'pet'; pet: Familiar } | { kind: 'wisp' }
export type Wonder = { kind: 'say'; line: string; more: string } | { kind: 'sound'; sound: 'page' | 'nothing' | 'visitor' | 'secret' | Familiar | Spell } | { kind: 'page'; id: string; name: string } | { kind: 'spell'; spell: Spell; seconds: number } | { kind: 'open' }

/** How long it has to be out of sight before it dares. */
const UNSEEN = 2.5, FIRST_LIGHT = 150, NEXT_LIGHT = 330, MIDNIGHT = 8, PASSES = 18, OPEN_FOR = 14, STIRS = 7
/** Seconds of proper shaking. */
const SHAKEN = 1.1

export class Wonders {
  readonly news: Wonder[] = []
  pose = 0
  /** 0 when the portrait hangs flat, 1 when it has swung aside. */
  open = 0
  /** How far along its way the light is, from 0 to 1, or nobody. */
  light: number | null = null
  happy: { pet: Familiar; t: number } | null = null
  private opened = 0; private unseen = 0; private remembered: number | null = null; private next: number | null = null
  private readonly greeted = new Set<Familiar>(); private readonly cast = new Map<Spell, number>(); private shaken = 0; private stirs = 0
  nook: Nook
  private readonly lab: Laboratory; private readonly chance: () => number
  /** What the room has seen: nothing that the cauldron is still about to show. */
  private readonly known: ReadonlySet<string>

  constructor(lab: Laboratory, chance: () => number = Math.random, nook: Nook = TOWER_NOOK) { this.lab = lab; this.nook = nook; this.chance = chance; this.known = { has: (id: string) => lab.known(id) } as ReadonlySet<string> }
  private get keeper() { return this.lab.keeper }
  get company(): Familiar[] { const { hidden } = this.nook, all = familiarsOf(this.known); return hidden?.size ? all.filter(pet => !hidden.has(pet)) : all }
  get sky(): string[] { return FIGURES.filter(f => this.known.has(f.id)).map(f => f.id) }
  private find(id: string) { const secret = secretOf(id); if (secret && this.keeper.secret(id)) this.news.push({ kind: 'page', id, name: secret.name }, { kind: 'sound', sound: 'secret' }) }
  private say(line: string, more = '') { this.news.push({ kind: 'say', line, more }) }

  /** Where the light is just now: half way round the room, over their heads and back down. */
  lightAt(t = this.light): Vec3 | null { if (t === null || t < 0) return null; const a = -1.9 + t * 3.8, { out, floor } = this.nook.light; return [Math.sin(a) * out, floor + 1.55 + 0.28 * Math.sin(t * 17) + 0.5 * Math.sin(t * Math.PI), Math.cos(a) * out] }

  // ---- What can be pointed at
  aim(from: Vec3, way: Vec3): { target: Curio; far: number } | null {
    let best: { target: Curio; far: number } | null = null
    const see = (far: number | null, target: Curio) => { if (far !== null && far < (best?.far ?? 12)) best = { target, far } }
    const light = this.lightAt(); if (light) see(ballAt(from, way, light, 0.24), { kind: 'wisp' })
    for (const pet of this.company) { const { at, reach } = this.nook.perches[pet]; see(ballAt(from, way, [at[0], at[1] + (pet === 'bat' ? -reach * 0.7 : reach * 0.8), at[2]], reach), { kind: 'pet', pet }) }
    const { portrait } = this.nook, board = portrait && boardAt(from, way, portrait.at, [Math.cos(portrait.yaw), 0, -Math.sin(portrait.yaw)], [0, 1, 0]); if (portrait && board && Math.abs(board.x) < portrait.wide / 2 + 0.03 && Math.abs(board.y) < portrait.high / 2 + 0.03) see(board.far, { kind: 'portrait' })
    return best
  }
  /** Near enough to a hand to be stroked or caught. */
  near(at: Vec3): Curio | null {
    const light = this.lightAt(), far = (to: Vec3) => Math.hypot(at[0] - to[0], at[1] - to[1], at[2] - to[2])
    if (light && far(light) < 0.2) return { kind: 'wisp' }
    for (const pet of this.company) { const { at: seat, reach } = this.nook.perches[pet]; if (far([seat[0], seat[1] + (pet === 'bat' ? -reach * 0.7 : reach * 0.8), seat[2]]) < reach + 0.04) return { kind: 'pet', pet } }
    return null
  }
  /** What a hand or a pointer is told about it before it is touched. */
  words(c: Curio): string { return c.kind === 'wisp' ? 'A small light' : c.kind === 'pet' ? { cat: 'A cat', frog: 'A frog', bat: 'A bat', bird: 'A bird' }[c.pet] : this.knows('portrait') ? 'Look behind it' : 'A portrait' }
  knows(id: string) { return id in this.keeper.progress.secrets }

  // ---- What somebody does
  touch(c: Curio) {
    if (c.kind === 'wisp') { if (this.light === null) return; this.light = null; this.next = NEXT_LIGHT; this.say('The light stops, and looks at you.', 'Then it goes on its way.'); this.find('visitor') }
    else if (c.kind === 'pet') { if (this.happy?.pet === c.pet && this.happy.t < 0.5) return; this.happy = { pet: c.pet, t: 0 }; this.greeted.add(c.pet); this.news.push({ kind: 'sound', sound: c.pet }); this.say(FAMILIARS.find(f => f.id === c.pet)!.says); if (this.greeted.size === FAMILIARS.length) this.find('company') }
    else if (this.knows('portrait')) { if (!this.opened) { this.opened = OPEN_FOR; this.news.push({ kind: 'sound', sound: 'page' }, { kind: 'open' }); this.say('The frame has a hinge.', 'There is a room back there.'); this.find('chamber') } }
    else {
      const before = this.remembered; this.remembered = this.pose
      if (before !== null && before !== this.pose) { this.say('It was not sitting like that before.', 'It looks innocent.'); this.find('portrait') }
      else { this.news.push({ kind: 'sound', sound: 'page' }); this.say(POSES[this.pose]!, 'No name on the frame.') }
    }
  }
  /** Somebody stirs an empty cauldron. */
  stir() { this.news.push({ kind: 'sound', sound: 'nothing' }); if (++this.stirs % STIRS) return; this.say('The cauldron burps.', 'It would like you to know it is sorry.'); this.find('burp') }
  broken(element: string) { if (SPELLS[element]?.by === 'smash') this.begin(element) }
  /** A globe is being held and moved about: how much, from 0 to 1. */
  held(element: string | null, stir: number, seconds: number) { if (!element || SPELLS[element]?.by !== 'shake' || stir < 0.45) { this.shaken = Math.max(0, this.shaken - seconds * 0.5); return } this.shaken += seconds; if (this.shaken > SHAKEN) { this.shaken = 0; this.begin(element) } }
  /** Everything here that can be touched just now, by name, for the book and for a keyboard. */
  around(): { curio: Curio; id: string; label: string }[] {
    const light = this.light === null ? [] : [{ curio: { kind: 'wisp' } as Curio, id: 'wisp', label: 'Greet the small light' }]
    return [...this.nook.portrait ? [{ curio: { kind: 'portrait' } as Curio, id: 'portrait', label: this.knows('portrait') ? 'Look behind the portrait' : 'Look at the portrait' }] : [], ...this.company.map(pet => ({ curio: { kind: 'pet', pet } as Curio, id: pet, label: 'Say hello to the ' + pet })), ...light]
  }
  /** For whoever would rather press a key than wave a globe about. */
  shake(element: string) { if (SPELLS[element]?.by === 'shake' && this.known.has(element)) this.begin(element); else this.say('It sloshes.') }
  private begin(element: string) { const { spell, seconds } = SPELLS[element]!, since = this.cast.get(spell); if (since !== undefined && since < seconds) return; this.cast.set(spell, 0); this.news.push({ kind: 'sound', sound: spell }, { kind: 'spell', spell, seconds }); this.say(SPELL_WORDS[spell].line, SPELL_WORDS[spell].more); this.find(spell) }
  strength(spell: Spell) { const since = this.cast.get(spell); return since === undefined ? 0 : spellStrength(spell, since) }

  /** `ahead` is where somebody looks, flat or not; `hour` is the time on their own clock. */
  update(seconds: number, at: Vec3, ahead: Vec3, hour: number) {
    for (const [spell, since] of this.cast) this.cast.set(spell, since + seconds)
    for (const due of secretsDue(this.known)) if (!this.knows(due)) this.find(due)
    if (this.happy && (this.happy.t += seconds) > 0.9) this.happy = null
    // The portrait moves only while it is well out of sight.
    const hangs = this.nook.portrait?.at ?? at, to: Vec3 = [hangs[0] - at[0], hangs[1] - at[1], hangs[2] - at[2]], l = Math.hypot(...to) || 1, seen = (to[0] * ahead[0] + to[1] * ahead[1] + to[2] * ahead[2]) / l / (Math.hypot(...ahead) || 1) > 0.2
    if (seen || this.open > 0) this.unseen = 0; else if ((this.unseen += seconds) > UNSEEN) { this.unseen = -12 - this.chance() * 20; this.pose = (this.pose + 1 + Math.floor(this.chance() * (POSES.length - 1))) % POSES.length }
    if (this.opened) this.opened = Math.max(0, this.opened - seconds)
    this.open = this.opened > 0 ? Math.min(1, this.open + seconds / 1.4) : Math.max(0, this.open - seconds / 1.8)
    // Somebody passes through now and then, and always at midnight.
    if (this.light !== null) { this.light += seconds / PASSES; if (this.light >= 1) { this.light = null; this.next = NEXT_LIGHT * (0.8 + this.chance() * 0.5) } }
    else { this.next ??= hour === 0 ? MIDNIGHT : FIRST_LIGHT; if ((this.next -= seconds) <= 0) { this.light = 0; this.news.push({ kind: 'sound', sound: 'visitor' }) } }
  }
  /** They have gone. Whatever was under way is over, and the next visit starts quietly. */
  leave() { this.news.length = 0; this.light = null; this.next = null; this.opened = this.open = 0; this.cast.clear(); this.happy = null; this.greeted.clear(); this.shaken = 0; this.remembered = null }
}
