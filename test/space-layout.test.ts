import { test } from 'node:test'
import { CONSTELLATION_GARDEN, studioArrival } from '../packages/resonance/studioWorld.ts'
import assert from 'node:assert/strict'
import { HUB, HUB_BUDGET, HUB_SIDES, HUB_SPAWN, HUB_WALK_IN, hubLayout, portalAt } from '../apps/client/src/launchHubLayout.ts'
import { ABYSS_SPACE, HUNT_SPACE, LAB_SPACE, MIDWIFE_SPACE, PRINCESS_SPACE,
  BAND_STAGE, BAND_WING, SLIME_BOUNDS, SLIME_STAGE, slimeCityPoint, CUBE_STAGE, CUBE_WING, HUB_THRONE_SPOT, bandStagePoint, MEDIA_ENTRY_POSE, MEDIA_MODEL_SPOT, MEDIA_WING, cubeStagePoint, spaceLayout, spaceZone,
} from '../apps/client/src/spaceLayout.ts'
import type { WingBounds } from '../apps/client/src/spaceLayout.ts'
import { cinemaScreenPose } from '../apps/client/src/cinemaLayout.ts'
import { jukeboxPose } from '../apps/client/src/jukeboxLayout.ts'
import { posterWallPose } from '../apps/client/src/posterWallLayout.ts'

const hub = hubLayout()
const space = spaceLayout()
// Protocol poses are right-handed; the client negates z.
const world = (p: readonly number[]): [number, number, number] => [p[0]!, p[1]!, 0 - p[2]!]
const inside = (b: WingBounds, p: readonly number[], margin = 0) => p[0]! >= b.minX + margin && p[0]! <= b.maxX - margin &&
  p[2]! >= b.minZ + margin && p[2]! <= b.maxZ - margin
const OUTER = HUB.apothem + HUB.wallThickness
const solid = [...hub.parts, ...space.parts].filter(p => p.collision)
// Each solid part as a yawed footprint, grown by the 0.32 m camera ellipsoid.
const blocks = (part: typeof hub.parts[number], x: number, z: number, grow = 0.32) => {
  const yaw = part.rotation?.[1] ?? 0
  const dx = x - part.position[0], dz = z - part.position[2]
  const u = Math.cos(yaw) * dx - Math.sin(yaw) * dz, v = Math.sin(yaw) * dx + Math.cos(yaw) * dz
  return Math.abs(u) < part.size[0] / 2 + grow && Math.abs(v) < part.size[2] / 2 + grow && part.position[1] - part.size[1] / 2 < 1.8
}

test('the wings start at the outer face of the hall wall they open from', () => {
  assert.ok(Math.abs(MEDIA_WING.minZ - (HUB.center[2] + OUTER)) < 0.001, 'Media Room, north')
  assert.ok(Math.abs(CUBE_WING.minX - (HUB.center[0] + OUTER)) < 0.001, 'Cube World, east')
  assert.ok(MEDIA_WING.maxX + MEDIA_WING.wallThickness < CUBE_WING.minX - CUBE_WING.wallThickness || MEDIA_WING.minZ > CUBE_WING.maxZ + CUBE_WING.wallThickness,
    'the two wings do not overlap')
  assert.ok(HUB_WALK_IN.has('media-room') && HUB_WALK_IN.has('cube-world'))
  assert.equal(HUB_SIDES['media-room'], 0)
  assert.equal(HUB_SIDES['cube-world'], 2)
  // The hub spawn looks north through the core at the Media Room doorway.
  assert.ok(HUB_SPAWN.position[2] < HUB.center[2] && HUB_SPAWN.target[2] > HUB_SPAWN.position[2])
  assert.equal(spaceZone(HUB_SPAWN.position), 'hub')
})

test('a default room stands inside the Media Room exactly where it already was', () => {
  // room-service defaultRoomDraft: spawn [0, 1.65, 4], unrotated, screen at the origin.
  assert.deepEqual(MEDIA_ENTRY_POSE, { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] })
  const spawn = world(MEDIA_ENTRY_POSE.position)
  assert.ok(inside(MEDIA_WING, spawn, 1.5), 'spawn is well inside')
  assert.ok(Math.abs(spawn[2] - MEDIA_WING.minZ - 2) < 0.01, 'two metres past the doorway')
  assert.equal(spaceZone(spawn), 'media-room')
  const screen = world(cinemaScreenPose(MEDIA_ENTRY_POSE).position)
  assert.deepEqual(screen, [0, 1.65, 0])
  assert.ok(MEDIA_WING.maxZ - screen[2] >= 1, 'room behind the screen for the station')
  assert.ok(inside(MEDIA_WING, world(jukeboxPose(MEDIA_ENTRY_POSE).position), 1), 'jukebox')
  for (const docked of [false, true]) assert.ok(inside(MEDIA_WING, world(posterWallPose(MEDIA_ENTRY_POSE, docked).position), 1.5), 'poster wall')
  assert.ok(inside(MEDIA_WING, MEDIA_MODEL_SPOT, 1.5), '3D playback spot')
  assert.equal(spaceZone(HUB_THRONE_SPOT), 'hub')
  // The sign stands just in front of where the picture goes, facing the entrance.
  assert.ok(space.mediaSign.position[2] < 0 && space.mediaSign.position[2] > -0.2)
})

