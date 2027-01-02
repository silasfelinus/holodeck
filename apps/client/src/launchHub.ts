// Builds the Kind Robots launch hub from launchHubLayout parts, and the Media
// Room wing beside it from spaceLayout parts: primitives merged into one mesh
// per material, plus one sign per portal and one pickable doorway membrane for
// each room that is not part of this space yet. A portal answers when it is clicked, selected with a
// controller trigger, or walked into: it opens its room, or shows a notice in
// the doorway when the room is not here yet. Local only; nothing is sent to a room.
import {
  AbstractMesh, Color3, DynamicTexture, Mesh, MeshBuilder, Ray, StandardMaterial, Vector3, VertexBuffer,
} from '@babylonjs/core'
import type { PickingInfo, Scene } from '@babylonjs/core'
import { captionLines } from './cinemaLayout'
import { HUB, HUB_DESTINATIONS, HUB_GATE, HUB_WALK_IN, hubLayout, hubOrbit, portalAt } from './launchHubLayout'
import { spaceLayout } from './spaceLayout'
import { drawDoorway } from './spaceCouchScreens'
import { paintLabGate } from './labPaint'
import { paintBridgeGate } from './princessPaint'
import { paintCryptGate } from './cryptPaint'
import { paintWardGate } from './midwifeGate'
import type { HubDestination, HubDestinationId, HubMaterial, HubPart, HubPortal } from './launchHubLayout'

function partMesh(part: HubPart, scene: Scene) {
  const [a, b, c] = part.size
  const mesh = part.shape === 'box' ? MeshBuilder.CreateBox('hub-part', { width: a, height: b, depth: c }, scene)
    : part.shape === 'cylinder' ? MeshBuilder.CreateCylinder('hub-part', { diameterTop: a, height: b, diameterBottom: c, tessellation: 24 }, scene)
      : part.shape === 'torus' ? MeshBuilder.CreateTorus('hub-part', { diameter: a, thickness: b, tessellation: 32 }, scene)
        : MeshBuilder.CreateSphere('hub-part', { diameterX: a, diameterY: b, diameterZ: c, segments: 12 }, scene)
  mesh.position.copyFromFloats(...part.position)
  if (part.rotation) mesh.rotation.copyFromFloats(...part.rotation)
  return mesh
}

function signTexture(scene: Scene, name: string, title: string, detail: string, accent: string) {
  const texture = new DynamicTexture(name, { width: 1024, height: 256 }, scene, true)
  const ctx = texture.getContext() as CanvasRenderingContext2D
  ctx.fillStyle = '#0b1424'
  ctx.fillRect(0, 0, 1024, 256)
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 1024, 14)
  ctx.fillRect(0, 242, 1024, 14)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f4f7fb'
  ctx.font = 'bold 92px sans-serif'
  ctx.fillText(title, 512, 104, 980)
  ctx.fillStyle = accent
  ctx.font = '46px sans-serif'
  ctx.fillText(detail, 512, 192, 980)
  texture.update(true)
  return texture
}

