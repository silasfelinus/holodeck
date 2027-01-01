// Every control there is (Conductor holodeck/t-159; the owner on 2026-12-23: "we need a tab
// reachable in settings for control schemes. We should be supporting motion controls, keyboard,
// keyboard + mouse, and various gamepads. With nice visual schema mapping controls").
// One table: for each place, what can be done there and which key, button, stick or finger does
// it. The page's keys and gamepads act by this table (padPlay.ts, main.ts), and the maps on the
// tablet are drawn from it (controlsMap.ts), so what is drawn is what happens. The headset's
// buttons are read where they are used; `motion` says what they do there, with the sticks worked
// out by the same rules (tabletInput.ts). Pure, no Babylon, no page.
import { movement } from './tabletInput.ts'
import type { Side } from './tabletInput.ts'
import type { WalkStick } from './xrFit.ts'

export const SCHEMES = ['motion', 'touch', 'keys', 'mouse', 'pad'] as const
export type Scheme = typeof SCHEMES[number]
export const SCHEME_NAMES: Readonly<Record<Scheme, string>> = { motion: 'Motion', touch: 'Touch', keys: 'Keyboard', mouse: 'Key + mouse', pad: 'Gamepad' }

/** Buttons by where they are, whatever is printed on them: `a` is the lowest of the four, `b` the right one. */
export const PAD_BUTTONS = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, l: 10, r: 11, up: 12, down: 13, left: 14, right: 15 } as const
export type PadButton = keyof typeof PAD_BUTTONS
/** `ls` and `rs` are the sticks themselves. */
export type PadPart = PadButton | 'ls' | 'rs'
export type MousePart = 'left' | 'right' | 'drag' | 'wheel'
/** `left`, `right` and `shown` are WizBattle's: a thumb on each side, and the buttons it draws (wizTouch.ts). `held` and `button` are the page's own two for powers, under the picture (powerButtons.ts). */
export type TouchPart = 'drag' | 'two' | 'tap' | 'hold' | 'held' | 'button' | 'left' | 'right' | 'shown'
export type MotionControl = 'stick' | 'click' | 'trigger' | 'grip' | 'lower' | 'upper'
export type MotionPart = `${Side}-${MotionControl}`
/** `walk`: the stick that walks, as chosen. `turn`: the other one. `own` and `free`: the hand with the tablet, and the one without. */
export type MotionRole = `${'walk' | 'turn'}-${'stick' | 'click'}` | `${'own' | 'free'}-${MotionControl}`

/** What a bare hand does (handPads.ts): fingers together, that and a pull, a fist, the thumb tapped on the first finger or swiped along it, and the small tablet at an upturned wrist. */
export const GESTURES = ['pinch', 'pull', 'swipe', 'fist', 'tap', 'palm'] as const
export type Gesture = typeof GESTURES[number]

export type Row = {
  /** What it is, for the code that does it. */
  act: string
  /** What it is, for whoever reads the map. */
  does: string
  /** Other words for one scheme, where one button there does more. */
  say?: Partial<Record<Scheme | 'bare', string>>
  keys?: readonly string[]
  mouse?: MousePart
  pad?: readonly PadPart[]
  touch?: TouchPart
  motion?: readonly (MotionPart | MotionRole)[]
  /** The keys and the gamepad do this by pressing the mouse's button at the middle of the picture. */
  aims?: 'left' | 'right'
  /** Nothing for the pad to send: the sticks are read as they are. */
  stick?: 'walk' | 'look'
}
export type PlaceId = 'walk' | 'tablet' | 'toys' | 'city' | 'abyss' | 'wizbattle' | 'couch' | 'guns' | 'hunt' | 'ward' | 'lab' | 'bridge' | 'cube' | 'stage' | 'screen'
export type Place = { id: PlaceId; name: string; rows: readonly Row[]
  /** One line under the picture, where a scheme has something of its own to know. */
  note?: Partial<Record<Scheme | 'bare', string>>
  /** Whose pull of the air is a stick there, where it is not either hand's: the walking hand's alone, which then presses nothing, or nobody's. */
  pulls?: 'walk' | 'none'
  /** The left stick is these keys there, in place of walking: up, down, left, right. */
  stickKeys?: readonly [string, string, string, string]
  /** The gamepad is read by the game itself. */
  own?: true }

