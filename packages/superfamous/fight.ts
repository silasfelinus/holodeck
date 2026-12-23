// Fights, wave after wave, in the three places made for them. Zombies get up
// again unless they are finished on the ground or by fire; mutants come apart
// into two smaller ones; aliens are here for the animals, and the animals are not
// to be hurt. Every power can hit, push, freeze or carry them. Pure numbers in
// metres and seconds; `at` is always the feet.
import { dice } from './plan.ts'
import type { Vec3 } from './plan.ts'
import type { Place, PlaceId } from './places.ts'
import type { Solids } from './solids.ts'

export type FoeKind = 'zombie' | 'mutant' | 'mite' | 'alien'
export const FOES: Record<FoeKind, { pace: number; health: number; tall: number; wide: number; shoots: number; rises: number }> = {
  zombie: { pace: 1.7, health: 2, tall: 1.8, wide: 0.5, shoots: 0, rises: 1.7 },
  mutant: { pace: 1.7, health: 3, tall: 2.1, wide: 0.9, shoots: 6.5, rises: 0.7 },
  mite: { pace: 3, health: 1, tall: 0.8, wide: 0.45, shoots: 0, rises: 0.3 },
  alien: { pace: 2.4, health: 2, tall: 1.6, wide: 0.55, shoots: 5, rises: 0.9 },
}
export type Mood = 'rise' | 'walk' | 'strike' | 'lie' | 'frozen' | 'beam' | 'held'
export type Foe = { id: number; kind: FoeKind; at: Vec3; yaw: number; health: number; mood: Mood; t: number; cool: number; shoot: number; push: Vec3; veer: number; prey: number | null; stars: boolean }
export type AnimalKind = 'elephant' | 'giraffe' | 'penguin' | 'flamingo'
export type Animal = { id: number; kind: AnimalKind; at: Vec3; yaw: number; mood: 'calm' | 'flee' | 'lifted' | 'taken'; t: number; goal: Vec3; hurt: number }
export type Shot = { id: number; at: Vec3; way: Vec3; kind: FoeKind; born: number }
/** What did it: some things finish a zombie at once. */
export type How = 'fire' | 'claw' | 'throw' | 'shout' | 'stone' | 'stomp' | 'cat' | 'run' | 'leap'
export type FightEvent =
  | { kind: 'wave'; wave: number } | { kind: 'cleared'; wave: number } | { kind: 'rises'; foe: Foe }
  | { kind: 'hit'; foe: Foe } | { kind: 'falls'; foe: Foe } | { kind: 'again'; foe: Foe } | { kind: 'gone'; foe: Foe } | { kind: 'splits'; foe: Foe }
  | { kind: 'hurt'; from: Vec3; why: 'struck' | 'shot' } | { kind: 'shoots'; shot: Shot } | { kind: 'splash'; at: Vec3; shot: Shot }
  | { kind: 'beams'; animal: Animal } | { kind: 'taken'; animal: Animal } | { kind: 'saved'; animal: Animal } | { kind: 'animal'; animal: Animal } | { kind: 'over'; score: number }
export const FIGHT = { lives: 3, most: 8, slots: 10, reach: 1.3, windup: 0.65, spared: 2.5, rest: 4, lies: 5, beam: 8, shot: 8 }
const CAST: Record<PlaceId, FoeKind> = { graves: 'zombie', lab: 'mutant', zoo: 'alien' }
const HERD: readonly [AnimalKind, number, number][] = [['elephant', -20, -121], ['giraffe', -20, -138], ['penguin', 20, -122], ['penguin', 22, -119.5], ['flamingo', 20, -138], ['flamingo', 23, -136.5]]
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])

export class Fight {
  score = 0
  lives = FIGHT.lives
  over = false
  wave = 0
  readonly foes: Foe[] = []
  readonly animals: Animal[] = []
  readonly shots: Shot[] = []
  readonly place: Place
  private readonly solids: Solids
  private readonly roll: () => number
  private pending = 0
  private next = 0
  private rest = 1.2
  private spared = 0
  private clock = 0
  private nextId = 1
  private queue: FightEvent[] = []
  constructor(place: Place, solids: Solids, seed: number) {
    this.place = place; this.solids = solids; this.roll = dice(seed)
    if (place.id === 'zoo') HERD.forEach(([kind, x, z], id) => this.animals.push({ id, kind, at: [x, 0, z], yaw: this.roll() * 6, mood: 'calm', t: this.roll() * 4, goal: [x, 0, z], hurt: -9 }))
  }
  /** Those who can be hit now. */
  standing(): Foe[] { return this.foes.filter(f => f.mood !== 'rise' || f.t > 0.4) }

