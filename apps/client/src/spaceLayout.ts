// One continuous space (owner direction 2026-12-19): the launch hub and the
// rooms that are built stand side by side, joined by open doorways. Nothing
// is swapped in or out and nobody is moved when a room connects; a room's
// rules apply while the visitor stands inside its walls.
//
// The Media Room wing stands north of the hub, straight ahead of the spawn. A
// joined private room keeps its own coordinates: the wing is built around the
// place a default room's spawn, screen, jukebox and poster wall already
// occupy, so nothing about a joined room moves. The Cube World wing stands
// east of the hub, to the right of the spawn. The Band Stage wing stands
// south of the hub, behind the spawn. Slime City stands west of it and brings
// its own walls (slimeRoom.ts). Pure data, unit tested;
// launchHub.ts merges these parts with the hall's own.
import { HUB, HUB_SIDES } from './launchHubLayout.ts'
import type { HubMaterial, HubPart } from './launchHubLayout.ts'
import { inCatRoom } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { SLIME } from './slimeCityLayout.ts'

import { CLUB } from '../../../packages/neon/club.ts'
import { GLEN } from '../../../packages/faerie/plan.ts'
import { DREAM } from '../../../packages/dream-theatre/plan.ts'
import { BEACH } from '../../../packages/sunset/plan.ts'
import { studioWorldAt } from '../../../packages/resonance/studioWorld.ts'

type Vec3 = [number, number, number]

const round = (n: number) => Math.round(n * 1000) / 1000
/** Centre of the hall to the outer face of its walls. */
const OUTER = HUB.apothem + HUB.wallThickness

/** A rectangular room outside one of the hall's sides: `half` metres either way along that wall, `depth` metres out. */
type Wing = { side: number; half: number; depth: number; accent: HubMaterial }
const MEDIA: Wing = { side: 0, half: 6.5, depth: 7.6, accent: 'accent-media-room' }
const CUBE: Wing = { side: 2, half: 6, depth: 12.7, accent: 'accent-cube-world' }
/** Room for a whole band (owner direction 2026-12-21: "We might need more space"). */
const BAND: Wing = { side: 4, half: 7, depth: 11, accent: 'accent-band-stage' }
const SLIME_WING: Wing = { side: 6, half: SLIME.half, depth: SLIME.depth, accent: 'accent-slime-city' }
const wingYaw = (wing: Wing) => wing.side * (2 * Math.PI / HUB.sides)

/** World point `radial` metres out from the hall's centre along a wing's direction, `tangent` metres to its right. */
function place(wing: Wing, radial: number, tangent: number, y: number): Vec3 {
  const yaw = wingYaw(wing)
  return [round(HUB.center[0] + Math.sin(yaw) * radial + Math.cos(yaw) * tangent), round(y), round(HUB.center[2] + Math.cos(yaw) * radial - Math.sin(yaw) * tangent)]
}

export type WingBounds = { minX: number; maxX: number; minZ: number; maxZ: number; wallHeight: number; wallThickness: number }
/** A wing's interior in Babylon world metres. Wings stand on the hall's straight sides, so they are axis-aligned. */
function bounds(wing: Wing): WingBounds {
  const a = place(wing, OUTER, -wing.half, 0), b = place(wing, OUTER + wing.depth, wing.half, 0)
  return {
    minX: Math.min(a[0], b[0]), maxX: Math.max(a[0], b[0]), minZ: Math.min(a[2], b[2]), maxZ: Math.max(a[2], b[2]),
    wallHeight: HUB.wallHeight, wallThickness: HUB.wallThickness,
  }
}
export const MEDIA_WING = bounds(MEDIA)
export const CUBE_WING = bounds(CUBE)
export const BAND_WING = bounds(BAND)
export const SLIME_BOUNDS = bounds(SLIME_WING)

/**
 * Where a default room's spawn stands (room-service `defaultRoomDraft`:
 * protocol [0, 1.65, 4], facing the screen at the origin): two metres inside
 * the doorway. Protocol coordinates are right-handed, so z is negated here.
 */