const WASD = ['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const, ARROWS = ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'] as const
const walk: Row = { act: 'walk', does: 'Walk', keys: WASD, pad: ['ls'], touch: 'two', motion: ['walk-stick'], stick: 'walk' }
const look: Row = { act: 'look', does: 'Look round', keys: ARROWS, mouse: 'drag', pad: ['rs'], touch: 'drag', stick: 'look' }
const tablet: Row = { act: 'tablet', does: 'Tablet', say: { motion: 'Twice: tablet', bare: 'Tablet' }, keys: ['KeyM'], pad: ['menu'], motion: ['left-click', 'right-click'] }
const talk: Row = { act: 'talk', does: 'Hold: talk', motion: ['left-upper', 'right-upper'] }
const controls: Row = { act: 'controls', does: 'This map', say: { motion: 'Once: help card' }, keys: ['Slash'], pad: ['view'], motion: ['left-click'] }
/** With one of the Assets tab's items in the hand (toyBox.ts), wherever they work. */
const toy: readonly Row[] = [
  { act: 'toy-special', does: 'Toy: its special', keys: ['KeyT'], pad: ['r'] },
  { act: 'toy-drop', does: 'Toy: drop, take up', keys: ['KeyG'], pad: ['l'] },
]
/** What a body does that makes light, for whoever has only a page (motionBody.ts). A headset reads the hands themselves. */
const magic: readonly Row[] = [
  { act: 'light', does: 'Hold: draw with light', keys: ['KeyV'], pad: ['lt'] },
  { act: 'gather', does: 'Hold, let go: burst of light', keys: ['KeyB'], pad: ['y'] },
  { act: 'dance', does: 'Tap in time: dance', keys: ['KeyN'], pad: ['up'] },
]
const leave: Row = { act: 'leave', does: 'Go back out', keys: ['Backspace'], pad: ['b'] }