/** The gate to the streets: Slime City by night, the Eye on its tower, and the sign that used to say something else. */
function cityGateTexture(scene: Scene, portal: HubPortal) {
  const width = 768, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0]), px = width / portal.membraneSize[0]
  const texture = new DynamicTexture('hub-gate-city', { width, height }, scene, true), c = texture.getContext() as CanvasRenderingContext2D
  const top = Math.round((HUB_GATE.height - HUB.doorHeight) * px), sky = c.createLinearGradient(0, top, 0, height), ink = '#170f1e', slime = '#b4ec1e'
  for (const [at, color] of [[0, '#ffcf7a'], [0.07, '#b0406a'], [0.2, '#3a1650'], [0.7, '#6a2a72'], [1, '#5a6a1a']] as const) sky.addColorStop(at, color)
  c.fillStyle = sky; c.fillRect(0, 0, width, height); c.lineJoin = 'round'; c.strokeStyle = ink
  const spread = (n: number) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x) }, signs = ['#ff299e', '#46d8ff', slime, '#ff7a1a', '#ffc832']
  const oval = (color: string, x: number, y: number, rx: number, ry = rx) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill() }
  const drip = (x: number, y: number, w: number, long: number, seed: number) => {
    c.fillStyle = slime; c.lineWidth = 7; c.beginPath(); c.moveTo(x, y)
    const n = Math.max(2, Math.round(w / 24)); for (let i = 0; i < n; i++) { const a = x + w * i / n, b = x + w * (i + 1) / n, d = long * (0.25 + 0.75 * spread(seed + i * 3)); c.lineTo(a + 3, y + d * 0.4); c.quadraticCurveTo((a + b) / 2, y + d * 1.6, b - 3, y + d * 0.4) }
    c.lineTo(x + w, y); c.closePath(); c.stroke(); c.fill()
  }
  for (const row of [0, 1]) for (let i = 0; i < 9; i++) {
    const w = 78 + spread(i + row * 20) * 40, x = (i + (row ? 0 : 0.5)) * width / 8.2 - 40, h = (row ? 210 : 380) + spread(i * 3 + row) * (row ? 170 : 240)
    c.lineWidth = row ? 9 : 5; c.fillStyle = row ? ['#3a2c58', '#4a2a3a', '#2c4a4a'][i % 3]! : '#4a2560'; c.fillRect(x, height - h, w, h + 9); c.strokeRect(x, height - h, w, h + 9)
    for (let k = 0; k < h / 26 - 1; k++) for (let n = 0; n < 4; n++) if (spread(i * 31 + k * 7 + n + row * 3) > 0.55) { c.fillStyle = k % 5 ? '#ffc84a' : slime; c.fillRect(x + 9 + n * (w - 18) / 4, height - h + 16 + k * 26, 11, 13) }
    if (row) { c.fillStyle = signs[i % signs.length]!; c.lineWidth = 6; c.fillRect(x + 8, height - h * 0.8, w - 16, 58); c.strokeRect(x + 8, height - h * 0.8, w - 16, 58); c.fillStyle = ink; c.fillRect(x + 18, height - h * 0.8 + 14, w - 46, 9); c.fillRect(x + 18, height - h * 0.8 + 32, w - 60, 9); if (i % 2) drip(x, height - h, w, 60, i * 5) }
  }
  // The Eye, on its tower.
  const tx = width * 0.68, ty = top + 330
  c.lineWidth = 9; c.fillStyle = '#3a4a78'; c.fillRect(tx - 72, ty, 144, height - ty + 9); c.strokeRect(tx - 72, ty, 144, height - ty + 9); drip(tx - 72, ty, 144, 90, 40)
  oval(ink, tx, ty - 72, 90); oval('#f6e8c8', tx, ty - 72, 81); oval(ink, tx - 16, ty - 62, 47); oval(slime, tx - 16, ty - 62, 40); oval(ink, tx - 16, ty - 62, 10, 34); oval('#ffffff', tx - 32, ty - 82, 9, 11)
  c.lineWidth = 4; c.strokeStyle = '#d8404a'; for (let i = 0; i < 8; i++) { const a = -0.6 + i * 0.5; c.beginPath(); c.moveTo(tx + Math.cos(a) * 78, ty - 72 + Math.sin(a) * 78); c.lineTo(tx + Math.cos(a + 0.12) * 56, ty - 72 + Math.sin(a + 0.12) * 56); c.stroke() }
  c.fillStyle = '#1b1424'; c.fillRect(0, 0, width, top); drip(0, top - 2, width, 60, 77)
  // The name as printed, and as corrected.
  c.textAlign = 'left'; c.textBaseline = 'middle'
  const middle = (HUB_GATE.height - portal.sign[1]) * px, size = 104, face = 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif'
  c.font = `900 ${size}px ${face}`
  const parts = ['SLIM', 'E', ' CITY'] as const, wide = parts.map(t => c.measureText(t).width), all = wide[0]! + wide[1]! * 1.25 + wide[2]!, k = Math.min(1, (width - 70) / all)
  c.save(); c.translate(width / 2 - all * k / 2, middle - 26); c.scale(k, k); c.fillStyle = '#f6e8c8'; c.fillText(parts[0], 0, 0); c.fillText(parts[2], wide[0]! + wide[1]! * 1.25, 0)
  c.translate(wide[0]! + wide[1]! * 0.62, 2); c.rotate(-0.14); c.textAlign = 'center'; c.font = `900 ${size * 1.3}px ${face}`; c.lineWidth = 16; c.strokeStyle = ink; c.strokeText('E', 0, 0); c.fillStyle = slime; c.fillText('E', 0, 0)
  for (const [x, long] of [[-20, 24], [4, 10], [22, 34]] as const) { c.fillRect(x - 5, size * 0.42, 10, long * 0.6); oval(slime, x, size * 0.42 + long * 0.6, 8, 11) }
  c.restore()
  c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = '44px sans-serif'; c.fillText(portal.destination.detail, width / 2, middle + 62, width - 44)
  texture.update(true)
  return texture
}