export const MEDIA_ENTRY_POSE = { position: [0, 1.65, 4] as Vec3, rotation: [0, 0, 0, 1] as [number, number, number, number] }
/** Private 3D playback stands to the right of the entrance, clear of the docked poster wall. */
export const MEDIA_MODEL_SPOT: Vec3 = [4.4, 0, round(MEDIA_WING.minZ + 1.7)]
/** Hub furniture, placed from the hall's centre. */
export const HUB_THRONE_SPOT: Vec3 = [HUB.center[0] + 2.7, 0, HUB.center[2] + 0.9]
export const HUB_LAMP_SPOT: Vec3 = [HUB.center[0], 3, HUB.center[2] + 3.5]
/**
 * The Cube World stage: the player's pad, 2.5 m inside the doorway, facing
 * away from the hall. Stage-local +z runs from the pad to the back wall.
 */
export const CUBE_STAGE = { pad: place(CUBE, OUTER + 2.5, 0, 0), yaw: round(wingYaw(CUBE)), depth: round(CUBE.depth - 2.5), halfWidth: CUBE.half }
/** A stage-local point (x right, y up, z ahead of the pad) in world metres. */
export function cubeStagePoint(local: Vec3): Vec3 {
  const [x, , z] = place(CUBE, OUTER + 2.5 + local[2], local[0], 0)
  return [x, round(local[1]), z]
}

/**
 * The Band Stage: stage-local x is to the right of someone who walks in from
 * the hall (west), z runs from the doorway to the far wall (south), y is up.
 */
export const BAND_STAGE = { yaw: round(wingYaw(BAND)), depth: BAND.depth, halfWidth: BAND.half }
export function bandStagePoint(local: Vec3): Vec3 {
  return place(BAND, OUTER + local[2], local[0], local[1])
}

/** Slime City, in the same terms: x to the right of someone who walks in (north), z toward the sewer (west). */
export const SLIME_STAGE = { yaw: round(wingYaw(SLIME_WING)), origin: place(SLIME_WING, OUTER, 0, 0) }
export function slimeCityPoint(local: Vec3): Vec3 {
  return place(SLIME_WING, OUTER + local[2], local[0], local[1])
}

/**
 * The Infinite Gallery (t-032, owner roadmap 2026-12-21): a separate
 * destination rather than a wing, because every wall of the hall already has
 * a doorway. It stands far to the west on its own open floor; the gate in the
 * hall (HUB_GATE) leads there, and the tablet, the flat page's dock and its
 * own lectern move visitors there and back.
 * Gallery-local x is to the right of a visitor facing the wall, z toward the
 * wall (north), y up; the viewing spot is the local origin.
 */
export const GALLERY_SPACE = {
  origin: [-220, 0, HUB.center[2]] as Vec3, radius: 36, floorRadius: 30,
  /** The Infinite Museum goes on to the west, north and south for ever, so everything beyond this far east of the origin is the gallery's. */
  east: 110,
}
export function galleryPoint(local: Vec3): Vec3 {
  return [round(GALLERY_SPACE.origin[0] + local[0]), round(local[1]), round(GALLERY_SPACE.origin[2] + local[2])]
}
/** Where a visitor arrives: a step behind the viewing spot, eyes at standing height, facing the wall. */
export const GALLERY_ARRIVAL = { position: galleryPoint([0, 1.65, -1.2]), target: galleryPoint([0, 3.2, 12]) }

/**
 * The Space Couch (t-050, owner direction 2026-12-22): its ceiling opens onto
 * a sky and a solar system, so it stands in its own place far to the north. It
 * keeps the hall's south-east doorway: walking through is a plain step
 * sideways of the whole world, so heading and stride carry on and the
 * doorway behind you is the same way round. Room-local x is to the right of
 * someone walking in, z into the room, y up; the doorway is the origin.
 */
export const COUCH_SPACE = { away: 400, from: 300, to: 500, yaw: HUB_SIDES['space-couch'] * (2 * Math.PI / HUB.sides), radial: HUB.apothem + HUB.wallThickness / 2 }
const couchFrame = (away: number, radial: number, tangent: number, y: number): Vec3 => {
  const s = Math.sin(COUCH_SPACE.yaw), c = Math.cos(COUCH_SPACE.yaw)
  return [HUB.center[0] + s * radial + c * tangent, y, HUB.center[2] + away + c * radial - s * tangent]
}
export function couchPoint(local: Vec3): Vec3 { return couchFrame(COUCH_SPACE.away, COUCH_SPACE.radial + local[2], local[0], local[1]) }
/** The way into the room: its doorway's middle, and the heading of somebody who walks in. */
export const COUCH_DOOR = { at: couchPoint([0, 0, 0]), yaw: COUCH_SPACE.yaw }
export function couchLocal(at: Vec3): Vec3 {
  const s = Math.sin(COUCH_SPACE.yaw), c = Math.cos(COUCH_SPACE.yaw), dx = at[0] - HUB.center[0], dz = at[2] - HUB.center[2] - COUCH_SPACE.away
  return [c * dx - s * dz, at[1], s * dx + c * dz - COUCH_SPACE.radial]
}
/** Through the hall's doorway, `depth` metres into the room, still as far to the left or right. */
export function couchEntry(at: Vec3, depth: number): Vec3 {
  const local = couchLocal([at[0], at[1], at[2] + COUCH_SPACE.away])
  return couchPoint([Math.max(-0.75, Math.min(0.75, local[0])), at[1], depth])
}
/** And back: into the hall, clear of the doorway's reach. */
export function couchExit(at: Vec3): Vec3 { return couchFrame(0, HUB.apothem - 1.35, Math.max(-0.75, Math.min(0.75, couchLocal(at)[0])), at[1]) }

