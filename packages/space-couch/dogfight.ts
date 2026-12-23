// Fighting from a couch (owner direction 2026-12-22): turret style, with a
// blaster on each arm. The other side is furniture with rockets on. Everyone
// flies in the solar system's own metres; the couch goes on flying as it likes.
// Nobody is killed: a beaten recliner folds, and its pilot is picked up by a
// passing tow truck. Pure.
import { clamp, seeded, unit } from './sculpt.ts'
import type { Vec3 } from './sculpt.ts'

export type Squadron = { fighters: readonly number[]; boss: boolean }
export type Foe = { id: number; boss: boolean; at: Vec3; going: Vec3; health: number; /** Coming in, or on the way round again. */ run: 'in' | 'out'; time: number; reload: number; side: number; hit: number }
export type Shot = { at: Vec3; going: Vec3; left: number }
export type Fight = {
  squadron: Squadron; wave: number; foes: readonly Foe[]
  /** Yours, and theirs. */
  shots: readonly Shot[]; bolts: readonly Shot[]
  shield: number; most: number; mend: number
  guns: readonly [number, number]
  seed: number; next: number; pause: number; over: 'won' | 'lost' | null
}
export type Gun = { from: Vec3; aim: Vec3; held: boolean }
export const FOE = { health: 5, boss: 60, speed: 15, turn: 1.5, radius: 1.7, bossRadius: 3.4 }
const SHOT = { speed: 95, life: 1.15 }, BOLT = { speed: 21, life: 5, radius: 1.8 }
export const MOST_SHOTS = 36, MOST_BOLTS = 24

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const from = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const long = (a: Vec3) => Math.hypot(...a)

/** They come from ahead, spread out: a couch has a back, and so does whoever is on it. */
function wave(f: Fight, couch: Vec3, ahead: Vec3): Fight {
  const random = seeded(f.seed + f.wave * 13), count = f.squadron.fighters[f.wave]!, last = f.wave === f.squadron.fighters.length - 1
  const foe = (i: number, boss: boolean): Foe => { const a = Math.atan2(ahead[0], ahead[2]) + ((i + 0.5) / (count + (boss ? 1 : 0)) - 0.5) * 2 + (random() - 0.5) * 0.4, at = add(couch, [Math.sin(a) * 58, 1 + random() * 8, Math.cos(a) * 58]); return { id: f.next + i, boss, at, going: times(unit(from(couch, at)), FOE.speed), health: boss ? FOE.boss : FOE.health, run: 'in', time: 0, reload: 3 + random() * 4, side: random() < 0.5 ? -1 : 1, hit: 0 } }
  const foes = Array.from({ length: count }, (_, i) => foe(i, false))
  if (last && f.squadron.boss) foes.push(foe(count, true))
  return { ...f, foes, next: f.next + count + 1 }
}
const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export function startFight(squadron: Squadron, couch: Vec3, shield: number, seed: number, ahead: Vec3 = [0, 0, 1]): Fight {
  return wave({ squadron, wave: 0, foes: [], shots: [], bolts: [], shield, most: shield, mend: 0, guns: [0, 0], seed, next: 1, pause: 0, over: null }, couch, ahead)
}
export type Struck = 'fired' | 'hit' | 'folded' | 'hurt' | 'wave'
/** How far off a shot may be and still be led on to a target: hands shake, and couches wobble. */
const LEAD = Math.cos(0.055)

