import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAND_WING, bandStagePoint } from '../apps/client/src/spaceLayout.ts'
import { FRONT, STATIONS } from '../apps/client/src/bandStageLayout.ts'
import {
  COWBELL_AT, COWBELL_SIZE, HERO_BOARD, HERO_DESK, HERO_EASEL, HERO_RUNWAY, HERO_SPOT, HERO_THEATRE, SPOONS_AT, SPOON_FINGERS, SPOON_KNEE, SPOON_PALM, TRIANGLE_AT, TRIANGLE_BARS,
  cowbellStrike, deskButtonAt, deskButtons, heroPoint, nearestBar, nearestSpoonPart, runwayPoint, segmentDistance, triangleStrike,
} from '../apps/client/src/heroStageLayout.ts'
import { KNEE_TOP, PALM_UNDER, SpoonsMotion } from '../apps/client/src/spoonsMotion.ts'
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
  // The easel stands between the runway and the wall of the theatre's own space.
  const reach = HERO_EASEL.width / 2 * Math.cos(Math.atan2(HERO_EASEL.at[0], HERO_EASEL.at[2]))
  assert.ok(HERO_EASEL.at[0] - reach > -1.3 && HERO_EASEL.at[0] + reach < -HERO_RUNWAY.laneWidth * 2)
  // Everything the player reaches for is within an arm's length.
  for (const at of [TRIANGLE_AT, COWBELL_AT, plus(SPOONS_AT, SPOON_KNEE.at), plus(SPOONS_AT, SPOON_PALM.at), HERO_DESK.at]) assert.ok(Math.hypot(at[0], at[2]) < 1 && at[1] > 0.7 && at[1] < 1.4)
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

/** Plays a path at 72 frames a second and says what sounded, with its speed. */
function swing(motion: SpoonsMotion, seconds: number, path: (t: number) => [number, number, number]) {
  const hits: { lane: number; speed: number; at: number }[] = []
  const start = clock
  for (; clock - start < seconds; clock += 1 / 72) for (const hit of motion.move(path(clock - start), clock)) hits.push({ ...hit, at: clock - start })
  return hits
}
let clock = 10
const MIDDLE = (KNEE_TOP + PALM_UNDER) / 2, HALF = (PALM_UNDER - KNEE_TOP) / 2
/** A bounce that starts on its way down: `reach` 1 just touches both sides. */
const bounce = (perSecond: number, reach: number) => (t: number): [number, number, number] =>
  [0.01, MIDDLE - Math.sin(t * Math.PI * perSecond) * HALF * reach, 0]

test('spoons: both ways of a bounce sound, at any pace a wrist can manage', () => {
  assert.ok(PALM_UNDER - KNEE_TOP > 0.08 && PALM_UNDER - KNEE_TOP < 0.13, 'a short swing')
  for (const pace of [3, 5, 8, 10]) for (const reach of [1.3, 0.75]) {
    const hits = swing(new SpoonsMotion(), 4, bounce(pace, reach))
    assert.ok(Math.abs(hits.length - pace * 4) <= 1, `${pace} a second, reach ${reach}: ${hits.length}`)
    assert.ok(hits.every((hit, i) => hit.lane === (i % 2 ? 2 : 0)), 'knee, palm, knee, palm')
  }
  const slow = swing(new SpoonsMotion(), 2, bounce(4, 1.3)), fast = swing(new SpoonsMotion(), 2, bounce(10, 1.3))
  assert.ok(fast[3]!.speed > slow[3]!.speed * 1.8, 'a faster swing is louder')
})

test('spoons: a resting, drifting or half-hearted hand is silent', () => {
  assert.equal(swing(new SpoonsMotion(), 3, t => [0, KNEE_TOP + 0.002 + Math.sin(t * 60) * 0.004, 0]).length, 0, 'trembling at the knee')
  assert.equal(swing(new SpoonsMotion(), 3, t => [0, MIDDLE - HALF * 1.5 * Math.sin(t), 0]).length, 0, 'moved about slowly')
  // Off the knee, a short lift, and down again: two knees, and no palm between.
  const twice = swing(new SpoonsMotion(), 0.9, t => [0, KNEE_TOP - 0.01 + Math.abs(Math.cos(t * Math.PI * 2.6)) * 0.055, 0])
  assert.deepEqual([...new Set(twice.map(hit => hit.lane))], [0])
  assert.equal(swing(new SpoonsMotion(), 2, t => [0.4, ...bounce(6, 1.3)(t).slice(1)] as [number, number, number]).length, 0, 'beside the knee')
  const motion = new SpoonsMotion()
  motion.move([0, MIDDLE, 0], 1)
  assert.deepEqual(motion.move([0, KNEE_TOP - 0.05, 0], 1.5), [], 'tracking lost and found')
})

test('spoons: one sweep across the hand sounds every finger, either way', () => {
  for (const way of [-1, 1]) {
    const hits = swing(new SpoonsMotion(), 0.16, t => [way * (-0.12 + t * 1.6), MIDDLE + 0.02, 0.06])
    assert.deepEqual(hits.map(hit => hit.lane), [1, 1, 1, 1])
    assert.ok(hits.at(-1)!.at > hits[0]!.at)
  }
  const knee = plus(SPOONS_AT, SPOON_KNEE.at), palm = plus(SPOONS_AT, SPOON_PALM.at)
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