/**
 * The Superfamous city (t-053): its own space too, far to the east. Everything
 * past `west` is the city's. City metres are x east, z north from the middle of
 * its crossing; the gate in the hall and the arch at its cafe lead to and fro.
 */
export const CITY_SPACE = { origin: [600, 0, 0] as Vec3, west: 300, ground: 400 }
export function cityPoint(local: Vec3): Vec3 {
  return [CITY_SPACE.origin[0] + local[0], CITY_SPACE.origin[1] + local[1], CITY_SPACE.origin[2] + local[2]]
}

/**
 * WizBattle's arena, under Cube World: a space of its own, on the map far to the
 * north, past `south`. The gate in Cube World's studio leads there; its own console leads back.
 */
export const WIZ_SPACE = { origin: [0, 0, 800] as Vec3, south: 600 }

/** That gate: on the studio's right-hand side, turned to whoever comes in. Its own metres are x to the right of somebody facing it, z into it. */
const GATE_AT = cubeStagePoint([4.35, 0, 2]), GATE_TURN = 0.95
export const WIZ_GATE = { at: GATE_AT, yaw: round(CUBE_STAGE.yaw + GATE_TURN) }
export function wizGatePoint(local: Vec3): Vec3 {
  const s = Math.sin(WIZ_GATE.yaw), c = Math.cos(WIZ_GATE.yaw)
  return [round(GATE_AT[0] + c * local[0] + s * local[2]), round(GATE_AT[1] + local[1]), round(GATE_AT[2] - s * local[0] + c * local[2])]
}
export function wizGateLocal(at: Vec3): Vec3 {
  const s = Math.sin(WIZ_GATE.yaw), c = Math.cos(WIZ_GATE.yaw), x = at[0] - GATE_AT[0], z = at[2] - GATE_AT[2]
  return [c * x - s * z, at[1] - GATE_AT[1], s * x + c * z]
}
/** The Laboratory's own door, across the studio from that one: the same metres, x to the right of whoever faces it and z into it. */
const LAB_AT = cubeStagePoint([-4.35, 0, 2])
export const LAB_DOOR = { at: LAB_AT, yaw: round(CUBE_STAGE.yaw - GATE_TURN) }
export function labDoorPoint(local: Vec3): Vec3 {
  const s = Math.sin(LAB_DOOR.yaw), c = Math.cos(LAB_DOOR.yaw)
  return [round(LAB_AT[0] + c * local[0] + s * local[2]), round(LAB_AT[1] + local[1]), round(LAB_AT[2] - s * local[0] + c * local[2])]
}
export function labDoorLocal(at: Vec3): Vec3 {
  const s = Math.sin(LAB_DOOR.yaw), c = Math.cos(LAB_DOOR.yaw), x = at[0] - LAB_AT[0], z = at[2] - LAB_AT[2]
  return [c * x - s * z, at[1] - LAB_AT[1], s * x + c * z]
}
/** Back out of it: a step in front, looking into the studio. */
export const WIZ_RETURN = { position: wizGatePoint([-0.4, 1.65, -1.9]), target: wizGatePoint([-1.6, 1.65, -8]) }

/**
 * Zuzu's wasteland: on the far side of the tear in the city's laboratory
 * (packages/wasteland/rift.ts), and on the map far to the south. Everything past
 * `north` is its own. Town metres are x east, z north from the middle of its street.
 */
export const WASTE_SPACE = { origin: [0, 0, -700] as Vec3, north: -400 }

/**
 * Finders Keepers (docs/finders-keepers.md): to the south, a field round the
 * player's own floor, whose middle is the origin. The strip from `north` to the wasteland's is the hunt's.
 */
