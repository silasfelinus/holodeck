// What a death can do for you. Each mutation is one row: a name, a line for its
// card, how often it stacks and what each rank adds. `buildOf` adds a whole
// list of them up, always in the same order, and holds every number inside its
// bounds; the match only ever reads the result. Nothing here outlasts a match.
import { roll, weighted } from './random.ts'
import type { Dice } from './random.ts'

export type Family = 'rubber' | 'cinder' | 'spore' | 'bud' | 'body' | 'splice' | 'weapon'
export const FAMILIES: Readonly<Record<Family, { name: string; color: string }>> = {
  rubber: { name: 'Rubber Riot', color: '#ff4fa3' },
  cinder: { name: 'Cinder Gland', color: '#ff7a1f' },
  spore: { name: 'Spore Works', color: '#b4f02c' },
  bud: { name: 'Buddy System', color: '#3fe0e6' },
  body: { name: 'Gigantigoo', color: '#b06cff' },
  splice: { name: 'Loose Splice', color: '#ffd23f' },
  weapon: { name: 'New weapon', color: '#f4f0ff' },
}

export type WeaponId = 'gel' | 'scatter' | 'glob' | 'rail' | 'boomer' | 'needle'
export type Weapon = {
  id: WeaponId; name: string
  /** Shots a second, what each does, metres a second, how many at once and how far apart (radians). */
  rate: number; damage: number; speed: number; pellets: number; spread: number
  /** Metres across its middle, metres a second it falls each second, and seconds it lasts. */
  size: number; gravity: number; life: number
  bounces: number; pierce: number; blast: number
}
export const WEAPONS: Readonly<Record<WeaponId, Weapon>> = {
  gel: { id: 'gel', name: 'Gel Blaster', rate: 5.5, damage: 15, speed: 44, pellets: 1, spread: 0.008, size: 0.13, gravity: 0, life: 1.6, bounces: 0, pierce: 0, blast: 0 },
  scatter: { id: 'scatter', name: 'Scatter Spleen', rate: 1.7, damage: 9, speed: 38, pellets: 7, spread: 0.085, size: 0.1, gravity: 2, life: 0.55, bounces: 0, pierce: 0, blast: 0 },
  glob: { id: 'glob', name: 'Glob Knuckle', rate: 1.6, damage: 34, speed: 21, pellets: 1, spread: 0, size: 0.3, gravity: 11, life: 3, bounces: 1, pierce: 0, blast: 2.4 },
  rail: { id: 'rail', name: 'Zap Antenna', rate: 1.35, damage: 46, speed: 130, pellets: 1, spread: 0, size: 0.09, gravity: 0, life: 0.7, bounces: 0, pierce: 2, blast: 0 },
  boomer: { id: 'boomer', name: 'Boomer Rib', rate: 2, damage: 27, speed: 25, pellets: 1, spread: 0, size: 0.26, gravity: 0, life: 1.7, bounces: 0, pierce: 9, blast: 0 },
  needle: { id: 'needle', name: 'Needle Gland', rate: 13, damage: 6.5, speed: 52, pellets: 1, spread: 0.035, size: 0.07, gravity: 0, life: 1, bounces: 0, pierce: 0, blast: 0 },
}

/** Everything about a contestant that mutations change. */
export type Build = {
  weapons: WeaponId[]
  damage: number; rate: number; speed: number; size: number; pellets: number; pierce: number
  /** Superballs: how often they bounce, what each bounce adds to their damage and speed, how many split in two, and whether they turn toward somebody after. */
  bounces: number; bounceDamage: number; bounceSpeed: number; split: number; bank: number; homing: number
  /** Every so many shots is a fireball (0 is never); how far it reaches, and how long people and floors burn. */
  fireEvery: number; blast: number; burn: number; puddle: number; trail: number
  chain: number; chill: number; leech: number; grudge: number
  health: number; plates: number; regen: number; pace: number; scale: number; jumps: number; dash: number; phase: number
  mines: number; cluster: number; turrets: number; overtime: number
  buds: number; nurse: number; guard: number
  volatile: number; glow: number
  combos: ComboId[]
}
const plain = (): Build => ({
  weapons: ['gel'], damage: 1, rate: 1, speed: 1, size: 1, pellets: 0, pierce: 0,
  bounces: 0, bounceDamage: 0, bounceSpeed: 0, split: 0, bank: 0, homing: 0,
  fireEvery: 0, blast: 1, burn: 0, puddle: 0, trail: 0, chain: 0, chill: 0, leech: 0, grudge: 0,
  health: 100, plates: 0, regen: 0, pace: 1, scale: 1, jumps: 1, dash: 1, phase: 0,
  mines: 0, cluster: 0, turrets: 0, overtime: 0, buds: 0, nurse: 0, guard: 0, volatile: 0, glow: 0, combos: [],
})
/** No stack of anything gets past these. */
const BOUNDS: Partial<Record<keyof Build, [number, number]>> = {
  damage: [0.4, 2.6], rate: [0.5, 2.6], speed: [0.6, 1.9], size: [0.7, 2.6], pellets: [0, 4], pierce: [0, 4], bounces: [0, 9], split: [0, 3], blast: [1, 2.2],
  health: [60, 260], plates: [0, 90], pace: [0.8, 1.45], scale: [0.62, 1.7], jumps: [1, 3], dash: [0.4, 1], mines: [0, 5], turrets: [0, 3], buds: [0, 3], leech: [0, 0.4], homing: [0, 3],
}

