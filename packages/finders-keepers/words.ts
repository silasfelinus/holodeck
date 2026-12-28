// Everything the Department and CHOMP say that is not about one location. Lines are
// dealt like cards: none comes twice before all have been. Plain text; the client
// shows it over CHOMP's head and on the clerk's board.
import { describe } from './contract.ts'
import type { Medal, Outcome, RoomWords } from './contract.ts'
import type { Population } from './place.ts'
import { dice } from './seed.ts'
import type { Dice, Seed } from './seed.ts'

export const DEPARTMENT = {
  name: 'Department of Misplaced Things', motto: 'Restoring order to the multiverse since approximately Thursday.',
  bureau: 'Assignment Bureau', manifest: 'Recovery Manifest', window: 'Dimensional Stability Window', class: 'Anomaly Classification', report: 'Incident Report', headquarters: 'Department Headquarters', space: 'Authorised Pacing Area', records: 'Employee Performance Records', crew: 'Buddy System',
} as const
export const CHOMP = {
  name: 'CHOMP', full: 'Completely Harmless Object Migration Portal',
  wrong: ['No.', 'I have a sensitive stomach and that is not it.', 'Returned to sender. You are sender.', 'Bold. Incorrect, but bold.', 'I would like to speak to your supervisor. There isn\'t one. That is the problem.'],
  streak: ['Two in a row! Somebody has done this before.', 'Three! I can hardly chew.', 'FOUR! Slow down! No, don\'t!', 'FIVE! My warranty covers four!', 'You are a danger to the haystack and I LOVE it.'],
  hand: ['Please remove your hand. We are not licensed for that.', 'That is a hand. I checked. With my teeth.', 'I am a professional. Please do not tempt me.'],
  empty: ['You are waving at a shredder.', 'Closer. No. With something in it.'],
  sneeze: ['Oh no. Hay. Ah. AAH.', 'TCHOOO! Sorry. Sorry! Is that better or worse?'],
  last: ['ONE MORE. I can taste the paperwork.', 'Just one left. Do not talk to me. I am focusing.'],
  hurry: ['Thirty seconds! Reality is getting its coat!', 'The window is closing. It is a sliding one. It sticks a bit.'],
  expired: ['The window has closed. This field is now legally Thursday.'],
  struck: ['I am FULL of things that are not what I ordered. We are done.'],
  done: ['Oh. Oh dear. That was all of them. I do not feel', 'All of it. Every last one. I may have to sit down. I cannot sit down.'],
  found: ['Do not shake it. It knows.', 'Ooh. What have you got?', 'Is that for me?', 'Read the label. There is always a label.'],
  /** For two: what one hands in from the other's list, and what is taken out of a hand. */
  lent: ['That was on the other list. I will allow it.', 'Wrong list, right stomach.', 'Your colleague was looking for that. Do not tell them. Tell them.'],
  joined: ['Two of you! I will need a bigger jaw.', 'Oh good, a witness.', 'A colleague! Please queue. Do not queue.'],
  left: ['They have gone. I did not eat them. Please write that down.', 'And then there was one. And me. I count as several.'],
  returned: ['A small gust of policy brought that back.', 'Out of bounds. In triplicate.'],
} as const