export const HUNT_SPACE = { origin: [0, 0, -350] as Vec3, north: -300 }

/**
 * The Abyssal Symphony (packages/abyssal), at the bottom of a sea of its own: on the map farther
 * north than the arena, past `south`. Its metres are x east, z north from the middle of its round floor.
 */
export const ABYSS_SPACE = { origin: [0, 0, 1500] as Vec3, south: 1200 }

/**
 * Alien Midwife (docs/alien-midwife.md): one ward, a long way north of everything, through its own gate
 * in the hall. The middle of its floor is the origin; the patient is north of it.
 */
export const MIDWIFE_SPACE = { origin: [0, 0, 1000] as Vec3, south: 940 }

/**
 * Alchemy Lab (docs/alchemy-lab.md): one round tower room, north of the ward and past `south`, through its
 * own gate in the hall. The middle of its floor, under the cauldron, is the origin.
 */
export const LAB_SPACE = { origin: [0, 0, 1100] as Vec3, south: 1060 }

/**
 * The bridge of Rainbow Bullet Hell Space Princess (docs/space-princess.md), north of the laboratory and past
 * `south`, through its own gate in the hall. The captain's chair stands on the origin and looks north.
 */
export const PRINCESS_SPACE = { origin: [0, 0, 1165] as Vec3, south: 1135 }

/**
 * The Velvet Crypt (packages/velvet-crypt), where Monstrique plays: past the last of the music worlds, through its
 * own gate in the hall. The middle of its floor is the origin.
 */
export const CRYPT_SPACE = { origin: [0, 0, 2760] as Vec3, radius: 16 }

/** Just inside a room's own doorway, looking in: where somebody arrives who came in from the city's street. */
const entry = (wing: Wing) => ({ position: place(wing, OUTER + 1.1, 0, 1.65), yaw: round(wingYaw(wing)) })
export const ROOM_ENTRY = { 'media-room': entry(MEDIA), 'cube-world': entry(CUBE), 'band-stage': entry(BAND) }

export type SpaceZone = 'hub' | 'media-room' | 'cube-world' | 'band-stage' | 'slime-city' | 'infinite-gallery' | 'superfamous' | 'space-couch' | 'finders-keepers' | 'wasteland' | 'wizbattle' | 'alien-midwife' | 'alchemy-lab' | 'princess-bridge' | 'abyssal' | 'faerie' | 'neon' | 'dream-theatre' | 'sunset' | 'constellation-garden' | 'velvet-crypt' | 'cat-room-starter'

const within = (b: WingBounds, x: number, z: number) =>
  x > b.minX - b.wallThickness && x < b.maxX + b.wallThickness && z > b.minZ - b.wallThickness && z < b.maxZ + b.wallThickness

/**
 * Which room's rules apply at a position: a built room past its doorway, the
 * hub everywhere else. The doorway itself, inside the hall's wall, is the hub.
 */
export function spaceZone(position: Vec3): SpaceZone {
  const [x, , z] = position
  if (inCatRoom(x, z)) return 'cat-room-starter'
  if (x < GALLERY_SPACE.origin[0] + GALLERY_SPACE.east) return 'infinite-gallery'
  if (x > CITY_SPACE.west) return 'superfamous'
  if (z < WASTE_SPACE.north) return 'wasteland'
  if (z > COUCH_SPACE.from && z < COUCH_SPACE.to) return 'space-couch'
  if (z < HUNT_SPACE.north) return 'finders-keepers'
  if (Math.abs(x - CLUB.origin[0]) <= CLUB.radius && Math.abs(z - CLUB.origin[2]) <= CLUB.radius) return 'neon'
  if (Math.abs(x - GLEN.origin[0]) <= GLEN.radius && Math.abs(z - GLEN.origin[2]) <= GLEN.radius) return 'faerie'
  if (Math.abs(x - DREAM.origin[0]) <= DREAM.radius && Math.abs(z - DREAM.origin[2]) <= DREAM.radius) return 'dream-theatre'
  if (Math.abs(x - BEACH.origin[0]) <= BEACH.radius && Math.abs(z - BEACH.origin[2]) <= BEACH.radius) return 'sunset'
  if (studioWorldAt(position)) return 'constellation-garden'
  if (Math.abs(x - CRYPT_SPACE.origin[0]) <= CRYPT_SPACE.radius && Math.abs(z - CRYPT_SPACE.origin[2]) <= CRYPT_SPACE.radius) return 'velvet-crypt'
  if (z > ABYSS_SPACE.south) return 'abyssal'
  if (z > PRINCESS_SPACE.south) return 'princess-bridge'
  if (z > LAB_SPACE.south) return 'alchemy-lab'
  if (z > MIDWIFE_SPACE.south) return 'alien-midwife'
  if (z > WIZ_SPACE.south) return 'wizbattle'
  if (z > MEDIA_WING.minZ && within(MEDIA_WING, x, z)) return 'media-room'
  if (x > CUBE_WING.minX && within(CUBE_WING, x, z)) return 'cube-world'
  if (z < BAND_WING.maxZ && within(BAND_WING, x, z)) return 'band-stage'
  if (x < SLIME_BOUNDS.maxX && within(SLIME_BOUNDS, x, z)) return 'slime-city'
  return 'hub'
}