export type Mutation = {
  id: string; name: string; family: Family
  /** What its card promises, in one breath. */
  line: string
  most: number
  /** How likely it is to turn up, beside the others' 1. */
  odds?: number
  /** Never offered to somebody who has one of these. */
  not?: readonly string[]
  /** Offered only once one of these is in. */
  after?: readonly string[]
  weapon?: WeaponId
  grow(build: Build, rank: number): void
}
const weapon = (id: string, weaponId: WeaponId, line: string): Mutation =>
  ({ id, name: WEAPONS[weaponId].name, family: 'weapon', line, most: 1, odds: 0.75, weapon: weaponId, grow: b => { b.weapons.push(weaponId) } })

export const MUTATIONS: readonly Mutation[] = [
  { id: 'rubber-riot', name: 'Rubber Riot', family: 'rubber', line: 'Your shots are superballs. Two more bounces, and each one hits harder.', most: 4, odds: 1.7, grow: b => { b.bounces += 2; b.bounceDamage += 0.12 } },
  { id: 'multiball', name: 'Multiball', family: 'rubber', line: 'A superball splits in two when it bounces.', most: 3, after: ['rubber-riot'], odds: 1.5, grow: b => { b.split++ } },
  { id: 'hot-potato', name: 'Hot Potato', family: 'rubber', line: 'Every bounce sends it off faster than it came.', most: 2, after: ['rubber-riot'], grow: b => { b.bounceSpeed += 0.18; b.bounces++ } },
  { id: 'bank-shot', name: 'Bank Shot', family: 'rubber', line: 'After a bounce, your balls turn toward whoever is nearest.', most: 2, after: ['rubber-riot'], grow: b => { b.bank++ } },

  { id: 'cinder-gland', name: 'Cinder Gland', family: 'cinder', line: 'Every third shot is a fireball. Stack it and it is every one.', most: 3, odds: 1.7, grow: (b, rank) => { b.fireEvery = 4 - rank; b.burn += 1 } },
  { id: 'heartburn', name: 'Heartburn', family: 'cinder', line: 'Everything you blow up blows up wider, and the floor stays lit.', most: 3, after: ['cinder-gland', 'glob-knuckle', 'mine-clutch'], grow: b => { b.blast += 0.28; b.puddle += 1.2 } },
  { id: 'afterburner', name: 'Afterburner', family: 'cinder', line: 'Your dash leaves a burning road behind it.', most: 2, grow: b => { b.trail++; b.dash -= 0.12 } },
  { id: 'volatile', name: 'Volatile', family: 'cinder', line: 'When you go, you go off. Bring friends.', most: 2, grow: b => { b.volatile++ } },

  { id: 'spore-turret', name: 'Spore Turret', family: 'spore', line: 'Plant a mushroom that shoots. It fires whatever you fire.', most: 3, odds: 1.7, grow: b => { b.turrets++ } },
  { id: 'mine-clutch', name: 'Mine Clutch', family: 'spore', line: 'Lay goo mines. They blink, then they do not.', most: 3, odds: 1.7, grow: (b, rank) => { b.mines += rank === 1 ? 3 : 1 } },
  { id: 'cluster-clutch', name: 'Cluster Clutch', family: 'spore', line: 'Your mines throw out little mines.', most: 2, after: ['mine-clutch'], grow: b => { b.cluster += 2 } },
  { id: 'overtime', name: 'Unpaid Overtime', family: 'spore', line: 'Turrets and buddies work faster, and turrets last longer.', most: 2, after: ['spore-turret', 'buddy-bud'], grow: b => { b.overtime++ } },

  { id: 'buddy-bud', name: 'Buddy Bud', family: 'bud', line: 'Something hatches out of you. It flies, it shoots, it adores you.', most: 3, odds: 1.7, grow: b => { b.buds++ } },
  { id: 'nurse-bud', name: 'Nurse Bud', family: 'bud', line: 'Your buddies patch you up when nobody is hitting you.', most: 2, after: ['buddy-bud'], grow: b => { b.nurse += 3 } },
  { id: 'bodyguard', name: 'Bodyguard', family: 'bud', line: 'A buddy eats the next hit for you, then sulks for a bit.', most: 2, after: ['buddy-bud'], grow: b => { b.guard++ } },

  { id: 'gigantigoo', name: 'Gigantigoo', family: 'body', line: 'Bigger. Much bigger. Tougher, slower, and hard to miss.', most: 3, odds: 1.4, not: ['tiny-terror'], grow: b => { b.scale += 0.22; b.health += 45; b.size += 0.3; b.damage += 0.1; b.pace -= 0.05 } },
  { id: 'tiny-terror', name: 'Tiny Terror', family: 'body', line: 'Small, quick and impossible to hit. Do not get hit.', most: 2, odds: 1.4, not: ['gigantigoo'], grow: b => { b.scale -= 0.18; b.health -= 15; b.pace += 0.14; b.dash -= 0.15 } },
  { id: 'thick-skin', name: 'Thick Skin', family: 'body', line: 'Plates that soak up a beating and grow back.', most: 3, grow: b => { b.plates += 30 } },
  { id: 'frog-legs', name: 'Frog Legs', family: 'body', line: 'One more jump, in the air. A little faster on the ground.', most: 2, grow: b => { b.jumps++; b.pace += 0.05 } },
  { id: 'phase-jelly', name: 'Phase Jelly', family: 'body', line: 'Nothing touches you while you dash, and you dash more.', most: 2, grow: b => { b.phase = 1; b.dash -= 0.2 } },
  { id: 'leech-gland', name: 'Leech Gland', family: 'body', line: 'A share of what you deal comes back as health.', most: 2, grow: b => { b.leech += 0.16 } },

  { id: 'spare-arm', name: 'Spare Arm', family: 'splice', line: 'It has its own gun, and its own opinions. One more shot at a time.', most: 3, grow: b => { b.pellets++; b.damage -= 0.08 } },
  { id: 'twitch-gland', name: 'Twitch Gland', family: 'splice', line: 'You cannot stop pulling the trigger. Shoot a quarter faster.', most: 3, grow: b => { b.rate += 0.25 } },
  { id: 'big-glob', name: 'Big Glob', family: 'splice', line: 'Fatter shots that hit harder.', most: 3, grow: b => { b.size += 0.35; b.damage += 0.18 } },
  { id: 'static-sac', name: 'Static Sac', family: 'splice', line: 'Hits jump to somebody else nearby.', most: 3, grow: b => { b.chain++ } },
  { id: 'cold-snot', name: 'Cold Snot', family: 'splice', line: 'Whoever you hit is stuck wading for a moment.', most: 2, grow: b => { b.chill += 0.9 } },
  { id: 'long-tongue', name: 'Long Tongue', family: 'splice', line: 'Shots go through the first one and look for a second.', most: 2, grow: b => { b.pierce++; b.speed += 0.2 } },
  { id: 'nosy-goo', name: 'Nosy Goo', family: 'splice', line: 'Your shots lean toward people.', most: 3, grow: b => { b.homing++ } },
  { id: 'grudge', name: 'Grudge', family: 'splice', line: 'More damage to whoever got you last. You remember.', most: 2, grow: b => { b.grudge += 0.35 } },

  weapon('scatter-spleen', 'scatter', 'Seven shots at once. Get close, say hello.'),
  weapon('glob-knuckle', 'glob', 'Lobs a fat one over walls. It goes off.'),
  weapon('zap-antenna', 'rail', 'Slow, exact, and goes through three people.'),
  weapon('boomer-rib', 'boomer', 'Throw a rib. It comes back, through everybody.'),
  weapon('needle-gland', 'needle', 'Thirteen needles a second, none of them sterile.'),
]
/** What is left when there is nothing left: it does nothing at all, very beautifully. */
export const GLOW_UP: Mutation = { id: 'glow-up', name: 'Glow Up', family: 'splice', line: 'You have everything. Have a sparkle.', most: 999, grow: b => { b.glow++ } }
const BY_ID = new Map([...MUTATIONS, GLOW_UP].map(m => [m.id, m]))
export function mutationOf(id: string): Mutation {
  const found = BY_ID.get(id)
  if (!found) throw Error('No such mutation: ' + id)
  return found
}

