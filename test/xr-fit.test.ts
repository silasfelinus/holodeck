import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_FIT, HAND_SIZES, nextHandSize, FitStore, fitLabel, fitQuaternion, nextWalkSpeed, nextWalkStick, parseFit, resetFit, slideStep, teleportHand, turnFit, walkStep, WALK_SPEEDS } from '../apps/client/src/xrFit.ts'
import { fitTurn, fitTurnAction, isFitTabletAction, tabletActionAt, FIT_ROW_Y, FIT_STEP_X } from '../apps/client/src/toolkitState.ts'
import { helpLines } from '../apps/client/src/xrHelpLines.ts'

type V = [number, number, number]
/** Rotate a vector by a quaternion [x, y, z, w]. */
function turn(q: readonly number[], v: V): V {
  const [x, y, z, w] = q as [number, number, number, number]
  const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const u: V = [x, y, z]
  const t = cross(u, v).map(n => n * 2) as V
  const s = cross(u, t)
  return [v[0] + w * t[0] + s[0], v[1] + w * t[1] + s[1], v[2] + w * t[2] + s[2]]
}
const close = (a: V, b: V) => a.every((n, i) => Math.abs(n - b[i]!) < 1e-9)

test('the default glove lies along a held controller, mirrored for the left hand', () => {
  // Grip space (Babylon's left-handed copy): +Z along the handle to the thumb,
  // fingers along -Y, +X out of the back of the right hand.
  const right = fitQuaternion(DEFAULT_FIT.hands)
  assert.ok(close(turn(right, [0, 0, 1]), [0, -1, 0]), 'fingers point away from the wrist')
  assert.ok(close(turn(right, [0, -1, 0]), [-1, 0, 0]), 'the right palm faces inward')
  assert.ok(close(turn(right, [-1, 0, 0]), [0, 0, 1]), 'the right thumb is at the top of the handle')
  const left = fitQuaternion(DEFAULT_FIT.hands, true)
  assert.ok(close(turn(left, [0, 0, 1]), [0, -1, 0]))
  assert.ok(close(turn(left, [0, -1, 0]), [1, 0, 0]), 'the left palm faces inward')
  assert.ok(close(turn(left, [1, 0, 0]), [0, 0, 1]), 'the left thumb is at the top of the handle')
  assert.deepEqual(fitQuaternion({ pitch: 0, yaw: 0, roll: 0 }), [0, 0, 0, 1])
  assert.deepEqual(DEFAULT_FIT.tablet, { pitch: 0, yaw: 0, roll: 0 }, 'the tablet keeps facing the viewer by default')
})

test('turning wraps, resets per target and never touches the other target', () => {
  let fit = turnFit(DEFAULT_FIT, 'tablet', 'roll', 15)
  assert.equal(fit.tablet.roll, 15)
  assert.deepEqual(fit.hands, DEFAULT_FIT.hands)
  fit = turnFit(fit, 'hands', 'yaw', 15)
  for (let i = 0; i < 6; i++) fit = turnFit(fit, 'hands', 'yaw', 15)
  assert.equal(fit.hands.yaw, -165, '90 + 105 wraps past 180')
  assert.equal(turnFit(fit, 'hands', 'pitch', -5).hands.pitch, 85)
  assert.equal(turnFit({ ...fit, tablet: { pitch: 180, yaw: 0, roll: 0 } }, 'tablet', 'pitch', 5).tablet.pitch, -175)
  assert.deepEqual(resetFit(fit, 'hands').hands, DEFAULT_FIT.hands)
  assert.equal(resetFit(fit, 'hands').tablet.roll, 15)
  assert.equal(fitLabel(fit.tablet), '0,0,15')
})

test('a saved fit is read back whole, and damaged or foreign values fall back to defaults', () => {
  const memory = new Map<string, string>()
  const store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value) } }
  const saved = new FitStore(store)
  assert.deepEqual(saved.load(), DEFAULT_FIT)
  const mine = { hands: { pitch: 75, yaw: 100, roll: -10 }, tablet: { pitch: 20, yaw: 0, roll: 180 }, walk: 'right', speed: 'fast', handSize: 130, handLook: 'bones' } as const
  assert.equal(saved.save(mine), true)
  assert.deepEqual(new FitStore(store).load(), mine)
  memory.set('holodeck.xr-fit.v1', '{not json')
  assert.deepEqual(saved.load(), DEFAULT_FIT)
  assert.deepEqual(parseFit({ hands: { pitch: 'up', yaw: 540, roll: Infinity }, tablet: null, walk: 'fly', speed: 9 }),
    { ...DEFAULT_FIT, hands: { pitch: 90, yaw: 180, roll: 0 } })
  assert.equal(new FitStore(undefined).save(mine), false, 'no storage: the choice lasts for the session only')
  assert.deepEqual(new FitStore(undefined).load(), DEFAULT_FIT)
  const full = { getItem: () => null, setItem: () => { throw Error('quota') } }
  assert.equal(new FitStore(full).save(mine), false)
})

