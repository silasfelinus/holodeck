import assert from 'node:assert/strict'
import test from 'node:test'
import { AR_ROOM_PARTS, arRoomAt, arRoomEntry, arRoomLabel, arRoomSpots } from '../apps/client/src/arRoomTablet.ts'
import type { ArRoomControl } from '../apps/client/src/arRoomTablet.ts'

const room = (phase: ArRoomControl['phase'], many = 0): ArRoomControl => ({ phase, line: '', press: () => {}, flip: () => {}, parts: Array.from({ length: many }, (_, i) => ({ id: 'p' + i, name: 'Wall ' + i, on: i !== 1, seen: i === 2 })) })
test('one button finds the room and then uses all of it, and each part has its own once there is one', () => {
  assert.deepEqual((['off', 'looking'] as const).map(phase => arRoomSpots(room(phase, 3)).length), [2, 2])
  assert.equal(arRoomLabel(room('found', 7)), 'Use all 7 for toys'); assert.equal(arRoomEntry(room('on', 7)), 'Room: 6 on ▸')
  const spots = arRoomSpots(room('on', 30)); assert.equal(spots.length, AR_ROOM_PARTS + 2)
  assert.deepEqual([spots[2]!.label, spots[2]!.active, spots[3]!.label], ['Wall 1: off', false, '👁 Wall 2'])
})
test('every button is on the page, clear of the others, and answers where it is drawn', () => {
  const state = room('on', 30), spots = arRoomSpots(state)
  for (const a of spots) {
    assert.ok(a.x >= 32 && a.y >= 140 && a.x + a.width <= 736.001 && a.y + a.height <= 506)
    assert.deepEqual(arRoomAt(state, a.x + a.width / 2, a.y + a.height / 2), a.press)
    for (const b of spots) if (a !== b) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)
  }
  assert.equal(arRoomAt(state, 5, 5), null)
})