test('the Cube World stage faces away from the hall with room for targets', () => {
  assert.equal(spaceZone(CUBE_STAGE.pad), 'cube-world')
  assert.ok(Math.abs(CUBE_STAGE.pad[0] - CUBE_WING.minX - 2.5) < 0.01, 'pad 2.5 m past the doorway')
  assert.ok(Math.abs(CUBE_STAGE.pad[2] - HUB.center[2]) < 0.01, 'pad in line with the doorway')
  // Stage-local +z is east, away from the hall; +x is south, the pad's right.
  const ahead = cubeStagePoint([0, 1.65, 5])
  assert.ok(ahead[0] > CUBE_STAGE.pad[0] + 4.99 && Math.abs(ahead[2] - CUBE_STAGE.pad[2]) < 0.01)
  const right = cubeStagePoint([1, 0, 0])
  assert.ok(right[2] < CUBE_STAGE.pad[2] - 0.99, 'right of the pad is south')
  // The practice targets' whole spread (x ±1.7 at wide reach ×1.15, z 4.5 to 5.9) stays inside the walls.
  for (const local of [[-2, 1.65, 4.5], [2, 1.65, 4.5], [-2, 1.65, 5.9], [2, 1.65, 5.9]] as const) {
    assert.ok(inside(CUBE_WING, cubeStagePoint([...local]), 1), JSON.stringify(local))
  }
  assert.ok(CUBE_STAGE.depth >= 9.5, 'scenery behind the targets')
})

test('the Band Stage opens behind the spawn, clear of the other wings, with room for a band', () => {
  assert.ok(Math.abs(BAND_WING.maxZ - (HUB.center[2] - OUTER)) < 0.001, 'Band Stage, south')
  assert.ok(BAND_WING.maxZ + BAND_WING.wallThickness < MEDIA_WING.minZ - MEDIA_WING.wallThickness)
  assert.ok(BAND_WING.maxX + BAND_WING.wallThickness < CUBE_WING.minX - CUBE_WING.wallThickness)
  assert.ok((BAND_WING.maxX - BAND_WING.minX) * (BAND_WING.maxZ - BAND_WING.minZ) >= 140, 'at least 140 square metres')
  assert.equal(HUB_SIDES['band-stage'], 4)
  // Stage-local: walking in faces south; the walker's right is west.
  const entry = bandStagePoint([0, 0, 0])
  assert.ok(Math.abs(entry[2] - BAND_WING.maxZ) < 0.01 && Math.abs(entry[0]) < 0.01)
  const ahead = bandStagePoint([0, 1, 5]), right = bandStagePoint([1, 0, 0])
  assert.ok(ahead[2] < entry[2] - 4.99 && ahead[1] === 1)
  assert.ok(right[0] < -0.99, 'right of the entrance is west')
  assert.equal(BAND_STAGE.depth, 11)
  assert.equal(spaceZone(bandStagePoint([0, 1.65, 2])), 'band-stage')
  assert.equal(spaceZone(HUB_SPAWN.position), 'hub', 'the spawn stays in the hub')
})