/** The steps of the first assignment, each done by doing it. */
export const LESSONS = {
  grab: { hands: 'See the needle? Of course you do. Put a hand on it and squeeze the grip.', page: 'See the needle? Of course you do. Click it to pick it up.' },
  inspect: { hands: 'Good. Now turn it over and read the label. We label everything.', page: 'Good. Now press E to turn it over and read the label.' },
  wrong: { hands: 'Now we calibrate CHOMP. Give it something that is NOT a needle. Anything. Surprise it.', page: 'Now we calibrate CHOMP. Pick something that is NOT a needle and click CHOMP with it.' },
  feed: { hands: 'Rejected, as is tradition. Now the needle. Throw it into CHOMP\'s mouth, or just hand it over.', page: 'Rejected, as is tradition. Now the needle: pick it up and click CHOMP.' },
} as const
/** The same for whoever joins up stars. */
export const SKY_LESSONS = {
  pick: { hands: 'Your other hand has a chart. Two of its stars are colored. Find the same shape up there, point at one of the two and pull the trigger.', page: 'Bottom left is a chart. Two of its stars are colored. Find the same shape in the sky and click one of the two.' },
  join: { hands: 'Now the other one. Point at it and pull the trigger again.', page: 'Now click the other one.' },
  next: { hands: 'It lit up! Two more. Squeeze the hand with the chart to see the next one first, if you like.', page: 'It lit up! Two more. Click the chart, or press E, to see the other one first, if you like.' },
  turn: { hands: 'Stiff neck? Squeeze the hand you point with, and turn the whole sky. It does not mind.', page: 'Look about as you like. The sky goes all the way over.' },
} as const
export const SKY_LESSON_ORDER: readonly (keyof typeof SKY_LESSONS)[] = ['pick', 'join', 'next', 'turn']
export type Lesson = keyof typeof LESSONS | keyof typeof SKY_LESSONS
export const LESSON_ORDER: readonly (keyof typeof LESSONS)[] = ['grab', 'inspect', 'wrong', 'feed']

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
export const numberWord = (n: number) => NUMBERS[n] ?? String(n)
const plural = (name: string, n: number) => n === 1 ? name : /(s|sh|ch|x)$/.test(name) ? name + 'es' : name + 's'
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function fill(text: string, values: Readonly<Record<string, string | number>>) {
  const done = text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
  return done.replace(/(^|[.!?] )([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
}
/** Deals lines without repeats. */
export class Lines {
  private readonly decks = new Map<readonly string[], string[]>()
  private last = ''
  private readonly roll: Dice
  constructor(seed: Seed) { this.roll = dice('lines', seed) }
  next(lines: readonly string[]): string {
    let deck = this.decks.get(lines)
    if (!deck?.length) { deck = this.roll.shuffle(lines); if (deck.length > 1 && deck[deck.length - 1] === this.last) deck.unshift(deck.pop()!); this.decks.set(lines, deck) }
    return this.last = deck.pop()!
  }
  /** In order, staying on the last. */
  nth(lines: readonly string[], n: number) { return this.last = lines[Math.min(lines.length - 1, Math.max(0, n))]! }
}

export type Briefing = { incident: string; text: string; order: string }
/** The memo an assignment opens with. It always matches what is really asked for. */
export function briefing(pop: Population): Briefing {
  const roll = dice(pop.room.id, pop.challenge.id, pop.seed, 'briefing'), { words } = pop.room, n = pop.orders.reduce((sum, o) => sum + o.count, 0), [first] = pop.orders
  const only = pop.orders.length === 1 ? first : undefined, sort = only?.want && pop.room.items.find(i => i.id === only.item)
  const what = sort ? describe(sort, only!.want!, n) : only ? plural(lower(only.name), n) : words.many ?? 'objects', values = { n: numberWord(n), what }
  const memos = pop.challenge.briefing ?? words.briefing
  // A line without a number in it is about a single thing.
  const fits = memos.filter(line => line.includes('{n}') === n > 1)
  const order = fill(pop.challenge.order ?? roll.pick(words.orders), values)
  return { incident: 'INCIDENT #' + String(pop.seed).padStart(5, '0'), text: fill(roll.pick(fits.length ? fits : memos), values), order: n === 1 ? order.replace(/\bthem\b/g, 'it') : order }
}
/** 'Needle, ceremonial' in a sentence is a ceremonial needle. */
export const lower = (name: string) => { const [noun, kind] = name.split(', '); return ((kind ? kind + ' ' : '') + noun).toLowerCase() }

/** One dry sentence for the bottom of the Incident Report. */
export function remark(run: { outcome: Outcome | null; found: number; wanted: number; wrong: number; cleared: number; seconds: number; longest: number }, medal: Medal | null, words: Pick<RoomWords, 'heaps' | 'remarks'>): string {
  if (run.outcome === 'expired') return run.found ? `${capital(numberWord(run.wanted - run.found))} still at large. The Department thanks you for attending.` : 'Nothing was recovered. The Department admires your calm.'
  if (run.outcome === 'struck-out') return words.remarks?.struck ?? 'CHOMP has lodged a complaint. It is mostly crumbs.'
  if (run.outcome === 'left') return 'The employee left early. So would we.'
  if (medal === 'platinum') return 'Flawless. Management would congratulate you, but cannot be reached for comment.'
  if (run.wrong >= 5) return words.remarks?.many ?? 'Everything was found, including a great deal nobody asked for.'
  if (run.cleared >= 60) return words.heaps
  if (run.longest >= 4) return 'Recovered at a pace the Department can only describe as "suspicious".'
  if (medal === 'gold') return 'Excellent work. A plaque has been ordered. It has been misplaced.'
  return words.remarks?.done ?? 'All objects are being safely relocated. Please stop asking about the noise.'
}
export const RANKS: Readonly<Record<Medal, string>> = { bronze: 'Attended', silver: 'Adequate, With Flair', gold: 'Suspiciously Good', platinum: 'Under Investigation For Excellence' }
