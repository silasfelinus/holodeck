import {
  ArcRotateCamera, Color3, Color4, Engine, HemisphericLight,
  MeshBuilder, PointLight, Scene, StandardMaterial, Vector3,
} from '@babylonjs/core'
import { buildNexusPortLayouts } from '../../../packages/scene-protocol/nexus-port.ts'
import type { HubLayout, ModelSlot } from '../../../packages/scene-protocol/nexus-port.ts'
import type { Bounds, HubCapability } from '../../../packages/scene-protocol/manifestation.ts'
import type { Vec3 } from '../../../packages/scene-protocol/index.ts'
import { bindStyleKit, nexusStyleKits } from '../../../packages/scene-protocol/style-kit.ts'
import './nexusPreview.css'

// Deliberately isolated from room connection, identity, media, presence and XR.
// This UUID identifies only a synthetic authoring fixture, never a real room.
const FIXTURE_ROOM = '00000000-0000-4000-8000-000000000066'
const LABELS = {
  'storybook-cottage': 'Storybook Cottage',
  'kind-robots-nexus': 'Kind Robots Nexus',
  'cyberpunk-operations': 'Cyberpunk Operations',
}
const STATIONS: Record<HubCapability, string> = {
  travel: 'Travel portal', workstation: 'Workstation', 'social-seat': 'Social seating',
  exhibit: 'Exhibition', 'settings-exit': 'Settings / exit', 'large-screen': 'Large screen',
  'avatar-mirror': 'Avatar mirror', tablet: 'Tablet station',
}
const vec = (p: Vec3) => new Vector3(...p)
const center = (b: Bounds) => new Vector3(
  (b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2,
)
const size = (b: Bounds) => [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] as const

function createLayout(engine: Engine, canvas: HTMLCanvasElement, layout: HubLayout) {
  const m = layout.manifestation
  const kit = bindStyleKit(m, nexusStyleKits().find(k => k.id === m.styleKit.id))
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  const bg = Color3.FromHexString(m.scene.environment.background)
  scene.clearColor = new Color4(bg.r, bg.g, bg.b, 1)
  const ambient = new HemisphericLight('authoring-ambient', Vector3.Up(), scene)
  ambient.intensity = Math.max(0.65, m.scene.environment.ambient)
  for (const l of m.scene.lights) {
    const lamp = new PointLight(l.id, vec(l.position), scene)
    lamp.diffuse = Color3.FromHexString(l.color)
    lamp.intensity = l.intensity
    lamp.range = 12
  }

  function surface(name: string, hex: string, glow = false) {
    const mat = new StandardMaterial(name, scene)
    mat.diffuseColor = Color3.FromHexString(hex)
    mat.specularColor = new Color3(0.12, 0.12, 0.12)
    if (glow) mat.emissiveColor = mat.diffuseColor.scale(0.55)
    return mat
  }
  const base = surface('base', kit.palette.base)
  const accent = surface('accent', kit.palette.accent)
  const trim = surface('trim', kit.palette.trim)
  const emissive = surface('station-glow', kit.palette.accent, true)
  const glass = surface('screen-mock', '#15283b', true)
  const floor = surface('floor', '#596477')
  const markers = surface('anchor-markers', '#ffdf80', true)
  function block(name: string, w: number, h: number, d: number, p: Vector3, mat: StandardMaterial) {
    const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene)
    mesh.position.copyFrom(p)
    mesh.material = mat
    mesh.isPickable = false
    return mesh
  }

  // Partition overlapping navigation rectangles into nonoverlapping tiles.
  // This displays the exact authored footprint without coplanar flicker.
  const xs = [...new Set(m.navigation.flatMap(b => [b.min[0], b.max[0]]))].sort((a, b) => a - b)
  const zs = [...new Set(m.navigation.flatMap(b => [b.min[2], b.max[2]]))].sort((a, b) => a - b)
  let tileCount = 0
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i]!, x1 = xs[i + 1]!, z0 = zs[j]!, z1 = zs[j + 1]!
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2
    if (!m.navigation.some(b => x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2])) continue
    block('floor-tile-' + tileCount++, x1 - x0, 0.12, z1 - z0, new Vector3(x, -0.06, z), floor)
  }

  // Original procedural proxies, never delivered catalog models. Every proxy
  // is sized from the authored slot envelope, so the distinct arrangements are
  // visible even before t-065. There is no walkable collision claim.
  function proxy(s: ModelSlot) {
    const [w, h, d] = size(s.bounds)
    const p = center(s.bounds)
    const cottage = m.id === 'storybook-cottage'
    const organic = m.id === 'kind-robots-nexus'
    if (s.family === 'focal' && organic) {
      const reactor = MeshBuilder.CreateSphere('proxy-focal', { diameter: 1, segments: 16 }, scene)
      reactor.scaling.set(w * 0.88, h * 0.82, d * 0.88)
      reactor.position.copyFrom(p)
      reactor.material = emissive
      reactor.isPickable = false
    } else if (s.family === 'focal' && cottage) {
      block('proxy-focal', w * 0.28, h * 0.88, d * 0.28, p, base)
      const crown = MeshBuilder.CreateSphere('lantern-canopy', { diameter: 1, segments: 10 }, scene)
      crown.scaling.set(w * 0.9, h * 0.3, d * 0.9)
      crown.position.set(p.x, s.bounds.max[1] - h * 0.18, p.z)
      crown.material = emissive
      crown.isPickable = false
    } else if (s.family === 'seating') {
      block('proxy-seating', w, h * 0.55, d, new Vector3(p.x, s.bounds.min[1] + h * 0.275, p.z), accent)
      const east = layout.screen.normal[0] === -1
      block('seat-back', east ? w * 0.24 : w, h, east ? d : d * 0.22,
        new Vector3(east ? s.bounds.min[0] + w * 0.12 : p.x, p.y,
          east ? p.z : s.bounds.min[2] + d * 0.11), base)
    } else if (s.family === 'arrival' || s.family === 'architecture') {
      block('proxy-' + s.family, w, h, d, p, base)
      block(s.family + '-header', w, h * 0.12, d,
        new Vector3(p.x, s.bounds.max[1] - h * 0.06, p.z), trim)
    } else {
      block('proxy-' + s.family, w, h, d, p, s.family === 'mirror' ? glass : base)
      if (s.family === 'workstation' || s.family === 'focal') {
        block(s.family + '-accent', w, h * 0.12, d,
          new Vector3(p.x, s.bounds.max[1] - h * 0.06, p.z), trim)
      }
    }
  }
  layout.slots.forEach(proxy)
  const { screen } = layout
  const screenCenter = vec(screen.center).add(vec(screen.normal).scale(0.035))
  block('screen-surface', screen.normal[0] ? 0.035 : screen.width,
    screen.height, screen.normal[0] ? screen.width : 0.035, screenCenter, glass)
  for (const a of m.anchors) {
    const ring = MeshBuilder.CreateCylinder('station-' + a.capability,
      { diameter: 0.32, height: 0.025, tessellation: 16 }, scene)
    ring.position.copyFrom(vec(a.pose.position).add(new Vector3(0, 0.025, 0)))
    ring.material = markers
    ring.isPickable = false
  }
  const target = new Vector3((xs[0]! + xs.at(-1)!) / 2, 0.7, (zs[0]! + zs.at(-1)!) / 2)
  const extent = Math.max(xs.at(-1)! - xs[0]!, zs.at(-1)! - zs[0]!)
  const camera = new ArcRotateCamera('authoring-camera', -Math.PI / 2.7, 0.8, extent * 1.45, target, scene)
  camera.lowerRadiusLimit = 0.75
  camera.upperRadiusLimit = extent * 3
  camera.upperBetaLimit = Math.PI - 0.05
  camera.minZ = 0.05
  camera.attachControl(canvas, true)
  function overview() {
    camera.setTarget(target)
    camera.alpha = -Math.PI / 2.7
    camera.beta = 0.8
    camera.radius = extent * 1.45
  }
  function inspect(capability: HubCapability | 'arrival' | 'seated-screen') {
    if (capability === 'seated-screen') {
      camera.setTarget(vec(screen.center))
      camera.setPosition(vec(screen.seatedEye))
      return
    }
    const a = capability === 'arrival' ? m.scene.spawn : m.anchors.find(a => a.capability === capability)?.pose
    if (!a) return
    const family = {
      travel: 'arrival', workstation: 'workstation', 'social-seat': 'seating', exhibit: 'display',
      'settings-exit': 'arrival', 'large-screen': 'display', 'avatar-mirror': 'mirror', tablet: 'workstation',
      arrival: 'focal',
    }[capability]
    const slot = layout.slots.find(s => s.family === family)
    const look = capability === 'large-screen' ? vec(screen.center) : slot ? center(slot.bounds) : target
    camera.setTarget(look)
    camera.setPosition(vec(a.position).add(new Vector3(0, 1.65, 0)))
  }
  return { scene, overview, inspect, tileCount }
}