for (const [name, bounds, side, spot] of [
  ['Media Room', MEDIA_WING, 0, world(MEDIA_ENTRY_POSE.position)],
  ['Cube World', CUBE_WING, 2, CUBE_STAGE.pad],
  ['Band Stage', BAND_WING, 4, bandStagePoint([0, 1.65, 2.5])],
] as const) {
  test(name + ': the doorway is open and walkable, and the floors meet under it', () => {
    const yaw = side * Math.PI / 4
    const at = (radial: number): [number, number, number] =>
      [HUB.center[0] + Math.sin(yaw) * radial, 1.65, HUB.center[2] + Math.cos(yaw) * radial]
    // From the edge of the core dais, through the doorway, to the room's entrance spot.
    const reach = Math.hypot(spot[0] - HUB.center[0], spot[2] - HUB.center[2])
    for (let r = HUB.daisRadius + 0.5; r <= reach; r += 0.1) {
      const [x, , z] = at(r)
      assert.equal(solid.find(p => blocks(p, x, z)), undefined, 'blocked at ' + r.toFixed(2))
    }
    const floor = space.floors.find(f => f.yaw === Math.round(yaw * 1000) / 1000)!
    assert.ok(floor, 'floor')
    // The floor's near edge is the hall floor's edge (the apothem), its far edge past the far wall.
    const near = Math.hypot(floor.center[0] - HUB.center[0], floor.center[2] - HUB.center[2]) - floor.depth / 2
    assert.ok(Math.abs(near - HUB.apothem) < 0.01, 'near edge ' + near)
    assert.ok(floor.width >= Math.min(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ))
    // Walking through still reports the doorway; standing at the room's spot does not.
    const doorway = at(HUB.apothem - 0.5)
    assert.equal(portalAt(doorway, hub.portals), side === 0 ? 'media-room' : side === 2 ? 'cube-world' : 'band-stage')
    assert.equal(portalAt(spot, hub.portals), undefined)
    assert.equal(spaceZone(doorway), 'hub', 'the doorway inside the hall wall is the hub')
  })

  test(name + ': the wing is closed on every other side', () => {
    const wall = space.parts.filter(p => p.collision)
    const blocked = (x: number, z: number) => wall.some(p => blocks(p, x, z, 0))
    const t = bounds.wallThickness / 2
    const hubHalf = OUTER * Math.tan(Math.PI / HUB.sides)
    const along = (from: number, to: number, fn: (v: number) => void) => { for (let v = from + 0.05; v < to; v += 0.25) fn(v) }
    if (side === 0 || side === 4) {
      // North wing: far wall at maxZ, returns at minZ; south wing the other way round.
      const far = side === 0 ? bounds.maxZ + t : bounds.minZ - t, near = side === 0 ? bounds.minZ - t : bounds.maxZ + t
      along(bounds.minZ, bounds.maxZ, z => assert.ok(blocked(bounds.minX - t, z) && blocked(bounds.maxX + t, z), 'side walls at z ' + z))
      along(bounds.minX, bounds.maxX, x => {
        assert.ok(blocked(x, far), 'far wall at x ' + x)
        if (Math.abs(x - HUB.center[0]) > hubHalf) assert.ok(blocked(x, near), 'near return at x ' + x)
      })
    } else {
      along(bounds.minX, bounds.maxX, x => assert.ok(blocked(x, bounds.minZ - t) && blocked(x, bounds.maxZ + t), 'side walls at x ' + x))
      along(bounds.minZ, bounds.maxZ, z => {
        assert.ok(blocked(bounds.maxX + t, z), 'far wall at z ' + z)
        if (Math.abs(z - HUB.center[2]) > hubHalf) assert.ok(blocked(bounds.minX - t, z), 'near return at z ' + z)
      })
    }
  })
}

test('Slime City opens west of the hall, clear of the other wings, and brings its own walls', () => {
  assert.equal(HUB_SIDES['slime-city'], 6)
  assert.ok(HUB_WALK_IN.has('slime-city'))
  assert.ok(Math.abs(SLIME_BOUNDS.maxX - (HUB.center[0] - OUTER)) < 0.001, 'west')
  assert.ok(SLIME_BOUNDS.maxZ < MEDIA_WING.minZ && SLIME_BOUNDS.minZ > BAND_WING.maxZ)
  // Room-local: walking in faces west; the walker's right is north.
  const entry = slimeCityPoint([0, 0, 0]), ahead = slimeCityPoint([0, 1, 5]), right = slimeCityPoint([1, 0, 0])
  assert.deepEqual(entry, SLIME_STAGE.origin)
  assert.ok(ahead[0] < entry[0] - 4.99 && right[2] > entry[2] + 0.99)
  assert.equal(spaceZone(slimeCityPoint([0, 1.65, 2])), 'slime-city')
  assert.equal(spaceZone(slimeCityPoint([0, 1.65, -0.2])), 'hub', 'standing in its doorway')
  // Its floor is there for feet and teleports, and is never drawn.
  const floor = space.floors.find(f => f.name === 'walkable-floor-slime-city')!
  assert.ok(floor.hidden && Math.abs(floor.center[0] + floor.depth / 2 + HUB.apothem) < 0.01)
  for (let r = HUB.daisRadius + 0.5; r <= OUTER; r += 0.1) assert.equal(solid.find(p => blocks(p, HUB.center[0] - r, HUB.center[2])), undefined, 'blocked at ' + r.toFixed(2))
})