export const PLACES: readonly Place[] = [
  { id: 'walk', name: 'Getting about', rows: [
    walk, look,
    { act: 'press', does: 'Press, open, go there', say: { motion: 'Press' }, keys: ['KeyE', 'Enter'], mouse: 'left', pad: ['a', 'rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    { act: 'teleport', does: 'Ahead: teleport · sideways: turn', motion: ['turn-stick'] },
    tablet,
    { act: 'play', does: 'Play or pause', say: { motion: 'Play, pause · twice: next' }, keys: ['KeyK'], pad: ['x'], motion: ['left-lower'] },
    { act: 'next', does: 'Next film, song or photo', keys: ['KeyL'], pad: ['right'] },
    { act: 'page-back', does: 'Comic: page back', keys: ['Comma'], pad: ['lb'] },
    { act: 'page-on', does: 'Comic: next page', keys: ['Period'], pad: ['rb'] },
    { act: 'hold', does: 'Take hold: comic, tablet', motion: ['left-grip', 'right-grip'] },
    leave, ...toy, ...magic, controls,
  ], note: { keys: 'Keys press what the ring in the middle is on.', pad: 'The lowest button presses what the ring in the middle is on.', motion: 'Which stick walks: Settings, Fit and walking.', bare: 'Which hand walks: Settings, Fit and walking.', touch: 'Tap to go can be switched off under the picture.' } },
  { id: 'tablet', name: 'Tablet out', rows: [
    { act: 'move', does: 'Move the highlight', keys: ARROWS, pad: ['ls', 'up', 'down', 'left', 'right'], motion: ['own-stick'] },
    { act: 'choose', does: 'Press it', say: { mouse: 'Press', touch: 'Press' }, keys: ['Enter', 'Space'], mouse: 'left', pad: ['a'], touch: 'tap', motion: ['own-trigger', 'own-lower'] },
    { act: 'tab-back', does: 'Tab before', keys: ['KeyQ'], pad: ['lb'] },
    { act: 'tab-on', does: 'Next tab', keys: ['KeyE'], pad: ['rb'] },
    { act: 'scroll-up', does: 'Scroll up, page back', keys: ['PageUp'], pad: [] },
    { act: 'scroll-down', does: 'Scroll down, next page', keys: ['PageDown'], pad: [] },
    { act: 'scroll', does: 'Scroll, turn the list', say: { motion: 'Over it: scroll, next tab', bare: 'Over it: next tab' }, mouse: 'wheel', pad: ['rs'], touch: 'drag', motion: ['free-stick'] },
    { act: 'point', does: 'Point at it and press', motion: ['free-trigger', 'free-lower'] },
    { act: 'across', does: 'Take it across', motion: ['free-grip'] },
    { act: 'away', does: 'Put it away', say: { motion: 'Twice: put it away', bare: 'Put it away', keys: 'Back to the picture', mouse: 'Back to the picture', pad: 'Back to the picture' }, keys: ['KeyM', 'Escape'], pad: ['b', 'menu'], motion: ['own-click'] },
    { act: 'over', does: 'Twice: to this hand', motion: ['free-click'] },
    { act: 'controls', does: 'This map', keys: ['Slash'], pad: ['view'] },
  ], note: { motion: 'Pointed elsewhere, the free stick moves you. A finger works the screen too.', bare: 'A finger works the screen too.' } },
  // The keys and the gamepad go on by the map of the place itself, which has the same two rows for them.
  { id: 'toys', name: 'A toy in hand', rows: [
    walk, look,
    { act: 'shoot', does: 'Shoot · hold: more', keys: ['Enter'], mouse: 'left', pad: ['rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    ...toy.map((row): Row => ({ ...row, does: row.act === 'toy-drop' ? 'Drop, take up' : 'Its special, when full', say: { motion: row.act === 'toy-drop' ? 'Take up, drop, throw' : 'Its special, when full' }, motion: row.act === 'toy-drop' ? ['left-grip', 'right-grip'] : ['left-lower', 'right-lower'] })),
    { act: 'teleport', does: 'Ahead: teleport · sideways: turn', motion: ['turn-stick'] },
    tablet, controls,
  ], note: { motion: 'Toys are on the tablet’s Assets tab. The other hand works as ever.', bare: 'Toys are on the tablet’s Assets tab. The other hand works as ever.', keys: 'Toys are on the tablet’s Assets tab.', mouse: 'Toys are on the tablet’s Assets tab.', pad: 'Toys are on the tablet’s Assets tab.', touch: 'Toys are on the tablet’s Assets tab.' } },
  { id: 'city', name: 'Slime City', pulls: 'walk', rows: [
    { ...walk, does: 'Walk and steer' }, look,
    { act: 'up', does: 'Jump · hold: jetpack, up', say: { motion: 'Jump / reel in / drop' }, keys: ['Space', 'KeyE'], pad: ['a'], motion: ['right-lower'] },
    { act: 'down', does: 'Sink, duck', keys: ['KeyC', 'KeyQ'], pad: ['b'] },
    { act: 'fast', does: 'Hold: run, fly fast', keys: ['ShiftLeft', 'ShiftRight'], pad: ['lb'] },
    { act: 'use', does: 'Use the power, press', say: { motion: 'Attack / press a target', touch: 'Use the power, press, go there' }, keys: ['Enter'], mouse: 'left', pad: ['rt'], touch: 'tap', motion: ['right-trigger'], aims: 'left' },
    { act: 'utility', does: 'Utility / press a target', motion: ['left-trigger'] },
    { act: 'line', does: 'Swing, leap, zip', say: { motion: 'Fly, swing, leap, zip', touch: 'Fly, swing, jump, leap' }, keys: ['KeyF'], mouse: 'right', pad: ['lt'], touch: 'held', motion: ['left-grip', 'right-grip'] },
    { act: 'deck', does: 'Powers and games', say: { motion: 'Powers and games' }, keys: ['KeyP'], pad: ['x'], motion: ['left-lower'] },
    { act: 'big', does: 'Tap: big power', say: { keys: 'Big power', mouse: 'Big power', pad: 'Big power', touch: 'Big power', bare: 'Touch left wrist' }, keys: ['KeyB'], pad: ['y'], touch: 'button', motion: ['right-upper'] },
    { act: 'next-move', does: 'Next way to move', keys: ['BracketLeft'], pad: ['left'] },
    { act: 'next-power', does: 'Next power', keys: ['BracketRight'], pad: ['right'] },
    { act: 'next-spell', does: 'Next spell', keys: ['KeyN'], pad: ['rb'] },
    { act: 'race', does: 'Start Rush Hour', keys: ['KeyR'], pad: ['up'] },
    { act: 'hover', does: 'Hover on or off', keys: ['KeyH'], pad: ['down'] },
    { act: 'pick', does: 'Pick a power', keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backslash'] },
    { act: 'fire', does: 'Fire, stone, ice', keys: ['KeyZ', 'KeyX', 'KeyV'] },
    ...toy,
    { act: 'turn', does: 'Turn', motion: ['turn-stick'] },
    tablet, controls,
  ], note: { motion: 'With the tablet put away, B taps the big power. You can also touch the left wrist meter. Hold B to talk, not cast.', bare: 'The button on your left wrist is the big power too.', touch: 'The powers are on the tablet’s first tab.' } },
  { id: 'abyss', name: 'Abyssal Symphony', rows: [
    { ...walk, does: 'Swim' }, look,
    { act: 'up', does: 'Up', keys: ['Space', 'KeyE'], pad: ['a'], motion: ['right-lower'] },
    { act: 'down', does: 'Down', keys: ['KeyC', 'KeyQ'], pad: ['b'] },
    { act: 'fast', does: 'Hold: faster', keys: ['ShiftLeft', 'ShiftRight'], pad: ['lb'] },
    { act: 'press', does: 'Press, open, go there', say: { motion: 'Press, call a school' }, keys: ['Enter'], mouse: 'left', pad: ['rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    { act: 'teleport', does: 'Ahead: teleport · sideways: turn', motion: ['turn-stick'] },
    tablet,
    { act: 'play', does: 'Play or pause', say: { motion: 'Play, pause · twice: next' }, keys: ['KeyK'], pad: ['x'], motion: ['left-lower'] },
    { act: 'next', does: 'Next song', keys: ['KeyL'], pad: ['right'] },
    { ...leave, pad: ['down'] }, ...toy, ...magic, controls,
  ], note: { keys: 'Enter presses what the ring in the middle is on.', motion: 'Sweep a hand to draw light. Hold both together to gather plankton.', bare: 'Sweep a hand to draw light. Hold both together to gather plankton.' } },
  { id: 'wizbattle', name: 'WizBattle', own: true, pulls: 'walk', rows: [
    { ...walk, does: 'Run', touch: 'left' }, { ...look, does: 'Aim', touch: 'right' },
    { act: 'fire', does: 'Shoot', say: { touch: 'Shoot, jump, dash, plant, tongue, weapon' }, keys: ['KeyF'], mouse: 'left', pad: ['rt'], touch: 'shown', motion: ['left-trigger', 'right-trigger'] },
    { act: 'jump', does: 'Jump · hold: leap, fly', keys: ['Space'], pad: ['a'], motion: ['right-lower'] },
    { act: 'dash', does: 'Dash · hold: dig', keys: ['ShiftLeft', 'ShiftRight'], pad: ['b', 'lt'], motion: ['left-grip', 'right-grip'] },
    { act: 'tongue', does: 'Tongue, once grown', keys: ['KeyC'], pad: ['lb'], motion: ['right-upper'] },
    { act: 'plant', does: 'Plant cubes and traps', keys: ['KeyE', 'KeyQ'], mouse: 'right', pad: ['x', 'rb'], motion: ['left-lower'] },
    { act: 'weapon', does: 'Next weapon', keys: ['KeyR'], mouse: 'wheel', pad: ['y', 'right'], motion: ['turn-click'] },
    { act: 'weapon-back', does: 'Weapon before', pad: ['left'] },
    { act: 'view', does: 'See yourself, or not', keys: ['KeyV'], pad: ['r'] },
    { act: 'choose', does: 'Pick a weapon or mutation', keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'] },
    { act: 'pause', does: 'Pause', keys: ['Escape'], pad: ['menu'] },
    { act: 'end', does: 'End the match', keys: ['KeyG'] },
    { act: 'turn', does: 'Turn', motion: ['turn-stick'] },
    { ...tablet, keys: undefined, pad: undefined }, talk,
  ], note: { keys: 'Its own settings can move these keys: pause, then Settings.', mouse: 'Its own settings can move these keys: pause, then Settings.', pad: 'Between rounds the left, top and right buttons pick a mutation.' } },
  { id: 'couch', name: 'Space Couch', stickKeys: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], rows: [
    { act: 'fly', does: 'Fly: ahead, back, turn', keys: [...WASD, ...ARROWS], pad: ['ls'], motion: ['left-stick'] },
    { ...look, keys: undefined, does: 'Look and aim' },
    { act: 'rise', does: 'Up', keys: ['Space', 'KeyE'], pad: ['rb'] },
    { act: 'sink', does: 'Down · mission: duck', keys: ['KeyQ', 'KeyC', 'ShiftLeft'], pad: ['lb'] },
    { act: 'climb', does: 'Up, down, turn', motion: ['right-stick'] },
    { act: 'fire', does: 'Fire, mine, scan', say: { mouse: 'Fire, press', motion: 'Fire, press, mine, scan', touch: 'Press, fire' }, keys: ['KeyF'], mouse: 'left', pad: ['rt'], touch: 'hold', motion: ['left-trigger', 'right-trigger'] },
    { act: 'press', does: 'Press what is in the middle', pad: ['a'], aims: 'left' },
    { act: 'on', does: 'Fly on', keys: ['Enter'] },
    { act: 'answer', does: 'Answer a row', keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'] },
    { act: 'launch', does: 'Launch, go home', keys: ['KeyL'], pad: ['x'] },
    { act: 'side', does: 'Skip the ride, autopilot', keys: ['KeyN'], pad: ['y'] },
    { act: 'lid', does: 'Secret armrest', keys: ['KeyO'], pad: ['up'] },
    { act: 'gap', does: 'Between the cushions', keys: ['KeyR'], pad: ['down'] },
    { act: 'quick', does: 'Launch without the ride', keys: ['KeyK'], pad: ['right'] },
    { act: 'out', does: 'Twice: leave a mission', keys: ['KeyX'], pad: ['left'] },
    { act: 'stand', does: 'Stand up', keys: ['Escape'], pad: ['b'] },
    tablet, talk, controls,
  ] },
  { id: 'guns', name: 'Zuzu’s shooters', pulls: 'none', rows: [
    walk, { ...look, say: { pad: 'Look and aim', keys: 'Look and aim' } },
    { act: 'shoot', does: 'Shoot', keys: ['Enter', 'KeyE'], mouse: 'left', pad: ['rt', 'a'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    { act: 'duck', does: 'Hold: get down', keys: ['KeyC'], pad: ['b', 'lt'] },
    { act: 'load', does: 'Hold: load', keys: ['KeyR'], pad: ['x'] },
    { act: 'teleport', does: 'Ahead: teleport · sideways: turn', motion: ['turn-stick'] },
    tablet, talk, controls,
  ], note: { motion: 'Get down for real. A gun pointed at the ground loads itself.', bare: 'Get down for real. A gun pointed at the ground loads itself.' } },
  { id: 'hunt', name: 'Finders Keepers', pulls: 'none', rows: [
    { ...walk, motion: undefined }, look,
    { act: 'take', does: 'Take, throw, open, press', keys: ['Enter'], mouse: 'left', pad: ['a', 'rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger', 'left-grip', 'right-grip'], aims: 'left' },
    { act: 'turn-it', does: 'Hold: look closer · next star chart', keys: ['KeyE'], pad: ['x'] },
    { act: 'turn', does: 'Turn, or turn the sky', motion: ['turn-stick'] },
    leave, tablet, talk, controls,
  ], note: { motion: 'Walk with your own feet: the place is the size of your floor.', bare: 'Walk with your own feet: the place is the size of your floor.' } },
  { id: 'ward', name: 'Alien Midwife', pulls: 'none', stickKeys: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], rows: [
    { act: 'step', does: 'Take a step', keys: WASD, pad: ['ls'], motion: ['walk-stick'] },
    { ...look, keys: undefined }, { act: 'turn', does: 'Turn', keys: ['ArrowLeft', 'ArrowRight'], motion: ['turn-stick'] },
    { act: 'press', does: 'Take, use, hold to go on', keys: ['Enter', 'KeyE'], mouse: 'left', pad: ['a', 'rt'], touch: 'tap', aims: 'left' },
    { act: 'grab', does: 'Take hold, let go', motion: ['left-grip', 'right-grip'] },
    { act: 'use', does: 'Use what you hold', motion: ['left-trigger', 'right-trigger'] },
    { act: 'back', does: 'Put it back', keys: ['KeyQ'], mouse: 'right', pad: ['b'] },
    { act: 'switch', does: 'Change its setting', keys: ['KeyR'], mouse: 'wheel', pad: ['y'] },
    { act: 'hint', does: 'Ask for a hint', say: { touch: 'Your hand, a hint, sound, start over' }, keys: ['KeyH'], pad: ['x'], touch: 'shown' },
    { act: 'hand-1', does: 'Hand: stimulate', keys: ['Digit1'], pad: ['up'] },
    { act: 'hand-2', does: 'Hand: pull', keys: ['Digit2'], pad: ['right'] },
    { act: 'hand-3', does: 'Hand: tickle', keys: ['Digit3'], pad: ['down'] },
    { act: 'hand-4', does: 'Hand: punch', keys: ['Digit4'], pad: ['left'] },
    { ...leave, pad: ['lb'] }, tablet, talk, controls,
  ], note: { motion: 'Everything is within reach of where you stand.', bare: 'Everything is within reach of where you stand.', keys: 'With the Resonator in hand, 1 to 8 are its notes.', mouse: 'With the Resonator in hand, 1 to 8 are its notes.' } },
  { id: 'lab', name: 'Alchemy Lab', pulls: 'none', rows: [
    walk, look,
    { act: 'press', does: 'Brew it, read it', keys: ['KeyE', 'Enter'], mouse: 'left', pad: ['a', 'rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    { act: 'take', does: 'Take a globe, let go, throw', motion: ['left-grip', 'right-grip'] },
    { act: 'teleport', does: 'Ahead: teleport · sideways: turn', motion: ['turn-stick'] },
    leave, tablet, talk, controls,
  ], note: { motion: 'Point at a far shelf: a grip brings its globe to your hand. A sign takes you there.', bare: 'Point at a far shelf and shut your hand to bring a globe. Pinch a sign to go there.', keys: 'The Grimoire button has every globe, riddle and setting.', mouse: 'Drag a globe to carry it. Let go over the cauldron, or throw it.', pad: 'The Grimoire button has every globe, riddle and setting.', touch: 'Drag a globe to carry it. Let go over the cauldron, or throw it.' } },
  { id: 'bridge', name: 'Space Princess VR', pulls: 'none', stickKeys: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], rows: [
    { act: 'aim', does: 'Aim', keys: [...WASD, ...ARROWS], mouse: 'drag', pad: ['ls', 'rs'], touch: 'drag' },
    { act: 'fire', does: 'Hold: fire · press a button', keys: ['Space'], mouse: 'left', pad: ['rt', 'a'], touch: 'tap', motion: ['left-trigger', 'right-trigger'] },
    { act: 'charge', does: 'Hold, let go: big heart', keys: ['KeyC'], mouse: 'right', pad: ['lt', 'x'], touch: 'shown', motion: ['left-grip', 'right-grip'] },
    { act: 'shield', does: 'Shield', keys: ['KeyX'], pad: ['rb', 'y'], motion: ['left-lower', 'right-lower'] },
    { act: 'launch', does: 'Launch, or try again', keys: ['Enter'], pad: ['up'] },
    { act: 'crew', does: 'Look back at the crew', keys: ['KeyB'], pad: ['down'] },
    { ...leave, pad: ['lb'] }, tablet, talk, controls,
  ], note: { motion: 'Sit down. The desk in front of you has Launch, Gentle, Sound and Leave.', bare: 'Sit down. Pinch to fire, or at the desk to press a button. Make a fist to charge.', keys: 'The desk in front of you has Gentle, Sound and Leave.', mouse: 'The desk in front of you has Launch, Gentle, Sound and Leave.' } },
  { id: 'cube', name: 'Cube World practice', pulls: 'none', stickKeys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], rows: [
    { act: 'aim', does: 'Move the aim', keys: ARROWS, pad: ['ls', 'up', 'down', 'left', 'right'] },
    { act: 'shoot', does: 'Shoot', keys: ['Space'], mouse: 'left', pad: ['a', 'rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'] },
    { act: 'start', does: 'Start and pause', keys: ['Enter'], pad: ['menu', 'x'], motion: ['left-lower', 'right-lower'] },
    { act: 'stop', does: 'Pause', keys: ['Escape'], pad: ['b'] },
  ] },
  { id: 'stage', name: 'Hero Night', stickKeys: ['KeyW', 'KeyS', 'KeyA', 'KeyD'], rows: [
    { act: 'lean', does: 'Lean left, right, duck', keys: ['KeyA', 'KeyS', 'KeyD'], pad: ['ls'] },
    { ...look, keys: undefined },
    { act: 'strike-1', does: 'Left side of the triangle', keys: ['KeyJ'], pad: ['x', 'lb'] },
    { act: 'strike-2', does: 'Foot of the triangle', keys: ['KeyK'], pad: ['a'] },
    { act: 'strike-3', does: 'Right side of the triangle', keys: ['KeyL'], pad: ['b', 'rb'] },
    { act: 'breathe', does: 'Breathe', keys: ['Enter'], pad: ['y'] },
    { act: 'press', does: 'Press', mouse: 'left', pad: ['rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    tablet, talk, controls,
  ], note: { motion: 'Strike the triangle with either hand, and lean with your body.', bare: 'Strike the triangle with either hand, and lean with your body.' } },
  { id: 'screen', name: 'A game on a screen', pulls: 'none', stickKeys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], rows: [
    { act: 'arrows', does: 'Arrow keys', keys: ARROWS, pad: ['ls', 'up', 'down', 'left', 'right'] },
    { ...look, does: 'Move the pointer', keys: undefined, mouse: undefined, touch: undefined },
    { act: 'click', does: 'Click', mouse: 'left', pad: ['a', 'rt'], touch: 'tap', motion: ['left-trigger', 'right-trigger'], aims: 'left' },
    { act: 'enter', does: 'Enter', keys: ['Enter'], pad: ['x'] },
    { act: 'space', does: 'Space', keys: ['Space'], pad: ['y'] },
    { act: 'escape', does: 'Escape', keys: ['Escape'], pad: ['b'] },
    { act: 'wheel', does: 'Scroll', mouse: 'wheel', motion: ['left-stick', 'right-stick'] },
    { act: 'leave', does: 'Let go of the game', keys: ['F9'], pad: ['menu'] },
    { ...tablet, keys: undefined, pad: undefined }, talk,
  ], note: { keys: 'Every other key goes to the game too.', mouse: 'Every other key goes to the game too.', motion: 'A finger on the screen works too.', bare: 'A finger on the screen works too.' } },
]
export const placeMap = (id: PlaceId) => PLACES.find(place => place.id === id)!

/** What a key does there, if it does anything. */
export const actOf = (place: PlaceId, code: string): string | null => placeMap(place).rows.find(row => row.keys?.includes(code))?.act ?? null
const NO_KEYS: readonly string[] = []
export const keysOf = (place: PlaceId, act: string): readonly string[] => placeMap(place).rows.find(row => row.act === act)?.keys ?? NO_KEYS
/** Whether one of an act's keys is among those that are down. */
export const holds = (down: ReadonlySet<string>, place: PlaceId, act: string) => keysOf(place, act).some(code => down.has(code))

/** What the sticks and hands of a headset are set to now. */
export type HandsNow = { walk: WalkStick; tablet: Side }
/** The buttons of a headset that a row is on, with the chosen sticks and the hand with the tablet worked out. */
export function motionParts(row: Row, now: HandsNow): MotionPart[] {
  const { walk } = movement(now.walk, null), sides: Partial<Record<string, readonly Side[]>> = {
    walk: walk ? [walk] : [], turn: walk ? [walk === 'left' ? 'right' : 'left'] : ['left', 'right'],
    own: [now.tablet], free: [now.tablet === 'left' ? 'right' : 'left'],
  }
  return (row.motion ?? []).flatMap(part => {
    const [who, what] = part.split('-') as [string, MotionControl], hands = sides[who]
    return hands ? hands.map(side => `${side}-${what}` as MotionPart) : [part as MotionPart]
  })
}
/** The same for bare hands: what each part of a controller is to them, as handPads.ts makes it and main.ts lets it be used there. */
export function bareParts(place: Place, row: Row, now: HandsNow): `${Side}-${Gesture}`[] {
  const { walk } = movement(now.walk, null), turns = row.act === 'turn' || row.act === 'teleport'
  if (place.id === 'city' && row.act === 'big') return [] // the other hand touches the wrist meter directly
  // Bare hands have the small tablet at the wrist in place of a stick to click.
  if (row.act === 'tablet' || row.act === 'away') return ['left-palm', 'right-palm']
  return motionParts(row, now).flatMap((part): `${Side}-${Gesture}`[] => {
    const [side, what] = part.split('-') as [Side, MotionControl]
    if (what === 'stick') {
      const pull = place.id === 'tablet' ? side === now.tablet : place.pulls ? place.pulls === 'walk' && side === walk : true
      return pull ? turns ? [`${side}-pull`, `${side}-swipe`] : [`${side}-pull`] : turns || row.act === 'scroll' ? [`${side}-swipe`] : []
    }
    if (what === 'trigger') return place.pulls === 'walk' && side === walk ? [] : [`${side}-pinch`]
    // The arena reads a controller's own buttons.
    if (what === 'lower') return place.id === 'cube' ? [] : [`${side}-tap`]
    return what === 'grip' ? [`${side}-fist`] : what === 'upper' ? [`${side}-palm`] : []
  })
}
/** The rows of a place that have something to say about one scheme. The mouse's map has the keys that the other hand is on. */
export function rowsFor(place: Place, scheme: Scheme, now: HandsNow): Row[] {
  return place.rows.filter(row => scheme === 'motion' ? motionParts(row, now).length : scheme === 'touch' ? row.touch : scheme === 'keys' ? row.keys?.length : scheme === 'mouse' ? row.mouse || row.keys?.length : row.pad?.length)
}
export const words = (row: Row, scheme: Scheme | 'bare') => row.say?.[scheme] ?? (scheme === 'bare' ? row.say?.motion : undefined) ?? row.does

/** A key as it is printed on a keyboard. */
export function keyName(code: string): string {
  const named: Record<string, string> = { Space: 'Space', Tab: 'Tab', Semicolon: ';', Quote: '’', ShiftLeft: 'Shift', ShiftRight: 'Shift', Enter: 'Enter', Escape: 'Esc', Backspace: '⌫', Slash: '/', Comma: ',', Period: '.', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backslash: '\\', PageUp: 'PgUp', PageDown: 'PgDn', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }
  return named[code] ?? code.replace(/^(?:Key|Digit)/, '')
}
/** A row's keys in a few characters: W A S D, 1 to 8. */
export function keyNames(codes: readonly string[]): string[] {
  const names = [...new Set(codes.map(keyName))], row = [1, 2, 3, 4, 5, 6, 7, 8, 9].findIndex(digit => !codes.includes('Digit' + digit)), digits = row < 0 ? 9 : row
  if (digits > 3) return ['1–' + digits, ...names.filter(name => !(/^[1-9]$/.test(name) && Number(name) <= digits))]
  if (codes.length > 4 && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].every(arrow => codes.includes(arrow))) return [...names.filter(name => !/[←-↓]/.test(name)), 'Arrows']
  return names
}

export const PAD_KINDS = ['xbox', 'playstation', 'switch', 'deck', 'other'] as const
export type PadKind = typeof PAD_KINDS[number]
export const PAD_NAMES: Readonly<Record<PadKind, string>> = { xbox: 'Xbox', playstation: 'PlayStation', switch: 'Switch Pro', deck: 'Steam Deck', other: 'Any other' }
/** Which family a gamepad belongs to, from the name and maker's number that the browser gives. */
export function padKind(id: string): PadKind {
  if (/28de|steam|valve/i.test(id)) return 'deck'
  if (/054c|dualsense|dualshock|playstation|ps[345]/i.test(id)) return 'playstation'
  if (/057e|nintendo|switch|joy-?con|pro controller/i.test(id)) return 'switch'
  if (/045e|xbox|xinput|x-box/i.test(id)) return 'xbox'
  return /^wireless controller/i.test(id) ? 'playstation' : 'other'
}
const FACES: Readonly<Record<PadKind, readonly [a: string, b: string, x: string, y: string]>> = { xbox: ['A', 'B', 'X', 'Y'], deck: ['A', 'B', 'X', 'Y'], switch: ['B', 'A', 'Y', 'X'], playstation: ['cross', 'circle', 'square', 'triangle'], other: ['1', '2', '3', '4'] }
const SHOULDERS: Readonly<Record<PadKind, readonly [lb: string, rb: string, lt: string, rt: string, view: string, menu: string]>> = {
  xbox: ['LB', 'RB', 'LT', 'RT', 'View', 'Menu'], deck: ['L1', 'R1', 'L2', 'R2', 'View', 'Menu'], playstation: ['L1', 'R1', 'L2', 'R2', 'Create', 'Options'], switch: ['L', 'R', 'ZL', 'ZR', '−', '+'], other: ['L1', 'R1', 'L2', 'R2', 'Select', 'Start'],
}
/** What is printed on a button. A shape is given by its name. */
export function padLabel(kind: PadKind, part: PadPart): string {
  const face = ['a', 'b', 'x', 'y'].indexOf(part), other = ['lb', 'rb', 'lt', 'rt', 'view', 'menu'].indexOf(part)
  if (face >= 0) return FACES[kind][face]!
  if (other >= 0) return SHOULDERS[kind][other]!
  return { ls: 'Left stick', rs: 'Right stick', l: 'L3', r: 'R3', up: '▲', down: '▼', left: '◀', right: '▶' }[part as 'ls']
}
