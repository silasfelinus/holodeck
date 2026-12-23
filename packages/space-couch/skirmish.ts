// Planetary missions (owner direction 2026-12-22): a cover based squad
// shooter in four places. You and two friends work forward from one piece of
// cover to the next. Cover is only cover: a bolt that meets something solid
// stops there, whoever it was meant for, so ducking works because of where your
// head is. The blasters are set to nap, and nobody is hurt. Pure; metres, with
// +z the way in and y up from the floor.
import { clamp, seeded, unit } from './sculpt.ts'
import type { Vec3 } from './sculpt.ts'

export type ArenaId = 'oasis' | 'zoo' | 'velvet' | 'casino'
export type Block = { at: Vec3; size: Vec3 }
export type Stage = { stand: Vec3; mates: readonly [Vec3, Vec3]; spots: readonly Vec3[]; /** How many come, and how many at once. */ foes: number; atOnce: number; boss?: true }
export type Arena = { id: ArenaId; stages: readonly Stage[]; blocks: readonly Block[]; /** Room to either side, and to the far end. */ half: number; long: number }
export const COVER = { height: 1.12, wide: 2.1, deep: 0.55, ahead: 0.72 }
const SPOT = { height: 1.02, wide: 1.5, deep: 0.5 }
/** The four plans share their bones and differ in how they are turned and filled. */
const PLANS: Readonly<Record<ArenaId, { sway: number; mirror: 1 | -1; foes: readonly [number, number, number] }>> = {
  oasis: { sway: 1.6, mirror: 1, foes: [4, 6, 6] }, zoo: { sway: -1.8, mirror: -1, foes: [5, 6, 7] }, velvet: { sway: 1.2, mirror: -1, foes: [4, 6, 7] }, casino: { sway: -1.2, mirror: 1, foes: [5, 7, 8] },
}
export function arena(id: ArenaId): Arena {
  const { sway, mirror, foes } = PLANS[id], blocks: Block[] = []
  const stages = [0, 1, 2].map((i): Stage => {
    const z = i * 13, x = i === 1 ? sway : 0, stand: Vec3 = [x, 0, z], mates: [Vec3, Vec3] = [[x - 3.1 * mirror, 0, z + 0.4], [x + 3.3 * mirror, 0, z - 0.5]]
    for (const at of [stand, ...mates]) blocks.push({ at: [at[0], COVER.height / 2, at[2] + COVER.ahead], size: [COVER.wide, COVER.height, COVER.deep] })
    const spots = ([[-4.6, 8.4], [-1.5, 9.8], [1.9, 8.8], [4.9, 10], [-3.1, 12.2], [3.4, 12.6]] as const).map(([sx, sz]): Vec3 => [clamp(x * 0.4 + sx * mirror, -6.6, 6.6), 0, z + sz])
    for (const at of spots) blocks.push({ at: [at[0], SPOT.height / 2, at[2] - 0.6], size: [SPOT.wide, SPOT.height, SPOT.deep] })
    return { stand, mates, spots, foes: foes[i]!, atOnce: i === 0 ? 2 : 3, ...(i === 2 ? { boss: true as const } : {}) }
  })
  return { id, stages, blocks, half: 8, long: 42 }
}

export type Napper = { id: number; boss: boolean; at: Vec3; spot: number; health: number; /** 0 is down behind the cover, 1 is standing. */ up: number; want: boolean; time: number; reload: number; burst: number; hit: number; /** Seconds since dropping off, once asleep. */ asleep: number }
export type Mate = { at: Vec3; up: number; time: number; reload: number; health: number; /** Seconds until back on their feet. */ rest: number }
export type Bolt = { at: Vec3; going: Vec3; left: number; whose: 'you' | 'squad' | 'them' }
export type Raid = {
  arena: Arena; stage: number; foes: readonly Napper[]; mates: readonly [Mate, Mate]; bolts: readonly Bolt[]
  /** Still to come this stage. */ waiting: number; bossDue: boolean
  health: number; most: number; mend: number
  guns: readonly [number, number]; focus: number | null; seed: number; next: number; clear: number; over: 'won' | 'lost' | null
}
export type Aim = { from: Vec3; aim: Vec3; held: boolean }
export const TALL = 1.68, LOW = 0.86, HEAD = 0.2
export const MOST_RAID_BOLTS = 48
const SPEED = { you: 46, squad: 40, them: 12.5 }
export const NAP = { health: 2, boss: 30 }

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const from = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const long = (a: Vec3) => Math.hypot(...a)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** The top of somebody's head. */
export const crown = (who: { up: number; boss?: boolean }) => mix(LOW, TALL, who.up) * (who.boss ? 1.3 : 1)

