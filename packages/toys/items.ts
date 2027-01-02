import type { MagicToy } from './magicProps.ts'
import type { JugglingId } from './jugglingKit.ts'
// The items that do something (Conductor holodeck/t-158; the owner on 2026-12-24: "Our
// assets tab needs to start with actual generatable items. These are special ones that
// have in game abilities"), and the ones for a party (resonance-worlds/t-031; the owner on
// 2026-12-26: "I want things that will make good dance party effects"). This list is what
// the tablet's Assets tab shows, in this order, on two shelves. A new item is an entry
// here, a shape in shapes.ts and what its trigger does, named in toyBox.ts; holding,
// dropping, throwing, the special's bar and, for a weapon, the horde then come with it.

export type ItemId = 'butterfly' | 'superball' | 'laser' | 'cat' | 'trampoline' | 'sparkler' | 'rainbow' | 'poi' | 'confetti' | 'bubbles' | 'dancefloor' | 'bubble-machine' | 'bubble-gun' | 'boomerang' | 'plunger' | 'deck' | JugglingId | MagicToy | 'hat-surprise'
export type Shelf = 'toys' | 'party'
export type Item = {
  name: string
  /** One line for the tablet: what it is. */
  line: string
  color: string
  shelf: Shelf
  /** Has a horde to try it on. */
  weapon: boolean
  /** What its leaderboard ranks: hordes, or the highest anybody went. A party has none. */
  board: 'horde' | 'height' | null
  /** A toy without a charged alternate action. */
  plain?: true
  /** Seconds from one shot to the next while the trigger is held. */
  every: number
  /** What the trigger does, in a word or two. */
  does: string
  /** Its trigger is held and not fired: no kick, and on the page the hand goes where the pointer goes. */
  wand?: true
  /** A single press toggles the action; moving or holding the pointer is not required. */
  tap?: true
  /** Nothing to call up: it comes out of something else, and is on no shelf. */
  hidden?: true
  /** What else to know of it, for the tablet, where others have their leaderboard. */
  tips?: readonly string[]
  special: { name: string; line: string }
}
export const ITEMS: Readonly<Record<ItemId, Item>> = {
  superball: { name: 'Superball launcher', line: 'Every bounce hits harder.', color: '#ff4fa3', shelf: 'toys', weapon: true, board: 'horde', every: 0.17, does: 'fire', special: { name: 'The Big One', line: 'One huge ball that flattens the lot.' } },
  laser: { name: 'Laser gun', line: 'It comes off the walls.', color: '#7a4be0', shelf: 'toys', weapon: true, board: 'horde', every: 0.22, does: 'fire', special: { name: 'Mirror ball', line: 'It hangs there and finds everybody.' } },
  cat: { name: 'Cat bazooka', line: 'Nine cats, who enjoy it and walk back.', color: '#8f9a3a', shelf: 'toys', weapon: true, board: 'horde', every: 0.42, does: 'fire', special: { name: 'Nine lives', line: 'Every cat at once.' } },
  plunger: { name: 'Suction-cup gun', line: 'Stick to walls or a practice panel.', color: '#ff5954', shelf: 'toys', weapon: false, board: null, every: 0.3, plain: true, does: 'pop a plunger', tips: ['AR only. Glowing frame = practice panel.', 'Use Targets separately if you want them.', 'Put away clears this toy and its plungers.'], special: { name: '', line: '' } },
  trampoline: { name: 'Trampoline', line: 'Higher every bounce, up to the roofs.', color: '#e02a77', shelf: 'toys', weapon: false, board: 'height', every: 0.6, does: 'throw it down', special: { name: 'To the moon', line: 'The next bounce clears everything.' } },
  boomerang: { name: 'Boomerang', line: 'The little arc that comes back to you.', color: '#ffb23e', shelf: 'toys', weapon: false, board: null, every: 0.25, plain: true, does: 'throw or recall', wand: true, tap: true, tips: ['In VR, close your grip and let go to throw.', 'Trigger or click: gentle throw or recall.', 'Keep your hand nearby for a gentle catch.'], special: { name: '', line: '' } },
  deck: { name: 'Deck of cards', line: 'Hold it, draw, fan, flip and deal.', color: '#1f6f78', shelf: 'toys', weapon: false, board: null, every: 0.3, plain: true, tap: true, does: 'deal a card', tips: ['Other hand, or a click on the deck: draw.', 'Trigger or click on a card: turn it over.', 'Open a hand of cards to lay them down.', 'Card decks, below, sets which cards it has.'], special: { name: '', line: '' } },
  'juggling-ball': { name: 'Juggling ball', line: 'A stitched circus beanbag.', color: '#e75586', shelf: 'toys', weapon: false, board: null, every: 0.7, plain: true, does: 'gentle toss', tips: ['Grip and release to throw.', 'Grip near a prop to catch or pick it up.', 'Aim at this card and squeeze grip for another.'], special: { name: '', line: '' } },
  'juggling-club': { name: 'Juggling club', line: 'A striped club with a slim grip.', color: '#23a79f', shelf: 'toys', weapon: false, board: null, every: 0.7, plain: true, does: 'gentle toss', tips: ['Grip and release to throw.', 'Grip near a prop to catch or pick it up.', 'Aim at this card and squeeze grip for another.'], special: { name: '', line: '' } },
  'juggling-torch': { name: 'Juggling torch', line: 'A stage prop with a fixed cloth flame.', color: '#eb7042', shelf: 'toys', weapon: false, board: null, every: 0.7, plain: true, does: 'gentle toss', tips: ['Grip and release to throw.', 'Grip near a prop to catch or pick it up.', 'Aim at this card and squeeze grip for another.'], special: { name: '', line: '' } },
  'magic-hat': { name: 'Magic top hat', line: 'Reach in. It is deeper than it looks.', color: '#dd76ba', shelf: 'toys', weapon: false, board: null, every: 0.46, plain: true, tap: true, does: 'reveal a surprise', tips: ['VR/AR: Reach in, hold grip, then lift.', 'On desktop, click to bring out a surprise.', 'Set it down and it still works.', 'Throw a thing back in to put it away.'], special: { name: '', line: '' } },
  'hat-surprise': { name: 'Out of the hat', line: 'Whatever it is, it is out now.', color: '#dd76ba', shelf: 'toys', weapon: false, board: null, every: 0.3, plain: true, tap: true, hidden: true, does: 'see what it does', tips: ['Trigger or click: its own trick.'], special: { name: '', line: '' } },
  'stage-puffer': { name: 'Stage puffer', line: 'A little theatrical cloud of color.', color: '#ff9e51', shelf: 'toys', weapon: false, board: null, every: 0.8, plain: true, tap: true, does: 'make a stage puff', tips: ['Tap trigger or click for one cartoon puff.', 'Light and color only. No microphone.'], special: { name: '', line: '' } },
  butterfly: { name: 'Rainbow butterfly', line: 'Enamel robot with a charging perch.', color: '#a957d7', shelf: 'party', weapon: false, board: null, every: 0.25, does: 'release or recall', wand: true, tap: true, tips: ['Tap once: it flies. Tap again: it comes back.', 'It returns by itself after a short flight.', 'Put away packs up the robot and its perch.'], special: { name: 'Come home', line: 'Call it back when charged.' } },
  sparkler: { name: 'Sparkler', line: 'Hold the trigger and write with light.', color: '#ffb02e', shelf: 'party', weapon: false, board: null, every: 0.1, does: 'write with light', wand: true, tips: ['Cymbals make it spit.', 'One in each hand: touch the tips together.'], special: { name: 'Fountain', line: 'Sparks from the floor, as high as the bass.' } },
  rainbow: { name: 'Rainbow brush', line: 'Paint the air. Each band has its notes.', color: '#e0529c', shelf: 'party', weapon: false, board: null, every: 0.1, does: 'paint', wand: true, tips: ['It lights up with the song and stays a while.', 'Run your other hand through it: it plays.'], special: { name: 'Over the rainbow', line: 'A whole one, over where you point.' } },
  poi: { name: 'Fire poi', line: 'A ball of fire on a cord. Swing it.', color: '#ff6a2b', shelf: 'party', weapon: false, board: null, every: 0.1, does: 'spin it in time', wand: true, tips: ['Swing it yourself, or let the trigger do it.', 'One in each hand is the idea.'], special: { name: 'Fire flower', line: 'Five petals of fire for eight seconds.' } },
  confetti: { name: 'Confetti cannon', line: 'It goes off. Nobody sweeps.', color: '#27b6a6', shelf: 'party', weapon: false, board: null, every: 0.42, does: 'pop', tips: ['Saved for the drop, it is twice as much.', 'What falls is gone after a while.'], special: { name: 'Ticker tape', line: 'It rains on the whole floor.' } },
  bubbles: { name: 'Bubble fish', line: 'Every bubble holds a note of the song.', color: '#3f9be8', shelf: 'party', weapon: false, board: null, every: 0.15, does: 'blow bubbles', tips: ['Pop them with a hand or a sparkler: they ring.', 'On the page, the pointer pops them.'], special: { name: 'The Whale', line: 'One huge one, with ten small ones in it.' } },
  dancefloor: { name: 'Pocket disco', line: 'Throw it down: a dance floor opens.', color: '#8c4bff', shelf: 'party', weapon: false, board: null, every: 0.6, does: 'throw it down', tips: ['Each square is a note. Your feet play them.', 'Close a hand at the box to pack it up.'], special: { name: 'Big night', line: 'With beams, and confetti at every drop.' } },
  'bubble-machine': { name: 'Bubble machine', line: 'Set it down and let it fill the air.', color: '#25ceb8', shelf: 'party', weapon: false, board: null, every: 1, plain: true, does: 'turn on or off', tips: ['Bubbles float out automatically while it runs.', 'Put away removes it and clears the bubbles.'], special: { name: '', line: '' } },
  'bubble-gun': { name: 'Bubble gun', line: 'A handheld toy that only blows bubbles.', color: '#ff766a', shelf: 'party', weapon: false, board: null, every: 0.27, plain: true, does: 'blow bubbles', tips: ['Hold the trigger to keep blowing bubbles.', 'Let go or put the toy down to stop.'], special: { name: '', line: '' } },
}
export const ITEM_ORDER = Object.keys(ITEMS) as ItemId[]
export const SHELVES: readonly { id: Shelf; name: string }[] = [{ id: 'toys', name: 'Toys' }, { id: 'party', name: 'Party' }]
export const shelfOf = (shelf: Shelf, inAr = false) =>
  ITEM_ORDER.filter(id => !ITEMS[id].hidden && (id !== 'plunger' || inAr) && ITEMS[id].shelf === shelf && (!inAr || id !== 'bubble-gun'))
