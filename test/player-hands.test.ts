import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HAND_JOINTS } from '../apps/client/src/handJoints.ts'
import { INDEX_TIP, JOINTS, PARENTS, diagonals, heldHand, jointIndex, multiply, otherHanded, readHand, skinRows, undo } from '../apps/client/src/handSkeleton.ts'
import { HandPad, PULL, SWIPE_MS, handPad, isFist, padOf, palmShown, wristButton } from '../apps/client/src/handPads.ts'
import type { HandNow } from '../apps/client/src/handPads.ts'
import { handCurl } from '../apps/client/src/handPose.ts'
import { DEFAULT_FIT, HAND_LOOKS, nextHandLook, parseFit } from '../apps/client/src/xrFit.ts'
import { tabletActionAt, isFitTabletAction } from '../apps/client/src/toolkitState.ts'
import { helpLines } from '../apps/client/src/xrHelpLines.ts'

// A flat hand in the scene's metres: the wrist at the start, fingers along +z, the back of the hand up, thumb toward `thumb`.
const LONG = { 'thumb': [0.03, 0.06, 0.085, 0.1], 'index-finger': [0.03, 0.09, 0.13, 0.155, 0.17], 'middle-finger': [0.03, 0.092, 0.138, 0.165, 0.178], 'ring-finger': [0.03, 0.085, 0.126, 0.152, 0.165], 'pinky-finger': [0.034, 0.075, 0.107, 0.126, 0.138] } as const
function flat(thumb = 1) {
  const m = new Float32Array(JOINTS * 16)
  const put = (j: number, x: number, z: number) => m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1], j * 16)
  put(0, 0, 0)
  Object.entries(LONG).forEach(([finger, far], f) => HAND_JOINTS.filter(name => name.startsWith(finger)).forEach((name, i) => put(jointIndex(name), thumb * (f === 0 ? 0.03 + 0.01 * i : 0.045 - 0.022 * f), far[i]!)))
  return m
}
const at = (m: ArrayLike<number>, j: number) => [m[j * 16 + 12]!, m[j * 16 + 13]!, m[j * 16 + 14]!] as const
const near = (a: ArrayLike<number>, b: ArrayLike<number>, by = 1e-5) => assert.ok(Array.from(a).every((x, i) => Math.abs(x - b[i]!) < by), Array.from(a) + ' / ' + Array.from(b))
const fist = () => { const out = new Float32Array(JOINTS * 16), rest = flat(); heldHand(out, { rest }, { index: 3, grip: 2.2, thumb: 0.7 }); return out }

test('every joint hangs on the one before it, and each finger on the wrist', () => {
  assert.equal(JOINTS, 25)
  assert.equal(PARENTS[0], -1)
  assert.equal(PARENTS[jointIndex('pinky-finger-metacarpal')], 0)
  assert.equal(HAND_JOINTS[PARENTS[INDEX_TIP]!], 'index-finger-phalanx-distal')
})

test('a joint is undone, and turned to the other handedness and back', () => {
  const c = Math.cos(0.7), s = Math.sin(0.7), m = new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0.1, -0.4, 2, 1]), back = new Float32Array(16), one = new Float32Array(16)
  undo(back, 0, m, 0); multiply(one, 0, m, 0, back, 0)
  near(one, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const mirrored = m.slice(); otherHanded(mirrored)
  assert.ok(Math.abs(mirrored[14]! + 2) < 1e-6)
  otherHanded(mirrored); near(mirrored, m)
})

test('fingers close round a controller toward the palm as the trigger and grip say', () => {
  const rest = flat(), open = new Float32Array(JOINTS * 16), trigger = new Float32Array(JOINTS * 16), grip = new Float32Array(JOINTS * 16)
  heldHand(open, { rest }, handCurl([{ value: 0 }, { value: 0 }]))
  heldHand(trigger, { rest }, handCurl([{ value: 1 }, { value: 0 }]))
  heldHand(grip, { rest }, handCurl([{ value: 0 }, { value: 1 }]))
  const middle = jointIndex('middle-finger-tip')
  assert.ok(at(trigger, INDEX_TIP)[1] < at(open, INDEX_TIP)[1] - 0.02, 'the first finger goes down with the trigger')
  near(at(trigger, middle), at(open, middle))
  assert.ok(at(grip, middle)[2] < at(open, middle)[2] - 0.03, 'the others come in with the grip')
  near(at(grip, INDEX_TIP), at(open, INDEX_TIP))
  // Bending never stretches a bone: 90% of the model's own length, whatever the fingers do.
  const bone = (m: ArrayLike<number>, a: number, b: number) => Math.hypot(...at(m, a).map((x, i) => x - at(m, b)[i]!))
  for (let j = 1; j < JOINTS; j++) assert.ok(Math.abs(bone(grip, j, PARENTS[j]!) - bone(rest, j, PARENTS[j]!) * 0.9) < 1e-5)
})