export type WingFloor = { name: string; center: Vec3; width: number; depth: number; yaw: number; /** The room lays its own floor over this one. */ hidden?: boolean }
export type SpaceLayout = {
  /** Walls and trim of every built room, in the hall's materials. */
  parts: HubPart[]
  /** One flat walkable floor per room, meeting the hall's floor under the doorway. */
  floors: WingFloor[]
  /** The sign shown in place of the Media Room's screen until a private room is joined. */
  mediaSign: { position: Vec3; size: [number, number] }
}

function wingParts(wing: Wing): HubPart[] {
  const H = HUB.wallHeight, T = HUB.wallThickness
  const rotation: Vec3 = [0, round(wingYaw(wing)), 0]
  const parts: HubPart[] = []
  /** A wall `length` along the hall's side and `thick` along the way out, with the hall's trim band on top. */
  const wall = (length: number, thick: number, radial: number, tangent: number) => {
    parts.push({ shape: 'box', size: [round(length), H, round(thick)], position: place(wing, radial, tangent, H / 2), rotation, material: 'wall', collision: true })
    parts.push({ shape: 'box', size: [round(length + (length > thick ? 0 : 0.2)), 0.16, round(thick + (length > thick ? 0.2 : 0))],
      position: place(wing, radial, tangent, H - 0.08), rotation, material: 'trim', collision: false })
  }
  // The hall's own wall, with its open doorway, is the middle of the near
  // side; two returns close the rest of it.
  const hubHalf = OUTER * Math.tan(Math.PI / HUB.sides)
  for (const side of [-1, 1]) {
    const from = hubHalf - 0.15, to = wing.half + T
    wall(to - from, T, OUTER - T / 2, side * (from + to) / 2)
  }
  for (const side of [-1, 1]) wall(T, wing.depth + 2 * T, OUTER + wing.depth / 2, side * (wing.half + T / 2))
  wall(2 * wing.half + 2 * T, T, OUTER + wing.depth + T / 2, 0)
  // A lit threshold in the room's colour.
  parts.push({ shape: 'box', size: [HUB.doorWidth, 0.02, round(T + 0.5)], position: place(wing, OUTER - T / 2, 0, 0.012), rotation, material: wing.accent, collision: false })
  return parts
}

function wingFloor(wing: Wing, name: string): WingFloor {
  const T = HUB.wallThickness
  // From the hall's floor edge, under the doorway, to the outside of the far wall.
  return { name, center: place(wing, HUB.apothem + (wing.depth + 2 * T) / 2, 0, 0), width: round(2 * wing.half + 2 * T), depth: round(wing.depth + 2 * T), yaw: round(wingYaw(wing)) }
}

export function spaceLayout(): SpaceLayout {
  const parts = [...wingParts(MEDIA), ...wingParts(CUBE), ...wingParts(BAND)]
  // A low glowing band along the Media Room's far wall, as on the hall's plain wall.
  parts.push({ shape: 'box', size: [round(2 * MEDIA.half - 1), 0.08, 0.06], position: place(MEDIA, OUTER + MEDIA.depth - 0.03, 0, 1.1), material: 'glow', collision: false })
  return {
    parts,
    floors: [wingFloor(MEDIA, 'walkable-floor-media-room'), wingFloor(CUBE, 'walkable-floor-cube-world'), wingFloor(BAND, 'walkable-floor-band-stage'), { ...wingFloor(SLIME_WING, 'walkable-floor-slime-city'), hidden: true }],
    mediaSign: { position: [0, MEDIA_ENTRY_POSE.position[1], -0.06], size: [3.4, 1.7] },
  }
}
