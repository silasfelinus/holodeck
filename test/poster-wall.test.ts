import { test } from 'node:test'
import assert from 'node:assert/strict'
import { posterWallPose, WALL, WALL_BUTTONS, WALL_TILES, wallActionAt, wallTileRect } from '../apps/client/src/posterWallLayout.ts'

const spawn = { position: [0, 1.6, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }

test('every tile and button on the wall answers at its centre, and the gaps answer nothing', () => {
  assert.equal(WALL_TILES, 10)
  for (let index = 0; index < WALL_TILES; index++) {
    const rect = wallTileRect(index)
    assert.equal(wallActionAt(rect.x + rect.width / 2, rect.y + rect.height / 2), index)
    assert.ok(rect.x >= 0 && rect.x + rect.width <= WALL.width && rect.y + rect.height <= WALL_BUTTONS['lib-up'].y, 'tile ' + index + ' stays above the buttons')
  }
  for (const [action, rect] of Object.entries(WALL_BUTTONS)) assert.equal(wallActionAt(rect.x + rect.width / 2, rect.y + rect.height / 2), action)
  const first = wallTileRect(0), second = wallTileRect(1)
  assert.equal(wallActionAt((first.x + first.width + second.x) / 2, first.y + 50), null)
  assert.equal(wallActionAt(WALL.width / 2, 60), null)
  assert.equal(wallActionAt(-5, -5), null)
})

test('targets are large enough to point at from the entrance', () => {
  // At 4 m, 20 cm is roughly three degrees of controller aim.
  const metres = (pixels: number) => pixels / WALL.width * WALL.metres[0]
  for (const rect of [...Object.values(WALL_BUTTONS), wallTileRect(0)]) assert.ok(metres(Math.min(rect.width, rect.height)) >= 0.2)
})

test('idle the wall stands at the screen; while the screen is in use it docks to the right, facing the entrance', () => {
  const idle = posterWallPose(spawn, false)
  assert.deepEqual(idle.rotation, spawn.rotation)
  assert.ok(Math.abs(idle.position[0]) < 1e-9 && Math.abs(idle.position[2] - -3.94) < 1e-9, 'just in front of the picture')
  const docked = posterWallPose(spawn, true)
  assert.ok(docked.position[0] > 2.5 && docked.position[2] < -2 && docked.position[2] > -4, 'right of the screen, short of it')
  // Its facing direction (local +z) leans back toward the entrance side: -x and +z.
  const [x, y, z, w] = docked.rotation
  const facing = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
  assert.ok(facing[0]! < -0.5 && facing[2]! > 0.5, JSON.stringify(facing))
  assert.ok(Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-9)
  // A turned entrance turns the whole arrangement with it.
  const turned = posterWallPose({ position: [0, 1.6, 0], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }, false)
  assert.ok(Math.abs(turned.position[0] - -3.94) < 1e-6 && Math.abs(turned.position[2]) < 1e-6)
})