export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.hasOwn(ITEMS, id)

/** What fills a weapon's special: a little by waiting, more by hitting. */
/** Grip equips a portable toy. The room's installed and multi-hand controls keep their button actions. */
export const canGripItem = (id: unknown, inAr: boolean): id is ItemId =>
  isItem(id) && !ITEMS[id].hidden && id !== 'bubble-machine' && id !== 'deck' &&
  (!inAr ? id !== 'plunger' : id !== 'poi' && id !== 'bubble-gun')

export const SPECIAL = { waits: 14, hit: 0.07, kill: 0.12 }

export type Side = 'left' | 'right'
export const SIDES = ['left', 'right'] as const

// ----- the register (Conductor holodeck/t-240): what is real -----
// Every toy there is, whether a hand can hold it or not, and what is true of it today. An item
// above without a line here does not compile. Nothing else counts toy experiences.

/** The nine groups of the hundred that the owner asked for, and how many each is to have. */
export const GROUPS = { circus: 14, magic: 14, build: 14, music: 10, paint: 10, games: 12, tabletop: 8, curiosities: 6, familiars: 12 } as const
export type Group = keyof typeof GROUPS
/** What can be played with and is not an item for a hand. A familiar, a target or a set of cards is one line each. */
export type BesideId = 'cauldron' | 'card-decks' | 'target-bullseye' | 'target-mosquito' | 'target-balloon' | 'familiar-debbie'
export type ToyId = ItemId | BesideId
export type Mode = 'vr' | 'flat' | 'ar'
export type Standing = {
  /** Where it can be played with today. */
  works: readonly Mode[]
  /** Its group of the hundred, or `extra`: liked, and on no list. */
  group: Group | 'extra'
  /** `mesh`: a custom model. `code`: a stand-in shaped here, which is never finished. `plain`: shaped here for good, as a ball, a card or a bubble may be. */
  body: 'mesh' | 'code' | 'plain'
  /** The last time somebody tried it with a real headset on their head, or null. An emulator, a browser and a test are not one. `changed`: it has been worked on since. */
  tried: { on: string; device: string; mode: 'vr' | 'ar'; changed?: true } | null
  /** It is another look at this one, and no experience of its own. */
  sameAs?: ToyId
  /** Not all there yet: what is missing. It is not counted until this line goes. */
  missing?: string
}
const ALL: readonly Mode[] = ['vr', 'flat', 'ar'], AR: readonly Mode[] = ['ar']
// The owner's first AR playtest. Its notes give no more than this: a Quest, and no later than that day.
const FIRST_AR = { on: '2027-01-01', device: 'Quest', mode: 'ar', changed: true } as const
export const REGISTER: Readonly<Record<ToyId, Standing>> = {
  superball: { works: ALL, group: 'build', body: 'code', tried: FIRST_AR },
  laser: { works: ALL, group: 'extra', body: 'code', tried: null },
  cat: { works: ALL, group: 'extra', body: 'code', tried: null },
  plunger: { works: AR, group: 'build', body: 'code', tried: null },
  trampoline: { works: ALL, group: 'build', body: 'code', tried: FIRST_AR },
  boomerang: { works: ALL, group: 'build', body: 'code', tried: FIRST_AR },
  deck: { works: ALL, group: 'tabletop', body: 'plain', tried: null },
  'juggling-ball': { works: ALL, group: 'circus', body: 'plain', tried: null },
  'juggling-club': { works: ALL, group: 'circus', body: 'code', tried: null },
  'juggling-torch': { works: ALL, group: 'circus', body: 'code', tried: null },
  'magic-hat': { works: ALL, group: 'magic', body: 'code', tried: null },
  'hat-surprise': { works: ALL, group: 'magic', body: 'code', tried: null, sameAs: 'magic-hat' },
  'stage-puffer': { works: ALL, group: 'circus', body: 'code', tried: null },
  butterfly: { works: ALL, group: 'extra', body: 'code', tried: null },
  sparkler: { works: ALL, group: 'extra', body: 'code', tried: null },
  rainbow: { works: ALL, group: 'paint', body: 'code', tried: FIRST_AR },
  poi: { works: ALL, group: 'circus', body: 'code', tried: FIRST_AR },
  confetti: { works: ALL, group: 'extra', body: 'code', tried: null },
  bubbles: { works: ALL, group: 'games', body: 'code', tried: null },
  dancefloor: { works: ALL, group: 'extra', body: 'code', tried: null },
  'bubble-machine': { works: ALL, group: 'extra', body: 'code', tried: FIRST_AR },
  'bubble-gun': { works: ['vr', 'flat'], group: 'games', body: 'code', tried: null, sameAs: 'bubbles' },
  cauldron: { works: ALL, group: 'magic', body: 'code', tried: null },
  'card-decks': { works: ALL, group: 'tabletop', body: 'plain', tried: null, sameAs: 'deck' },
  'target-bullseye': { works: AR, group: 'games', body: 'code', tried: null },
  'target-mosquito': { works: AR, group: 'games', body: 'code', tried: null },
  'target-balloon': { works: AR, group: 'games', body: 'code', tried: null },
  'familiar-debbie': { works: ALL, group: 'familiars', body: 'mesh', tried: null },
}
export const TOY_IDS = Object.keys(REGISTER) as ToyId[]
/** Where the tablet keeps those that are on no shelf. */
const BESIDE: Readonly<Record<BesideId, string>> = { cauldron: 'Assets, Alchemy Lab', 'card-decks': 'Assets, Card decks', 'target-bullseye': 'Settings, Targets', 'target-mosquito': 'Settings, Targets', 'target-balloon': 'Settings, Targets', 'familiar-debbie': 'Familiar' }
/** Its shelf, or the page of the tablet that it is called from. */
export const placeOf = (id: ToyId): string => isItem(id) ? ITEMS[id].shelf : BESIDE[id]
/** One of the hundred that can be played with today, whatever its body looks like. */
export const counted = (id: ToyId) => { const one = REGISTER[id]; return one.group !== 'extra' && !one.sameAs && !one.missing && one.works.length > 0 }
/** How far along the hundred is, group by group. */
export function toyCount() {
  const here = TOY_IDS.filter(counted), groups = (Object.keys(GROUPS) as Group[]).map(group => ({ group, want: GROUPS[group], have: here.filter(id => REGISTER[id].group === group) }))
  return { have: here.length, want: groups.reduce((sum, one) => sum + one.want, 0), groups, extra: TOY_IDS.filter(id => REGISTER[id].group === 'extra'), bodies: TOY_IDS.filter(id => REGISTER[id].body === 'code'), tried: TOY_IDS.filter(id => REGISTER[id].tried) }
}
