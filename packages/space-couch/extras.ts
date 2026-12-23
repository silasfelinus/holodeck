// Four things the owner picked on 2026-12-22: lost furniture that comes home
// behind the couch and flies with it ever after; whatever is between the
// cushions after a trip; stray television to follow to a planet nobody lists;
// and a comet with a tail worth being in. Pure; meshes are in oddments.ts.
import { beside } from './finds.ts'
import type { Place } from './finds.ts'
import type { Vec3 } from './sculpt.ts'

// ----- The flying living room -----
export type Lost = { id: string; name: string; at: Vec3; /** What it does for you once it is home. */ does: string; /** Where it stands in the room, room-local, and which way it faces. */ home: Vec3; yaw: number; /** Where it flies, from the couch. */ beside: Vec3 }
export const FURNITURE: readonly Lost[] = [
  { id: 'armchair', name: 'armchair', at: beside('mars', [-13, 6, 9]), does: 'It wants to come on missions. You start each one with one more heart.', home: [2.7, 0, 3.1], yaw: 2.4, beside: [4.4, -0.5, 3.2] },
  { id: 'lamp', name: 'standing lamp', at: beside('neptune', [-15, 4, 9]), does: 'Shy creatures come nearer to a lamp. You can scan from further off.', home: [-3.45, 0, 0.55], yaw: 0.6, beside: [-4.4, -0.3, 2.6] },
  { id: 'fridge', name: 'fridge', at: beside('uranus', [14, -5, -10]), does: 'Six more places in the hold, chilled.', home: [3.45, 0, 0.62], yaw: 2.6, beside: [5.6, -0.4, 0.2] },
  { id: 'piano', name: 'upright piano', at: beside('saturn', [-6, 16, -16]), does: 'Bounties pay a tenth more, because now you arrive with music.', home: [-3.62, 0, 2.2], yaw: -Math.PI / 2, beside: [-5.9, -0.7, -0.4] },
  { id: 'clock', name: 'grandfather clock', at: beside('pluto', [-17, 5, -8]), does: 'It is wrong about everything except comets. One more ice from every one.', home: [3.72, 0, 2.05], yaw: Math.PI / 2, beside: [3.3, 0.4, -3.6] },
]
export const lost = (id: string | null) => FURNITURE.find(f => f.id === id)
export const TOW_REACH = 11

// ----- Between the cushions -----
export type Crumb = { id: string; words: string; credits?: number; alive?: true }
export const CRUMBS: readonly Crumb[] = [
  { id: 'coin', words: 'Eleven credits in coins, warm. One has your face on it, older.', credits: 11 },
  { id: 'crab', words: 'A crab the size of a thumb, in a thimble. It has been paying rent. It would like a receipt.', alive: true },
  { id: 'sock', words: 'The other sock. Not yours. Not anybody\'s you know. It is still damp from somewhere with two suns.' },
  { id: 'remote', words: 'A remote with one button. You press it. Very far away, something goes click.' },
  { id: 'fish', words: 'A small fish in no water at all. It says it is fine, and that you should see the other cushion.', alive: true },
  { id: 'marble', words: 'A marble with weather. If you hold it to your ear, somebody is complaining about the weather.' },
  { id: 'key', words: 'A brass key tagged SPARE. There is no lock on this couch. There was no lock on this couch.', credits: 5 },
  { id: 'dragon', words: 'A dragon, asleep on nine pence. You leave the nine pence.', alive: true },
  { id: 'spoon', words: 'A spoon from the Serendipity bar. Vox has been counting. Vox has not said anything.' },
  { id: 'letter', words: 'A letter to you, in your writing, dated Thursday week. It only says: not that button.' },
  { id: 'hand', words: 'A hand. It shakes yours, politely, and goes back in for its hat.', alive: true },
  { id: 'crumb', words: 'A toast crumb. Under the glass it has a town on it. They wave. You close the cushion very, very gently.', credits: 20 },
]
export const crumb = (id: string) => CRUMBS.find(c => c.id === id)

// ----- Lost channels -----
export type Signal = { id: string; channel: number; at: Vec3; /** What is on. */ show: string }
export const SIGNALS: readonly Signal[] = [
  { id: 'ch-3', channel: 3, at: [30, 9, -118], show: 'Channel 3: a cookery programme. The host is making soup for somebody who is late. "Go out past the cold ones," the host tells the pan, "and turn left."' },
  { id: 'ch-7', channel: 7, at: [178, 4, 62], show: 'Channel 7: a quiz, forty years old. Nobody has answered in a while. The question is how far, and the clock behind the desk is a map.' },
  { id: 'ch-11', channel: 11, at: [-120, 12, 66], show: 'Channel 11: the test card. The little girl puts down her chalk, looks at you, and writes a zero.' },
]
/** How near a signal can be heard at all, and how near it can be held. */
export const HEAR = 78, HOLD = 13
/** Where every programme nobody is watching ends up. */
export const ZERO: Place = { id: 'zero', name: 'Channel Zero', at: [-176, -8, 150], reach: 19, berth: [-164, -7, 139] }
export const ZERO_BODY = { at: ZERO.at, radius: 6.5 }

// ----- The comet -----
export const LAP = 66
/** The comet's head and heading, `t` seconds in. Its tail is dead straight behind it, level. */
export function comet(t: number): { at: Vec3; yaw: number } {
  const spot = (time: number): Vec3 => { const a = time / LAP * 2 * Math.PI; return [48 + 158 * Math.cos(a), 27 + 7 * Math.sin(a * 2 + 0.6), 14 + 150 * Math.sin(a)] }
  const at = spot(t), next = spot(t + 0.05)
  return { at, yaw: Math.atan2(next[0] - at[0], next[2] - at[2]) }
}
export const TAIL = { from: 5, long: 66, narrow: 2.2, wide: 7 }
/** Behind the head, to its right and above it. */
export function tailSpot(t: number, at: Vec3) { const c = comet(t), dx = at[0] - c.at[0], dz = at[2] - c.at[2], s = Math.sin(c.yaw), k = Math.cos(c.yaw); return { back: -(dx * s + dz * k), side: dx * k - dz * s, up: at[1] - c.at[1] } }
export function inTail(t: number, at: Vec3): boolean { const { back, side, up } = tailSpot(t, at), k = (back - TAIL.from) / TAIL.long; return k >= 0 && k <= 1 && Math.hypot(side, up) < TAIL.narrow + (TAIL.wide - TAIL.narrow) * k }
/** Carried along with the tail for `s` seconds: the same spot in it, and turned as it turns. */
export function carry(t: number, s: number, at: Vec3, yaw: number): { at: Vec3; yaw: number } {
  const { back, side, up } = tailSpot(t, at), c = comet(t + s), n = Math.sin(c.yaw), k = Math.cos(c.yaw)
  let turn = c.yaw - comet(t).yaw
  if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI
  return { at: [c.at[0] - n * back + k * side, c.at[1] + up, c.at[2] - k * back - n * side], yaw: yaw + turn }
}
/** Where to wait so that the tail comes over you, for a couch that does `speed`. */
export function meetComet(t: number, at: Vec3, speed: number): Vec3 {
  for (let wait = 3; wait < LAP + 3; wait += 0.5) { const c = comet(t + wait).at; if (Math.hypot(c[0] - at[0], c[2] - at[2]) < speed * (wait - 1.5)) return c }
  return comet(t + LAP).at
}
/** Seconds in the tail for each piece of ice, and the most from one ride. */
export const ICE_EVERY = 1.5, ICE_MOST = 6