test('the walking stick leaves teleport and turning to the other hand', () => {
  assert.equal(DEFAULT_FIT.walk, 'left')
  assert.equal(teleportHand('left'), 'right')
  assert.equal(teleportHand('right'), 'left')
  assert.equal(teleportHand('off'), undefined)
  assert.deepEqual(['left', 'right', 'off'].map(w => nextWalkStick(w as 'left')), ['right', 'off', 'left'])
  assert.deepEqual(['slow', 'normal', 'fast'].map(s => nextWalkSpeed(s as 'slow')), ['normal', 'fast', 'slow'])
  assert.ok(WALK_SPEEDS.slow < WALK_SPEEDS.normal && WALK_SPEEDS.normal < WALK_SPEEDS.fast && WALK_SPEEDS.fast <= 3.5)
})

test('pushing the stick walks where the head faces, at a bounded speed', () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9
  // Facing +Z: forward (y = -1) moves +Z, right (x = 1) moves +X.
  let step = walkStep({ x: 0, y: -1 }, [0, 1], 2, 0.05)
  assert.ok(near(step.x, 0) && near(step.z, 0.1))
  step = walkStep({ x: 1, y: 0 }, [0, 1], 2, 0.05)
  assert.ok(near(step.x, 0.1) && near(step.z, 0))
  // Facing +X: forward moves +X, right moves -Z; pulling back reverses.
  step = walkStep({ x: 0, y: -1 }, [3, 0], 2, 0.05)
  assert.ok(near(step.x, 0.1) && near(step.z, 0))
  step = walkStep({ x: 1, y: 0 }, [1, 0], 2, 0.05)
  assert.ok(near(step.x, 0) && near(step.z, -0.1))
  step = walkStep({ x: 0, y: 1 }, [0, 1], 2, 0.05)
  assert.ok(near(step.z, -0.1))
  assert.deepEqual(walkStep({ x: 0.1, y: -0.15 }, [0, 1], 2, 0.05), { x: 0, z: 0 }, 'a resting stick does nothing')
  const half = walkStep({ x: 0, y: -0.6 }, [0, 1], 2, 0.05)
  assert.ok(half.z > 0 && half.z < 0.1, 'a gentle push walks slowly')
  assert.ok(near(walkStep({ x: 0, y: -1 }, [0, 1], 2, 5).z, 0.2), 'a stalled frame moves a tenth of a second at most')
  assert.ok(near(Math.hypot(...Object.values(walkStep({ x: 1, y: -1 }, [0, 1], 2, 0.05))), 0.1), 'a diagonal is no faster')
  for (const bad of [walkStep({ x: NaN, y: -1 }, [0, 1], 2, 0.05), walkStep({ x: 0, y: -1 }, [0, 0], 2, 0.05), walkStep({ x: 0, y: -1 }, [0, 1], 2, 0)])
    assert.deepEqual(bad, { x: 0, z: 0 })
})

test('a blocked step slides along the clear axis or stops', () => {
  assert.deepEqual(slideStep({ x: 0.1, z: 0.05 }, () => false), { x: 0.1, z: 0.05 })
  assert.deepEqual(slideStep({ x: 0.1, z: 0.05 }, (x, z) => x !== 0 && z !== 0), { x: 0.1, z: 0 }, 'the longer axis is tried first')
  assert.deepEqual(slideStep({ x: 0.1, z: 0.05 }, x => x !== 0), { x: 0, z: 0.05 }, 'a wall across X leaves Z')
  assert.deepEqual(slideStep({ x: 0.1, z: 0.05 }, () => true), { x: 0, z: 0 })
  assert.deepEqual(slideStep({ x: 0.1, z: 0 }, () => true), { x: 0, z: 0 })
  let asked = 0
  assert.deepEqual(slideStep({ x: 0, z: 0 }, () => { asked++; return false }), { x: 0, z: 0 })
  assert.equal(asked, 0)
})

