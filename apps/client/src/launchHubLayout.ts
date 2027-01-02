// Kind Robots launch hub: the local room every visitor starts in (owner
// direction 2026-12-19, replacing the First Light Threshold). An octagonal hall
// built from primitives, a central core, and one doorway portal per Holodeck
// room. Pure data so the layout and the Quest 2 budget can be unit tested;
// launchHub.ts turns it into merged meshes. Coordinates are Babylon world
// metres (left-handed, +z ahead of the spawn), local scene only. The rooms
// that are built stand around it as one continuous space (spaceLayout.ts).
type Vec3 = [number, number, number]

export const HUB_DESTINATIONS = [
  { id: 'media-room', label: 'Media Room', detail: 'Films, photos, music and 3D', accent: '#46bfbd', mode: 'room' },
  { id: 'cube-world', label: 'Cube World', detail: 'WizBattle · walk in', accent: '#ff7a59', mode: 'flat' },
  { id: 'band-stage', label: 'Band Stage', detail: 'Play in a band · walk in', accent: '#4f9dff', mode: 'flat' },
  { id: 'arcade', label: 'Arcade Hall', detail: 'Cabinet hall · not built yet', accent: '#ffd23f', mode: 'preview' },
  { id: 'space-couch', label: 'Space Couch', detail: 'Living room · walk in', accent: '#ff5fa2', mode: 'portal' },
  { id: 'tarot', label: 'Tarot Room', detail: 'Reading room · not built yet', accent: '#9b6bff', mode: 'preview' },
  { id: 'slime-city', label: 'Slime City', detail: 'Cards in the sewer · walk in', accent: '#a8e61d', mode: 'flat' },
  { id: 'kind-robots-world', label: 'Kind Robots World', detail: 'Not built yet', accent: '#7a8597', mode: 'soon' },
  { id: 'infinite-gallery', label: 'Infinite Gallery', detail: 'Screens all around · step in', accent: '#ffdca3', mode: 'gallery' },
  { id: 'superfamous', label: 'Slime City Streets', detail: 'Fly the city · step in', accent: '#ff3f9a', mode: 'city' },
  { id: 'alien-midwife', label: 'Alien Midwife', detail: 'Your first shift · step in', accent: '#ff9d7a', mode: 'ward' },
  { id: 'alchemy-lab', label: 'Alchemy Lab', detail: 'Four little globes · step in', accent: '#8fdc6a', mode: 'lab' },
  { id: 'princess-bridge', label: 'Space Princess VR', detail: 'Captain’s chair · sit down', accent: '#ff6fd0', mode: 'bridge' },
  { id: 'velvet-crypt', label: 'Velvet Crypt', detail: 'Monstrique live · step in', accent: '#c65be0', mode: 'crypt' },
] as const

export type HubDestination = typeof HUB_DESTINATIONS[number]
export type HubDestinationId = HubDestination['id']
/** room: the private shared room; flat: a mode that opens on this page; preview: not built here, with a flat authoring preview page; soon: not built; gallery, city, ward, lab, bridge and crypt: the Infinite Gallery, the streets of Slime City, Alien Midwife, Alchemy Lab the bridge of Rainbow Bullet Hell Space Princess and Monstrique's club, portals that move the visitor to a space of their own; portal: a built room that stands in a place of its own, which its doorway steps into. */
export type HubMode = HubDestination['mode']

/** Flat authoring previews, offered on desktop as a link in a new tab; the values are the client's own `?preview=` routes. A doorway never navigates to them. */
export const HUB_PREVIEW_ROUTES: Partial<Record<HubDestinationId, string>> = {
  arcade: 'arcade', tarot: 'tarot',
}

export const HUB = {
  /**
   * The hall stands south of the world origin so that its north doorway opens
   * straight into the Media Room wing, which is built around the origin where a
   * joined room's screen already stands (spaceLayout.ts).
   */
  center: [0, 0, -14.8] as Vec3,
  /** Centre to the inner face of each wall. */
  apothem: 8.5,
  sides: 8,
  wallHeight: 4.2,
  wallThickness: 0.3,
  doorWidth: 2.2,
  doorHeight: 2.9,
  /** How close (metres from the doorway plane) a visitor walks before a portal opens. */
  reach: 0.75,
  daisRadius: 2.6,
}
/**
 * The Infinite Gallery's portal (owner direction 2026-12-21: "Link should be
 * inside the holodeck hub"). Every wall already holds a doorway, so it is a
 * free-standing gate in the hall, between the Media Room and Kind Robots World
 * routes: ahead of the spawn, a little to the left. `radial` is centre to its
 * face; the screen fills the opening and carries the sign above the lintel.
 */