/** How far along a step from `a` to `b` something solid is met, or 1. */
export function wall(blocks: readonly Block[], a: Vec3, b: Vec3): number {
  const d = from(b, a)
  let first = 1
  for (const block of blocks) {
    let lo = 0, hi = first
    for (let k = 0; k < 3; k++) {
      const low = block.at[k]! - block.size[k]! / 2, high = block.at[k]! + block.size[k]! / 2
      if (Math.abs(d[k]!) < 1e-9) { if (a[k]! < low || a[k]! > high) hi = -1; continue }
      const t1 = (low - a[k]!) / d[k]!, t2 = (high - a[k]!) / d[k]!
      lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2))
    }
    if (lo <= hi) first = Math.min(first, lo)
  }
  if (b[1] < 0 && d[1] < 0) first = Math.min(first, -a[1] / d[1])
  return first
}
/** Whether a step from `a` to `b` meets a body standing at `at`, as tall as `top`; how far along, or null. */
function meets(a: Vec3, b: Vec3, at: Vec3, top: number, wide: number): number | null {
  const d = from(b, a), flat = d[0] ** 2 + d[2] ** 2, t = flat ? clamp(((at[0] - a[0]) * d[0] + (at[2] - a[2]) * d[2]) / flat, 0, 1) : 0, p = add(a, d, t)
  return Math.hypot(p[0] - at[0], p[2] - at[2]) < wide && p[1] > 0 && p[1] < top + 0.06 ? t : null
}

function mateAt(at: Vec3, i: number): Mate { return { at, up: 0, time: 1 + i * 0.8, reload: 0.5, health: 4, rest: 0 } }
export function startRaid(id: ArenaId, health: number, seed: number): Raid {
  const plan = arena(id), first = plan.stages[0]!
  return { arena: plan, stage: 0, foes: [], mates: [mateAt(first.mates[0], 0), mateAt(first.mates[1], 1)], bolts: [], waiting: first.foes, bossDue: false, health, most: health, mend: 0, guns: [0, 0], focus: null, seed, next: 1, clear: 0, over: null }
}
/** Nobody left between you and the next piece of cover. */
export const canMoveUp = (r: Raid) => !r.over && r.clear > 0.6 && r.stage < r.arena.stages.length - 1
export function moveUp(r: Raid): Raid {
  if (!canMoveUp(r)) return r
  const stage = r.stage + 1, next = r.arena.stages[stage]!
  return { ...r, stage, foes: [], mates: [mateAt(next.mates[0], 0), mateAt(next.mates[1], 1)], bolts: [], waiting: next.foes, bossDue: !!next.boss, clear: 0, focus: null, health: Math.min(r.most, r.health + 2) }
}
/** Points the squad at whoever is nearest to where you point. */
export function callOut(r: Raid, eye: Vec3, aim: Vec3): Raid {
  let best = Math.cos(0.3), focus: number | null = null
  for (const foe of r.foes) { if (foe.asleep) continue; const to = unit(from([foe.at[0], crown(foe) * 0.7, foe.at[2]], eye)), on = to[0] * aim[0] + to[1] * aim[1] + to[2] * aim[2]; if (on > best) { best = on; focus = foe.id } }
  return focus === null ? r : { ...r, focus }
}
export type RaidNews = 'fired' | 'squad' | 'nap' | 'hit' | 'hurt' | 'clear' | 'boss' | 'mate' | 'thud'