/** The ward's gate: swing doors that stand open, and the patient, who has seen you. */
function wardGateTexture(scene: Scene, portal: HubPortal) {
  const width = 768, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0]), texture = new DynamicTexture('hub-gate-ward', { width, height }, scene, true)
  paintWardGate(texture.getContext() as CanvasRenderingContext2D, width, height, Math.round((HUB_GATE.height - HUB.doorHeight) * width / portal.membraneSize[0]), portal.destination.detail)
  texture.update(true)
  return texture
}

/** The laboratory's gate: the cauldron between its shelves, and the four globes that everything begins with. */
function labGateTexture(scene: Scene, portal: HubPortal) {
  const width = 768, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0]), texture = new DynamicTexture('hub-gate-lab', { width, height }, scene, true)
  paintLabGate(texture.getContext() as CanvasRenderingContext2D, width, height, Math.round((HUB_GATE.height - HUB.doorHeight) * width / portal.membraneSize[0]), portal.destination.detail)
  texture.update(true)
  return texture
}

/** The bridge's gate: the back of the captain's chair, and who is looking in at the window. */
function bridgeGateTexture(scene: Scene, portal: HubPortal) {
  const width = 768, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0]), texture = new DynamicTexture('hub-gate-bridge', { width, height }, scene, true)
  paintBridgeGate(texture.getContext() as CanvasRenderingContext2D, width, height, Math.round((HUB_GATE.height - HUB.doorHeight) * width / portal.membraneSize[0]), portal.destination.detail)
  texture.update(true)
  return texture
}

/** The club's gate: its stage, and a microphone nobody has taken yet. */
function cryptGateTexture(scene: Scene, portal: HubPortal) {
  const width = 768, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0]), texture = new DynamicTexture('hub-gate-crypt', { width, height }, scene, true)
  paintCryptGate(texture.getContext() as CanvasRenderingContext2D, width, height, Math.round((HUB_GATE.height - HUB.doorHeight) * width / portal.membraneSize[0]), portal.destination.detail)
  texture.update(true)
  return texture
}

