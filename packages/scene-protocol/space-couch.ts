import { parseManifestation } from './manifestation.ts'
import type { Bounds, HubCapability } from './manifestation.ts'
import type { Pose, Vec3 } from './index.ts'

type Part = { id: string; center: Vec3; size: Vec3; color: string; shape: 'box' | 'sphere'; solid: boolean }
const part = (id: string, center: Vec3, size: Vec3, color: string, solid = true, shape: Part['shape'] = 'box'): Part =>
  ({ id, center, size, color, shape, solid })
const bounds = (p: Part): Bounds => ({
  min: p.center.map((x, i) => x - p.size[i]! / 2) as Vec3,
  max: p.center.map((x, i) => x + p.size[i]! / 2) as Vec3,
})
const pose = (x: number, z: number, yaw = 0): Pose => ({
  position: [x, 0, z], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
})
const anchor = (capability: HubCapability, x: number, z: number, yaw = 0) =>
  ({ capability, pose: pose(x, z, yaw) })

// All parts are original procedural authoring proxies, not catalog assets.
export function buildSpaceCouch(roomId: string) {
  const parts: Part[] = [
    part('couch-base', [0, .36, 0], [4.8, .72, 1.4], '#971b39'),
    part('couch-back', [0, .91, -.58], [4.8, 1.25, .24], '#c62c4e'),
    part('left-arm', [-2.28, .67, 0], [.3, .65, 1.4], '#ae2447'),
    part('right-arm', [2.28, .67, 0], [.3, .65, 1.4], '#ae2447'),
    ...[-1.65, -.55, .55, 1.65].map((x, i) =>
      part('crew-cushion-' + i, [x, .77, .05], [1.02, .22, 1.05], '#e1445d')),
    part('captain-console', [0, .85, 1.85], [1.8, 1.7, .55], '#24364e'),
    part('console-display', [0, 1.38, 1.54], [1.55, .48, .04], '#65e5eb', false),
    part('encounter-station', [-3.7, 1.1, 2.7], [1.1, 2.2, .6], '#4b4978'),
    part('outfit-station', [3.7, .8, 2.7], [1.1, 1.6, .7], '#947343'),
    part('pocket-room-door', [-3.8, 1.3, -2.8], [1.2, 2.6, .25], '#3c627a'),
    part('wardrobe-mirror', [3.8, 1.1, -2.8], [1, 2.2, .2], '#669ab8'),
    part('force-bubble', [0, 1.6, 0], [15, 10, 14], '#81e6ff', false, 'sphere'),
  ]
  const manifestation = parseManifestation({
    schemaVersion: 1, roomId, id: 'space-couch-authoring', revision: 1,
    styleKit: { id: 'space-couch-authoring', revision: 1 },
    scene: { spawn: pose(0, -2), environment: { background: '#060b20', ambient: .8 },
      lights: [{ id: 'cabin-fill', position: [0, 3, 2], color: '#b3dfff', intensity: 1.2 }],
      objects: [] },
    navigation: [{ min: [-5, 0, -4], max: [5, 3, 4] }],
    obstacles: parts.filter(p => p.solid).map(bounds),
    fallback: pose(0, -3),
    anchors: [anchor('travel', -3.8, -1.8), anchor('workstation', 0, 3),
      anchor('social-seat', 0, -1.3), anchor('exhibit', -3.7, 1.6),
      anchor('settings-exit', 0, -3), anchor('large-screen', 1.7, 1.85, -Math.PI / 2),
      anchor('avatar-mirror', 3.8, -1.8), anchor('tablet', 3.7, 1.6)],
  })
  return { manifestation, parts, seatedEye: [0, 1.23, .12] as Vec3,
    lookAt: [0, 1.38, 1.54] as Vec3,
    // Coordinates for an accessible separate input surface, not a remote action.
    seatedControls: [[-.35, 1.07, .76], [.35, 1.07, .76]] as Vec3[] }
}

// Fixed synthetic receipts only: no source game contract or private projection.
// Presentation is reconstructed, not incremented by replaying events.
export type VoyageFixture = { mode: 'classic' | 'expedition'; revision: number;
  cue: 'idle' | 'encounter' | 'outfit'; occupiedSeats: number }
export function presentVoyageFixture(value: unknown, reducedMotion: boolean) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw Error('Invalid fixture')
  const row = value as Record<string, unknown>
  const keys = ['mode', 'revision', 'cue', 'occupiedSeats']
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row, k)) ||
      (row.mode !== 'classic' && row.mode !== 'expedition') ||
      !Number.isSafeInteger(row.revision) || Number(row.revision) < 0 ||
      (row.cue !== 'idle' && row.cue !== 'encounter' && row.cue !== 'outfit') ||
      !Number.isSafeInteger(row.occupiedSeats) || Number(row.occupiedSeats) < 0 ||
      Number(row.occupiedSeats) > 4) throw Error('Invalid fixture')
  return { modeLabel: row.mode === 'classic' ? 'Classic Solo' : 'Expedition',
    revision: Number(row.revision), cue: row.cue as VoyageFixture['cue'],
    occupiedSeats: Number(row.occupiedSeats),
    animateStars: !reducedMotion, animateCue: !reducedMotion && row.cue !== 'idle',
    cameraMotion: false as const }
}
