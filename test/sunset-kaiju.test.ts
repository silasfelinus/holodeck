import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Cast } from '../packages/sunset/dance.ts'
import { BeachHearing } from '../packages/sunset/hearing.ts'
import { KAIJU, KAIJU_BOARD, KAIJU_STAND, KaijuDance, kaijuKey, nearKaiju } from '../packages/sunset/kaiju.ts'
import type { KaijuPose } from '../packages/sunset/kaiju.ts'
import { BeachPlay } from '../packages/sunset/play.ts'
import { BEACH, MONSTERS, RADIO, ground } from '../packages/sunset/plan.ts'
import type { Vec3 } from '../packages/sunset/plan.ts'
const stand: Vec3 = [KAIJU_STAND.x, 1.65, KAIJU_STAND.z]

test('the shore console is behind the viewer and after the entrance, with all monsters offshore', () => {
  assert.deepEqual(KAIJU, Object.keys(MONSTERS))
  assert.ok(nearKaiju(stand) && !nearKaiju(BEACH.arrival))
  assert.ok(KAIJU_BOARD[2] > RADIO.at[2] && KAIJU_BOARD[2] < stand[2])
  assert.ok(KAIJU_BOARD[1] - KAIJU_STAND.height / 2 > ground(KAIJU_BOARD[0], KAIJU_BOARD[2]) + 0.5)
  for (const id of KAIJU) assert.ok(MONSTERS[id].at[2] > stand[2])
  for (const [i, id] of KAIJU.entries()) assert.equal(kaijuKey((i + 0.5) / 4, 0.43), id)
  assert.equal(kaijuKey(0.5, 0.8), 'release')
  assert.equal(kaijuKey(0.5, 0.15), null)
  assert.equal(kaijuKey(-0.1, 0.43), null)
})

test('local moves and tracked hands are bounded; walking away or explicit release clears the role', () => {
  const k = new KaijuDance()
  assert.equal(k.select('invalid', stand, 0), false)
  assert.equal(k.select('crabigail', BEACH.arrival, 0), false)
  assert.equal(k.select('crabigail', stand, 0), true)
  const pose = k.step([stand[0] + 0.7, 1.95, stand[2]], 0.9, [{ side: 'left', at: [0, 3, 0] }], false, 1, 0.1)!
  assert.ok(pose.left > 0.5 && pose.lean > 0.4 && pose.bob > 0.4 && pose.yaw > 0.4)
  assert.equal(pose.right, 0)
  const damped = k.step(stand, 0, [], true, 1.1, 0.1)!
  assert.ok(damped.left < 0.5)
  k.move('right', 1.2)
  assert.ok(k.step(stand, 0, [], false, 1.5, 0.1)!.right > 0.3)
  assert.equal(k.step(BEACH.arrival, 0, [], false, 2, 0.1), null)
  assert.equal(k.role, null)
  assert.equal(k.select('kickline', stand, 0), true)
  k.release()
  assert.equal(k.step(stand, 0, [], false, 2, 0.1), null)
})

test('each local procedural actor follows without changing another or leaving a stale pose', () => {
  for (const id of KAIJU) {
    const ambient = new Cast(), solo = new Cast(), h = new BeachHearing(), asked = new BeachPlay().asked
    const pose: KaijuPose = { id, left: 1, right: 0.8, lean: 0.9, bob: 0.7, yaw: 0.9 }
    ambient.step(h, 1, 0.016, stand, asked)
    solo.step(h, 1, 0.016, stand, asked, undefined, pose)
    for (const role of KAIJU) {
      if (role === id) assert.notDeepEqual(solo.rigs[role].out, ambient.rigs[role].out, id)
      else assert.deepEqual(solo.rigs[role].out, ambient.rigs[role].out, role)
    }
    ambient.step(h, 2, 0.016, stand, asked)
    solo.step(h, 2, 0.016, stand, asked)
    assert.deepEqual(solo.rigs[id].out, ambient.rigs[id].out, 'ambient restore: ' + id)
  }
})