/** The gallery gate's one picture: a night sky with an arc of lit screens, and the sign in its own band above the beam. */
function gateTexture(scene: Scene, portal: HubPortal) {
  if (portal.destination.id === 'superfamous') return cityGateTexture(scene, portal)
  if (portal.destination.id === 'alien-midwife') return wardGateTexture(scene, portal)
  if (portal.destination.id === 'alchemy-lab') return labGateTexture(scene, portal)
  if (portal.destination.id === 'princess-bridge') return bridgeGateTexture(scene, portal)
  if (portal.destination.id === 'velvet-crypt') return cryptGateTexture(scene, portal)
  const width = 768, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0])
  const px = width / portal.membraneSize[0]
  const texture = new DynamicTexture('hub-gate', { width, height }, scene, true)
  const ctx = texture.getContext() as CanvasRenderingContext2D
  const signHeight = Math.round((HUB_GATE.height - HUB.doorHeight) * px)
  const sky = ctx.createLinearGradient(0, signHeight, 0, height)
  for (const [at, color] of [[0, '#0b1030'], [0.45, '#3a2470'], [0.7, '#7a3f8f'], [1, '#14203f']] as const) sky.addColorStop(at, color)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  // Fixed positions, the same for everyone.
  const spread = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < 150; i++) {
    ctx.globalAlpha = 0.25 + 0.7 * spread(i + 0.3)
    const size = 1 + 2.5 * spread(i + 0.6)
    ctx.fillRect(spread(i) * width, signHeight + spread(i + 0.9) * (height - signHeight), size, size)
  }
  ctx.globalAlpha = 1
  const pictures = ['#46bfbd', '#ff7a59', '#4f9dff', '#ffd23f', '#ff5fa2', '#9b6bff', '#5fd35f']
  const middle = signHeight + (height - signHeight) * 0.5
  const frame = (x: number, y: number, w: number, color: string) => {
    const h = w * 9 / 16
    ctx.fillStyle = '#ffdca3'
    ctx.fillRect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8)
    const picture = ctx.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2)
    picture.addColorStop(0, color); picture.addColorStop(1, '#0b1424')
    ctx.fillStyle = picture
    ctx.fillRect(x - w / 2, y - h / 2, w, h)
  }
  for (let ring = 0; ring < 2; ring++) {
    const count = ring ? 12 : 8
    for (let i = 0; i < count; i++) {
      const t = (i + ring / 2) * 2 * Math.PI / count, r = ring ? 0.415 : 0.27
      frame(width / 2 + Math.cos(t) * r * width, middle + Math.sin(t) * r * width * 1.22, ring ? 78 : 100, pictures[(i * 3 + ring) % pictures.length]!)
    }
  }
  frame(width / 2, middle, 215, '#ffb27a')
  ctx.fillStyle = '#0b1424'
  ctx.fillRect(0, 0, width, signHeight)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const signMiddle = (HUB_GATE.height - portal.sign[1]) * px
  ctx.fillStyle = '#f4f7fb'
  ctx.font = 'bold 86px sans-serif'
  ctx.fillText(portal.destination.label, width / 2, signMiddle - 28, width - 44)
  ctx.fillStyle = portal.destination.accent
  ctx.font = '40px sans-serif'
  ctx.fillText(portal.destination.detail, width / 2, signMiddle + 52, width - 44)
  texture.update(true)
  return texture
}

/** A look into the room a doorway steps into, painted once on the doorway itself. */
function doorwayPicture(scene: Scene, portal: HubPortal) {
  const width = 512, height = Math.round(width * portal.membraneSize[1] / portal.membraneSize[0])
  const texture = new DynamicTexture('hub-doorway-' + portal.destination.id, { width, height }, scene, true)
  drawDoorway(texture.getContext() as CanvasRenderingContext2D, width, height)
  texture.update(true)
  return texture
}

export class LaunchHub {
  readonly floor: Mesh
  /** Every walkable floor in the space: the hall's and each built room's. */
  readonly floors: Mesh[]
  readonly meshes: AbstractMesh[] = []
  private readonly mediaSign: Mesh
  private readonly membranes = new Map<AbstractMesh, HubPortal>()
  private readonly portals: HubPortal[]
  private readonly orbit: Mesh
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  private spin = 0
  /** Glowing trim and doorway accents, with their resting colour, for the music pulse (t-105). */
  private readonly glowing: { material: StandardMaterial; base: Color3 }[] = []
  private inside: HubDestinationId | undefined
  private lastOpen = -Infinity
  private readonly canvas: HTMLCanvasElement | null
  private readonly notice: Mesh
  private readonly noticeTexture: DynamicTexture
  private noticeUntil = 0

