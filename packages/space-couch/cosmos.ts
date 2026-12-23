// Everything that can happen to a couch in the solar system beyond flying it
// (t-139): stopping at places, visitors, mining, scanning, the shop, the bar's
// quests and the tables. One state, stepped every frame and changed by
// pressing a row of the card in front of you. Pure: luck comes from the caller.
import { BETS, canBet, deal, dieWins, double, face, hit, payout, roll, shoe, stand, total } from './casino.ts'
import type { Card, Hand } from './casino.ts'
import { CREATURES, DEPOSITS, MINE_REACH, PLACES, SCAN_REACH, place as listed } from './finds.ts'
import type { Creature, Deposit } from './finds.ts'
import { encounter } from './encounters.ts'
import { bountyOf, bountyTodo, drop, freeRoom, paid, picked, pinned, take } from './bounties.ts'
import { CRUMBS, FURNITURE, HEAR, HOLD, ICE_EVERY, ICE_MOST, SIGNALS, TOW_REACH, ZERO, lost } from './extras.ts'
import type { Crumb, Signal } from './extras.ts'
import { PORTS } from './ports.ts'
import { RAIDS, raidAt, raidPay } from './raids.ts'
import type { ArenaId } from './skirmish.ts'
import type { PlaceId } from './finds.ts'
import { MINERALS, NEW_LEDGER, UPGRADES, affords, buy, carried, costWords, feel, give, has, holdWorth, nextLevel, room, sellHold } from './ledger.ts'
import type { Ledger, UpgradeId } from './ledger.ts'
import { QUESTS, met, offered, quest } from './quests.ts'
import { mightVisit, visit } from './wander.ts'
import type { Outcome } from './wander.ts'
import type { Vec3 } from './sculpt.ts'

export type Row = { label: string; note?: string; /** Cannot be pressed now. */ off?: true; go: (c: Cosmos, luck: () => number) => Cosmos }
export type Panel = { key: string; title: string; text: string; rows: readonly Row[]; /** Long rows, one to a line, with the last two side by side. */ list?: true; cards?: { you: readonly Card[]; dealer: readonly Card[]; hidden: boolean } }
type Menu = 'bar' | 'jobs' | 'job' | 'shop' | 'tables' | 'blackjack' | 'die' | 'ione' | 'camp' | 'board' | 'offer' | 'port' | 'raid'
export type Visitor = { id: string; /** Seconds since they set off, then since they arrived, then since they left. */ time: number; stage: 'coming' | 'here' | 'going'; said: string | null }
export type Work = { kind: 'mine' | 'scan' | 'hook' | 'tow' | 'tune'; id: string; done: number }
export type Cosmos = {
  ledger: Ledger
  /** This trip only. */
  mined: readonly string[]
  seen: readonly string[]
  menu: Menu | null
  /** The port whose card is up. */
  where: PlaceId | null
  page: number
  job: string | null
  /** The last thing anyone said, shown in place of the menu's own words. */
  word: string | null
  /** A place that has been left, until the couch really leaves it. */
  shy: string | null
  visitor: Visitor | null
  /** Seconds of quiet flying until the next one. */
  quiet: number
  work: Work | null
  hand: Hand | null
  bet: number
  /** Cocoa on the side table, until the couch is home. */
  cocoa: boolean
  toast: { words: string; left: number } | null
  /** Off the couch and behind something solid: which mission. */
  raiding: ArenaId | null
  /** Furniture on the end of the beam: it is yours once it is home. */
  towing: string | null
  /** In a comet's tail: for how long, and what has been caught. */
  surf: { time: number; ice: number } | null
  /** Seconds left of the push out of one. */
  burst: number
}
export type Happening = 'coming' | 'arrived' | 'place' | 'mined' | 'scanned' | 'full' | 'hooked' | 'fight' | 'tuned' | 'surf' | 'ice'
export const FIRST_QUIET = 28
export const newCosmos = (ledger: Ledger = NEW_LEDGER): Cosmos => ({ ledger, mined: [], seen: [], menu: null, where: null, page: 0, job: null, word: null, shy: null, visitor: null, quiet: FIRST_QUIET, work: null, hand: null, bet: 5, cocoa: false, toast: null, raiding: null, towing: null, surf: null, burst: 0 })
/** Everywhere that can be stopped at, the one that is on no chart included. */
export const place = (id: string) => id === 'zero' ? ZERO : listed(id)
export const tuned = (l: Ledger) => SIGNALS.every(x => l.flags.includes(x.id))
export const placesFor = (l: Ledger) => tuned(l) ? [...PLACES, ZERO] : PLACES

const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const say = (c: Cosmos, words: string, left = 5): Cosmos => ({ ...c, toast: { words, left } })
const own = (c: Cosmos, ledger: Ledger): Cosmos => ({ ...c, ledger })
const flag = (l: Ledger, name: string): Ledger => has(l, name) ? l : { ...l, flags: [...l.flags, name] }
const unflag = (l: Ledger, name: string): Ledger => ({ ...l, flags: l.flags.filter(f => f !== name) })
const counted = (l: Ledger): Ledger => ({ ...l, quests: { ...l.quests, count: l.quests.count + 1 } })

