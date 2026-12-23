import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FRAME_CHOICES, FRAME_LABELS, FRAME_STYLES, FURNISHINGS, FURNISHING_LABELS, GALLERY_ENVIRONMENTS, defaultGalleryConfig, galleryScreens, parseGalleryConfig, profileSettings, withLayout } from '../packages/gallery-core/screens.ts'
import { Shape } from '../packages/gallery-core/kit.ts'
import type { KitMesh, Vec3 } from '../packages/gallery-core/kit.ts'
import { MOUNTS, MOUNT_OF, buildFrames, buildOutline, frameRoom, frameStyle, mount } from '../packages/gallery-core/frames.ts'
import { DECK_RADIUS, dreamStage, lanternSpots, markerBeacon, markerRing, wallReach, wallStage } from '../packages/gallery-core/stage.ts'
import { wallOfWonders } from '../packages/gallery-core/wall.ts'
import { DREAM_EYE, FLIGHT_RADIUS, floatingDreamscape } from '../packages/gallery-core/dreamscape.ts'

const triangles = (m: KitMesh) => m.indices.length / 3
function sound(m: KitMesh, what: string, most: number) {
  const points = m.positions.length / 3
  assert.ok([...m.positions, ...m.uvs, ...m.colors].every(Number.isFinite), what + ' has a number that is not one')
  assert.equal(m.colors.length / 4, points, what)
  assert.ok(m.indices.every(i => Number.isInteger(i) && i >= 0 && i < points), what)
  assert.ok(triangles(m) <= most, what + ' takes ' + triangles(m) + ' triangles')
}
const corners = (m: KitMesh) => Array.from({ length: m.positions.length / 3 }, (_, i) => m.positions.slice(i * 3, i * 3 + 3) as Vec3)
const wallConfig = defaultGalleryConfig(), wallPlaced = wallOfWonders(wallConfig, galleryScreens(wallConfig))
const wall = { poses: wallPlaced.poses, radius: wallPlaced.radius, distance: wallConfig.wall.distance, elevation: wallConfig.wall.elevation }
const dreamConfig = withLayout(defaultGalleryConfig(), 'floating-dreamscape'), dream = floatingDreamscape(dreamConfig, galleryScreens(dreamConfig))

test('every frame style is a small sound mesh, and never reaches into the picture beside it', () => {
  assert.deepEqual(Object.keys(FRAME_LABELS).sort(), [...FRAME_CHOICES].sort())
  assert.equal(FRAME_STYLES.length, 8)
  for (const choice of FRAME_CHOICES) for (const environment of GALLERY_ENVIRONMENTS) {
    const setting = { choice, layout: 'wall-of-wonders', environment, spacing: wallConfig.wall.spacing } as const
    sound(buildFrames(wallPlaced.poses, setting), choice + ' in ' + environment, 9_000)
    // Two neighbours stand `spacing` apart, so each frame keeps to its own half.
    const pose = { ...wallPlaced.poses[0]!, position: [0, 0, 0] as Vec3, yaw: 0, pitch: 0 }
    const room = frameRoom('wall-of-wonders', wallConfig.wall.spacing), reach = corners(buildFrames([pose], setting))
    assert.ok(room <= wallConfig.wall.spacing / 2)
    if (frameStyle(choice, 'wall-of-wonders', environment, pose) !== 'studio') assert.ok(reach.every(p => Math.abs(p[0]) <= pose.width / 2 + room + 1e-6 && Math.abs(p[1]) <= pose.height / 2 + room + 1e-6), choice)
    sound(buildOutline(pose, setting, [1, 1, 1]), 'outline', 200)
  }
})

test('the four mounts hold up every kind of place, and stay with their screens', () => {
  assert.deepEqual([...new Set(Object.values(MOUNT_OF))].sort(), [...MOUNTS].sort())
  for (const kind of MOUNTS) { const s = new Shape(); mount(s, kind, 2, 1.1, 0.12, [0.2, 0.2, 0.2], [1, 1, 1], 7); sound(s.mesh, kind, 700); assert.ok(triangles(s.mesh) > 0) }
  for (const environment of GALLERY_ENVIRONMENTS) sound(buildFrames(dream.poses, { choice: 'matched', layout: 'floating-dreamscape', environment, spacing: 0 }, true), environment, 16_000)
})