  constructor(private readonly scene: Scene, private readonly onEnter: (destination: HubDestination) => void) {
    const layout = hubLayout()
    this.portals = layout.portals
    const materials = new Map<HubMaterial, StandardMaterial>()
    const surface = (name: HubMaterial) => {
      let material = materials.get(name)
      if (material) return material
      material = new StandardMaterial('hub-' + name, scene)
      const color = Color3.FromHexString(layout.colors[name])
      material.specularColor = new Color3(0.08, 0.08, 0.08)
      if (name === 'glow' || name.startsWith('accent-')) {
        material.disableLighting = true; material.emissiveColor = color.clone(); material.diffuseColor = Color3.Black()
        this.glowing.push({ material, base: color })
      }
      else { material.diffuseColor = color; material.emissiveColor = color.scale(0.18) }
      materials.set(name, material)
      return material
    }

    this.floor = MeshBuilder.CreateDisc('walkable-floor', {
      radius: layout.floor.radius, tessellation: layout.floor.tessellation, sideOrientation: Mesh.DOUBLESIDE,
    }, scene)
    this.floor.rotation.set(Math.PI / 2, layout.floor.yaw, 0)
    this.floor.position.set(HUB.center[0], 0, HUB.center[2])
    const floorMaterial = new StandardMaterial('hub-floor', scene)
    floorMaterial.diffuseColor = Color3.FromHexString('#b9a58b')
    floorMaterial.emissiveColor = Color3.FromHexString('#33291e')
    floorMaterial.specularColor = new Color3(0.06, 0.06, 0.06)
    this.floor.material = floorMaterial
    this.floor.checkCollisions = true
    // Each built room's own floor, so placement picks and teleport work there,
    // in the hall's floor material.
    const wing = spaceLayout()
    this.floors = [this.floor]
    for (const spec of wing.floors) {
      const wingFloor = MeshBuilder.CreateGround(spec.name, { width: spec.width, height: spec.depth }, scene)
      wingFloor.position.copyFromFloats(...spec.center)
      wingFloor.rotation.y = spec.yaw
      wingFloor.material = floorMaterial
      wingFloor.checkCollisions = true
      if (spec.hidden) wingFloor.visibility = 0
      this.floors.push(wingFloor)
    }

    // Static geometry: one merged mesh per material, collidable parts kept apart.
    const groups = new Map<string, { material: HubMaterial; collision: boolean; meshes: Mesh[] }>()
    for (const part of [...layout.parts, ...wing.parts]) {
      const key = part.material + (part.collision ? ':solid' : ':open')
      const group = groups.get(key) ?? { material: part.material, collision: part.collision, meshes: [] }
      group.meshes.push(partMesh(part, scene))
      groups.set(key, group)
    }
    for (const [key, group] of groups) {
      const merged = Mesh.MergeMeshes(group.meshes, true, true, undefined, false, false)
      if (!merged) { group.meshes.forEach(mesh => mesh.dispose()); continue }
      merged.name = 'hub-' + key
      merged.material = surface(group.material)
      merged.isPickable = false
      merged.checkCollisions = group.collision
      this.meshes.push(merged)
    }

    for (const portal of layout.portals) {
      const d = portal.destination
      // Every doorway answers a click or a walk-in; rooms that are not built glow dimmer.
      const open = d.mode === 'room' || d.mode === 'flat' || d.mode === 'gallery' || d.mode === 'portal' || d.mode === 'city' || d.mode === 'ward' || d.mode === 'lab' || d.mode === 'bridge' || d.mode === 'crypt'
      // A room that is part of this space has an open doorway: only its sign.
      if (HUB_WALK_IN.has(d.id)) { this.addSign(portal); continue }
      const membrane = MeshBuilder.CreatePlane('hub-portal-' + d.id, { width: portal.membraneSize[0], height: portal.membraneSize[1] }, scene)
      membrane.position.copyFromFloats(...portal.membrane)
      membrane.rotation.y = portal.yaw
      const glow = new StandardMaterial('hub-portal-' + d.id, scene)
      glow.disableLighting = true
      glow.emissiveColor = Color3.FromHexString(d.accent).scale(open ? 0.38 : 0.18)
      glow.diffuseColor = Color3.Black()
      if (d.id === 'space-couch') { glow.emissiveColor = Color3.Black(); glow.emissiveTexture = doorwayPicture(scene, portal) }
      if (portal.freestanding) { glow.emissiveColor = Color3.Black(); glow.emissiveTexture = gateTexture(scene, portal) }
      membrane.material = glow
      membrane.isPickable = true
      membrane.checkCollisions = true
      this.meshes.push(membrane)
      this.membranes.set(membrane, portal)

      // The gate's sign is part of its picture.
      if (!portal.freestanding) this.addSign(portal)
    }

    // A guest can open public shelves without joining a private room.
    this.mediaSign = MeshBuilder.CreatePlane('media-room-sign', { width: wing.mediaSign.size[0], height: wing.mediaSign.size[1] }, scene)
    this.mediaSign.position.copyFromFloats(...wing.mediaSign.position)
    const mediaSignMaterial = new StandardMaterial('media-room-sign', scene)
    mediaSignMaterial.disableLighting = true
    const mediaSignTexture = new DynamicTexture('media-room-sign', { width: 1024, height: 512 }, scene, true)
    const ctx = mediaSignTexture.getContext() as CanvasRenderingContext2D
    const accent = HUB_DESTINATIONS[0].accent
    ctx.fillStyle = '#0b1424'
    ctx.fillRect(0, 0, 1024, 512)
    ctx.strokeStyle = accent
    ctx.lineWidth = 14
    ctx.strokeRect(7, 7, 1010, 498)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4f7fb'
    ctx.font = 'bold 104px sans-serif'
    ctx.fillText('MEDIA ROOM', 512, 130, 960)
    ctx.fillStyle = accent
    ctx.font = '50px sans-serif'
    ;['Browse the public shelves.', 'Enjoy public art and Classic Shuffle.', 'Sign in for family playback.']
      .forEach((line, i) => ctx.fillText(line, 512, 262 + i * 70, 960))
    mediaSignTexture.update(true)
    mediaSignMaterial.emissiveTexture = mediaSignTexture
    mediaSignMaterial.diffuseColor = Color3.Black()
    this.mediaSign.material = mediaSignMaterial
    this.mediaSign.isPickable = false
    this.meshes.push(this.mediaSign)

    const title = MeshBuilder.CreatePlane('hub-title', { width: layout.title.size[0], height: layout.title.size[1] }, scene)
    title.position.copyFromFloats(...layout.title.position)
    const titleMaterial = new StandardMaterial('hub-title', scene)
    titleMaterial.disableLighting = true
    titleMaterial.emissiveTexture = signTexture(scene, 'hub-title', 'KIND ROBOTS', 'Launch hub · pick a doorway', layout.colors.glow)
    titleMaterial.diffuseColor = Color3.Black()
    title.material = titleMaterial
    title.isPickable = false
    this.meshes.push(title)

    // One small marker per room circles the halo ring: a single mesh, each marker in its room's own colour.
    const markers = hubOrbit(0), markerHeight = markers[0]!.position[1]
    const spheres = markers.map(marker => {
      const sphere = MeshBuilder.CreateSphere('hub-orbit-marker', { diameter: 0.22, segments: 8 }, scene)
      sphere.position.set(marker.position[0] - HUB.center[0], 0, marker.position[2] - HUB.center[2])
      const { r, g, b } = Color3.FromHexString(HUB_DESTINATIONS.find(d => d.id === marker.destination)!.accent)
      sphere.setVerticesData(VertexBuffer.ColorKind, Array.from({ length: sphere.getTotalVertices() }, () => [r, g, b, 1]).flat())
      return sphere
    })
    this.orbit = Mesh.MergeMeshes(spheres, true, true, undefined, false, false)!
    this.orbit.name = 'hub-orbit'
    this.orbit.position.set(HUB.center[0], markerHeight, HUB.center[2])
    const orbitMaterial = new StandardMaterial('hub-orbit', scene)
    orbitMaterial.disableLighting = true
    orbitMaterial.diffuseColor = Color3.Black()
    orbitMaterial.emissiveColor = Color3.White()
    this.glowing.push({ material: orbitMaterial, base: Color3.White() })
    this.orbit.material = orbitMaterial
    this.orbit.isPickable = false
    this.meshes.push(this.orbit)
    this.canvas = scene.getEngine().getRenderingCanvas()
    this.canvas?.setAttribute('data-hub-portals', String(this.membranes.size))

    // One reused panel that a doorway shows in place of opening.
    this.notice = MeshBuilder.CreatePlane('hub-door-notice', { width: 1.6, height: 0.8 }, scene)
    this.noticeTexture = new DynamicTexture('hub-door-notice', { width: 1024, height: 512 }, scene, true)
    const noticeMaterial = new StandardMaterial('hub-door-notice', scene)
    noticeMaterial.disableLighting = true
    noticeMaterial.emissiveTexture = this.noticeTexture
    noticeMaterial.diffuseColor = Color3.Black()
    this.notice.material = noticeMaterial
    this.notice.isPickable = false
    this.notice.setEnabled(false)
    this.meshes.push(this.notice)
  }

