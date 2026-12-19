import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HUB, HUB_BUDGET, HUB_SPAWN, HUB_WALK_IN, hubLayout, portalAt } from '../apps/client/src/launchHubLayout.ts'
import { MEDIA_ENTRY_POSE, MEDIA_MODEL_SPOT, MEDIA_WING, HUB_THRONE_SPOT, mediaWingLayout, spaceZone } from '../apps/client/src/spaceLayout.ts'
import { cinemaScreenPose } from '../apps/client/src/cinemaLayout.ts'
import { jukeboxPose } from '../apps/client/src/jukeboxLayout.ts'
import { posterWallPose } from '../apps/client/src/posterWallLayout.ts'

const hub = hubLayout()
const wing = mediaWingLayout()
// Protocol poses are right-handed; the client negates z.
const world = (p: readonly number[]): [number, number, number] => [p[0]!, p[1]!, 0 - p[2]!]
const inside = (p: readonly number[], margin = 0) => p[0]! >= MEDIA_WING.minX + margin && p[0]! <= MEDIA_WING.maxX - margin &&
  p[2]! >= MEDIA_WING.minZ + margin && p[2]! <= MEDIA_WING.maxZ - margin

test('the Media Room wing starts at the outer face of the hub north wall', () => {
  assert.ok(Math.abs(MEDIA_WING.minZ - (HUB.center[2] + HUB.apothem + HUB.wallThickness)) < 1e-9)
  assert.equal(HUB.center[0], 0)
  // The hub spawn looks north through the core at the Media Room doorway.
  assert.ok(HUB_SPAWN.position[2] < HUB.center[2] && HUB_SPAWN.target[2] > HUB_SPAWN.position[2])
  assert.equal(spaceZone(HUB_SPAWN.position), 'hub')
})

test('a default room stands inside the wing exactly where it already was', () => {
  // room-service defaultRoomDraft: spawn [0, 1.65, 4], unrotated, screen at the origin.
  assert.deepEqual(MEDIA_ENTRY_POSE, { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] })
  const spawn = world(MEDIA_ENTRY_POSE.position)
  assert.ok(inside(spawn, 1.5), 'spawn is well inside')
  assert.ok(Math.abs(spawn[2] - MEDIA_WING.minZ - 2) < 0.01, 'two metres past the doorway')
  assert.equal(spaceZone(spawn), 'media-room')
  const screen = world(cinemaScreenPose(MEDIA_ENTRY_POSE).position)
  assert.deepEqual(screen, [0, 1.65, 0])
  assert.ok(MEDIA_WING.maxZ - screen[2] >= 1, 'room behind the screen for the station')
  assert.ok(inside(world(jukeboxPose(MEDIA_ENTRY_POSE).position), 1), 'jukebox')
  for (const docked of [false, true]) assert.ok(inside(world(posterWallPose(MEDIA_ENTRY_POSE, docked).position), 1.5), 'poster wall')
  assert.ok(inside(MEDIA_MODEL_SPOT, 1.5), '3D playback spot')
  assert.equal(spaceZone(HUB_THRONE_SPOT), 'hub')
  // The sign stands just in front of where the picture goes, facing the entrance.
  assert.ok(wing.sign.position[2] < 0 && wing.sign.position[2] > -0.2)
})

