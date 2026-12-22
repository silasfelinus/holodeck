import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAND, bandOf, BANDS, bandsIn, CALLED, calledPose, posterWallPose, WALL, WALL_BUTTONS, WALL_STYLE, wallButtonAt, wallView } from '../apps/client/src/posterWallLayout.ts'
import { LibrarySurface } from '../apps/client/src/librarySurface.ts'
import { WALL_TIMELINE } from '../apps/client/src/mediaTransport.ts'
import type { TileShape } from '../apps/client/src/libraryGrid.ts'
import type { TileSource } from '../apps/client/src/mediaBrowser.ts'

const spawn = { position: [0, 1.6, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }

const list = (total: number, shape: TileShape, layout: TileSource['layout'] = 'grid'): TileSource => ({ key: shape + layout + total, total, shape, layout, letters: [], at: () => undefined, want: () => {} })
const onWall = (source: TileSource, playing = false) => { const s = new LibrarySurface(wallView(playing), WALL_STYLE); s.sync(source); return s }

test('every button on the wall answers at its centre, clear of the pictures', () => {
  const view = wallView(true)
  for (const [action, rect] of Object.entries(WALL_BUTTONS)) {
    assert.equal(wallButtonAt(rect.x + rect.width / 2, rect.y + rect.height / 2), action)
    assert.ok(rect.y + rect.height <= view.y || rect.y >= view.y + view.height, action)
  }
  assert.ok(WALL_TIMELINE.y >= view.y + view.height && WALL_TIMELINE.y + WALL_TIMELINE.height <= WALL.height)
  assert.equal(wallButtonAt(WALL.width / 2, 60), null)
  assert.equal(wallButtonAt(-5, -5), null)
})

test('targets are large enough to point at from the entrance', () => {
  // At 4 m, 20 cm is roughly three degrees of controller aim.
  const metres = (pixels: number) => pixels / WALL.width * WALL.metres[0]
  for (const rect of [...Object.values(WALL_BUTTONS), onWall(list(1000, 'poster')).rect(0), onWall(list(20, 'square', 'tracks')).rect(0)]) assert.ok(metres(Math.min(rect.width, rect.height)) >= 0.2)
  // Large pictures: half a metre across at the least.
  for (const shape of ['poster', 'square', 'wide'] as const) assert.ok(metres(onWall(list(1000, shape)).rect(0).width) >= 0.5)
})

test('the bands in view cover the whole view, never more than there are, for every shape and place', () => {
  for (const [shape, layout] of [['poster', 'grid'], ['square', 'grid'], ['wide', 'grid'], ['wide', 'home'], ['square', 'tracks']] as const) for (const total of [1, 4, 9, 1187]) for (const playing of [false, true]) {
    const s = onWall(list(total, shape, layout), playing), { height } = bandOf(s.grid)
    assert.ok(height <= BAND.height, shape + ' ' + layout + ' ' + total + ' fits its band')
    for (const share of [0, .013, .5, .999, 1]) {
      s.scroll.at = s.scroll.limit * share
      const bands = bandsIn(s.grid, s.scroll.at, s.view)
      assert.ok(bands.length >= 1 && bands.length <= BANDS, bands.length + ' bands')
      assert.equal(new Set(bands.map(part => part.band % BANDS)).size, bands.length, 'each has a surface of its own')
      let y = Math.max(s.view.y, s.view.y + s.grid.pad - s.scroll.at)
      for (const part of bands) { assert.ok(Math.abs(part.top - y) < 1e-6); y += part.to - part.from }
      assert.ok(y <= s.view.y + s.view.height + 1e-6)
      // Every tile in view is on one of the bands.
      const { first, last } = s.near()
      for (const index of [first, last]) if (s.rect(index).y < s.view.y + s.view.height && s.rect(index).y + s.rect(index).height > s.view.y)
        assert.ok(bands.some(part => part.band === Math.floor(Math.floor(index / s.grid.columns) / bandOf(s.grid).rows)), 'tile ' + index)
    }
  }
})

test('called over, the wall stands straight ahead at eye height, and stays off the floor for someone seated low', () => {
  const standing = calledPose([1, 1.7, 2], [0, 1], 0)
  assert.deepEqual(standing.position.map(n => Number(n.toFixed(3))), [1, 1.7, 2 + CALLED.distance])
  assert.equal(standing.yaw, 0)
  const low = calledPose([0, 0.6, 0], [3, 0], 0)
  assert.ok(low.position[1] - WALL.metres[1] * CALLED.scale / 2 > 0)
  assert.ok(Math.abs(low.yaw - Math.PI / 2) < 1e-9 && Math.abs(low.position[0] - CALLED.distance) < 1e-9)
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
