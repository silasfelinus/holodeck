import test from 'node:test'
import assert from 'node:assert/strict'
import { reachArm, rotate, turnBetween, wristFrom } from '../apps/client/src/armReach.ts'
import type { ArmRest, V3 } from '../apps/client/src/armReach.ts'
import { companionJoints } from '../apps/client/src/companionMesh.ts'

const near = (a: V3, b: V3, tolerance = 1e-6) =>
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tolerance, JSON.stringify(a) + ' != ' + JSON.stringify(b))
const joint = (name: string) => companionJoints.find(j => j.name === name)!.at
const arm = (side: 'L' | 'R'): ArmRest => ({ shoulder: joint('upperArm' + side), elbow: joint('forearm' + side), wrist: joint('hand' + side) })

test('a turn between two directions carries one onto the other', () => {
  const pairs: [V3, V3][] = [[[0, -1, 0], [1, 0, 0]], [[1, 2, 3], [-3, 1, .5]], [[0, 0, 1], [0, 0, -1]], [[0, 1, 0], [0, 1, 0]]]
  for (const [from, to] of pairs) {
    const turned = rotate(turnBetween(from, to), from)
    const l = Math.hypot(...to), m = Math.hypot(...from)
    near(turned.map(n => n / m) as V3, to.map(n => n / l) as V3)
  }
})

test('the rig arm reaches a held hand in front, and the bone turns really put the wrist there', () => {
  for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
    const rest = arm(side)
    // A hand held out in front at chest height, a hand raised, a hand on the hip.
    for (const target of [[sign * .25, 1.25, .35], [sign * .3, 1.8, .15], [sign * .25, .98, .05]] as V3[]) {
      const reach = reachArm(rest, target, sign)
      assert.equal(reach.reached, true)
      near(reach.wrist, target)
      near(wristFrom(rest, reach.upper, reach.fore), target, 1e-5)
      // The elbow is where the bones say it is, and bends down and back, not up into the chest.
      assert.ok(reach.elbow[1] < (rest.shoulder[1] + target[1]) / 2 + .05, 'elbow below the line from shoulder to hand')
      assert.ok(reach.elbow[2] < target[2], 'elbow behind the hand')
    }
  }
})

test('a hand out of reach straightens the arm toward it instead of stretching', () => {
  const rest = arm('R')
  const reach = reachArm(rest, [2, 1.4, 1], 1)
  assert.equal(reach.reached, false)
  const upper = Math.hypot(...rest.elbow.map((n, i) => n - rest.shoulder[i]!) as V3)
  const fore = Math.hypot(...rest.wrist.map((n, i) => n - rest.elbow[i]!) as V3)
  const span = Math.hypot(...reach.wrist.map((n, i) => n - rest.shoulder[i]!) as V3)
  assert.ok(span <= upper + fore && span > (upper + fore) * .99)
  near(wristFrom(rest, reach.upper, reach.fore), reach.wrist, 1e-5)
  // A hand inside the shoulder still gives finite, usable turns.
  const folded = reachArm(rest, rest.shoulder, 1)
  assert.ok([...folded.upper, ...folded.fore].every(Number.isFinite))
})

test('arms at rest stay at rest', () => {
  const rest = arm('L')
  const reach = reachArm(rest, rest.wrist, -1)
  near(reach.wrist, rest.wrist)
  near(wristFrom(rest, reach.upper, reach.fore), rest.wrist, 1e-5)
})