test('the doorway between the hub and the Media Room is open and walkable', () => {
  assert.ok(HUB_WALK_IN.has('media-room'))
  // Each solid part as a yawed footprint, grown by the 0.32 m camera ellipsoid.
  const blocks = (part: typeof hub.parts[number], x: number, z: number) => {
    const yaw = part.rotation?.[1] ?? 0
    const dx = x - part.position[0], dz = z - part.position[2]
    const u = Math.cos(yaw) * dx - Math.sin(yaw) * dz, v = Math.sin(yaw) * dx + Math.cos(yaw) * dz
    return Math.abs(u) < part.size[0] / 2 + 0.32 && Math.abs(v) < part.size[2] / 2 + 0.32 && part.position[1] - part.size[1] / 2 < 1.8
  }
  const solid = [...hub.parts, ...wing.parts].filter(p => p.collision)
  // From the edge of the core dais, through the doorway, to the room's spawn.
  for (let z = HUB.center[2] + HUB.daisRadius + 0.5; z <= -4; z += 0.1) {
    assert.equal(solid.find(p => blocks(p, 0, z)), undefined, 'blocked at z ' + z.toFixed(2))
  }
  // The floors meet under the doorway with no gap.
  const floorSouth = wing.floor.center[2] - wing.floor.depth / 2
  assert.ok(Math.abs(floorSouth - (HUB.center[2] + HUB.apothem)) < 0.01)
  assert.ok(wing.floor.width >= MEDIA_WING.maxX - MEDIA_WING.minX && wing.floor.center[2] + wing.floor.depth / 2 >= MEDIA_WING.maxZ)
  // Walking through still reports the doorway, so the page can offer sign-in.
  assert.equal(portalAt([0, 1.65, HUB.center[2] + HUB.apothem - 0.5], hub.portals), 'media-room')
  // Standing inside the Media Room, at its entrance or at the screen, is not walking into the doorway.
  assert.equal(portalAt([0, 1.65, -4], hub.portals), undefined)
  assert.equal(portalAt([0, 0, 0], hub.portals), undefined)
})

test('the wing is closed on every other side', () => {
  const solid = wing.parts.filter(p => p.collision)
  const blocked = (x: number, z: number) => solid.some(p =>
    Math.abs(x - p.position[0]) <= p.size[0] / 2 && Math.abs(z - p.position[2]) <= p.size[2] / 2)
  const t = MEDIA_WING.wallThickness / 2
  for (let z = MEDIA_WING.minZ; z <= MEDIA_WING.maxZ; z += 0.25) {
    assert.ok(blocked(MEDIA_WING.minX - t, z) && blocked(MEDIA_WING.maxX + t, z), 'side walls at z ' + z)
  }
  for (let x = MEDIA_WING.minX; x <= MEDIA_WING.maxX; x += 0.25) {
    assert.ok(blocked(x, MEDIA_WING.maxZ + t), 'north wall at x ' + x)
    // South side: the wing's returns outside the hub's north face, the hub's own wall inside it.
    const hubHalf = (HUB.apothem + HUB.wallThickness) * Math.tan(Math.PI / HUB.sides)
    if (Math.abs(x) >= hubHalf) assert.ok(blocked(x, MEDIA_WING.minZ - t), 'south return at x ' + x)
  }
  for (const part of wing.parts) assert.ok(part.position[1] - part.size[1] / 2 > -0.01, 'nothing below the floor')
})

test('zones: the Media Room rules start past the doorway', () => {
  assert.equal(spaceZone([0, 1.65, MEDIA_WING.minZ - 0.2]), 'hub', 'standing in the doorway')
  assert.equal(spaceZone([0, 1.65, MEDIA_WING.minZ + 0.1]), 'media-room')
  assert.equal(spaceZone([MEDIA_WING.maxX - 0.1, 1.65, MEDIA_WING.maxZ - 0.1]), 'media-room')
  assert.equal(spaceZone([HUB.center[0], 1.65, HUB.center[2]]), 'hub')
  assert.equal(spaceZone([20, 1.65, 0]), 'hub', 'anywhere else keeps the hub rules')
})

test('hall and wing together stay inside the Quest 2 budget', () => {
  assert.ok(hub.parts.length + wing.parts.length <= HUB_BUDGET.parts, 'parts ' + (hub.parts.length + wing.parts.length))
  // Wing parts reuse the hall's materials, so merging adds no draw calls beyond its floor and sign.
  const hubMaterials = new Set(hub.parts.map(p => p.material))
  for (const part of wing.parts) assert.ok(hubMaterials.has(part.material), part.material)
})