export function apply(ledger: Ledger, o: Outcome): Ledger {
  let l = ledger
  if (o.lose) for (const id of Object.keys(MINERALS) as (keyof typeof MINERALS)[]) l = give(l, { [id]: -(o.lose === 'all' ? l.cargo[id] : Math.ceil(l.cargo[id] / 2)) })
  l = give(l, { credits: o.credits ?? 0, ...o.cargo })
  if (o.standing) l = feel(l, o.standing)
  if (o.flag) l = flag(l, o.flag)
  return o.unflag ? unflag(l, o.unflag) : l
}

/** What the couch could be working on from here: the nearest thing in reach. */
type Reachable = { id: string; name: string; at: Vec3 }
export function inReach(c: Cosmos, at: Vec3): { kind: 'mine'; it: Deposit } | { kind: 'scan'; it: Creature } | { kind: 'hook' | 'tow' | 'tune'; it: Reachable } | null {
  const b = bountyOf(c.ledger)
  if (b?.kind === 'fetch' && !c.ledger.bounty.stage && gap(at, b.at) < SCAN_REACH) return { kind: 'hook', it: { id: 'bounty', name: b.thing, at: b.at } }
  const stray = SIGNALS.find(x => gap(at, x.at) < HOLD && !has(c.ledger, x.id))
  if (stray) return { kind: 'tune', it: { id: stray.id, name: 'channel ' + stray.channel, at: stray.at } }
  const chair = c.towing ? undefined : FURNITURE.find(x => gap(at, x.at) < TOW_REACH && !c.ledger.house.includes(x.id))
  if (chair) return { kind: 'tow', it: chair }
  const reach = MINE_REACH * (c.ledger.levels.cling ? 1.4 : 1)
  let best: ReturnType<typeof inReach> = null, near = Infinity
  for (const it of DEPOSITS) { const d = gap(at, it.at); if (d < reach && d < near && !c.mined.includes(it.id)) { near = d; best = { kind: 'mine', it } } }
  for (const it of CREATURES) { const d = gap(at, it.at); if (d < SCAN_REACH * (c.ledger.house.includes('lamp') ? 1.5 : 1) && d < near && !c.ledger.scans.includes(it.id)) { near = d; best = { kind: 'scan', it } } }
  return best
}