  /** Show a message in a doorway for a few seconds. The visitor stays where they are. */
  showNotice(id: HubDestinationId, headline: string, detail: string) {
    const portal = this.portals.find(p => p.destination.id === id)
    if (!portal) return
    const ctx = this.noticeTexture.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#0b1424'
    ctx.fillRect(0, 0, 1024, 512)
    ctx.strokeStyle = portal.destination.accent
    ctx.lineWidth = 14
    ctx.strokeRect(7, 7, 1010, 498)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4f7fb'
    ctx.font = 'bold 96px sans-serif'
    ctx.fillText(headline, 512, 130, 960)
    ctx.fillStyle = portal.destination.accent
    ctx.font = '54px sans-serif'
    captionLines(detail, line => ctx.measureText(line).width, 940, 3).forEach((line, i) => ctx.fillText(line, 512, 270 + i * 72, 960))
    this.noticeTexture.update(true)
    // On the doorway itself, at eye height, facing the hall.
    this.notice.position.set(portal.membrane[0] - Math.sin(portal.yaw) * 0.06, 1.55, portal.membrane[2] - Math.cos(portal.yaw) * 0.06)
    this.notice.rotation.y = portal.yaw
    this.notice.setEnabled(true)
    this.noticeUntil = performance.now() + 7000
    if (this.canvas) this.canvas.dataset.hubNotice = id
  }