/** What two of them make together, beyond the sum: named out loud the first time somebody has both. */
export const COMBOS = [
  { id: 'molten-superballs', name: 'Molten Superballs', needs: ['rubber-riot', 'cinder-gland'], line: 'Fireballs go off at every bounce.' },
  { id: 'cluster-headache', name: 'Cluster Headache', needs: ['multiball', 'cinder-gland'], line: 'What splits off a fireball is on fire too.' },
  { id: 'pinball-garden', name: 'Pinball Garden', needs: ['spore-turret', 'rubber-riot'], line: 'Your turrets fire superballs with two bounces more.' },
  { id: 'hot-feet', name: 'Hot Feet', needs: ['mine-clutch', 'cinder-gland'], line: 'Mines leave the floor on fire.' },
  { id: 'tesla-choir', name: 'Tesla Choir', needs: ['buddy-bud', 'static-sac'], line: 'Your buddies\' shots jump twice as far.' },
  { id: 'slush-fund', name: 'Slush Fund', needs: ['cold-snot', 'static-sac'], line: 'The jump freezes whoever it lands on.' },
  { id: 'kaiju-finale', name: 'Kaiju Finale', needs: ['gigantigoo', 'volatile'], line: 'You go off twice as wide.' },
  { id: 'flea-circus', name: 'Flea Circus', needs: ['tiny-terror', 'phase-jelly'], line: 'An elimination gives you your dash back.' },
  { id: 'brass-section', name: 'Brass Section', needs: ['spare-arm', 'twitch-gland'], line: 'Hold the trigger and it speeds up.' },
] as const
export type ComboId = typeof COMBOS[number]['id']
export const comboOf = (id: ComboId) => COMBOS.find(c => c.id === id)!