test('the wall is furnished clear of the visitor, the way home and the pictures', () => {
  assert.deepEqual(Object.keys(FURNISHING_LABELS).sort(), [...FURNISHINGS].sort())
  for (const environment of GALLERY_ENVIRONMENTS) for (const furnishing of FURNISHINGS) {
    const stage = wallStage(wall, environment, furnishing), what = environment + ' ' + furnishing
    sound(stage.solid, what, 9_000); sound(stage.deck, what, 1_500); sound(stage.glow, what, 600); sound(stage.block, what, 400)
    assert.equal(stage.glow.indices.length > 0, furnishing === 'full', what)
    if (furnishing === 'none') { assert.equal(stage.solid.indices.length + stage.block.indices.length, 0); continue }
    assert.ok(corners(stage.deck).every(p => Math.hypot(p[0], p[2]) <= DECK_RADIUS + 0.01 && p[1] < 0.1))
    // Nothing solid within two metres of the viewing spot, nor between it and the arch home behind it.
    for (const p of corners(stage.block)) assert.ok(Math.hypot(p[0], p[2]) > 2 && !(Math.abs(p[0]) < 1.4 && p[2] < 0 && p[2] > -7), what + ' blocks ' + p.map(v => v.toFixed(1)))
    assert.ok(corners(stage.block).every(p => p[1] < 0.01 || p[1] > 1.9), 'a lower box is slid over')
    // Up to the wall and as wide as the pictures, nothing stands taller than the lowest ones start from the visitor's eye.
    const { side } = wallReach(wall)
    for (const p of corners(stage.solid)) if (p[2] > 3 && Math.abs(p[0]) < side * 0.6 && p[1] < 2 + 1.5) assert.ok(p[1] < 1.2, what + ' stands before a picture at ' + p.map(v => v.toFixed(1)))
  }
  // A wall drawn close keeps its desks away.
  const near = wallStage({ ...wall, distance: 6 }, 'void', 'light'), far = wallStage({ ...wall, distance: 9 }, 'void', 'light')
  assert.ok(triangles(near.block) < triangles(far.block))
})

test('lanterns hang beyond every screen, and nowhere anybody floats', () => {
  const farthest = Math.max(...dream.poses.map(p => Math.hypot(p.position[0], p.position[1] - DREAM_EYE, p.position[2])))
  const spots = lanternSpots(farthest, dream.perches)
  assert.ok(spots.length >= 12)
  for (const { at } of spots) {
    const away = Math.hypot(at[0], at[1] - DREAM_EYE, at[2])
    assert.ok(away > farthest + 1 && away < FLIGHT_RADIUS)
    assert.ok(dream.perches.every(p => Math.hypot(p.position[0] - at[0], p.position[1] + DREAM_EYE - at[1], p.position[2] - at[2]) >= 3.5))
  }
  for (const environment of GALLERY_ENVIRONMENTS) { const s = dreamStage(farthest, dream.perches, environment, 'full'); sound(s.solid, environment, 9_000); sound(s.glow, environment, 1_200); assert.equal(s.block.indices.length, 0) }
  assert.equal(dreamStage(farthest, dream.perches, 'cosmic-void', 'none').solid.indices.length, 0)
  for (const kind of ['petals', 'inlay'] as const) sound(markerRing(kind, 1, [1, 1, 1]), kind, 500)
  sound(markerBeacon([1, 1, 1]), 'beacon', 300)
})

test('setups and speed tests from before the kits open with frames to suit and the device\'s own furniture', () => {
  const { frames: _f, ...before } = defaultGalleryConfig(), { furnishing: _p, ...performance } = before.performance
  assert.deepEqual(parseGalleryConfig({ ...before, performance, version: 5 }), defaultGalleryConfig())
  const { furnishing: _q, ...quest } = profileSettings('quest2')
  assert.equal(parseGalleryConfig({ ...before, performance: quest, version: 5 }).performance.furnishing, 'light')
  for (const frames of FRAME_CHOICES) assert.equal(parseGalleryConfig({ ...defaultGalleryConfig(), frames }).frames, frames)
})