  // --- what a visitor does to them ------------------------------------------
  hit(id: number, much: number, way: Vec3, how: How) {
    const foe = this.foes.find(f => f.id === id)
    if (!foe || this.over) return
    const long = Math.hypot(way[0], way[2]) || 1, hard = Math.min(9, 2.5 + much * 1.6)
    if (foe.mood === 'frozen') much *= 2
    foe.health -= much; foe.push = [way[0] / long * hard, 0, way[2] / long * hard]
    this.release(foe)
    if (foe.health > 0) { if (foe.mood !== 'rise') { foe.mood = 'walk'; foe.t = 0; foe.cool = Math.max(foe.cool, 0.7) } this.queue.push({ kind: 'hit', foe }); return }
    // The dead are used to this. Fire they mind.
    if (foe.kind === 'zombie' && foe.mood !== 'lie' && how !== 'fire' && how !== 'throw' && much < 6) { foe.mood = 'lie'; foe.t = 0; foe.health = 0.5; this.queue.push({ kind: 'falls', foe }); return }
    this.foes.splice(this.foes.indexOf(foe), 1); this.score++
    this.queue.push({ kind: 'gone', foe })
    if (foe.kind !== 'mutant') return
    this.queue.push({ kind: 'splits', foe })
    for (const s of [-1, 1]) { const mite = this.make('mite', [foe.at[0] + s * 0.7, 0, foe.at[2]]); if (mite) mite.push = [s * 5 + foe.push[0] * 0.4, 0, foe.push[2] * 0.4 + s * 2] }
  }
  freeze(id: number, seconds: number) { const foe = this.foes.find(f => f.id === id); if (foe && foe.mood !== 'lie' && foe.mood !== 'held') { this.release(foe); foe.mood = 'frozen'; foe.t = -seconds } }
  /** Lifted by an unseen hand: where it goes is no longer its own business. */
  carry(id: number, at: Vec3) { const foe = this.foes.find(f => f.id === id); if (foe) { this.release(foe); foe.mood = 'held'; foe.t = 0; foe.at = [...at] } }
  /** Nobody here came to be a hero's target practice. */
  hurtAnimal(id: number) {
    const animal = this.animals[id]
    if (!animal || animal.mood === 'taken' || this.clock - animal.hurt < 1.5 || this.over) return
    animal.hurt = this.clock; animal.mood = 'flee'; animal.t = 0
    this.queue.push({ kind: 'animal', animal }); this.lose()
  }
  private lose() { this.lives--; if (this.lives <= 0 && !this.over) { this.over = true; this.queue.push({ kind: 'over', score: this.score }) } }
  /** An alien interrupted lets go of what it was taking. */
  private release(foe: Foe) {
    const animal = foe.prey === null ? undefined : this.animals[foe.prey]
    if (foe.mood === 'beam' && animal?.mood === 'lifted') { animal.mood = 'flee'; animal.t = 0; this.queue.push({ kind: 'saved', animal }) }
  }
  private make(kind: FoeKind, at: Vec3): Foe | null {
    if (this.foes.length >= FIGHT.slots) return null
    const foe: Foe = { id: this.nextId++, kind, at: [...at], yaw: 0, health: FOES[kind].health, mood: 'rise', t: 0, cool: 0, shoot: 3 + this.roll() * 3, push: [0, 0, 0], veer: 0, prey: null, stars: this.roll() < 0.3 }
    this.foes.push(foe)
    return foe
  }