test('zones: each room\'s rules start past its doorway', () => {
  assert.equal(spaceZone([0, 1.65, MEDIA_WING.minZ - 0.2]), 'hub', 'standing in the Media Room doorway')
  assert.equal(spaceZone([0, 1.65, MEDIA_WING.minZ + 0.1]), 'media-room')
  assert.equal(spaceZone([MEDIA_WING.maxX - 0.1, 1.65, MEDIA_WING.maxZ - 0.1]), 'media-room')
  assert.equal(spaceZone([CUBE_WING.minX - 0.2, 1.65, HUB.center[2]]), 'hub', 'standing in the Cube World doorway')
  assert.equal(spaceZone([CUBE_WING.minX + 0.1, 1.65, HUB.center[2]]), 'cube-world')
  assert.equal(spaceZone([CUBE_WING.maxX - 0.1, 1.65, CUBE_WING.maxZ - 0.1]), 'cube-world')
  assert.equal(spaceZone([0, 1.65, BAND_WING.maxZ + 0.2]), 'hub', 'standing in the Band Stage doorway')
  assert.equal(spaceZone([0, 1.65, BAND_WING.maxZ - 0.1]), 'band-stage')
  assert.equal(spaceZone([BAND_WING.minX + 0.1, 1.65, BAND_WING.minZ + 0.1]), 'band-stage')
  assert.equal(spaceZone([HUB.center[0], 1.65, HUB.center[2]]), 'hub')
  assert.equal(spaceZone([0, 1.65, 40]), 'hub', 'anywhere else keeps the hub rules')
  for (const part of space.parts) assert.ok(part.position[1] - part.size[1] / 2 > -0.01, 'nothing below the floor')
})

test('hall and wings together stay inside the Quest 2 budget', () => {
  assert.ok(hub.parts.length + space.parts.length <= HUB_BUDGET.parts, 'parts ' + (hub.parts.length + space.parts.length))
  // Wing parts reuse the hall's materials, so merging adds no draw calls beyond their floors and the sign.
  const hubMaterials = new Set(hub.parts.map(p => p.material))
  for (const part of space.parts) assert.ok(hubMaterials.has(part.material), part.material)
})

test('the hunt has its whole floor to itself, between the hub and the wasteland', () => {
  const [x, y, z] = HUNT_SPACE.origin
  for (const dx of [-6, 0, 6]) for (const dz of [-6, 0, 6]) assert.equal(spaceZone([x + dx, y + 1.6, z + dz]), 'finders-keepers')
})

test('the ward of Alien Midwife is a place of its own, clear of every other', () => {
  const [x, y, z] = MIDWIFE_SPACE.origin
  for (const dx of [-3, 0, 3]) for (const dz of [-3, 0, 3]) assert.equal(spaceZone([x + dx, y + 1.6, z + dz]), 'alien-midwife')
})

test('the laboratory is a place of its own, to its last corner', () => {
  const [x, y, z] = LAB_SPACE.origin
  for (const dx of [-4, 0, 4]) for (const dz of [-4, 0, 4]) assert.equal(spaceZone([x + dx, y + 1.6, z + dz]), 'alchemy-lab')
  assert.equal(spaceZone([0, 1.6, MIDWIFE_SPACE.origin[2] + 4]), 'alien-midwife'); assert.equal(spaceZone(ABYSS_SPACE.origin), 'abyssal')
})

test('the bridge of Space Princess VR is a place of its own, clear of the laboratory and the sea', () => {
  const [x, y, z] = PRINCESS_SPACE.origin
  for (const dx of [-3, 0, 3]) for (const dz of [-3, 0, 3]) assert.equal(spaceZone([x + dx, y + 1.2, z + dz]), 'princess-bridge')
  assert.equal(spaceZone([0, 1.6, LAB_SPACE.origin[2] + 8]), 'alchemy-lab')
})

test('the Studio proof stage has its own zone, distinct from the ocean', () => {
  const { position, target } = studioArrival(CONSTELLATION_GARDEN)
  assert.equal(spaceZone(position), 'constellation-garden')
  assert.equal(spaceZone(target), 'constellation-garden')
  assert.equal(spaceZone(ABYSS_SPACE.origin), 'abyssal')
  assert.equal(spaceZone([0, 1.65, 1750]), 'faerie')
  assert.equal(spaceZone([0, 1.65, 1900]), 'neon')
  assert.equal(spaceZone([0, 1.65, 2080]), 'dream-theatre')
  assert.equal(spaceZone([position[0], position[1], position[2] - 20]), 'abyssal')
})