/** One frame. `busy` is a conversation or a race of the trip's own; `using` is the trigger or key held down. */
export function stepCosmos(from: Cosmos, now: { at: Vec3; busy: boolean; using: boolean; seconds: number; luck: () => number; /** On the way somewhere else: ports it passes keep quiet, all but this one. */ bound?: Vec3 | null; /** In a comet's tail. */ tail?: boolean }): { cosmos: Cosmos; happened: Happening[] } {
  const { at, busy, using, seconds: s, luck } = now, happened: Happening[] = []
  let c = from
  if (c.raiding) return { cosmos: c, happened }
  if (c.toast) c = { ...c, toast: c.toast.left > s ? { ...c.toast, left: c.toast.left - s } : null }
  // Places.
  if (c.shy && gap(at, place(c.shy)!.at) > place(c.shy)!.reach * 1.35) c = { ...c, shy: null }
  const here = placesFor(c.ledger).find(p => gap(at, p.at) <= p.reach * (c.menu ? 1.5 : 1))
  if (c.menu && !here) c = { ...c, menu: null, where: null, word: null, hand: null }
  if (!c.menu && here && here.id !== c.shy && (!now.bound || now.bound === here.at) && !busy && !c.visitor) { c = { ...c, where: here.id, menu: here.id === 'camp' ? 'camp' : here.id === 'serendipity' ? 'bar' : 'port', page: 0, word: null, work: null }; happened.push('place') }
  // A comet: ice while it lasts, and a push on the way out.
  if (c.burst) c = { ...c, burst: Math.max(0, c.burst - s) }
  if (now.tail && !c.menu && !busy) {
    const was = c.surf ?? { time: 0, ice: 0 }, time = was.time + s, most = ICE_MOST + (c.ledger.house.includes('clock') ? 1 : 0), due = Math.min(most, Math.floor(time / ICE_EVERY)) > was.ice && carried(c.ledger) < room(c.ledger)
    if (!c.surf) { happened.push('surf'); c = say(c, 'You are in the tail. Stay in the middle.', 3) }
    if (due) { happened.push('ice'); c = say(own(c, give(c.ledger, { ice: 1 })), 'Comet ice, ' + (was.ice + 1) + '. Hold ' + (carried(c.ledger) + 1) + ' of ' + room(c.ledger) + '.', 2) }
    c = { ...c, surf: { time, ice: was.ice + (due ? 1 : 0) } }
  } else if (c.surf) {
    const { time, ice } = c.surf
    c = { ...c, surf: null }
    if (time > 1) c = say({ ...c, burst: c.ledger.levels.wax ? 14 : 7 }, 'Out of the tail after ' + Math.round(time) + ' seconds, ' + (ice ? 'with ' + ice + ' ice and' : 'with') + ' a good push.', 4)
  }
  // A quest that is only a matter of getting there.
  const q = quest(c.ledger.quests.active)
  if (q?.goal.kind === 'go' && c.ledger.quests.count === 0 && gap(at, encounter(q.goal.to)!.at) <= encounter(q.goal.to)!.reach) {
    c = own(c, counted(c.ledger))
    c = q.id === 'deed' ? say(own(c, flag(c.ledger, 'deed')), 'The Auditor looks the other way for exactly as long as it takes. You have the deed.', 8) : say(c, 'Done. Back to Serendipity when you like.', 6)
    happened.push('scanned')
  }
  // Whoever a bounty is on has been seen first, or has seen you.
  const b = bountyOf(c.ledger)
  if (b?.kind === 'hunt' && !busy && !c.menu && !c.visitor && gap(at, b.at) < 34) happened.push('fight')
  // Visitors.
  const v = c.visitor
  if (v) {
    const time = v.time + s
    if (v.stage === 'coming' && time >= COMING && !busy && !c.menu) { c = { ...c, visitor: { ...v, stage: 'here', time: 0 } }; happened.push('arrived') }
    else if (v.stage === 'going' && time >= GOING) c = { ...c, visitor: null, quiet: 35 + 45 * luck() }
    else c = { ...c, visitor: { ...v, time } }
  } else if (!busy && !c.menu && !c.work) {
    const quiet = c.quiet - s
    c = { ...c, quiet }
    if (quiet <= 0) {
      const might = mightVisit(c.ledger, c.seen)
      // Whoever feels most about you, either way, is likelier to come looking.
      const weight = (who: string) => who === 'odd' ? 0.8 : 1 + Math.abs(c.ledger.standing[who as 'pirates']) * 0.12
      let pick = luck() * might.reduce((n, x) => n + weight(x.who), 0)
      const next = might.find(x => (pick -= weight(x.who)) <= 0) ?? might[0]!
      c = { ...c, visitor: { id: next.id, time: 0, stage: 'coming', said: null }, seen: [...c.seen, next.id].slice(-9) }
      happened.push('coming')
    }
  }
  // Mining and scanning.
  const target = !busy && !c.menu && !(c.visitor && c.visitor.stage === 'here') ? inReach(c, at) : null
  if (!target || !using) { if (c.work) c = { ...c, work: null } }
  else {
    const same = c.work?.id === target.it.id ? c.work.done : 0, time = target.kind === 'tune' ? 2.6 : target.kind === 'tow' ? 2 : target.kind === 'scan' ? 1.8 : c.ledger.levels.cling ? 1.1 : 2.2, done = same + s / time
    if (done < 1) c = { ...c, work: { kind: target.kind, id: target.it.id, done } }
    else if (target.kind === 'tow') { const it = target.it; c = say({ ...c, work: null, towing: it.id }, 'The ' + it.name + ' is on the beam. It is yours if you get it home.', 7); happened.push('hooked') }
    else if (target.kind === 'tune') {
      const it = SIGNALS.find(x => x.id === target.it.id)!, l = flag(c.ledger, it.id)
      c = say({ ...c, work: null, ledger: l }, it.show + (tuned(l) ? ' Three pieces of one map: Channel Zero is on your armrest.' : ''), 13)
      happened.push('tuned')
    }
    else if (target.kind === 'hook') { c = say({ ...c, work: null, ledger: picked(c.ledger) }, 'Hooked. ' + bountyTodo(picked(c.ledger)) + '.', 6); happened.push('hooked') }
    else if (target.kind === 'scan') {
      const it = target.it, l = give({ ...c.ledger, scans: [...c.ledger.scans, it.id] }, { credits: it.pays })
      c = say({ ...c, work: null, ledger: q?.goal.kind === 'scan' ? counted(l) : l }, it.name + '. ' + it.note + ' +' + it.pays + ' cr', 9)
      happened.push('scanned')
    } else if (target.kind === 'mine') {
      const it = target.it, before = carried(c.ledger), l = give(c.ledger, { [it.mineral]: it.amount + (c.ledger.levels.cling > 1 ? 1 : 0) }), got = carried(l) - before
      c = { ...c, work: null }
      if (!got) { c = say(c, 'The hold is full. Serendipity buys, and sells ottomans.', 5); happened.push('full') }
      else { c = say({ ...c, ledger: l, mined: [...c.mined, it.id] }, '+' + got + ' ' + MINERALS[it.mineral].name + '. Hold ' + carried(l) + ' of ' + room(l) + '.', 4); happened.push('mined') }
    }
  }
  return { cosmos: c, happened }
}
/** Seconds a visitor takes to pull alongside, and to be gone again. */
export const COMING = 5, GOING = 4
/** Coming home ends the trip: what was mined grows back, what was earned stays. */
export function landed(c: Cosmos): Cosmos { const it = lost(c.towing); return newCosmos(it && !c.ledger.house.includes(it.id) ? { ...c.ledger, house: [...c.ledger.house, it.id] } : c.ledger) }
/** Home from a trip: everything that landed() does, something has got between the cushions, and if anything came along, a word about it. */
export function home(c: Cosmos): Cosmos {
  const it = lost(c.towing), back = landed(c), next = { ...back, ledger: { ...back.ledger, rummage: true } }
  return it ? say(next, 'The ' + it.name + ' is home. ' + it.does + ' It will be flying with you.', 10) : next
}
/** A hand between the cushions. Everything there is comes out once before anything comes out twice. */
export function reachIn(c: Cosmos, luck: () => number): { cosmos: Cosmos; found: Crumb } | null {
  if (!c.ledger.rummage) return null
  const fresh = CRUMBS.filter(x => !c.ledger.crumbs.includes(x.id)), list = fresh.length ? fresh : CRUMBS, found = list[Math.min(list.length - 1, Math.floor(luck() * list.length))]!
  const l = give({ ...c.ledger, rummage: false, crumbs: fresh.length ? [...c.ledger.crumbs, found.id] : c.ledger.crumbs }, { credits: found.credits ?? 0 })
  return { cosmos: say({ ...c, ledger: l }, found.words + (found.credits ? ' +' + found.credits + ' cr' : ''), 9), found }
}
/** The stray channel nearest to here, and how well it comes in, 0 to 1. */
export function hearing(c: Cosmos, at: Vec3): { signal: Signal; strength: number } | null {
  let best: ReturnType<typeof hearing> = null
  for (const signal of SIGNALS) { const strength = 1 - (gap(at, signal.at) - HOLD) / (HEAR - HOLD); if (strength > (best?.strength ?? 0) && !has(c.ledger, signal.id)) best = { signal, strength: Math.min(1, strength) } }
  return best
}