export const HUB_GATE = { radial: 7.2, width: HUB.doorWidth, height: 3.8, post: 0.18, back: 0.12, standOff: 2 }
/** Side index (0 = straight ahead of the spawn, clockwise from above) for each destination; side 4 is the wall behind the spawn. A half stands between two sides, free of the walls. */
export const HUB_SIDES: Record<HubDestinationId, number> = {
  // Built rooms open onto the hall's straight sides, where their wings fit square.
  // The Band Stage (owner direction 2026-12-21) takes the last free wall, behind the spawn: turn round to see the band.
  // Slime City (owner direction 2026-12-23) has the west wall, which held the sign of the unbuilt Hub Styles.
  'media-room': 0, arcade: 1, 'cube-world': 2, 'space-couch': 3, 'band-stage': 4, tarot: 5, 'slime-city': 6, 'kind-robots-world': 7,
  'infinite-gallery': 7.5, superfamous: 0.5,
  // Alien Midwife (owner direction 2026-12-24): to the right of the city's gate, before Cube World.
  'alien-midwife': 1.5,
  // Alchemy Lab (owner's design 2026-12-31): across the hall from it, to the left of the gallery's gate, between Slime City and Kind Robots World.
  'alchemy-lab': 6.5,
  // The captain's bridge of Rainbow Bullet Hell Space Princess (owner direction 2026-12-29, built 2027-01-01): next to the right, between Cube World and the Space Couch.
  'princess-bridge': 2.5,
  // The Velvet Crypt, where Monstrique plays (owner direction 2027-01-02): across from the bridge, between the Tarot Room and Slime City.
  'velvet-crypt': 5.5,
}
/** Destinations with a free-standing gate of the hall's glow in place of a doorway in a wall, each at a half side between two walls. */
export const HUB_GATES: ReadonlySet<HubDestinationId> = new Set<HubDestinationId>(['infinite-gallery', 'superfamous', 'alien-midwife', 'alchemy-lab', 'princess-bridge', 'velvet-crypt'])
/** Desktop clicks open a doorway only from this close (metres); controller rays reach across the hall. */
export const HUB_CLICK_REACH = 6
/** Camera spawn: 6.5 m south of the core, facing it and the Media Room doorway beyond. */
export const HUB_SPAWN = { position: [0, 1.65, HUB.center[2] - 6.5] as Vec3, target: [0, 1.65, HUB.center[2] + 1.5] as Vec3 }
/** Doorways that stand open: the room behind them is part of the same space, so there is no membrane to click. */
export const HUB_WALK_IN: ReadonlySet<HubDestinationId> = new Set<HubDestinationId>(['media-room', 'cube-world', 'band-stage', 'slime-city'])
/** Quest 2 floor (72 FPS): parts merge into one draw call per material. */
export const HUB_BUDGET = { parts: 170, materials: 13 }

export type HubMaterial = 'wall' | 'trim' | 'glow' | 'leaf' | 'soil' | `accent-${HubDestinationId}`
export type HubPart = {
  shape: 'box' | 'cylinder' | 'sphere' | 'torus'
  /** box: width/height/depth; cylinder: top diameter, height, bottom diameter; sphere: diameter x/y/z; torus: diameter, thickness, unused */
  size: Vec3
  position: Vec3
  /** Euler radians. */
  rotation?: Vec3
  material: HubMaterial
  collision: boolean
}
export type HubPortal = {
  destination: HubDestination
  /** Radians about +y; 0 faces straight ahead of the spawn. The portal's inward normal is -(sin yaw, 0, cos yaw). */
  yaw: number
  /** Centre of the doorway membrane. */
  membrane: Vec3
  membraneSize: [number, number]
  /** Metres from the hall's centre to the membrane. */
  radial: number
  /** Stands in the hall with a solid back, not in a wall; its sign is part of the membrane. */
  freestanding: boolean
  sign: Vec3
  signSize: [number, number]
}
export type HubLayout = {
  colors: Record<HubMaterial, string>
  parts: HubPart[]
  portals: HubPortal[]
  floor: { radius: number; tessellation: number; yaw: number }
  title: { position: Vec3; size: [number, number] }
}

