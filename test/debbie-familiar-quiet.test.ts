import test from 'node:test'
import assert from 'node:assert/strict'
import { DEBBIE_PLAN } from '../apps/client/src/debbieMoves.ts'

test('only ordinary Familiar standing and looking soften the native arm motion', () => {
  const moves = DEBBIE_PLAN.moves
  const quiet = moves.stand?.quiet
  assert.ok(quiet && quiet.phase > 0 && quiet.phase < 1)
  assert.ok(quiet.weight > 0 && quiet.weight < 1, 'idle still has residual motion')
  assert.equal(moves.stand?.clip.name, 'Idle')
  assert.equal(moves.gaze?.clip.name, 'Idle')
  assert.equal(moves.gaze?.quiet, quiet)
  assert.deepEqual(Object.entries(moves).filter(([,move]) => move.quiet).map(([id]) => id), ['stand','gaze'])
  assert.deepEqual(quiet.bones, ['LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand'])
  assert.equal(moves.walk?.clip.name, 'Walk')
  assert.equal(moves.run?.clip.name, 'Run')
  assert.equal(moves.backflip?.clip.name, 'Backflip')
})