// ----- The card -----
const to = (menu: Menu, word: string | null = null): Row['go'] => c => ({ ...c, menu, word, page: 0, hand: menu === 'blackjack' ? c.hand : null })
const leave: Row = { label: 'Fly on', go: c => ({ ...c, menu: null, word: null, hand: null, where: null, shy: c.where }) }
const back: Row = { label: 'Back to the bar', go: to('bar') }
/** Ione's own terms, once the deed has been given back. */
export const free = (l: Ledger) => has(l, 'ione-free')

/** What a bounty wants done at the port the couch is parked at. */
function bountyRows(c: Cosmos): Row[] {
  const b = bountyOf(c.ledger), { stage } = c.ledger.bounty
  if (!b || b.kind === 'hunt' || b.kind === 'raid') return []
  if (b.kind === 'haul' && !stage && c.where === b.from) return [{ label: 'Load ' + b.crates + ' crates', note: freeRoom(c.ledger) + ' free', ...(freeRoom(c.ledger) < b.crates ? { off: true as const } : {}), go: x => ({ ...x, ledger: picked(x.ledger), word: 'They go in like a jigsaw nobody has checked. ' + b.crates + ' crates of ' + b.what + ', for ' + place(b.to)!.name + '.' }) }]
  if (stage && c.where === b.to) return [{ label: b.kind === 'haul' ? 'Unload the crates' : 'Hand it over', note: b.pay + ' cr', go: x => ({ ...x, ledger: paid(x.ledger), word: (b.kind === 'haul' ? 'Every crate is counted, and one is counted twice, in your favour. ' : 'It is hugged, or signed for, depending on who is asking. ') + 'You are paid ' + b.pay + ' credits.' }) }]
  return []
}
function board(c: Cosmos): Panel {
  const b = bountyOf(c.ledger)
  if (b) return {
    key: 'bounty', title: b.title, text: c.word ?? bountyTodo(c.ledger) + '. It is on the armrest map, and pays ' + b.pay + '.',
    rows: [{ label: 'Give it up', go: x => ({ ...own(x, drop(x.ledger)), word: '"It will still be there," says Vox, pinning it back up. "It always is."' }) }, back],
  }
  const list = pinned(c.ledger)
  return {
    key: 'board', title: 'Bounty board', list: true, text: c.word ?? (c.ledger.bounty.done ? c.ledger.bounty.done + ' done. Your name is on a small brass plate, spelt nearly right.' : 'Cork, pins, and a sign: ONE AT A TIME. The last person who took two is still out there.'),
    rows: [...list.map((o, i): Row => ({ label: o.title, note: o.pay + ' cr', go: x => ({ ...x, menu: 'offer', page: i, word: null }) })), { label: 'Another board', note: 'shuffle', go: x => own(x, { ...x.ledger, bounty: { ...x.ledger.bounty, board: x.ledger.bounty.board + 1 } }) }, back],
  }
}
function offer(c: Cosmos): Panel {
  const o = pinned(c.ledger)[c.page]!, tight = o.kind === 'haul' && room(c.ledger) < o.crates
  return {
    key: 'offer-' + o.kind, title: o.title, text: o.ask + ' ' + (o.kind === 'fetch' ? 'Wanted at ' + place(o.to)!.name + '.' : tight ? 'Your hold takes ' + room(c.ledger) + '.' : o.kind === 'hunt' ? 'Both armrests have a blaster in them. They always did.' : o.kind === 'raid' ? 'It is at ' + place(o.to)!.name + '.' : ''),
    rows: [{ label: 'Take it', note: o.pay + ' cr', go: x => { const ledger = take(x.ledger, x.page); return { ...x, ledger, menu: 'bar', page: 0, word: bountyTodo(ledger) + '. It is on the armrest map.' } } }, { label: 'Leave it', go: to('board') }],
  }
}
/** Taken from Channel Zero, once. */
const ears = (c: Cosmos): Row[] => c.where === 'zero' && !has(c.ledger, 'ears') ? [{ label: 'Take the rabbit ears', go: x => ({ ...own(x, flag(give(x.ledger, { credits: 150 }), 'ears')), word: 'They fit the armrest as if they had been waiting. Everything lost, shy or shiny is on your map now. The planet waves you off with a hundred and fifty credits in unpaid residuals.' }) }] : []
/** Whoever is making trouble here. */
const raidRow = (id: ArenaId, c: Cosmos): Row => ({ label: 'Help with the ' + RAIDS[id].foes, note: raidWorth(c, id) + ' cr', go: to('raid') })
const wanted = (c: Cosmos, id: ArenaId) => { const b = bountyOf(c.ledger); return b?.kind === 'raid' && b.arena === id ? b : null }
const raidWorth = (c: Cosmos, id: ArenaId) => wanted(c, id)?.pay ?? raidPay(id, has(c.ledger, 'raid-' + id))
function brief(c: Cosmos): Panel {
  const id = raidAt(c.where)!, story = RAIDS[id]
  return {
    key: 'raid-' + id, title: story.title, text: story.ask,
    rows: [{ label: 'Go in', note: raidWorth(c, id) + ' cr', go: x => ({ ...x, raiding: id }) }, { label: 'Not today', go: to(id === 'casino' ? 'tables' : 'port') }],
  }
}
export function wonRaid(c: Cosmos): Cosmos {
  const id = c.raiding
  if (!id) return c
  const pay = raidWorth(c, id), ledger = flag(wanted(c, id) ? paid(c.ledger) : give(c.ledger, { credits: pay }), 'raid-' + id)
  return { ...c, raiding: null, menu: id === 'casino' ? 'tables' : 'port', ledger: id === 'casino' && !has(c.ledger, 'raid-casino') ? feel(ledger, { refugees: 1 }) : ledger, word: RAIDS[id].thanks + ' +' + pay + ' credits.' }
}
/** Nothing is lost but the afternoon. */
export const lostRaid = (c: Cosmos, gaveUp = false): Cosmos => c.raiding ? { ...c, raiding: null, menu: c.raiding === 'casino' ? 'tables' : 'port', word: gaveUp ? '"Sensible," says Marjoram. "They will still be here."' : RAIDS[c.raiding].lost } : c
/** The Mirage, the Zoo and the Velvet Nebula. */
function port(c: Cosmos): Panel {
  const p = PORTS[c.where as keyof typeof PORTS]
  return {
    key: 'port-' + c.where, title: p.title, text: c.word ?? p.text,
    rows: [...bountyRows(c), ...(raidAt(c.where) ? [raidRow(raidAt(c.where)!, c)] : []), ...ears(c), ...p.rows.map((row): Row => ({ label: row.label, ...(row.cost ? { note: row.cost + ' cr', ...(c.ledger.credits < row.cost ? { off: true as const } : {}) } : {}), go: (x, luck) => ({ ...x, word: row.replies[Math.min(row.replies.length - 1, Math.floor(luck() * row.replies.length))]!, ledger: give(x.ledger, { credits: -(row.cost ?? 0) }) }) })), leave],
  }
}
/** The fight is over, one way or the other. */
export const wonFight = (c: Cosmos): Cosmos => { const b = bountyOf(c.ledger); return b ? say(own(c, paid(c.ledger)), b.title + ': seen off. ' + b.pay + ' credits, wired by someone who sounds relieved.', 8) : c }
export function lostFight(c: Cosmos): Cosmos { return say(own(c, apply(c.ledger, { reply: '', lose: 'half' })), 'The bubble popped. Vox has towed you in, and has not said anything about it, twice. The job is still open.', 9) }