const round = (n: number) => Math.round(n * 1000) / 1000
/** Overlap (metres) where same-coloured wall blocks meet, so their shared edge never shows a seam. */
const SEAM = 0.05
const sideYaw = (side: number) => side * (2 * Math.PI / HUB.sides)
/** World point at `radial` metres out along a side's direction, `tangent` metres to its right, at height y. */
function along(yaw: number, radial: number, tangent: number, y: number): Vec3 {
  const [cx, , cz] = HUB.center
  // Right of the outward direction (sin, cos) seen from above is (cos, -sin).
  return [round(cx + Math.sin(yaw) * radial + Math.cos(yaw) * tangent), round(y), round(cz + Math.cos(yaw) * radial - Math.sin(yaw) * tangent)]
}

export function hubLayout(): HubLayout {
  const colors = {
    wall: '#d6d8c1', trim: '#8d674a', glow: '#ffdca3', leaf: '#4f855a', soil: '#a67f61',
    ...Object.fromEntries(HUB_DESTINATIONS.map(d => ['accent-' + d.id, d.accent])),
  } as Record<HubMaterial, string>
  const { apothem: a, wallHeight: H, wallThickness: T, doorWidth: W, doorHeight: D } = HUB
  const sideLength = 2 * a * Math.tan(Math.PI / HUB.sides)
  const parts: HubPart[] = []
  const portals: HubPortal[] = []
  const bySide = new Map(HUB_DESTINATIONS.map(d => [HUB_SIDES[d.id], d] as const))
  for (let side = 0; side < HUB.sides; side++) {
    const yaw = sideYaw(side)
    const rot: Vec3 = [0, round(yaw), 0]
    const wallRadial = a + T / 2
    const destination = bySide.get(side)
    // Corner pillar at the vertex between this side and the next hides the mitre gap.
    const vertexYaw = yaw + Math.PI / HUB.sides
    parts.push({ shape: 'cylinder', size: [0.7, H + 0.2, 0.7], position: along(vertexYaw, a / Math.cos(Math.PI / HUB.sides) + 0.05, 0, (H + 0.2) / 2), material: 'trim', collision: true })
    if (!destination) {
      parts.push({ shape: 'box', size: [round(sideLength), H, T], position: along(yaw, wallRadial, 0, H / 2), rotation: rot, material: 'wall', collision: true })
      // A low glowing band on the plain wall behind the spawn.
      parts.push({ shape: 'box', size: [round(sideLength - 0.8), 0.08, 0.06], position: along(yaw, a - 0.03, 0, 1.1), rotation: rot, material: 'glow', collision: false })
      continue
    }
    const segment = (sideLength - W) / 2
    for (const s of [-1, 1]) {
      parts.push({ shape: 'box', size: [round(segment), H, T], position: along(yaw, wallRadial, s * (W / 2 + segment / 2), H / 2), rotation: rot, material: 'wall', collision: true })
    }
    // The header runs a little into both wall segments so no seam shows where they meet.
    parts.push({ shape: 'box', size: [W + 2 * SEAM, round(H - D), T], position: along(yaw, wallRadial, 0, D + (H - D) / 2), rotation: rot, material: 'wall', collision: true })
    const accent = ('accent-' + destination.id) as HubMaterial
    // Door frame and a guide line on the floor from the core to the doorway.
    // No two differently coloured faces share a plane, or they flicker
    // (z-fighting) as the visitor moves: the posts stand just inside the wall
    // ends and stop under the lintel, and the lintel is a little proud of the
    // posts and hangs just below the header.
    const post = { width: 0.18, depth: 0.42, inset: 0.02 }
    const lintel = { height: 0.18, drop: 0.03, proud: 0.03 }
    const postHeight = D - lintel.drop
    const frameRadial = a - 0.05
    for (const s of [-1, 1]) {
      parts.push({ shape: 'box', size: [post.width, round(postHeight), post.depth], position: along(yaw, frameRadial, s * (W / 2 - post.inset + post.width / 2), postHeight / 2), rotation: rot, material: 'trim', collision: false })
    }
    parts.push({ shape: 'box', size: [round(W + 2 * (post.width - post.inset)), lintel.height, post.depth + lintel.proud], position: along(yaw, frameRadial - lintel.proud / 2, 0, postHeight + lintel.height / 2), rotation: rot, material: accent, collision: false })
    const lineStart = HUB.daisRadius + 0.1, lineEnd = a - 0.35
    parts.push({ shape: 'box', size: [0.14, 0.02, round(lineEnd - lineStart)], position: along(yaw, (lineStart + lineEnd) / 2, 0, 0.012), rotation: rot, material: accent, collision: false })
    portals.push({
      destination, yaw: round(yaw),
      membrane: along(yaw, wallRadial, 0, D / 2), membraneSize: [W, D], radial: wallRadial, freestanding: false,
      sign: along(yaw, a - 0.02, 0, D + 0.18 + (H - D - 0.18) / 2), signSize: [2.6, 0.64],
    })
  }
  for (const destination of HUB_DESTINATIONS) if (HUB_GATES.has(destination.id)) portals.push(gate(destination, parts))
  // The central core: a low dais, a console pillar with the seed orb, and a halo ring.
  parts.push({ shape: 'cylinder', size: [HUB.daisRadius * 2, 0.08, HUB.daisRadius * 2], position: [HUB.center[0], 0.04, HUB.center[2]], material: 'trim', collision: false })
  parts.push({ shape: 'cylinder', size: [HUB.daisRadius * 2 - 0.5, 0.02, HUB.daisRadius * 2 - 0.5], position: [HUB.center[0], 0.09, HUB.center[2]], material: 'wall', collision: false })
  parts.push({ shape: 'cylinder', size: [0.7, 0.95, 1], position: [HUB.center[0], 0.475, HUB.center[2]], material: 'wall', collision: true })
  parts.push({ shape: 'torus', size: [0.82, 0.06, 0], position: [HUB.center[0], 0.96, HUB.center[2]], material: 'glow', collision: false })
  parts.push({ shape: 'sphere', size: [0.6, 0.6, 0.6], position: [HUB.center[0], 1.35, HUB.center[2]], material: 'glow', collision: false })
  parts.push({ shape: 'torus', size: [2.3, 0.07, 0], position: [HUB.center[0], 2.45, HUB.center[2]], material: 'trim', collision: false })
  // Living atrium: planter clusters sit beside (not in) the radial portal routes.
  // The planters are solid; foliage is decorative and kept outside the walk lanes.
  for (const side of [0, 2, 4, 6]) {
    const yaw = sideYaw(side)
    for (const tangent of [-2.7, 2.7]) {
      // A free-standing gate stands where this one would be.
      if ([...HUB_GATES].some(id => HUB_SIDES[id] === (side + Math.sign(tangent) / 2 + HUB.sides) % HUB.sides)) continue
      const radial = 6.65
      parts.push(
        { shape: 'cylinder', size: [1.05, 0.52, 0.82], position: along(yaw, radial, tangent, 0.26), material: 'soil', collision: true },
        { shape: 'cylinder', size: [0.11, 1.3, 0.18], position: along(yaw, radial, tangent, 1.07), material: 'trim', collision: false },
        { shape: 'sphere', size: [1.28, 1.08, 1.28], position: along(yaw, radial, tangent, 1.8), material: 'leaf', collision: false },
        { shape: 'sphere', size: [0.84, 0.78, 0.84], position: along(yaw, radial, tangent + 0.48, 1.44), material: 'leaf', collision: false },
        { shape: 'sphere', size: [0.8, 0.84, 0.8], position: along(yaw, radial - 0.38, tangent - 0.35, 1.56), material: 'leaf', collision: false },
      )
    }
  }
  // High, open concentric canopy frames soften the silhouette without a roof
  // over the arrival path or any additional dynamic lights.
  for (const diameter of [10.8, 15.7]) {
    parts.push({ shape: 'torus', size: [diameter, 0.14, 0], position: [HUB.center[0], 3.96, HUB.center[2]], material: 'trim', collision: false })
  }
  // A trim band along the top of every wall.
  for (let side = 0; side < HUB.sides; side++) {
    const yaw = sideYaw(side)
    // Its top sits 2 cm above the wall top, and its ends run past the wall ends, rather than flush.
    parts.push({ shape: 'box', size: [round(sideLength + SEAM), 0.18, 0.5], position: along(yaw, a + 0.1, 0, H - 0.07), rotation: [0, round(yaw), 0], material: 'trim', collision: false })
  }
  return {
    colors, parts, portals,
    floor: { radius: round(a / Math.cos(Math.PI / HUB.sides)), tessellation: HUB.sides, yaw: round(Math.PI / HUB.sides) },
    title: { position: [HUB.center[0], 3.3, HUB.center[2]], size: [3.8, 0.95] },
  }
}

