import { parseManifestation } from './manifestation.ts'
import type { Bounds, HubCapability, Manifestation } from './manifestation.ts'
import type { Pose, Vec3 } from './index.ts'

export type HubStyle = 'storybook-cottage' | 'kind-robots-nexus' | 'cyberpunk-operations'
export type ModelFamily = 'arrival' | 'workstation' | 'seating' | 'architecture' | 'focal' | 'display' | 'mirror'
export type ModelSlot = {
  family: ModelFamily
  name: string
  bounds: Bounds
  yaw: number
  obstacle: boolean
}
export type HubLayout = {
  manifestation: Manifestation
  // Authoring slots are NOT catalog IDs or approved assets.
  slots: ModelSlot[]
  screen: { center: Vec3; width: number; height: number; normal: Vec3; seatedEye: Vec3 }
  atmosphere: string
}
const box = (x0: number, z0: number, x1: number, z1: number, height = 3, floor = 0): Bounds =>
  ({ min: [x0, floor, z0], max: [x1, floor + height, z1] })
const pose = (x: number, z: number, yaw = 0): Pose => ({
  position: [x, 0, z], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
})
const anchor = (capability: HubCapability, x: number, z: number, yaw = 0) =>
  ({ capability, pose: pose(x, z, yaw) })
const slot = (family: ModelFamily, name: string, bounds: Bounds, yaw = 0, obstacle = true): ModelSlot =>
  ({ family, name, bounds, yaw, obstacle })
const light = (id: string, position: Vec3, color: string, intensity: number) =>
  ({ id, position, color, intensity })