function finish(c: Cosmos): Cosmos {
  const q = quest(c.ledger.quests.active)!
  let l = c.ledger
  if (q.goal.kind === 'bring') l = give(l, Object.fromEntries(Object.entries(q.goal.cargo).map(([key, n]) => [key, -n!])))
  l = give(l, { credits: q.credits })
  if (q.standing) l = feel(l, q.standing)
  if (q.flag) l = flag(l, q.flag)
  return { ...c, word: q.thanks, menu: q.by === 'Ione' ? 'ione' : 'bar', ledger: { ...l, quests: { done: [...l.quests.done, q.id], active: null, count: 0 } } }
}
function endDeed(c: Cosmos, name: 'ione-free' | 'deed-sold', word: string, credits = 0): Cosmos {
  const l = flag(unflag(give(c.ledger, { credits }), 'deed'), name)
  return { ...c, menu: 'ione', word, ledger: { ...l, quests: { done: [...l.quests.done, 'deed'], active: null, count: 0 } } }
}

function bar(c: Cosmos): Panel {
  const q = quest(c.ledger.quests.active), ready = q && q.id !== 'deed' && met(c.ledger, q), worth = holdWorth(c.ledger)
  const job: Row = ready ? { label: 'Finish: ' + q.title, go: finish } : { label: q ? 'The job: ' + q.title : 'Ask Vox for work', go: q ? c2 => ({ ...c2, menu: 'job', job: q.id, word: null }) : to('jobs') }
  return {
    key: 'bar', title: has(c.ledger, 'sign') ? 'Serendipity' : 'Serendipit', text: c.word ?? '"You brought your own seating. Good." Under the floor, somebody very large is breathing.',
    rows: [...bountyRows(c), job, { label: bountyOf(c.ledger) ? 'The bounty' : 'Bounty board', go: to('board') }, { label: 'Upgrades', note: 'repair bay', go: to('shop') }, { label: 'The casino', note: 'credits only', go: to('tables') }, worth ? { label: 'Sell the hold', note: worth + ' cr', go: x => ({ ...x, ledger: sellHold(x.ledger), word: 'Vox weighs it by eye and pays you ' + worth + ' credits. The lint is taken away in a separate vehicle.' }) } : { label: 'Order something hot', go: x => ({ ...x, cocoa: true, word: 'Cocoa arrives by tray, by drone, by apology. It is on your side table now, steaming.' }) }, { label: 'Talk to Ione', go: to('ione') }, leave],
  }
}
function shop(c: Cosmos): Panel {
  const per = 3, pages = Math.ceil(UPGRADES.length / per), shown = UPGRADES.slice(c.page * per, c.page * per + per)
  return {
    key: 'shop' + c.page, title: 'Upgrades', list: true, text: c.word ?? 'A robot with a mouthful of upholstery tacks looks the couch over and says nothing, meaningfully.',
    rows: [...shown.map((u): Row => {
      const level = nextLevel(c.ledger, u.id), name = u.levels.length > 1 && level ? u.name + ' ' + (c.ledger.levels[u.id] + 1) : u.name
      if (!level) return { label: name, note: 'fitted', off: true, go: x => x }
      return { label: name, note: costWords(level.cost), go: x => affords(x.ledger, level.cost) ? { ...x, ledger: buy(x.ledger, u.id as UpgradeId), word: name + ', fitted. ' + level.does } : { ...x, word: level.does + ' It costs ' + costWords(level.cost) + '.' } }
    }), { label: 'More', note: c.page + 1 + ' of ' + pages, go: x => ({ ...x, page: (x.page + 1) % pages, word: null }) }, back],
  }
}
function jobs(c: Cosmos): Panel {
  const open = offered(c.ledger).filter(q => q.by === 'Vox').slice(0, 3)
  const hint = CREATURES.find(x => !c.ledger.scans.includes(x.id))
  return {
    key: 'jobs', title: 'Vox has work', text: c.word ?? (open.length ? '"Pays badly, matters a great deal. Pick one."' : '"You have done all of it. Sit down. That is the job now."'),
    rows: [...open.map((q): Row => ({ label: q.title, note: q.credits ? q.credits + ' cr' : '', go: x => ({ ...x, menu: 'job', job: q.id, word: null }) })), ...(hint ? [{ label: 'Heard about any shy ones?', go: (x: Cosmos) => ({ ...x, word: '"' + hint.hint + '"' }) }] : []), back],
  }
}
function job(c: Cosmos): Panel {
  const q = quest(c.job)!, active = c.ledger.quests.active === q.id
  return {
    key: 'job-' + q.id, title: q.title, text: active ? q.todo + (q.goal.kind === 'scan' || q.goal.kind === 'win' ? ': ' + c.ledger.quests.count + ' of ' + q.goal.count + ' so far.' : '.') : q.ask,
    rows: active ? [{ label: 'Give it up', go: x => ({ ...own(x, { ...x.ledger, quests: { ...x.ledger.quests, active: null, count: 0 } }), menu: 'bar', word: '"No harm done," says Vox. "It has waited this long."' }) }, back]
      : [{ label: 'I will do it', go: x => ({ ...own(x, { ...x.ledger, quests: { ...x.ledger.quests, active: q.id, count: 0 } }), menu: q.by === 'Ione' ? 'ione' : 'bar', word: q.todo + '. It is on the armrest map.' }) }, { label: 'Not today', go: to(q.by === 'Ione' ? 'ione' : 'jobs') }],
  }
}
function tables(c: Cosmos): Panel {
  return {
    key: 'tables', title: free(c.ledger) ? 'Ione\'s Own' : 'Ione Grand Casino', text: c.word ?? (free(c.ledger) ? 'The terraces stand where Ione likes them. A third of every pot goes to the shoulder it is on. Blackjack pays two to one: Ione finds three to two "a bit much".' : 'Bright terraces on blue skin. Credits only, and they are only good here. Blackjack pays three to two. The dealer stands on every 17.'),
    rows: [...BETS.map((bet): Row => ({ label: 'Blackjack, ' + bet + ' a hand', ...(canBet(c.ledger, bet) ? {} : { off: true as const, note: 'needs ' + bet + ' cr' }), go: (x, luck) => dealt({ ...x, bet }, luck) })), { label: 'One die: 4, 5 or 6 doubles 10', ...(canBet(c.ledger, 10) ? {} : { off: true as const }), go: throwDie }, raidRow('casino', c), back],
  }
}
function dealt(c: Cosmos, luck: () => number): Cosmos {
  if (!canBet(c.ledger, c.bet)) return { ...c, menu: 'tables', hand: null, word: 'Not enough credits for that table. The one die takes 10. Vox always has work.' }
  return settle({ ...c, menu: 'blackjack', word: null, ledger: give(c.ledger, { credits: -c.bet }), hand: deal(c.bet, shoe(luck)) })
}
function settle(c: Cosmos): Cosmos {
  const hand = c.hand!
  if (!hand.over) return c
  const back = hand.over === 'blackjack' && free(c.ledger) ? hand.bet * 3 : payout(hand), won = hand.over === 'won' || hand.over === 'blackjack', l = give(c.ledger, { credits: back })
  return own(c, won && quest(l.quests.active)?.goal.kind === 'win' ? counted(l) : l)
}
function throwDie(c: Cosmos, luck: () => number): Cosmos {
  if (!canBet(c.ledger, 10)) return c
  const n = roll(luck), won = dieWins(n)
  return { ...c, menu: 'tables', ledger: give(c.ledger, { credits: won ? 10 : -10 }), word: 'It rolls the length of Ione\'s collarbone and stops on ' + n + '. ' + (won ? 'Ten credits up.' : 'Ten credits down.') }
}
const ENDS = { blackjack: 'Blackjack! Paid.', won: 'You win.', lost: 'The house wins. The house is on a person.', push: 'A push. Nobody moves.', bust: 'Bust. The dealer is very nice about it.' } as const
function blackjack(c: Cosmos): Panel {
  const hand = c.hand!, you = total(hand.you), over = hand.over
  const play = (move: (h: Hand) => Hand): Row['go'] => x => settle({ ...x, hand: move(x.hand!) })
  return {
    key: 'blackjack', title: 'Blackjack', text: over ? ENDS[over] + ' You ' + you.points + ', dealer ' + total(hand.dealer).points + '.' : 'You have ' + (you.soft ? 'a soft ' : '') + you.points + '. The dealer shows ' + face(hand.dealer[0]!) + '.',
    cards: { you: hand.you, dealer: hand.dealer, hidden: !over },
    rows: over ? [{ label: 'Deal again', note: c.bet + ' cr', go: dealt }, { label: 'Leave the table', go: to('tables') }]
      : [{ label: 'Hit', go: play(hit) }, { label: 'Stand', go: play(stand) }, ...(hand.you.length === 2 && canBet(c.ledger, hand.bet) ? [{ label: 'Double', note: hand.bet + ' more', go: (x: Cosmos) => settle({ ...x, ledger: give(x.ledger, { credits: -x.hand!.bet }), hand: double(x.hand!) }) }] : [])],
  }
}
function ione(c: Cosmos): Panel {
  const l = c.ledger, q = QUESTS.find(x => x.by === 'Ione' && !l.quests.done.includes(x.id) && (!x.when || x.when(l)))
  if (has(l, 'deed')) return {
    key: 'deed', title: 'The deed', text: c.word ?? 'You have it. It says Ione agreed. The thumbprint on it is very small. The casino manager has come down the stairs, smiling, with an envelope.',
    rows: [{ label: 'Give it to Ione', go: x => endDeed(own(x, feel(x.ledger, { refugees: 2, bastards: -1 })), 'ione-free', 'Ione reads it for a long time, then folds it very small. "They may stay," says Ione. "On my terms. The itchy one goes. And I am going to sleep on my side."') },
      { label: 'Read it out on every channel', go: x => endDeed(own(x, feel(x.ledger, { refugees: 3, bastards: -2 })), 'ione-free', 'Every screen in twelve systems shows one small thumbprint. By morning eleven other giants have asked to see their papers. "You were loud," says Ione. "Good."') },
      { label: 'Take the envelope', note: '300 cr', go: x => endDeed(own(x, feel(x.ledger, { refugees: -3 })), 'deed-sold', 'It is three hundred credits. It is quiet for a while, and then it is quiet in a different way. "I see," says Ione.', 300) }, back],
  }
  const calm = free(l) ? '"I dreamed," says Ione. "First time in eleven years. You were in it. You were a very good couch."' : has(l, 'deed-sold') ? 'Ione does not say anything. The shoulder under you goes up, and down.' : has(l, 'itch') ? '"Hello, small red one. That shoulder does not hurt today."' : 'An eye the size of a lake opens, finds you, and tries to look smaller. "Hello. Is the casino being kind to you?" It is not clear anyone has asked Ione that.'
  const active = quest(l.quests.active), ready = active?.by === 'Ione' && active.id !== 'deed' && met(l, active)
  return {
    key: 'ione', title: 'Ione', text: c.word ?? calm,
    rows: [...(ready ? [{ label: 'Finish: ' + active.title, go: finish }] : q && l.quests.active !== q.id ? [{ label: q.id === 'itch' ? 'Ask what is wrong' : 'Ask about the casino', go: (x: Cosmos): Cosmos => x.ledger.quests.active ? { ...x, word: '"You are busy," says Ione. "Finish what you promised Vox. I am not going anywhere. That is rather the trouble."' } : { ...x, menu: 'job', job: q.id, word: null } }] : []),
      { label: 'Just sit a while', go: x => ({ ...x, word: 'You sit. It is like being parked on a tide. After a time Ione hums, too low to hear, and your mug walks slowly across the table.' }) }, back],
  }
}
function camp(c: Cosmos): Panel {
  const l = c.ledger
  if (has(l, 'medicine')) return {
    key: 'camp-medicine', title: 'The camp by Pluto', text: c.word ?? 'Tents, washing, forty-one lamps. A doctor with her sleeves rolled up sees the crate under your feet and stops talking in the middle of a word.',
    rows: [{ label: 'Hand over the medicine', go: x => ({ ...x, word: 'She counts it, and counts it again, and then has to go and stand behind a tent for a minute. The lint is from the children. They dug it up themselves.', ledger: flag(unflag(feel(give(x.ledger, { lint: 1 }), { refugees: 3 }), 'medicine'), 'medicine-home') }) }, { label: 'Say it costs 50', go: x => ({ ...x, word: 'They pass a hat round. It comes to fifty exactly, in very small coins, and nobody says a word about it.', ledger: flag(unflag(feel(give(x.ledger, { credits: 50 }), { refugees: -4 }), 'medicine'), 'medicine-home') }) }, leave],
  }
  return {
    key: 'camp', title: 'The camp by Pluto', text: c.word ?? (l.standing.refugees >= 3 ? 'Somebody shouts, and every lamp in the camp comes on. There is a chair out for you. You brought your own, but there is a chair.' : l.standing.refugees < 0 ? 'People look up, see which couch it is, and go back to what they were doing.' : 'Tents, washing, forty-one lamps, and a sign: WAITING ROOM. It is the politest joke you have ever seen.'),
    rows: [...bountyRows(c), { label: 'Give 20 to the kitchen', ...(l.credits >= 20 ? {} : { off: true as const }), go: x => ({ ...x, word: 'It turns into soup in about nine minutes. You are given the first bowl, which is how you find out it was meant.', ledger: feel(give(x.ledger, { credits: -20 }), { refugees: 1 }) }) },
      { label: 'Leave 2 springsteel', ...(l.cargo.springsteel >= 2 ? {} : { off: true as const }), go: x => ({ ...x, word: 'By the time you have turned round it is a swing.', ledger: feel(give(x.ledger, { springsteel: -2 }), { refugees: 1 }) }) },
      { label: 'Ask what is out here', go: x => ({ ...x, word: 'A boy of about seven tells you there is a fox behind Pluto that has already been scanned tomorrow. His sister says he is making it up. He is not.' }) }, leave],
  }
}
function visiting(c: Cosmos): Panel {
  const v = c.visitor!, scene = visit(v.id)!, off = (x: Cosmos): Cosmos => ({ ...x, visitor: { ...v, stage: 'going', time: 0 } })
  if (v.said !== null) return { key: 'visit-said-' + v.id, title: scene.title, text: v.said, rows: [{ label: 'Fly on', go: off }] }
  return {
    key: 'visit-' + v.id, title: scene.title, text: scene.text,
    rows: scene.answers.map((a): Row => { const bar = a.bar?.(c.ledger) ?? null; return { label: a.label, ...(bar ? { note: bar, off: true as const } : {}), go: (x, luck) => { const o = a.does(x.ledger, luck()); return { ...x, ledger: flag(apply(x.ledger, o), 'saw-' + v.id), visitor: { ...v, said: o.reply } } } } }),
  }
}
/** The card to show now, or null for an open sky. */
export function panelOf(c: Cosmos): Panel | null {
  if (c.raiding) return null
  if (c.visitor?.stage === 'here') return visiting(c)
  switch (c.menu) {
    case 'bar': return bar(c)
    case 'shop': return shop(c)
    case 'jobs': return jobs(c)
    case 'job': return job(c)
    case 'tables': return tables(c)
    case 'blackjack': return c.hand ? blackjack(c) : tables(c)
    case 'ione': return ione(c)
    case 'camp': return camp(c)
    case 'board': return board(c)
    case 'offer': return offer(c)
    case 'port': return port(c)
    case 'raid': return brief(c)
    default: return null
  }
}
export function press(c: Cosmos, row: number, luck: () => number): Cosmos {
  const picked = panelOf(c)?.rows[row]
  return !picked || picked.off ? c : picked.go(c, luck)
}
/** A visitor who is flown away from does not chase. */
export const shakeOff = (c: Cosmos): Cosmos => c.visitor?.stage === 'here' ? { ...c, visitor: { ...c.visitor, stage: 'going', time: 0 } } : c
/** The words over the armrest while something is in reach. */
export function prompt(c: Cosmos, at: Vec3, how: string): string | null {
  if (c.toast) return c.toast.words
  const t = c.menu || c.visitor?.stage === 'here' ? null : inReach(c, at)
  return !t ? null : t.kind === 'mine' ? (c.work ? 'Mining' : how + ' to mine') + ' ' + MINERALS[t.it.mineral].name : t.kind === 'tune' ? (c.work ? 'Hold it there' : how + ' to tune in ' + t.it.name) : t.kind === 'tow' ? (c.work ? 'Getting a line on the ' + t.it.name : 'Somebody has lost ' + (/^[aeiou]/.test(t.it.name) ? 'an ' : 'a ') + t.it.name + '. ' + how + ' to tow it home') : t.kind === 'hook' ? (c.work ? 'Hooking the ' + t.it.name : 'There it is. ' + how + ' to hook the ' + t.it.name) : c.work ? 'Scanning. Hold still.' : 'Something is there. ' + how + ' to scan.'
}
