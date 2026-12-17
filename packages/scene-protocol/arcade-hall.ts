import { parseManifestation } from './manifestation.ts'
import type { Bounds, HubCapability } from './manifestation.ts'
import type { Pose, Vec3 } from './index.ts'
import { createPrivateNavigation } from './private-navigation.ts'

type Cabinet = { id: string; label: string; color: string; x: number; available: boolean }
const pose = (x: number, z: number, yaw = 0): Pose => ({
  position: [x, 0, z], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
})
const anchor = (capability: HubCapability, x: number, z: number, yaw = 0) =>
  ({ capability, pose: pose(x, z, yaw) })
const box = (x: number, z: number, w: number, d: number, h: number): Bounds =>
  ({ min: [x-w/2, 0, z-d/2], max: [x+w/2, h, z+d/2] })

// Fixture identifiers are not production cabinet names or launch targets.
export function buildArcadeHall(roomId: string) {
  const cabinets: Cabinet[] = [
    { id: 'fixture-orbit', label: 'Orbit', color: '#ff5ea8', x: -3.6, available: true },
    { id: 'fixture-pixel', label: 'Pixel', color: '#38d9ea', x: -1.2, available: true },
    { id: 'fixture-comet', label: 'Comet', color: '#ffcf62', x: 1.2, available: false },
    { id: 'fixture-prism', label: 'Prism', color: '#ae86ff', x: 3.6, available: true },
  ]
  const stations = cabinets.map(c => ({
    ...c, bounds: box(c.x, 2.9, 1.2, .9, 2.25),
    standing: [c.x, 0, 1.7] as Vec3,
    seatedEye: [c.x, 1.15, 1.75] as Vec3,
    standingEye: [c.x, 1.65, 1.7] as Vec3,
    controls: [c.x, 1.05, 2.26] as Vec3,
    screen: [c.x, 1.58, 2.42] as Vec3,
  }))
  const bench = box(-3.5, -2.8, 2, .8, .65)
  const mirror = box(4, -2.9, 1.2, .2, 2.1)
  const manifestation = parseManifestation({
    schemaVersion: 1, roomId, id: 'arcade-authoring', revision: 1,
    styleKit: { id: 'arcade-authoring', revision: 1 },
    scene: { spawn: pose(0,-2), environment: { background: '#100d28', ambient: .85 },
      lights: [{ id: 'arcade-fill', position: [0,3,0], color: '#dbc8ff', intensity: 1.2 }], objects: [] },
    navigation: [{ min: [-5,0,-4], max: [5,3,4] }],
    obstacles: [...stations.map(s => s.bounds), bench, mirror],
    fallback: pose(0,-3),
    anchors: [anchor('travel',0,-3), anchor('workstation',-1.2,1.7),
      anchor('social-seat',-3.5,-1.8), anchor('exhibit',-3.6,1.7),
      anchor('settings-exit',1.5,-3), anchor('large-screen',1.2,1.7),
      anchor('avatar-mirror',4,-2), anchor('tablet',3.6,1.7)],
  })
  return { manifestation, stations, bench, mirror }
}
export type ArcadeInput = 'previous' | 'next' | 'select' | 'back'
export type ArcadeFocus = 'keyboard' | 'touch' | 'controller'
export function createArcadeFixture(roomId: string) {
  const layout = buildArcadeHall(roomId)
  const nav = createPrivateNavigation(layout.manifestation)
  let position = [...layout.manifestation.scene.spawn.position] as Vec3
  let selected = 0, focus: ArcadeFocus | null = null, inspecting = false
  let available = true
  function release() { focus = null; inspecting = false }
  return {
    snapshot() {
      const station = layout.stations[selected]!
      return { position: [...position] as Vec3, selected: station.id, label: station.label,
        focus, inspecting, status: !available ? 'source-unavailable' :
          !station.available ? 'unsupported' : 'fixture-only' }
    },
    step(target: Vec3) {
      if (focus || !nav.canStep(position, target)) return false
      position = [...target] as Vec3
      return true
    },
    acquire(owner: ArcadeFocus) {
      if (!['keyboard','touch','controller'].includes(owner) || (focus && focus !== owner)) return false
      focus = owner; return true
    },
    input(owner: ArcadeFocus, action: ArcadeInput) {
      if (focus !== owner) return false
      if (action === 'back') { release(); return true }
      if (action === 'previous' || action === 'next') {
        selected = (selected + (action === 'next' ? 1 : -1) + layout.stations.length) % layout.stations.length
        inspecting = false; return true
      }
      if (action !== 'select' || !available || !layout.stations[selected]!.available) return false
      // Inspect only; never dispatch a game action or launch.
      inspecting = true; return true
    },
    sourceAvailable(value: boolean) { available = value === true; if (!available) release() },
    release,
  }
}