type Draft = Omit<HubLayout, 'manifestation'> & {
  id: HubStyle
  spawn: Pose
  fallback: Pose
  navigation: Bounds[]
  anchors: Manifestation['anchors']
  environment: Manifestation['scene']['environment']
  lights: Manifestation['scene']['lights']
}
function cottage(): Draft {
  return {
    id: 'storybook-cottage',
    atmosphere: 'Amber hearth, mossy woodland windows, timber arches and a quiet reading nook.',
    // Intersecting main room, crooked eastern work bay and northern dressing nook.
    navigation: [box(0, 0, 8, 6), box(7, 1, 12, 4), box(5, 5, 10, 10)],
    spawn: pose(1, 2), fallback: pose(2, 2),
    anchors: [
      anchor('travel', 1, 1, Math.PI), anchor('workstation', 10, 2.25),
      anchor('social-seat', 4, 3.75, Math.PI), anchor('exhibit', 5.75, 4.75),
      anchor('settings-exit', 2, 1, Math.PI), anchor('large-screen', 4, 4.5),
      anchor('avatar-mirror', 9, 7, Math.PI / 2), anchor('tablet', 8.5, 2.25),
    ],
    slots: [
      slot('arrival', 'Carved enchanted doorway', box(0.5, 0, 1.5, 0.3, 2.5)),
      slot('workstation', 'Oversized handcrafted worktable', box(9, 3, 11, 4, 1.1)),
      slot('seating', 'Fireplace reading bench', box(3, 2.4, 5, 3.2, 0.8)),
      slot('architecture', 'Crooked timber window bay', box(0, 5.6, 2.5, 6, 3)),
      slot('focal', 'Lantern tree sculpture', box(5.5, 1.5, 6.5, 2.5, 2.4)),
      slot('display', 'Enchanted viewing window and bookcase', box(2.8, 5.5, 5.2, 6, 2.5)),
      slot('mirror', 'Ornate dressing mirror', box(9.5, 6, 10, 8, 2.2), -Math.PI / 2),
    ],
    screen: { center: [4, 1.55, 5.5], width: 2.2, height: 1.2375,
      normal: [0, 0, -1], seatedEye: [4, 1.15, 2.8] },
    environment: { background: '#344b3a', ambient: 0.65 },
    lights: [light('hearth', [3, 2.4, 5], '#ffc27b', 1.5),
      light('woodland', [7, 2.6, 8], '#c0e9a4', 0.8),
      light('work-lamp', [10, 2.3, 2], '#ffe4b5', 1.0)],
  }
}
function nexus(): Draft {
  return {
    id: 'kind-robots-nexus',
    atmosphere: 'Open organic transit rotunda, luminous seedpods and branching display bays.',
    // Large central volume with four overlapping radial access bays.
    navigation: [box(3, 3, 13, 13, 4.5), box(6, 0, 10, 4, 3.5),
      box(12, 5, 18, 11, 3.5), box(0, 6, 4, 10, 3.5), box(6, 12, 10, 16, 3.5)],
    spawn: pose(8, 2.5), fallback: pose(8, 4.5),
    anchors: [
      anchor('travel', 8, 1, Math.PI), anchor('workstation', 2, 8, -Math.PI / 2),
      anchor('social-seat', 14.75, 8, -Math.PI / 2), anchor('exhibit', 16, 9.5, Math.PI / 2),
      anchor('settings-exit', 9, 2, Math.PI), anchor('large-screen', 16, 8, Math.PI / 2),
      anchor('avatar-mirror', 8, 14), anchor('tablet', 3, 7, -Math.PI / 2),
    ],
    slots: [
      slot('arrival', 'Petal-shell portal', box(7, 0, 9, 0.3, 3)),
      slot('workstation', 'Living seedpod console', box(0, 7, 1.25, 9, 1.3), Math.PI / 2),
      slot('seating', 'Curved pod lounge', box(13.25, 7.1, 14.3, 8.9, 0.9), Math.PI / 2),
      slot('architecture', 'Ribbed organic structural bay', box(3, 11.5, 5, 13, 4)),
      slot('focal', 'Luminous botanical reactor', box(7, 7, 9, 9, 3.4)),
      slot('display', 'Organic display membrane and shell plinth', box(17.4, 6, 18, 10, 3), -Math.PI / 2),
      slot('mirror', 'Reflective dressing pod', box(7, 15, 9, 16, 2.6), Math.PI),
    ],
    screen: { center: [17.4, 1.65, 8], width: 3.6, height: 2.025,
      normal: [-1, 0, 0], seatedEye: [13.8, 1.2, 8] },
    environment: { background: '#173947', ambient: 0.85 },
    lights: [light('reactor-glow', [8, 4, 8], '#8bffd5', 1.8),
      light('portal-glow', [8, 2.8, 1], '#8ad9ff', 0.9),
      light('display-glow', [16, 2.9, 8], '#dcf9ff', 0.7)],
  }
}
function operations(): Draft {
  return {
    id: 'cyberpunk-operations',
    atmosphere: 'Rainy neon high-rise, wraparound command desk, industrial elevator and cinema lounge.',
    // L-shaped working floor, with a narrower dressing extension. The upper
    // steel/glass bay is architectural dressing, not an unvalidated walkable floor.
    navigation: [box(0, 0, 6, 12, 3.4), box(5, 5, 12, 12, 3.8), box(10, 8, 15, 12, 3.4)],
    spawn: pose(3, 2), fallback: pose(3, 3),
    anchors: [
      anchor('travel', 3, 1, Math.PI), anchor('workstation', 2.5, 5, -Math.PI / 2),
      anchor('social-seat', 11, 9.5, Math.PI), anchor('exhibit', 13, 10.5),
      anchor('settings-exit', 4, 1, Math.PI), anchor('large-screen', 11, 10.5),
      anchor('avatar-mirror', 13.5, 9, Math.PI / 2), anchor('tablet', 2.5, 6.5, -Math.PI / 2),
    ],
    slots: [
      slot('arrival', 'Industrial elevator gate', box(2, 0, 4, 0.35, 2.8)),
      slot('workstation', 'Wraparound multi-monitor desk', box(0, 3.5, 1.75, 7.5, 1.7), Math.PI / 2),
      slot('seating', 'Modular sectional lounge', box(9.5, 7.75, 11.75, 9, 0.85)),
      slot('architecture', 'Steel-glass overhead mezzanine bay', box(6, 5, 9, 7, 1, 2.5), 0, false),
      slot('focal', 'Stacked holo-sign sculpture', box(4.5, 7.5, 5.5, 8.5, 2.7)),
      slot('display', 'Wall-sized monitor gallery', box(9, 11.5, 13, 12, 3.1)),
      slot('mirror', 'Digital dressing station', box(14.5, 8.5, 15, 10.5, 2.5), -Math.PI / 2),
    ],
    screen: { center: [11, 1.7, 11.5], width: 3.8, height: 2.1375,
      normal: [0, 0, -1], seatedEye: [11, 1.15, 8.25] },
    environment: { background: '#1b203d', ambient: 0.45 },
    lights: [light('desk-neon', [2, 2.8, 5], '#70caff', 1.3),
      light('sign-neon', [5, 3, 8], '#ff6ac8', 1.2),
      light('cinema-fill', [11, 3, 10], '#b9a6ff', 0.75)],
  }
}
const factories = [cottage, nexus, operations]
/** Private authoring plans, never published as runtime scenes with fake asset IDs. */
export function buildNexusPortLayouts(roomId: string): HubLayout[] {
  return factories.map(make => {
    const d = make()
    const manifestation = parseManifestation({
      schemaVersion: 1, roomId, id: d.id, revision: 1,
      styleKit: { id: d.id, revision: 1 },
      scene: { spawn: d.spawn, environment: d.environment, lights: d.lights, objects: [] },
      navigation: d.navigation, obstacles: d.slots.filter(s => s.obstacle).map(s => s.bounds),
      fallback: d.fallback, anchors: d.anchors,
    })
    return { manifestation, slots: d.slots, screen: d.screen, atmosphere: d.atmosphere }
  })
}