/** A file like the real one: every joint, and one four-sided face cut in two that hangs on the first fingertip. */
function handFile(names = HAND_JOINTS) {
  const rest = flat(), inverse = new Float32Array(JOINTS * 16)
  for (let j = 0; j < JOINTS; j++) { undo(inverse, j * 16, rest, j * 16); otherHanded(inverse, j * 16) }
  const P = new Float32Array([0, 0, -0.17, 0.01, 0, -0.17, 0.01, 0, -0.18, 0, 0, -0.18]), N = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0])
  const J = new Uint8Array(16).map((_, i) => i % 4 ? 0 : INDEX_TIP), W = new Float32Array(16).map((_, i) => i % 4 ? 0 : 1), I = new Uint16Array([0, 1, 2, 0, 2, 3])
  const blocks = [P, N, J, W, inverse, I], bytes: number[] = [], views = blocks.map(b => { while (bytes.length % 4) bytes.push(0); const view = { byteOffset: bytes.length, byteLength: b.byteLength }; bytes.push(...new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); return view })
  while (bytes.length % 4) bytes.push(0)
  const accessor = (bufferView: number, componentType: number, count: number, type: string) => ({ bufferView, componentType, count, type })
  let text = JSON.stringify({ accessors: [accessor(0, 5126, 4, 'VEC3'), accessor(1, 5126, 4, 'VEC3'), accessor(2, 5121, 4, 'VEC4'), accessor(3, 5126, 4, 'VEC4'), accessor(4, 5126, JOINTS, 'MAT4'), accessor(5, 5123, 6, 'SCALAR')], bufferViews: views,
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, JOINTS_0: 2, WEIGHTS_0: 3 }, indices: 5 }] }], skins: [{ joints: names.map((_, i) => i), inverseBindMatrices: 4 }], nodes: names.map(name => ({ name })) })
  while (text.length % 4) text += ' '
  const file = new ArrayBuffer(28 + text.length + bytes.length), head = new DataView(file)
  head.setUint32(0, 0x46546c67, true); head.setUint32(4, 2, true); head.setUint32(8, file.byteLength, true); head.setUint32(12, text.length, true); head.setUint32(16, 0x4e4f534a, true)
  new Uint8Array(file, 20).set(new TextEncoder().encode(text))
  head.setUint32(20 + text.length, bytes.length, true); head.setUint32(24 + text.length, 0x004e4942, true)
  new Uint8Array(file, 28 + text.length).set(bytes)
  return file
}

test('the model is read into the scene\'s handedness, and its skin goes where its joints go', () => {
  const model = readHand(handFile())!
  assert.ok(model)
  near(model.rest, flat(), 1e-5)
  assert.equal(model.positions.length, 18, 'corners are not shared, so that each knows its own triangle')
  near(model.positions.slice(0, 3), [0, 0, 0.17])
  // The cut across the face is not one of the lines drawn on it.
  assert.equal(diagonals(model.positions).reduce((a, b) => a + b, 0), 2)
  for (let k = 0; k < 6; k++) assert.equal(model.edges[k * 4 + 3], 1, 'the fingertip lights up in a pinch')
  // Wherever the joints are put, the model's points go with them.
  const joints = flat()
  for (let j = 0; j < JOINTS; j++) joints[j * 16 + 13]! += 1.2
  const rows: number[] = []
  skinRows(rows, joints, model.bind)
  const o = INDEX_TIP * 12, p = [0, 0, 0.17, 1]
  near([0, 1, 2].map(r => p.reduce((sum, x, c) => sum + x * rows[o + r * 4 + c]!, 0)), [0, 1.2, 0.17], 1e-5)
  assert.equal(readHand(new ArrayBuffer(64)), null)
  assert.equal(readHand(handFile(HAND_JOINTS.map(name => name === 'wrist' ? 'elbow' : name))), null, 'a file without every joint is not a hand')
})