export function raidStep(before: Raid, now: { head: Vec3; guns: readonly Aim[]; rate: number; power: number; seconds: number }): { raid: Raid; news: { what: RaidNews; at: Vec3 }[] } {
  const s = clamp(now.seconds, 0, 0.1), news: { what: RaidNews; at: Vec3 }[] = []
  if (before.over || !s) return { raid: before, news }
  const random = seeded(before.seed + before.next * 31), plan = before.arena, stage = plan.stages[before.stage]!, bolts: Bolt[] = []
  let r: Raid = { ...before, next: before.next + 1 }
  const awake = r.foes.filter(f => !f.asleep), open = stage.spots.map((_, i) => i).filter(i => !awake.some(f => f.spot === i))
  // Reinforcements stroll in behind free cover.
  if (r.waiting > 0 && awake.length < stage.atOnce && open.length && (r.next % 20 === 1 || awake.length === 0)) {
    const spot = open[Math.floor(random() * open.length)]!, at = stage.spots[spot]!
    r = { ...r, waiting: r.waiting - 1, foes: [...r.foes, { id: r.next, boss: false, at, spot, health: NAP.health, up: 0, want: false, time: 0.6 + random() * 1.2, reload: 0, burst: 0, hit: 0, asleep: 0 }] }
  } else if (r.bossDue && r.waiting === 0 && awake.length <= 1) {
    const spot = open[Math.floor(open.length / 2)] ?? 0, at = stage.spots[spot]!
    news.push({ what: 'boss', at })
    r = { ...r, bossDue: false, foes: [...r.foes, { id: r.next, boss: true, at, spot, health: NAP.boss, up: 0, want: true, time: 4, reload: 1.5, burst: 0, hit: 0, asleep: 0 }] }
  }
  const mates = r.mates, standing = mates.filter(m => !m.rest)
  const foes = r.foes.map((foe): Napper => {
    if (foe.asleep) return { ...foe, asleep: foe.asleep + s, up: Math.max(0, foe.up - s * 2) }
    let { want, time, reload, burst, at, spot } = foe
    time -= s; reload -= s
    if (time <= 0) {
      want = !want
      if (want) { time = foe.boss ? 5 : 1.7 + random() * 1.4; reload = 0.55 + random() * 0.4; burst = foe.boss ? 5 : 1 + Math.floor(random() * 2.4) }
      else {
        time = (foe.boss ? 1.4 : 1.3) + random() * 1.8
        // Now and then somewhere else, at a run, bent double.
        const free = stage.spots.map((_, i) => i).filter(i => !r.foes.some(f => !f.asleep && f.spot === i))
        if (random() < 0.45 && free.length) { spot = free[Math.floor(random() * free.length)]!; time += 0.8 }
      }
    }
    const goal = stage.spots[spot]!, way = from(goal, at), far = long(way)
    if (far > 0.05) at = add(at, way, Math.min(1, s * 3.4 / far))
    const up = clamp(foe.up + (want && far < 0.3 ? s : -s) * 4)
    if (want && up > 0.9 && burst > 0 && reload <= 0) {
      burst--; reload = foe.boss ? 0.42 : 0.5
      const muzzle: Vec3 = [at[0] - 0.25, crown({ up, boss: foe.boss }) - 0.42, at[2] - 0.45], mate = standing.length && random() < 0.42 ? standing[Math.floor(random() * standing.length)]! : null
      const mark: Vec3 = mate ? [mate.at[0], crown(mate) - 0.2, mate.at[2]] : now.head, off = 0.5 - 0.09 * r.stage
      if (r.bolts.length + bolts.length < MOST_RAID_BOLTS) bolts.push({ at: muzzle, going: unit(from(add(mark, [(random() - 0.5) * 2 * off, (random() - 0.5) * 1.4 * off, 0]), muzzle)).map(v => v * SPEED.them) as Vec3, left: 4, whose: 'them' })
    }
    return { ...foe, want, time, reload, burst, at, spot, up, hit: Math.max(0, foe.hit - s * 5) }
  })
  // Friends pop up, shoot at whoever is showing, and sit down again.
  const targets = foes.filter(f => !f.asleep && f.up > 0.6)
  const squad = mates.map((mate): Mate => {
    if (mate.rest) { const rest = Math.max(0, mate.rest - s); return { ...mate, rest, up: Math.max(0, mate.up - s * 3), health: rest ? 0 : 4 } }
    let { time, reload } = mate
    time -= s; reload -= s
    const up = clamp(mate.up + (time > 0 && time < 2.6 && targets.length ? s : -s) * 3.5)
    if (time <= 0) time = 3.4 + random() * 1.6
    const target = targets.find(f => f.id === r.focus) ?? targets[Math.floor(random() * targets.length)]
    if (up > 0.85 && reload <= 0 && target) {
      reload = 0.55 + random() * 0.4
      const muzzle: Vec3 = [mate.at[0] + 0.22, crown(mate) - 0.38, mate.at[2] + 0.5], off = target.id === r.focus ? 0.16 : 0.55
      if (r.bolts.length + bolts.length < MOST_RAID_BOLTS) { bolts.push({ at: muzzle, going: unit(from([target.at[0] + (random() - 0.5) * 2 * off, crown(target) - 0.35 + (random() - 0.5) * off, target.at[2]], muzzle)).map(v => v * SPEED.squad) as Vec3, left: 1.4, whose: 'squad' }); news.push({ what: 'squad', at: muzzle }) }
    }
    return { ...mate, up, time, reload }
  }) as [Mate, Mate]
  const guns: [number, number] = [r.guns[0], r.guns[1]]
  now.guns.slice(0, 2).forEach((gun, i) => {
    guns[i] = Math.max(0, guns[i]! - s)
    if (!gun.held || guns[i]! > 0) return
    guns[i] = 1 / now.rate
    // Steadied, a little, towards anyone it nearly points at.
    let aim = unit(gun.aim), best = Math.cos(0.032)
    for (const foe of foes) { if (foe.asleep) continue; const to = unit(from([foe.at[0], crown(foe) - 0.35, foe.at[2]], gun.from)), on = to[0] * gun.aim[0] + to[1] * gun.aim[1] + to[2] * gun.aim[2]; if (on > best) { best = on; aim = to } }
    bolts.push({ at: gun.from, going: aim.map(v => v * SPEED.you) as Vec3, left: 1.3, whose: 'you' }); news.push({ what: 'fired', at: gun.from })
  })
  let health = r.health, mend = r.mend + s
  const flying: Bolt[] = []
  for (const bolt of [...r.bolts, ...bolts]) {
    const a = bolt.at, b = add(a, bolt.going, s), solid = wall(plan.blocks, a, b)
    let done = false
    if (bolt.whose === 'them') {
      const d = from(b, a), t = clamp(((now.head[0] - a[0]) * d[0] + (now.head[1] - 0.12 - a[1]) * d[1] + (now.head[2] - a[2]) * d[2]) / (long(d) ** 2 || 1), 0, 1)
      if (t <= solid && long(from(add(a, d, t), [now.head[0], now.head[1] - 0.12, now.head[2]])) < HEAD + 0.12) { health--; mend = 0; news.push({ what: 'hurt', at: add(a, d, t) }); done = true }
      else squad.forEach((mate, i) => { if (done || mate.rest) return; const t = meets(a, b, mate.at, crown(mate), 0.32); if (t !== null && t <= solid) { done = true; const left = mate.health - 1; squad[i] = left > 0 ? { ...mate, health: left } : { ...mate, health: 0, rest: 9 }; if (left <= 0) news.push({ what: 'mate', at: mate.at }) } })
    } else for (let i = 0; i < foes.length && !done; i++) {
      const foe = foes[i]!
      if (foe.asleep) continue
      const t = meets(a, b, foe.at, crown(foe), foe.boss ? 0.52 : 0.36)
      if (t === null || t > solid) continue
      done = true
      const left = foe.health - (bolt.whose === 'you' ? now.power : 0.5)
      foes[i] = left > 0 ? { ...foe, health: left, hit: 1 } : { ...foe, health: 0, asleep: 0.001 }
      news.push({ what: left > 0 ? 'hit' : 'nap', at: add(a, from(b, a), t) })
    }
    if (done) continue
    if (solid < 1) { news.push({ what: 'thud', at: add(a, from(b, a), solid) }); continue }
    if (bolt.left > s) flying.push({ ...bolt, at: b, left: bolt.left - s })
  }
  if (mend > 6 && health > 0 && health < r.most) { health++; mend = 3.5 }
  const kept = foes.filter(f => f.asleep < 3.5), up = kept.some(f => !f.asleep), quiet = !up && r.waiting === 0 && !r.bossDue, clear = quiet ? r.clear + s : 0
  if (quiet && !r.clear) news.push({ what: 'clear', at: now.head })
  const focus = kept.some(f => f.id === r.focus && !f.asleep) ? r.focus : null
  r = { ...r, foes: kept, mates: squad, bolts: flying, guns, health: Math.max(0, health), mend, clear, focus }
  if (health <= 0) return { raid: { ...r, over: 'lost' }, news }
  if (r.stage === plan.stages.length - 1 && clear > 2) return { raid: { ...r, over: 'won' }, news }
  return { raid: r, news }
}