test('the Fit and walking page: targets, twelve turn buttons, walking and the way back', () => {
  assert.equal(tabletActionAt('comfort', 300, 230), 'snap')
  assert.equal(tabletActionAt('comfort', 500, 230), 'fit')
  assert.equal(tabletActionAt('comfort', 384, 230), null, 'gap between Snap turn and Fit and walking')
  assert.equal(tabletActionAt('fit', 100, 180), 'fit-hands')
  assert.equal(tabletActionAt('fit', 300, 180), 'fit-tablet')
  assert.equal(tabletActionAt('fit', 470, 180), 'fit-reset')
  assert.equal(tabletActionAt('fit', 650, 180), 'comfort')
  assert.equal(tabletActionAt('fit', 400, 100), 'comfort', 'tabs stay live')
  const seen = new Set<string>()
  for (const [row, axis] of (['pitch', 'yaw', 'roll'] as const).entries()) for (const [index, degrees] of ([-15, -5, 5, 15] as const).entries()) {
    const action = tabletActionAt('fit', FIT_STEP_X(index) + 60, FIT_ROW_Y(row) + 20)
    assert.equal(action, fitTurnAction(axis, degrees))
    assert.deepEqual(fitTurn(action), { axis, degrees })
    assert.equal(isFitTabletAction(action), true)
    seen.add(String(action))
  }
  assert.equal(seen.size, 12)
  assert.equal(tabletActionAt('fit', 100, FIT_ROW_Y(0) + 20), null, 'the value label is not a button')
  assert.equal(tabletActionAt('fit', FIT_STEP_X(1) - 6, FIT_ROW_Y(1) + 20), null, 'gap between turn buttons')
  assert.equal(tabletActionAt('fit', 300, FIT_ROW_Y(0) + 50), null, 'gap between rows')
  assert.equal(tabletActionAt('fit', 100, 400), 'walk-stick')
  assert.equal(tabletActionAt('fit', 300, 400), 'walk-speed')
  assert.equal(tabletActionAt('fit', 450, 400), 'hand-size')
  assert.equal(isFitTabletAction('hand-size'), true)
  assert.equal(tabletActionAt('fit', 230, 400), null, 'gap between the walk and speed buttons')
  assert.equal(tabletActionAt('fit', 300, 470), null, 'the saved note is not a button')
  assert.equal(fitTurn('fit-pitch-p7'), undefined)
  assert.equal(isFitTabletAction('fit'), false, 'the page itself is navigation')
  assert.equal(isFitTabletAction('snap'), false)
})

test('the help card says which stick walks and which teleports', () => {
  const base = { build: 'b', stale: false, room: null, controllers: { left: true, right: true }, teleport: { left: false, right: true } }
  const left = helpLines({ ...base, walk: 'left' }).map(l => l.text).join('\n')
  assert.match(left, /Left stick: walk · Right stick forward: aim, let go to teleport/)
  assert.match(left, /Right stick left or right: turn/)
  assert.match(left, /Fit and walking/)
  assert.match(helpLines({ ...base, walk: 'right' }).map(l => l.text).join('\n'), /Right stick: walk · Left stick forward/)
  const off = helpLines({ ...base, walk: 'off' }).map(l => l.text).join('\n')
  assert.match(off, /^Thumbstick forward: aim, let go to teleport$/m)
  assert.equal(helpLines({ ...base, walk: 'left' }).length, helpLines(base).length, 'the card keeps its height')
})

test('hands are drawn a little larger by default, and older saved fits keep working', () => {
  assert.equal(DEFAULT_FIT.handSize, 120)
  // A fit saved before hand sizes existed keeps its turns and walking and takes the new size.
  const old = parseFit({ hands: { pitch: 75, yaw: 90, roll: 5 }, tablet: { pitch: 0, yaw: 15, roll: 0 }, walk: 'right', speed: 'fast' })
  assert.deepEqual(old.hands, { pitch: 75, yaw: 90, roll: 5 })
  assert.equal(old.walk, 'right'); assert.equal(old.speed, 'fast')
  assert.equal(old.handSize, 120)
  assert.equal(parseFit({ handSize: 140 }).handSize, 140)
  assert.equal(parseFit({ handSize: 125 }).handSize, 120, 'an unknown size falls back')
  assert.equal(parseFit({ handSize: '130' }).handSize, 120)
  let size = DEFAULT_FIT.handSize
  const seen: number[] = []
  for (let i = 0; i < HAND_SIZES.length; i++) { size = nextHandSize(size); seen.push(size) }
  assert.deepEqual(seen, [130, 140, 100, 110, 120], 'the button cycles through every size and back')
  const kept = new Map<string, string>()
  const store = new FitStore({ getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v) } })
  store.save({ ...DEFAULT_FIT, handSize: 110 })
  assert.equal(store.load().handSize, 110)
})