export function startNexusPreview() {
  const main = document.querySelector('main')!
  main.className = 'nexus-authoring'
  main.innerHTML = '<header><div><p class="nexus-kicker">HOLODECK / AUTHORING LAB</p><h1>Nexus Port</h1></div><a href="./">Return to Holodeck</a></header>' +
    '<p class="nexus-note">Private layout preview · procedural proxies only · no shared room, live media, avatar edits or VR locomotion.</p>' +
    '<div class="nexus-controls"><label>Manifestation <select id="hub-style"></select></label>' +
    '<label>Inspect <select id="hub-station"></select></label><button type="button" id="hub-overview">Overview</button></div>' +
    '<div class="nexus-stage"><canvas id="hub-world" tabindex="0" aria-label="Three-dimensional authoring preview"></canvas></div>' +
    '<section class="nexus-info" aria-live="polite"><h2 id="hub-name"></h2><p id="hub-description"></p>' +
    '<p id="hub-measurements"></p><p id="hub-status" role="status">Starting renderer</p><p>Drag to orbit · scroll or pinch to zoom · choose a station to inspect at eye level.</p></section>'
  const canvas = document.querySelector<HTMLCanvasElement>('#hub-world')!
  const style = document.querySelector<HTMLSelectElement>('#hub-style')!
  const station = document.querySelector<HTMLSelectElement>('#hub-station')!
  const status = document.querySelector<HTMLElement>('#hub-status')!
  const layouts = buildNexusPortLayouts(FIXTURE_ROOM)
  for (const l of layouts) {
    const id = l.manifestation.id as keyof typeof LABELS
    style.add(new Option(LABELS[id], id))
  }
  station.add(new Option('Overview', 'overview'))
  station.add(new Option('Arrival', 'arrival'))
  for (const [id, label] of Object.entries(STATIONS)) station.add(new Option(label, id))
  station.add(new Option('Seated screen view', 'seated-screen'))

  let engine: Engine
  try { engine = new Engine(canvas, true, { stencil: true }) }
  catch { status.textContent = 'WebGL unavailable; authoring preview could not start.'; return }
  let current: ReturnType<typeof createLayout> | undefined
  function switchLayout() {
    const l = layouts.find(l => l.manifestation.id === style.value)
    if (!l) return
    try {
      const next = createLayout(engine, canvas, l)
      current?.scene.dispose()
      current = next
      station.value = 'overview'
      document.querySelector('#hub-name')!.textContent = style.selectedOptions[0]!.text
      document.querySelector('#hub-description')!.textContent = l.atmosphere
      const distance = Math.hypot(l.screen.seatedEye[0] - l.screen.center[0], l.screen.seatedEye[2] - l.screen.center[2])
      document.querySelector('#hub-measurements')!.textContent = l.screen.width.toFixed(1) +
        ' m screen · ' + distance.toFixed(2) + ' m seated distance · ' + l.slots.length + ' model placeholders'
      canvas.dataset.hubStyle = l.manifestation.id
      canvas.dataset.hubAnchors = String(l.manifestation.anchors.length)
      canvas.dataset.hubTiles = String(next.tileCount)
      canvas.dataset.hubStation = 'overview'
      canvas.dataset.hubFrames = '0'
      status.textContent = 'Preview ready'
    } catch {
      status.textContent = 'Layout preview failed; prior preview retained if available.'
    }
  }
  function inspectStation() {
    if (!current) return
    if (station.value === 'overview') current.overview()
    else current.inspect(station.value as HubCapability | 'arrival' | 'seated-screen')
    canvas.dataset.hubStation = station.value
  }
  style.addEventListener('change', switchLayout)
  station.addEventListener('change', inspectStation)
  document.querySelector('#hub-overview')!.addEventListener('click', () => {
    station.value = 'overview'
    inspectStation()
  })
  switchLayout()
  engine.runRenderLoop(() => {
    if (!current) return
    current.scene.render()
    const frames = Number(canvas.dataset.hubFrames || 0)
    if (frames < 10) canvas.dataset.hubFrames = String(frames + 1)
  })
  const resize = () => engine.resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pagehide', () => {
    window.removeEventListener('resize', resize)
    engine.stopRenderLoop()
    current?.scene.dispose()
    engine.dispose()
  }, { once: true })
}