test('a fist is a fist until it opens well, and a pointing hand is none', () => {
  const open = flat(), shut = fist()
  assert.equal(isFist(open), false)
  assert.equal(isFist(shut), true)
  const pointing = shut.slice()
  pointing.set(open.slice(INDEX_TIP * 16, INDEX_TIP * 16 + 16), INDEX_TIP * 16)
  assert.equal(isFist(pointing), false)
  assert.equal(isFist(pointing, true), false)
  const loose = shut.slice()
  for (const tip of ['middle', 'ring', 'pinky'].map(f => jointIndex(f + '-finger-tip'))) { const [x, y, z] = at(loose, tip), far = Math.hypot(x - loose[12]!, y - loose[13]!, z - loose[14]!), much = 0.092 * 0.9 * 1.05 / far; loose[tip * 16 + 12] = loose[12]! + (x - loose[12]!) * much; loose[tip * 16 + 13] = loose[13]! + (y - loose[13]!) * much; loose[tip * 16 + 14] = loose[14]! + (z - loose[14]!) * much }
  assert.equal(isFist(loose), false)
  assert.equal(isFist(loose, true), true, 'a loosened grip lets nothing fall')
})

const button = (pressed: boolean) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })
/** The pad Quest Browser gives a hand: the pinch, three that are empty, then the gestures. */
const raw = (on: { pinch?: boolean; menu?: boolean; left?: boolean; right?: boolean; tap?: boolean } = {}) => ({ mapping: 'xr-standard', axes: [], buttons: [button(!!on.pinch), null, null, null, button(!!on.menu), button(!!on.left), button(!!on.right), button(false), button(false), button(!!on.tap)] })
const now = (more: Partial<HandNow> = {}): HandNow => ({ joints: flat(), raw: raw(), at: { x: 0, z: 0 }, facing: 0, use: () => ({ press: true, pull: true }), tablet: false, now: 0, ...more })

test('a short pinch is a press; a pinch that moves is a stick, and then no press', () => {
  const pad = new HandPad()
  pad.step(now())
  pad.step(now({ raw: raw({ pinch: true }) }))
  assert.equal(pad.buttons[0]!.pressed, true)
  assert.deepEqual(pad.axes, [0, 0, 0, 0])
  pad.step(now({ raw: raw({ pinch: true }), at: { x: 0, z: PULL.least * 0.9 } }))
  assert.equal(pad.buttons[0]!.pressed, true, 'a hand is never quite still')
  pad.step(now())
  assert.equal(pad.spent, false)
  pad.step(now({ raw: raw({ pinch: true }) }))
  pad.step(now({ raw: raw({ pinch: true }), at: { x: 0, z: PULL.most } }))
  assert.equal(pad.buttons[0]!.pressed, false)
  assert.ok(Math.abs(pad.axes[3]! + 1) < 1e-9, 'pushed away is a stick pushed forward')
  pad.step(now({ raw: raw({ pinch: true }), at: { x: 0, z: 0 } }))
  assert.equal(pad.axes[3], 0)
  assert.equal(pad.buttons[0]!.pressed, false, 'back where it began it is still a pull')
  pad.step(now())
  assert.equal(pad.spent, true, 'letting go of a pull presses nothing')
  assert.deepEqual(pad.axes, [0, 0, 0, 0])
  pad.step(now({ raw: raw({ pinch: true }) }))
  assert.equal(pad.spent, false, 'the next pinch starts afresh')
})

test('a pull goes the way the player faced as it began, however they look about', () => {
  const pad = new HandPad(), facing = Math.PI / 2
  pad.step(now({ facing }))
  pad.step(now({ raw: raw({ pinch: true }), facing }))
  pad.step(now({ raw: raw({ pinch: true }), at: { x: 1, z: 0 }, facing: 0 }))
  assert.ok(Math.abs(pad.axes[3]! + 1) < 1e-9 && Math.abs(pad.axes[2]!) < 1e-9)
  pad.step(now({ raw: raw({ pinch: true }), at: { x: 0, z: -1 }, facing: 0 }))
  assert.ok(Math.abs(pad.axes[2]! - 1) < 1e-9, 'to their right')
})

test('what a pinch may do is asked as the fingers meet, and holds for that pinch', () => {
  const pad = new HandPad()
  let asked = 0
  const use = (press: boolean, pull: boolean) => () => { asked++; return { press, pull } }
  pad.step(now())
  pad.step(now({ raw: raw({ pinch: true }), use: use(false, true) }))
  assert.equal(pad.buttons[0]!.pressed, false, 'the hand that walks casts nothing')
  pad.step(now({ raw: raw({ pinch: true }), use: use(true, false), at: { x: 0.2, z: 0 } }))
  assert.equal(pad.axes[2], 1)
  assert.equal(asked, 1)
  pad.step(now())
  pad.step(now({ raw: raw({ pinch: true }), use: use(true, false) }))
  pad.step(now({ raw: raw({ pinch: true }), at: { x: 0.2, z: 0 } }))
  assert.equal(pad.buttons[0]!.pressed, true, 'on the tablet a pinch stays a press however far it moves')
  assert.deepEqual(pad.axes, [0, 0, 0, 0])
})