  // --- a frame ----------------------------------------------------------------
  /** `eyes` are the visitor's and `tall` how high they are; a giant is hard to miss and easy to reach. */
  step(seconds: number, eyes: Vec3, tall: number): FightEvent[] {
    const events = this.queue
    this.queue = []
    if (this.over) return events
    const dt = Math.min(0.05, seconds), feet: Vec3 = [eyes[0], eyes[1] - tall, eyes[2]]
    this.clock += dt; this.spared -= dt
    this.waves(dt, feet)
    for (const foe of [...this.foes]) this.live(foe, dt, eyes, feet)
    for (const animal of this.animals) this.graze(animal, dt, feet)
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!, to = s.at.map((v, k) => v + s.way[k]! * dt) as Vec3, wall = this.solids.trace(s.at, to, 0.1)
      s.at = to
      const you = Math.min(Math.hypot(to[0] - eyes[0], to[1] - eyes[1] + 0.1, to[2] - eyes[2]), Math.hypot(to[0] - eyes[0], to[1] - eyes[1] + tall * 0.35, to[2] - eyes[2])) < 0.45
      if (!you && !wall && this.clock - s.born < 5) continue
      this.shots.splice(i, 1); this.queue.push({ kind: 'splash', at: to, shot: s })
      if (you) this.hurt(s.at, 'shot')
    }
    return [...events, ...this.queue.splice(0)]
  }
  private hurt(from: Vec3, why: 'struck' | 'shot') {
    if (this.spared > 0 || this.over) return
    this.spared = FIGHT.spared
    this.queue.push({ kind: 'hurt', from: [...from], why }); this.lose()
  }
  private waves(dt: number, feet: Vec3) {
    if (!this.pending && !this.foes.length) {
      if (this.rest === FIGHT.rest) {
        this.queue.push({ kind: 'cleared', wave: this.wave }); this.lives = Math.min(FIGHT.lives, this.lives + 1)
        // Whatever was taken is handed back, with apologies.
        for (const a of this.animals) if (a.mood === 'taken') { a.mood = 'calm'; a.at = [HERD[a.id]![1], 0, HERD[a.id]![2]]; a.goal = [...a.at]; a.t = 0 }
      }
      this.rest -= dt
      if (this.rest > 0) return
      this.wave++; this.pending = this.place.id === 'lab' ? 2 + this.wave : 3 + this.wave * 2; this.next = 0; this.rest = FIGHT.rest
      this.queue.push({ kind: 'wave', wave: this.wave })
    }
    this.next -= dt
    if (!this.pending || this.next > 0 || this.foes.length >= Math.min(FIGHT.most, 3 + this.wave)) return
    const free = this.place.spots.filter(s => flat(s, feet) > 4 && this.foes.every(f => flat(f.at, s) > 1.4)), near = free.filter(s => flat(s, feet) < 22), list = near.length ? near : free
    if (!list.length) return
    const foe = this.make(CAST[this.place.id], list[Math.floor(this.roll() * list.length)]!)
    if (!foe) return
    this.pending--; this.next = Math.max(0.5, 1.5 - this.wave * 0.12)
    foe.yaw = Math.atan2(feet[0] - foe.at[0], feet[2] - foe.at[2])
    // Most aliens are not here for you, though the first waves take one animal at a time.
    if (foe.kind === 'alien' && this.foes.filter(f => f.prey !== null).length < 1 + Math.floor(this.wave / 2) && this.roll() < 0.75) this.choose(foe)
    this.queue.push({ kind: 'rises', foe })
  }
  private choose(foe: Foe) {
    const wanted = this.animals.filter(a => (a.mood === 'calm' || a.mood === 'flee') && !this.foes.some(f => f !== foe && f.prey === a.id)).sort((a, b) => flat(a.at, foe.at) - flat(b.at, foe.at))[0]
    foe.prey = wanted?.id ?? null
  }
  private live(foe: Foe, dt: number, eyes: Vec3, feet: Vec3) {
    const { pace, tall, wide, shoots, rises } = FOES[foe.kind]
    foe.t += dt; foe.cool -= dt; foe.shoot -= dt
    if (foe.mood === 'held') return
    const slide = (x: number, z: number) => { const to = this.solids.slide([foe.at[0], foe.at[1] + tall, foe.at[2]], [x, 0, z], tall, wide * 0.8); foe.at = [Math.max(this.place.min[0] - 14, Math.min(this.place.max[0] + 14, to[0])), 0, Math.max(this.place.min[1] - 14, Math.min(this.place.max[1] + 14, to[2]))] }
    if (Math.hypot(...foe.push) > 0.2) { slide(foe.push[0] * dt, foe.push[2] * dt); foe.push = foe.push.map(v => v * Math.exp(-dt * 5)) as Vec3 }
    if (foe.mood === 'rise') { if (foe.t > rises) { foe.mood = 'walk'; foe.t = 0 } return }
    if (foe.mood === 'frozen') { if (foe.t >= 0) { foe.mood = 'walk'; foe.t = 0 } return }
    if (foe.mood === 'lie') { if (foe.t > FIGHT.lies) { foe.mood = 'rise'; foe.t = 0; foe.health = FOES.zombie.health; this.queue.push({ kind: 'again', foe }) } return }
    let prey = foe.prey === null ? null : this.animals[foe.prey]!
    if (prey && (prey.mood === 'taken' || (prey.mood === 'lifted' && foe.mood !== 'beam'))) { foe.prey = null; prey = null }
    if (foe.mood === 'beam') {
      if (!prey) { foe.mood = 'walk'; return }
      prey.at[1] = Math.min(5, prey.at[1] + dt * 5 / FIGHT.beam)
      if (foe.t < FIGHT.beam) return
      prey.mood = 'taken'; foe.prey = null; foe.mood = 'walk'; this.queue.push({ kind: 'taken', animal: prey }); this.lose()
      return
    }
    const goal = prey ? prey.at : feet, dx = goal[0] - foe.at[0], dz = goal[2] - foe.at[2], far = Math.hypot(dx, dz) || 1, high = feet[1] - foe.at[1], reach = (prey ? 2.4 : FIGHT.reach) + wide * 0.5
    let turn = Math.atan2(dx, dz) - foe.yaw
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    foe.yaw += turn * (1 - Math.exp(-dt * 6))
    if (foe.mood === 'strike') {
      if (foe.t < FIGHT.windup) return
      foe.mood = 'walk'; foe.t = 0; foe.cool = 1.2
      if (far < reach + 0.35 && high < tall + 0.4) this.hurt([foe.at[0], tall * 0.7, foe.at[2]], 'struck')
      return
    }
    if (far < reach && (prey || high < tall)) {
      if (prey) { if (prey.mood !== 'taken') { prey.mood = 'lifted'; foe.mood = 'beam'; foe.t = 0; this.queue.push({ kind: 'beams', animal: prey }) } } else if (foe.cool <= 0) { foe.mood = 'strike'; foe.t = 0 }
      return
    }
    // Up on a roof nobody is safe from things that are thrown.
    const aloft = high > tall
    if (!prey && foe.shoot <= 0 && (shoots || aloft) && far < 26 && (aloft || far > 5) && this.shots.length < 6) {
      foe.shoot = (shoots || 3.4) * (0.8 + this.roll() * 0.5)
      const from: Vec3 = [foe.at[0] + dx / far * 0.6, tall * 0.8, foe.at[2] + dz / far * 0.6], aim: Vec3 = [eyes[0] - from[0], eyes[1] - 0.3 - from[1], eyes[2] - from[2]], long = Math.hypot(...aim) || 1
      if (!this.solids.trace(from, eyes)?.solid) { const shot: Shot = { id: this.nextId++, at: from, way: aim.map(v => v / long * FIGHT.shot) as Vec3, kind: foe.kind, born: this.clock }; this.shots.push(shot); this.queue.push({ kind: 'shoots', shot }) }
    }
    // Straight on, and round whatever is in the way; not through each other.
    const speed = pace * (1 + Math.min(0.6, this.wave * 0.06)), ahead = dt * speed, before = foe.at, a = Math.atan2(dx, dz) + foe.veer
    let x = Math.sin(a) * ahead, z = Math.cos(a) * ahead
    for (const other of this.foes) { const gap = flat(other.at, foe.at); if (other !== foe && gap < wide + 0.5 && gap > 0.01 && other.mood !== 'lie') { x += (foe.at[0] - other.at[0]) / gap * ahead * 0.7; z += (foe.at[2] - other.at[2]) / gap * ahead * 0.7 } }
    slide(x, z)
    if (flat(before, foe.at) < ahead * 0.45) foe.veer = foe.veer || (foe.id % 2 ? 1.25 : -1.25); else if (Math.abs(foe.veer) > 0.01) foe.veer *= Math.exp(-dt * 1.4)
  }
  private graze(animal: Animal, dt: number, feet: Vec3) {
    if (animal.mood === 'taken' || animal.mood === 'lifted') return
    animal.t += dt
    if (animal.at[1] > 0) { animal.at[1] = Math.max(0, animal.at[1] - dt * 5); return }
    const pace = animal.mood === 'flee' ? 4.5 : 0.8
    if (animal.mood === 'flee' && animal.t > 3) { animal.mood = 'calm'; animal.t = 0 }
    if (flat(animal.goal, animal.at) < 0.8 || animal.t > 9) {
      const { min, max } = this.place
      animal.t = animal.mood === 'flee' ? animal.t : 0
      animal.goal = [min[0] + 4 + this.roll() * (max[0] - min[0] - 8), 0, min[1] + 4 + this.roll() * (max[1] - min[1] - 8)]
    }
    void feet
    const dx = animal.goal[0] - animal.at[0], dz = animal.goal[2] - animal.at[2], far = Math.hypot(dx, dz) || 1, to = this.solids.slide([animal.at[0], 1.5, animal.at[2]], [dx / far * pace * dt, 0, dz / far * pace * dt], 1.5, animal.kind === 'elephant' ? 1.2 : 0.6)
    if (Math.hypot(to[0] - animal.at[0], to[2] - animal.at[2]) < pace * dt * 0.3) animal.goal = [...animal.at]
    animal.at = [to[0], 0, to[2]]
    let turn = Math.atan2(dx, dz) - animal.yaw
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)); animal.yaw += turn * (1 - Math.exp(-dt * 3))
  }
}
/** How big around an animal is, for whatever nearly hits it. */
export const GIRTH: Record<AnimalKind, { up: number; wide: number }> = { elephant: { up: 1.3, wide: 1.2 }, giraffe: { up: 1.8, wide: 1 }, penguin: { up: 0.5, wide: 0.5 }, flamingo: { up: 0.8, wide: 0.5 } }
