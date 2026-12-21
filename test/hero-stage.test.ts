import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAND_WING, bandStagePoint } from '../apps/client/src/spaceLayout.ts'
import { FRONT, STATIONS } from '../apps/client/src/bandStageLayout.ts'
import {
  COWBELL_AT, COWBELL_SIZE, HERO_BOARD, HERO_DESK, HERO_RUNWAY, HERO_SPOT, HERO_THEATRE, SPOONS_AT, SPOON_FINGERS, SPOON_KNEE, SPOON_PALM, TRIANGLE_AT, TRIANGLE_BARS,
  cowbellStrike, deskButtonAt, deskButtons, heroPoint, nearestBar, nearestSpoonPart, runwayPoint, segmentDistance, spoonsStrike, triangleStrike,
} from '../apps/client/src/heroStageLayout.ts'
import type { DeskView } from '../apps/client/src/heroStageLayout.ts'
import { HERO_SONGS } from '../packages/hero/songs.ts'

type Vec3 = [number, number, number]
const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const view: DeskView = { instrument: 'triangle', songs: HERO_SONGS, song: 'galop', level: 'easy', speed: 1, nudge: 0, playing: false, copy: { title: '', state: 'none' } }

test('the hero theatre fits the left wall, clear of the door and the other instruments', () => {
  const corners: Vec3[] = [heroPoint([-1.3, 0, 0]), heroPoint([1.3, 0, 0]), heroPoint([-1.3, 0, HERO_THEATRE.z + 0.45]), heroPoint([1.3, HERO_BOARD.at[1] + HERO_BOARD.height / 2, HERO_BOARD.at[2]])]
  for (const corner of corners) {
    const [x, y, z] = bandStagePoint(corner)
    assert.ok(x > BAND_WING.minX && x < BAND_WING.maxX && z > BAND_WING.minZ && z < BAND_WING.maxZ && y < BAND_WING.wallHeight, corner.join())
    assert.ok(Math.abs(corner[0]) > 1, 'the walk in from the door stays clear')
  }
  for (const at of [...Object.values(STATIONS), ...Object.values(FRONT)]) {
    assert.ok(Math.hypot(at[0] - HERO_SPOT.at[0], at[2] - HERO_SPOT.at[2]) > 1.4, 'room for the player')
    const ahead = HERO_SPOT.at[0] - at[0], side = at[2] - HERO_SPOT.at[2]
    assert.ok(!(ahead > 0 && ahead < 4 && Math.abs(side) < 1.4), 'nothing stands on the runway')
  }
  // Everything the player reaches for is within an arm's length.
  for (const at of [TRIANGLE_AT, COWBELL_AT, plus(SPOONS_AT, SPOON_KNEE.at), plus(SPOONS_AT, SPOON_PALM.at), HERO_DESK.at]) assert.ok(Math.hypot(at[0], at[2]) < 1 && at[1] > 0.8 && at[1] < 1.4)
  // The strike line shows over the cowbell from standing eyes.
  const eye = 1.6, [, y, z] = HERO_RUNWAY.near
  assert.ok(eye + (y - eye) * (COWBELL_AT[2] / z) > COWBELL_AT[1] + COWBELL_SIZE[1] / 2)
  // And over the brass hand's highest finger.
  assert.ok(eye + (y - eye) * (SPOONS_AT[2] / z) > SPOONS_AT[1] + Math.max(...SPOON_FINGERS.map(([, tip]) => tip[1])))
  assert.deepEqual(runwayPoint(1, 0), HERO_RUNWAY.near)
  assert.deepEqual(runwayPoint(1, 1).map(v => Math.round(v * 1000) / 1000), HERO_RUNWAY.far)
})

