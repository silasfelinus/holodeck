import { parseScene, roomIdentifier, SceneError } from './index.ts'
import type { AssetRef, Pose, Scene, Vec3 } from './index.ts'

// Semantic modules are independent of visual layout and never grant permissions.
export const HUB_CAPABILITIES = [
  'travel', 'workstation', 'social-seat', 'exhibit', 'settings-exit',
  'large-screen', 'avatar-mirror', 'tablet',
] as const
export type HubCapability = typeof HUB_CAPABILITIES[number]
export type Bounds = { min: Vec3; max: Vec3 }
export type SemanticAnchor = { capability: HubCapability; pose: Pose }
export type Manifestation = {
  schemaVersion: 1
  roomId: string
  id: string
  revision: number
  styleKit: { id: string; revision: number }
  scene: Scene
  navigation: Bounds[]
  obstacles: Bounds[]
  fallback: Pose
  anchors: SemanticAnchor[]
}
export type InstanceBinding = {
  roomId: string
  instanceId: string
  roomRevision: number
  manifestationId: string
  manifestationRevision: number
}
const CLEARANCE = 0.35
const HEIGHT = 1.8
function invalid(message: string): never { throw new SceneError('invalid', message) }
function exact(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid('Expected plain object')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== fields.length ||
      fields.some(key => !Object.hasOwn(row, key))) invalid('Missing or unknown manifestation fields')
  return row
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value)) invalid('Invalid identifier')
  return value
}
function revision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) invalid('Invalid revision')
  return value
}
function items<T>(value: unknown, limit: number, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > limit) invalid('Invalid manifestation array')
  return Array.from(value, parse)
}
function coordinates(value: unknown): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) invalid('Expected three coordinates')
  return Array.from(value, n => {
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1000) invalid('Invalid coordinate')
    return n
  }) as Vec3
}
function bounds(value: unknown): Bounds {
  const b = exact(value, ['min', 'max'])
  const min = coordinates(b.min)
  const max = coordinates(b.max)
  if (min.some((v, i) => v >= max[i]!)) invalid('Empty or inverted bounds')
  return { min, max }
}
function pose(value: unknown): Pose {
  // Use the established scene pose parser rather than diverging on quaternion rules.
  return parseScene({
    spawn: value, environment: { background: '#000000', ambient: 0 }, lights: [], objects: [],
  }).spawn
}
function safe(p: Pose, navigation: Bounds[], obstacles: Bounds[]): boolean {
  const [x, y, z] = p.position
  const min: Vec3 = [x - CLEARANCE, y, z - CLEARANCE]
  const max: Vec3 = [x + CLEARANCE, y + HEIGHT, z + CLEARANCE]
  // v1 anchors stand on the floor of an authored navigable volume. No inferred
  // stairs, slopes or paths through arbitrary mesh bounds.
  return navigation.some(b => Math.abs(y - b.min[1]) < 0.01 &&
    min.every((v, i) => v >= b.min[i]! - (i === 1 ? 0.01 : 0)) &&
    max.every((v, i) => v <= b.max[i]!)) &&
    !obstacles.some(b => min.every((v, i) => v < b.max[i]! && max[i]! > b.min[i]!))
}
export function parseManifestation(value: unknown): Manifestation {
  const m = exact(value, ['schemaVersion', 'roomId', 'id', 'revision', 'styleKit',
    'scene', 'navigation', 'obstacles', 'fallback', 'anchors'])
  if (m.schemaVersion !== 1) invalid('Unsupported manifestation schema')
  const kit = exact(m.styleKit, ['id', 'revision'])
  const scene = parseScene(m.scene)
  const navigation = items(m.navigation, 64, bounds)
  const obstacles = items(m.obstacles, 256, bounds)
  const fallback = pose(m.fallback)
  const anchors = items(m.anchors, HUB_CAPABILITIES.length, value => {
    const a = exact(value, ['capability', 'pose'])
    if (!HUB_CAPABILITIES.includes(a.capability as HubCapability)) invalid('Unknown semantic capability')
    return { capability: a.capability as HubCapability, pose: pose(a.pose) }
  })
  if (new Set(anchors.map(a => a.capability)).size !== HUB_CAPABILITIES.length) {
    invalid('Each required hub capability must have exactly one primary anchor')
  }
  if (![scene.spawn, fallback, ...anchors.map(a => a.pose)].every(p => safe(p, navigation, obstacles))) {
    invalid('Spawn, fallback or anchor lacks authored clearance')
  }
  return {
    schemaVersion: 1, roomId: roomIdentifier(m.roomId), id: id(m.id), revision: revision(m.revision),
    styleKit: { id: id(kit.id), revision: revision(kit.revision) },
    scene, navigation, obstacles, fallback, anchors,
  }
}
// The caller must use the existing authenticated catalog authority for each actor.
// Parsing a reference alone is not proof of access, delivery or license.
export async function authorizeManifestationAssets(
  manifestation: Manifestation, authorize: (asset: AssetRef) => Promise<boolean>,
): Promise<void> {
  const checked = parseManifestation(manifestation)
  const refs = new Map<string, AssetRef>()
  for (const o of checked.scene.objects) {
    if (o.asset) refs.set(JSON.stringify(o.asset), o.asset)
  }
  for (const ref of refs.values()) {
    if (await authorize(ref) !== true) throw new SceneError('forbidden', 'Manifestation asset not authorized')
  }
}
export function parseInstanceBinding(value: unknown): InstanceBinding {
  const b = exact(value, ['roomId', 'instanceId', 'roomRevision', 'manifestationId', 'manifestationRevision'])
  return {
    roomId: roomIdentifier(b.roomId), instanceId: id(b.instanceId), roomRevision: revision(b.roomRevision),
    manifestationId: id(b.manifestationId), manifestationRevision: revision(b.manifestationRevision),
  }
}
// A private preference is never an instance binding. Only server-authorized
// current bindings may be passed as 'authoritative'. No membership is granted.
export function requireCurrentInstance(
  authoritative: InstanceBinding, observed: unknown, manifestation: Manifestation,
): void {
  const expected = parseInstanceBinding(authoritative)
  const actual = parseInstanceBinding(observed)
  const m = parseManifestation(manifestation)
  if (Object.keys(expected).some(key => expected[key as keyof InstanceBinding] !== actual[key as keyof InstanceBinding]) ||
      m.roomId !== expected.roomId || m.id !== expected.manifestationId ||
      m.revision !== expected.manifestationRevision) {
    throw new SceneError('conflict', 'Instance or manifestation revision changed')
  }
}