/** A free-standing gate: a frame, a lintel and a guide line in the hall's glow, and a solid back. */
function gate(destination: HubDestination, parts: HubPart[]): HubPortal {
  const side = HUB_SIDES[destination.id], yaw = sideYaw(side) - (side > HUB.sides / 2 ? 2 * Math.PI : 0)
  const rotation: Vec3 = [0, round(yaw), 0]
  const { radial, width, height, post, back } = HUB_GATE
  const half = width / 2 + post / 2 - 0.02
  const add = (size: Vec3, at: number, tangent: number, y: number, material: HubMaterial, collision: boolean) =>
    parts.push({ shape: 'box', size: [round(size[0]), round(size[1]), round(size[2])], position: along(yaw, at, tangent, y), rotation, material, collision })
  add([width + 2 * post - 0.08, height + 0.03, back], radial + 0.03 + back / 2, 0, (height + 0.03) / 2, 'trim', true)
  for (const s of [-1, 1]) add([post, height, 0.36], radial - 0.02, s * half, height / 2, 'trim', true)
  // The lit beam between the opening and the sign, and one over the top.
  for (const y of [HUB.doorHeight + 0.09, height]) add([width + 2 * post, 0.12, 0.44], radial - 0.04, 0, y, 'glow', false)
  const from = HUB.daisRadius + 0.1, to = radial - 0.3
  add([0.14, 0.02, to - from], (from + to) / 2, 0, 0.012, 'glow', false)
  const signY = (HUB.doorHeight + 0.15 + height - 0.06) / 2
  return {
    destination, yaw: round(yaw), radial, freestanding: true,
    membrane: along(yaw, radial, 0, height / 2), membraneSize: [width, height],
    sign: along(yaw, radial, 0, signY), signSize: [width, round(height - HUB.doorHeight - 0.21)],
  }
}