test('a tip rings the bar it crosses, even between frames, and only once', () => {
  TRIANGLE_BARS.forEach(([a, b], lane) => {
    const middle = plus(TRIANGLE_AT, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])
    // From the front, through the bar and out the back in one frame.
    assert.equal(triangleStrike(plus(middle, [0, 0, -0.12]), plus(middle, [0, 0, 0.12])), lane)
    assert.equal(triangleStrike(middle, plus(middle, [0, 0, 0.12])), undefined, 'leaving a bar is silent')
    assert.equal(nearestBar(middle), lane)
  })
  const inside = plus(TRIANGLE_AT, [0, -0.02, 0])
  assert.equal(triangleStrike(plus(inside, [0, 0, -0.1]), inside), undefined, 'the middle is air')
  assert.equal(segmentDistance([0, 0, 0], [0, 0, 1], [1, -1, 0.5], [1, 1, 0.5]), 1)
  assert.equal(segmentDistance([0, 0, 0], [0, 0, 0], [3, 4, 0], [3, 4, 0]), 5)
})

test('the cowbell knows its heel from its mouth', () => {
  for (const [x, lane] of [[-0.15, 0], [0, 1], [0.15, 2]] as const)
    assert.equal(cowbellStrike(plus(COWBELL_AT, [x, 0.3, 0]), plus(COWBELL_AT, [x, 0.05, 0])), lane)
  assert.equal(cowbellStrike(COWBELL_AT, plus(COWBELL_AT, [0.05, 0, 0])), undefined, 'resting inside is silent')
  assert.equal(cowbellStrike(plus(COWBELL_AT, [0, 0.4, 0]), plus(COWBELL_AT, [0, 0.3, 0])), undefined)
})

test('spoons: down on the knee, up into the palm, and along the fingers', () => {
  const knee = plus(SPOONS_AT, SPOON_KNEE.at), palm = plus(SPOONS_AT, SPOON_PALM.at)
  const rest = plus(knee, [0.1, 0.12, 0])
  assert.equal(spoonsStrike(rest, plus(knee, [0, 0.06, 0])), 0)
  assert.equal(spoonsStrike(rest, plus(palm, [-0.05, -0.03, 0])), 2, 'the way to the palm passes under the fingers')
  assert.equal(spoonsStrike(knee, rest), undefined, 'leaving is silent')
  assert.equal(spoonsStrike(plus(palm, [0, 0, 0.3]), plus(palm, [0, 0, -0.3])), 2, 'a fast hand is caught between frames')
  // A sweep across the fan meets the fingers one after another.
  let met = 0, last = plus(SPOONS_AT, [0.2, 0.15, 0])
  for (let i = 1; i <= 40; i++) {
    const a = (72 + i * 2.4) * Math.PI / 180
    const at = plus(palm, [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0])
    if (spoonsStrike(last, at) === 1) met++
    last = at
  }
  assert.ok(met >= 3 && met <= SPOON_FINGERS.length, `met ${met} fingers`)
  assert.deepEqual([knee, plus(SPOONS_AT, SPOON_FINGERS[1]![1]), palm].map(nearestSpoonPart), [0, 1, 2])
})

test('the desk offers every song and answers where it is touched', () => {
  const copyReady: DeskView = { ...view, song: 'recording', copy: { title: 'A song of yours', state: 'done' } }
  for (const state of [view, copyReady, { ...view, playing: true }]) {
    const buttons = deskButtons(state)
    for (const b of buttons) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= HERO_DESK.pixels[0] && b.y + b.h <= HERO_DESK.pixels[1], b.id)
      assert.equal(deskButtonAt(state, (b.x + b.w / 2) / HERO_DESK.pixels[0], (b.y + b.h / 2) / HERO_DESK.pixels[1]), b.disabled ? undefined : b.id)
      for (const other of buttons) if (other !== b) assert.ok(b.x + b.w <= other.x || other.x + other.w <= b.x || b.y + b.h <= other.y || other.y + other.h <= b.y, b.id + ' over ' + other.id)
    }
  }
  const ids = deskButtons(view).map(b => b.id)
  for (const song of HERO_SONGS) assert.ok(ids.includes('song:' + song.id))
  assert.ok(ids.includes('start') && deskButtons(view).find(b => b.id === 'song:recording')!.disabled, 'nothing open in Music, nothing to play along to')
  assert.ok(deskButtons(copyReady).some(b => b.id === 'nudge:10') && !deskButtons(copyReady).some(b => b.id.startsWith('speed')))
})