test('a hand lost out of sight lets go of everything, and does not press as it comes back', () => {
  const pad = new HandPad()
  pad.step(now())
  pad.step(now({ raw: raw({ pinch: true }) }))
  pad.step(now({ joints: fist(), raw: raw({ pinch: true }) }))
  assert.equal(pad.buttons[1]!.pressed, true)
  pad.step(now({ joints: null, raw: raw({ pinch: true }) }))
  assert.ok(pad.buttons.every(b => !b.pressed))
  pad.step(now({ raw: raw({ pinch: true }) }))
  assert.equal(pad.buttons[0]!.pressed, false)
  pad.step(now()); pad.step(now({ raw: raw({ pinch: true }) }))
  assert.equal(pad.buttons[0]!.pressed, true)
})

test('a swiped thumb turns once, a tapped one is A or X, and the headset\'s own gestures open nothing', () => {
  const pad = new HandPad()
  pad.step(now({ raw: raw({ right: true }), now: 1000 }))
  assert.equal(pad.axes[2], 1)
  pad.step(now({ raw: raw({ right: true }), now: 1000 + SWIPE_MS }))
  assert.equal(pad.axes[2], 0, 'held, it does not turn again')
  pad.step(now({ raw: raw({ left: true }), now: 2000 }))
  assert.equal(pad.axes[2], -1)
  assert.equal(pad.buttons[5]!.pressed, false, 'the headset\'s button 5 is a swipe, not B or Y')
  pad.step(now({ raw: raw({ menu: true }), now: 3000 }))
  assert.equal(pad.buttons[4]!.pressed, false, 'its button 4 is its own way home, not A or X')
  pad.step(now({ raw: raw({ tap: true }), now: 4000 }))
  assert.equal(pad.buttons[4]!.pressed, true)
  pad.step(now({ tablet: true, now: 5000 }))
  assert.equal(pad.buttons[5]!.pressed, true)
  const source = { hand: {}, gamepad: raw() }
  assert.equal(padOf(source), handPad(source))
  assert.equal(padOf({ gamepad: source.gamepad }), source.gamepad, 'a controller keeps its own')
})

test('the wrist tablet comes when somebody looks at their own palm, on the little finger\'s side', () => {
  // A left hand held up half a metre before the face, fingers up, its palm toward the eyes.
  const m = new Float32Array(JOINTS * 16)
  m.set([-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, -0.1, 1.4, 0.45, 1])
  const head = [0, 1.6, 0] as const, ahead = [0, 0, 1] as const
  assert.equal(palmShown(m, head, ahead), true)
  assert.equal(palmShown(m, head, [0, 0, -1]), false, 'not while they look elsewhere')
  const back = m.slice(); for (const k of [0, 6]) back[k] = -back[k]!
  assert.equal(palmShown(back, head, ahead), false, 'not for the back of the hand')
  const spot = wristButton('left', m)
  assert.ok(spot[0] > m[12]! && spot[1] < m[13]! && spot[2] < m[14]!, 'toward the other hand, below the wrist and nearer the eyes: ' + spot)
})

test('hands are drawn as a mesh unless somebody picks otherwise on the Fit page', () => {
  assert.equal(DEFAULT_FIT.handLook, 'mesh')
  assert.equal(parseFit({ handSize: 140 }).handLook, 'mesh', 'a fit saved before there was a choice')
  assert.equal(parseFit({ handLook: 'glove' }).handLook, 'glove')
  assert.equal(parseFit({ handLook: 'claw' }).handLook, 'mesh')
  let look = DEFAULT_FIT.handLook
  const seen = HAND_LOOKS.map(() => look = nextHandLook(look))
  assert.deepEqual([...seen].sort(), [...HAND_LOOKS].sort())
  assert.equal(tabletActionAt('fit', 640, 400), 'hand-look')
  assert.equal(isFitTabletAction('hand-look'), true)
})

test('the help card speaks of hands when hands are what there is', () => {
  const says = (walk: 'left' | 'off') => helpLines({ build: 'b', stale: false, room: null, walk, bare: true, controllers: { left: true, right: true }, teleport: { left: false, right: true } })
  const text = says('left').map(l => l.text).join('\n')
  assert.match(text, /Pinch the air and pull, left hand: walk/)
  assert.match(text, /palm/)
  assert.match(text, /hands L yes R yes · teleport L no R yes/)
  assert.doesNotMatch(text, /B or Y|Trigger/)
  assert.match(says('off').map(l => l.text).join('\n'), /Walking is off/)
  assert.ok(says('left').length <= 11, 'it still fits the card')
})