  get destinations() { return HUB_DESTINATIONS }

  private addSign(portal: HubPortal) {
    const d = portal.destination
    const sign = MeshBuilder.CreatePlane('hub-sign-' + d.id, { width: portal.signSize[0], height: portal.signSize[1] }, this.scene)
    sign.position.copyFromFloats(...portal.sign)
    sign.rotation.y = portal.yaw
    const signMaterial = new StandardMaterial('hub-sign-' + d.id, this.scene)
    signMaterial.disableLighting = true
    signMaterial.emissiveTexture = signTexture(this.scene, 'hub-sign-' + d.id, d.label, d.detail, d.accent)
    signMaterial.diffuseColor = Color3.Black()
    sign.material = signMaterial
    sign.isPickable = false
    this.meshes.push(sign)
  }

  /** The Media Room's sign-in sign stands only while no private room is joined. */
  setMediaJoined(joined: boolean) {
    if (this.mediaSign.isEnabled() === joined) this.mediaSign.setEnabled(!joined)
  }

  /** Brighten the glowing trim with the music, 0 (at rest) to 1. */
  setPulse(level: number) {
    const boost = 1 + 0.9 * Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0))
    for (const { material, base } of this.glowing) base.scaleToRef(boost, material.emissiveColor)
  }

  private open(portal: HubPortal | undefined) {
    if (!portal) return false
    const now = performance.now()
    // A controller trigger can arrive as both a pointer pick and an XR select.
    if (now - this.lastOpen < 800) return true
    this.lastOpen = now
    this.onEnter(portal.destination)
    return true
  }

  /** Desktop click or XR pointer pick on a doorway, within `maxDistance` metres. */
  pick(info: PickingInfo | null | undefined, maxDistance = Infinity) {
    if (!info?.pickedMesh || info.distance > maxDistance) return false
    return this.open(this.membranes.get(info.pickedMesh))
  }

  /** XR controller trigger along its pointer ray. */
  pickRay(ray: Ray) {
    const hit = this.scene.pickWithRay(ray, mesh => mesh.isEnabled() && this.membranes.has(mesh))
    return this.open(hit?.pickedMesh ? this.membranes.get(hit.pickedMesh) : undefined)
  }

  /** Spin the halo markers and open a portal the visitor walks into. */
  update(position: Vector3 | undefined, active: boolean, deltaMs: number) {
    if (!this.reducedMotion) {
      this.spin = (this.spin + Math.min(deltaMs, 100) * 0.00035) % (Math.PI * 2)
      this.orbit.rotation.y = this.spin
    }
    if (this.noticeUntil && (!active || performance.now() > this.noticeUntil)) {
      this.noticeUntil = 0
      this.notice.setEnabled(false)
      if (this.canvas) delete this.canvas.dataset.hubNotice
    }
    if (!active || !position) { this.inside = undefined; return }
    const id = portalAt([position.x, position.y, position.z], this.portals)
    // Too soon after another doorway: not lost, but asked again until it opens.
    if (id && id !== this.inside && performance.now() - this.lastOpen < 800) { this.inside = undefined; return }
    if (id && id !== this.inside) this.open(this.portals.find(p => p.destination.id === id))
    this.inside = id
  }
}