export function fightStep(before: Fight, now: { couch: Vec3; /** The way the couch faces. */ ahead?: Vec3; moving: Vec3; guns: readonly Gun[]; rate: number; power: number; seconds: number }): { fight: Fight; struck: Struck[]; at: Vec3[] } {
  const s = clamp(now.seconds, 0, 0.1), struck: Struck[] = [], at: Vec3[] = []
  if (before.over || !s) return { fight: before, struck, at }
  let f = before
  const ahead = now.ahead ?? [0, 0, 1]
  const random = seeded(f.seed + Math.floor(f.next * 7 + f.shots.length + f.bolts.length * 3))
  // Theirs: in, a burst, past the couch by a couch's width or three, and round again.
  const bolts: Shot[] = []
  let foes = f.foes.map((foe): Foe => {
    const to = from(now.couch, foe.at), far = long(to), speed = FOE.speed * (foe.boss ? 0.55 : 1), time = foe.time + s
    let run = foe.run, aim: Vec3
    if (run === 'in' && far < (foe.boss ? 24 : 13)) run = 'out'
    else if (run === 'out' && time > 9) run = 'in'
    const across = unit([to[2] * foe.side, 0, -to[0] * foe.side])
    // Past the couch, then up and round to somewhere in front of it again.
    const again = add(add(now.couch, ahead, foe.boss ? 38 : 50), [-ahead[2] * foe.side, 0, ahead[0] * foe.side], foe.boss ? 14 : 34), climb: Vec3 = [again[0], now.couch[1] + 8, again[2]]
    aim = run === 'in' ? unit(add(to, across, 9)) : unit(time < 1.1 ? add(times(to, -1), [0, far, 0], 0.8) : from(climb, foe.at))
    if (run === 'out' && time > 1.5 && long(from(climb, foe.at)) < 14) run = 'in'
    const k = 1 - Math.exp(-FOE.turn * s), going = times(unit(add(times(unit(foe.going), 1 - k), aim, k)), speed)
    let reload = foe.reload - s
    if (reload <= 0 && far < 70 && far > 9) {
      if (f.bolts.length + bolts.length < MOST_BOLTS) {
        // Aimed at where the couch will nearly be.
        const lead = add(now.couch, now.moving, far / BOLT.speed * 0.6), off = foe.boss ? 0.6 : 2.2, spread = (): Vec3 => [(random() - 0.5) * 2 * off, (random() - 0.5) * 2 * off, (random() - 0.5) * 2 * off]
        for (const side of foe.boss ? [-3, 0, 3] : [0]) bolts.push({ at: foe.at, going: times(unit(from(add(add(lead, spread()), across, side), foe.at)), BOLT.speed), left: BOLT.life })
      }
      reload = foe.boss ? 3.2 : 4.5 + random() * 3
    }
    return { ...foe, at: add(foe.at, going, s), going, run, time: run === foe.run ? time : 0, reload, hit: Math.max(0, foe.hit - s * 5) }
  })
  // Yours: one blaster on each arm, each with its own trigger.
  const guns: [number, number] = [f.guns[0], f.guns[1]], shots: Shot[] = []
  now.guns.slice(0, 2).forEach((gun, i) => {
    guns[i] = Math.max(0, guns[i]! - s)
    if (!gun.held || guns[i]! > 0 || f.shots.length + shots.length >= MOST_SHOTS) return
    guns[i] = 1 / now.rate
    let aim = unit(gun.aim), best = LEAD
    for (const foe of foes) {
      // Where it will be when the shot gets there.
      const flight = long(from(foe.at, gun.from)) / SHOT.speed, to = unit(from(add(foe.at, foe.going, flight), gun.from)), on = to[0] * gun.aim[0] + to[1] * gun.aim[1] + to[2] * gun.aim[2]
      if (on > best) { best = on; aim = to }
    }
    shots.push({ at: gun.from, going: times(aim, SHOT.speed), left: SHOT.life }); struck.push('fired')
  })
  // Everything in flight, looked at along the way it went this frame.
  const near = (shot: Shot, what: Vec3) => { const step = times(shot.going, s), rel = from(what, shot.at), k = clamp((rel[0] * step[0] + rel[1] * step[1] + rel[2] * step[2]) / (long(step) ** 2 || 1), 0, 1); return long(from(add(shot.at, step, k), what)) }
  const mine = [...f.shots, ...shots].filter(shot => {
    const i = foes.findIndex(foe => foe.health > 0 && near(shot, foe.at) < (foe.boss ? FOE.bossRadius : FOE.radius) + 0.4)
    if (i < 0) return shot.left > s
    const foe = foes[i]!, health = foe.health - now.power
    foes = foes.map((x, j) => j === i ? { ...x, health, hit: 1 } : x)
    struck.push(health > 0 ? 'hit' : 'folded'); at.push(foe.at)
    return false
  }).map(shot => ({ ...shot, at: add(shot.at, shot.going, s), left: shot.left - s }))
  let shield = f.shield, mend = f.mend + s
  const theirs = [...f.bolts, ...bolts].filter(bolt => {
    if (near(bolt, now.couch) > BOLT.radius) return bolt.left > s
    shield--; mend = 0; struck.push('hurt'); at.push(bolt.at)
    return false
  }).map(bolt => ({ ...bolt, at: add(bolt.at, bolt.going, s), left: bolt.left - s }))
  // The bubble mends itself if it is left alone.
  if (mend > 9 && shield < f.most && shield > 0) { shield++; mend = 5 }
  foes = foes.filter(foe => foe.health > 0)
  f = { ...f, foes, shots: mine, bolts: theirs, guns, shield, mend, next: f.next + 1 }
  if (shield <= 0) return { fight: { ...f, shield: 0, over: 'lost' }, struck, at }
  if (!foes.length) {
    const pause = f.pause + s
    if (f.wave >= f.squadron.fighters.length - 1) f = pause > 1 ? { ...f, pause, over: 'won' } : { ...f, pause }
    else if (pause > 2.5) { f = wave({ ...f, wave: f.wave + 1, pause: 0 }, now.couch, ahead); struck.push('wave') } else f = { ...f, pause }
  }
  return { fight: f, struck, at }
}
