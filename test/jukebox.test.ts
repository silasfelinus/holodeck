import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JUKEBOX, JUKEBOX_BUTTON, JUKEBOX_COLORS, JUKEBOX_PARTS, jukeboxPose } from '../apps/client/src/jukeboxLayout.ts'
import { faceHeight } from '../apps/client/src/worldPlayerBody.ts'
import { posterWallPose } from '../apps/client/src/posterWallLayout.ts'

const spawn = { position: [0, 1.6, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }

test('the cabinet stands on the floor, is a handful of simple parts and its face is at standing height', () => {
  assert.ok(JUKEBOX_PARTS.length <= 10)
  assert.ok(new Set(JUKEBOX_PARTS.map(part => part.material)).size <= Object.keys(JUKEBOX_COLORS).length)
  const boxes = JUKEBOX_PARTS.filter(part => part.shape === 'box'), lowest = Math.min(...boxes.map(part => part.position[1] - part.size[1] / 2))
  assert.ok(Math.abs(lowest) < 1e-9)
  const { at, width } = JUKEBOX.face, top = at[1] + faceHeight(JUKEBOX.face) / 2, foot = top - faceHeight(JUKEBOX.face)
  assert.ok(foot > 0.85 && top < 1.8)
  // Inside its frame, and in front of it.
  const frame = boxes.at(-1)!
  assert.ok(width < frame.size[0] && top < frame.position[1] + frame.size[1] / 2 && foot > frame.position[1] - frame.size[1] / 2 && at[2] < frame.position[2] - frame.size[2] / 2)
})

test('the brass buttons are where a hand presses them: apart from each other, under the face and out of the cabinet', () => {
  const knobs = JUKEBOX.knobs!, foot = JUKEBOX.face.at[1] - faceHeight(JUKEBOX.face) / 2
  assert.deepEqual(knobs.map(knob => knob.does), ['previous', 'toggle', 'next'])
  knobs.forEach(({ at, radius }, i) => {
    assert.ok(at[1] + JUKEBOX_BUTTON.radius < foot && radius > JUKEBOX_BUTTON.radius)
    assert.ok(at[2] - JUKEBOX_BUTTON.deep / 2 + JUKEBOX_BUTTON.in < -0.3, 'pressed in, it still stands out')
    if (i) assert.ok(at[0] - knobs[i - 1]!.at[0] > radius * 2)
  })
})

test('it stands on the floor to the left of the entrance, facing it, clear of the docked poster wall', () => {
  const pose = jukeboxPose(spawn)
  assert.ok(pose.position[0] < -2.5 && Math.abs(pose.position[1]) < 1e-9 && pose.position[2] < -2 && pose.position[2] > -4)
  const [x, y, z, w] = pose.rotation
  // Its front (local -z in the client, +z here) leans back toward the entrance: +x and +z.
  const facing = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
  assert.ok(facing[0]! > 0.5 && facing[2]! > 0.5, JSON.stringify(facing))
  const wall = posterWallPose(spawn, true)
  assert.ok(wall.position[0] - pose.position[0] > 5, 'opposite sides of the room')
})