/** Where someone coming back out of a gate stands: in the hall, a step clear of it, facing the core. */
export function hubGateReturn(id: HubDestinationId = 'infinite-gallery'): { position: Vec3; target: Vec3 } {
  const yaw = sideYaw(HUB_SIDES[id])
  return { position: along(yaw, HUB_GATE.radial - HUB_GATE.standOff, 0, 1.65), target: [HUB.center[0], 1.65, HUB.center[2]] }
}

/** Orbiting markers on the halo ring, one per destination, at a given spin angle. */
export function hubOrbit(angle: number): { destination: HubDestinationId; position: Vec3 }[] {
  return HUB_DESTINATIONS.map((d, i) => {
    const t = angle + i * (2 * Math.PI / HUB_DESTINATIONS.length)
    return { destination: d.id, position: [round(HUB.center[0] + Math.sin(t) * 1.15), 2.45, round(HUB.center[2] + Math.cos(t) * 1.15)] }
  })
}

/** The doorway a visitor at `position` is walking into, if any: inside the doorway width and height, within reach of its plane. */
export function portalAt(position: Vec3, portals: HubPortal[], reach = HUB.reach): HubDestinationId | undefined {
  const [cx, , cz] = HUB.center
  const dx = position[0] - cx, dz = position[2] - cz
  for (const portal of portals) {
    const radial = Math.sin(portal.yaw) * dx + Math.cos(portal.yaw) * dz
    const tangent = Math.cos(portal.yaw) * dx - Math.sin(portal.yaw) * dz
    if (Math.abs(tangent) > portal.membraneSize[0] / 2) continue
    // On the page a long frame's step over a planter's rim lifts the eyes above a doorway in a wall: it still answers.
    if (position[1] > (portal.freestanding ? portal.membraneSize[1] : HUB.wallHeight) + 0.6) continue
    // From the approach inside the hall to just past the wall: not the room beyond it.
    // The gate has a solid back, so nobody comes at it from behind.
    const past = portal.freestanding ? 0 : HUB.wallThickness / 2 + 0.5
    if (radial >= portal.radial - reach - 0.32 && radial <= portal.radial + past) return portal.destination.id
  }
  return undefined
}

export function hubDestination(id: string): HubDestination | undefined {
  return HUB_DESTINATIONS.find(d => d.id === id)
}

/**
 * What a doorway says in place of opening (owner direction 2026-12-19: a door
 * never closes the page or ends the VR session; a room that is not here yet
 * says so). Undefined when the doorway opens its room.
 */
export function hubDoorNotice(destination: HubDestination, _immersive = false): string | undefined {
  if (destination.mode === 'soon' || destination.mode === 'preview') return 'Not built yet. You are still in the hub.'
  // Built rooms have open doorways; their own signs say what they need.
  return undefined
}
