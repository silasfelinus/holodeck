import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publicMediaAccount } from '../apps/client/src/roomAccessNotice.ts'

test('the public catalog distinguishes verified room choices and missing membership from guests', () => {
  assert.deepEqual(publicMediaAccount('out', false, false), { action: 'Family sign-in', line: '' })
  assert.equal(publicMediaAccount('no-room', true, false).action, 'Check room access')
  assert.match(publicMediaAccount('no-room', true, false).line, /Signed in, but no room/)
  assert.equal(publicMediaAccount('choose', false, false).action, 'Choose a room')
  assert.match(publicMediaAccount('checking', false, false).line, /Checking/)
  assert.doesNotMatch(publicMediaAccount('unavailable', false, false).line, /Signed in/)
  assert.match(publicMediaAccount('verified', false, true).line, /Guest invitation/)
})