export function ranksOf(taken: readonly string[]): Map<string, number> {
  const ranks = new Map<string, number>()
  for (const id of taken) ranks.set(id, (ranks.get(id) ?? 0) + 1)
  return ranks
}
/** The whole of somebody, from what they have grown. The order they came in never matters, except for weapons. */
export function buildOf(taken: readonly string[]): Build {
  const build = plain(), ranks = ranksOf(taken)
  for (const id of taken) { const m = mutationOf(id); if (m.weapon && !build.weapons.includes(m.weapon)) m.grow(build, 1) }
  for (const m of [...MUTATIONS, GLOW_UP]) if (!m.weapon) for (let rank = 1; rank <= Math.min(m.most, ranks.get(m.id) ?? 0); rank++) m.grow(build, rank)
  for (const [key, [low, high]] of Object.entries(BOUNDS) as [keyof Build, [number, number]][]) (build[key] as number) = Math.round(Math.max(low, Math.min(high, build[key] as number)) * 1000) / 1000
  build.combos = COMBOS.filter(c => c.needs.every(id => ranks.has(id))).map(c => c.id)
  return build
}
/** Whether this can still be grown by somebody who has these. */
export function eligible(m: Mutation, ranks: ReadonlyMap<string, number>) {
  return (ranks.get(m.id) ?? 0) < m.most && !m.not?.some(id => ranks.has(id)) && (!m.after || m.after.some(id => ranks.has(id)))
}
export const OFFERED = 3
/** Three different ones, from three families wherever there are that many, and one weapon at most. */
export function offerFor(taken: readonly string[], d: Dice): string[] {
  const ranks = ranksOf(taken), offer: Mutation[] = []
  while (offer.length < OFFERED) {
    const left = MUTATIONS.filter(m => eligible(m, ranks) && !offer.includes(m)), fresh = left.filter(m => !offer.some(o => o.family === m.family))
    const next = weighted(d, fresh.length ? fresh : left.filter(m => m.family !== 'weapon'), m => m.odds ?? 1)
    if (!next) break
    offer.push(next)
  }
  // Which one is in the middle says nothing about which one is good.
  for (let i = offer.length - 1; i > 0; i--) { const j = Math.floor(roll(d) * (i + 1)); [offer[i], offer[j]] = [offer[j]!, offer[i]!] }
  const ids = offer.map(m => m.id)
  if (!ids.length) ids.push(GLOW_UP.id)
  return ids
}
