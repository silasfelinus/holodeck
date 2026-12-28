// Proves that a populated room can be won: everything asked for is there, is the
// only thing that answers, can be reached and dug out, and nothing blocks CHOMP or
// the clear floor. Tests run it over thousands of seeds; the Hunt Workshop is to run
// it before a preset can be saved.
import { PROFILES, wanted } from './contract.ts'
import { longOf, populate, roundOf } from './place.ts'
import type { Population } from './place.ts'
import type { Challenge, HuntRoom } from './contract.ts'
import { handleOf } from './rack.ts'
import { skyProblems } from './sky.ts'
import type { PlaySpace } from './space.ts'
import { armsLength, comfortable, reachable } from './space.ts'

/** Every reason this room would be unfair, each with what is needed to see it again. Empty is good. */
export function problems(pop: Population): string[] {
  const { room, challenge, space, things, mouth } = pop, found: string[] = [], kinds = new Map(room.items.map(item => [item.id, item]))
  const say = (text: string) => found.push(`${room.id}/${challenge.id} seed ${pop.seed}, ${space.stance} ${space.size} m, eyes ${space.eye}: ${text}`)
  if (pop.sky) {
    for (const text of skyProblems(pop.sky, challenge)) say(text)
    if (pop.orders.length !== pop.sky.charts.length) say('the manifest does not add up')
    return found
  }
  const targets = things.filter(t => t.wanted), rest = things.length - targets.length, profile = PROFILES[challenge.classification]
  if (targets.length < challenge.targets[0] || targets.length > challenge.targets[1]) say(`${targets.length} to find`)
  if (pop.wants.length > 1 && pop.orders.length !== pop.wants.length) say('a line of the manifest has nothing to find')
  if (rest < profile.distractors[0] || rest > profile.distractors[1]) say(`${rest} other things`)
  if (pop.orders.reduce((n, o) => n + o.count, 0) !== targets.length) say('the manifest does not add up')
  // A pile lies in columns that are far enough apart by themselves.
  const solid = things.filter(t => !t.cover && (t.wanted || !kinds.get(t.item)!.pile))
  for (const [i, order] of pop.orders.entries()) if (targets.filter(t => t.order === i).length !== order.count) say(`line ${i + 1} of the manifest does not add up`)
  for (const t of things) {
    const item = kinds.get(t.item)!, tint = item.tints?.[t.tint]?.name
    if (pop.wants.some(want => wanted(item, want, tint, t.traits)) !== t.wanted) say(`${t.item} ${t.id} ${t.wanted ? 'does not answer' : 'would answer too'}`)
    if (!t.at.every(Number.isFinite) || !t.turn.every(Number.isFinite)) say(`${t.item} ${t.id} is nowhere`)
    if (!comfortable(space, t.at)) say(`${t.item} ${t.id} is out of reach at ${t.at}`)
    if (space.stance === 'walk' && armsLength(space, t.at[0], t.at[2]) <= 0) say(`${t.item} ${t.id} lies where feet go`)
    if (Math.hypot(t.at[0] - mouth.at[0], t.at[1] - mouth.at[1], t.at[2] - mouth.at[2]) < 0.3) say(`${t.item} ${t.id} is in CHOMP's mouth already`)
  }
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i]!, b = solid[j]!, ka = kinds.get(a.item)!, kb = kinds.get(b.item)!, apart = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2])
    if (apart < 0.75 * (Math.min(roundOf(ka, a), longOf(ka, a)) + Math.min(roundOf(kb, b), longOf(kb, b)))) say(`${a.item} ${a.id} is inside ${b.item} ${b.id}`)
  }
  const columns = new Map<string, number[]>()
  for (const t of things) if (t.cell >= 0) { const key = t.zone + t.cell; columns.set(key, [...columns.get(key) ?? [], t.layer]) }
  for (const [key, layers] of columns) if (layers.sort((a, b) => a - b).some((layer, i) => layer !== i)) say(`column ${key} has a gap`)
  if (challenge.hidden !== 'out') for (const t of targets) if (t.cell >= 0) {
    const above = columns.get(t.zone + t.cell)!.length - 1 - t.layer
    if (above < challenge.hidden[0] || above > challenge.hidden[1]) say(`${t.item} ${t.id} is under ${above}`)
  }
  if (pop.racks.length) {
    const hidden = targets.filter(t => t.nook >= 0).length, [least, most] = challenge.tucked ?? [0, 0]
    if (hidden < least || hidden > most) say(`${hidden} of what is asked for is put away`)
    for (const nook of pop.nooks) for (const open of [false, true]) { const at = handleOf(nook, open); if (!reachable(space, at) || (space.stance === 'walk' && armsLength(space, at[0], at[2]) <= 0)) say(`${nook.form} ${nook.id} cannot be ${open ? 'shut' : 'opened'} from the floor`) }
    for (const t of things) if (t.nook >= pop.nooks.length || (t.nook >= 0 && pop.nooks[t.nook]!.id !== t.nook)) say(`${t.item} ${t.id} is behind something that is not there`)
  }
  return found
}
/** Many seeds of one assignment on one floor. Stops at the first few that are wrong. */
export function sweep(room: HuntRoom, challenge: Challenge, space: PlaySpace, from: number, count: number, most = 5): string[] {
  const found: string[] = []
  for (let seed = from; seed < from + count && found.length < most; seed++) {
    try { found.push(...problems(populate(room, challenge, space, seed))) } catch (error) { found.push(`${room.id}/${challenge.id} seed ${seed}, ${space.stance} ${space.size} m, eyes ${space.eye}: ${(error as Error).message}`) }
  }
  return found
}
