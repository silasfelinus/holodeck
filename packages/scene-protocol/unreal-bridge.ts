// Private authoring adapter; the existing room store remains authoritative.
// World transforms are intentional: UE attachment metadata is not a second scene graph.
import { createHash } from 'node:crypto'
import { parseScene, parseSnapshot, SceneError } from './index.ts'
import type { Pose, Scene, Snapshot, Transform, Vec3 } from './index.ts'
import { parseManifestation } from './manifestation.ts'
import type { Bounds, Manifestation } from './manifestation.ts'

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type Attachment = { entityId: string; parentId: string | null; opaque: Json }
type Level = {
  scene: Scene
  variant: null | Pick<Manifestation, 'navigation' | 'obstacles' | 'anchors' | 'fallback'>
  attachments: Attachment[]
}
export type UnrealBridge = {
  schemaVersion: 1
  roomId: string
  roomRevision: number
  manifestation: null | { id: string; revision: number }
  baseHash: string
  level: Level
}
function fail(message: string): never {
  throw new SceneError('invalid', message)
}

// Canonical right-handed metres (+Y up, -Z forward) to UE left-handed cm
// (+X forward, +Y right, +Z up). Quaternion vector is axial: det(B) * B.
export const toUnrealPosition = ([x, y, z]: Vec3): Vec3 => [-100 * z, 100 * x, 100 * y]
function components(v: unknown, n: number): void {
  if (!Array.isArray(v) || v.length !== n ||
      Array.from(v).some(x => typeof x !== 'number' || !Number.isFinite(x))) fail('Invalid transform components')
}
export function fromUnrealPosition(v: Vec3): Vec3 {
  components(v, 3)
  const [x, y, z] = v
  return [y / 100, z / 100, -x / 100]
}
export function toUnrealPose(pose: Pose): Pose {
  const [x, y, z, w] = pose.rotation
  return { position: toUnrealPosition(pose.position), rotation: [z, -x, -y, w] }
}
export function fromUnrealPose(pose: Pose): Pose {
  components(pose.rotation, 4)
  const [x, y, z, w] = pose.rotation
  return { position: fromUnrealPosition(pose.position), rotation: [-y, -z, x, w] }
}
export function toUnrealTransform(t: Transform): Transform {
  const [x, y, z] = t.scale
  return { ...toUnrealPose(t), scale: [z, x, y] }
}
export function fromUnrealTransform(t: Transform): Transform {
  components(t.scale, 3)
  const [x, y, z] = t.scale
  return { ...fromUnrealPose(t), scale: [y, z, x] }
}
function mapScene(s: Scene, forward: boolean): Scene {
  const pose = forward ? toUnrealPose : fromUnrealPose
  const position = forward ? toUnrealPosition : fromUnrealPosition
  const transform = forward ? toUnrealTransform : fromUnrealTransform
  return {
    spawn: pose(s.spawn),
    environment: structuredClone(s.environment),
    lights: s.lights.map(l => ({ ...l, position: position(l.position) })),
    objects: s.objects.map(o => ({ ...structuredClone(o), transform: transform(o.transform) })),
  }
}
function mapBounds(b: Bounds, forward: boolean): Bounds {
  const p = forward ? toUnrealPosition : fromUnrealPosition
  const a = p(b.min), c = p(b.max)
  return {
    min: a.map((v, i) => Math.min(v, c[i]!)) as Vec3,
    max: a.map((v, i) => Math.max(v, c[i]!)) as Vec3,
  }
}
function mapVariant(v: NonNullable<Level['variant']>, forward: boolean): NonNullable<Level['variant']> {
  const pose = forward ? toUnrealPose : fromUnrealPose
  return {
    navigation: v.navigation.map(b => mapBounds(b, forward)),
    obstacles: v.obstacles.map(b => mapBounds(b, forward)),
    fallback: pose(v.fallback),
    anchors: v.anchors.map(a => ({ capability: a.capability, pose: pose(a.pose) })),
  }
}
function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  const row = v as Record<string, unknown>
  return '{' + Object.keys(row).sort().map(k => JSON.stringify(k) + ':' + canonical(row[k])).join(',') + '}'
}
function base(snapshot: Snapshot, variant: Manifestation | null) {
  return createHash('sha256').update(canonical({ snapshot, variant })).digest('hex')
}
function checkedVariant(snapshot: Snapshot, variant: Manifestation | null) {
  if (variant === null) return null
  const m = parseManifestation(variant)
  if (m.roomId !== snapshot.roomId) fail('Manifestation room mismatch')
  return m
}
function checkAttachments(value: Attachment[], scene: Scene): Attachment[] {
  if (!Array.isArray(value) || value.length > 256) fail('Invalid attachment count')
  const ids = new Set(scene.objects.map(o => o.id))
  const parents = new Map<string, string | null>()
  let bytes = 0
  function json(v: unknown, depth = 0): void {
    if (depth > 12) fail('Opaque metadata exceeds depth budget')
    if (v === null || typeof v === 'boolean' || typeof v === 'string' ||
        (typeof v === 'number' && Number.isFinite(v))) {
      bytes += JSON.stringify(v).length
    } else if (Array.isArray(v)) {
      bytes += v.length + 2
      for (const item of v) json(item, depth + 1)
    } else if (v && typeof v === 'object' &&
        [Object.prototype, null].includes(Object.getPrototypeOf(v))) {
      for (const [key, item] of Object.entries(v)) {
        bytes += key.length + 4
        json(item, depth + 1)
      }
    } else fail('Opaque metadata must be JSON')
    if (bytes > 65536) fail('Opaque metadata exceeds byte budget')
  }
  for (const a of value) {
    if (!a || !ids.has(a.entityId) || parents.has(a.entityId) ||
        (a.parentId !== null && !ids.has(a.parentId))) fail('Invalid attachment identity')
    json(a.opaque)
    parents.set(a.entityId, a.parentId)
  }
  for (const id of parents.keys()) {
    const visited = new Set<string>()
    let at: string | null = id
    while (at !== null) {
      if (visited.has(at)) fail('Attachment cycle')
      visited.add(at)
      at = parents.get(at) ?? null
    }
  }
  return structuredClone(value)
}

// Called with a snapshot already authorized by the existing room service.
export function openUnrealBridge(snapshot: Snapshot, variant: Manifestation | null = null,
    attachments: Attachment[] = []): UnrealBridge {
  const s = parseSnapshot(snapshot)
  const m = checkedVariant(s, variant)
  const scene = m?.scene ?? s.scene
  return {
    schemaVersion: 1, roomId: s.roomId, roomRevision: s.revision,
    manifestation: m ? { id: m.id, revision: m.revision } : null,
    baseHash: base(s, m),
    level: {
      scene: mapScene(scene, true),
      variant: m ? mapVariant(m, true) : null,
      attachments: checkAttachments(attachments, scene),
    },
  }
}

// Stage only; the caller must fetch current authorized revisions and use the
// existing store's CAS + asset authorization before publishing. Opaque editor
// metadata is returned separately and is never interpreted by the runtime.
export function stageUnrealBridge(edit: UnrealBridge, current: Snapshot,
    variant: Manifestation | null = null) {
  const s = parseSnapshot(current)
  const m = checkedVariant(s, variant)
  if (edit.schemaVersion !== 1 || edit.roomId !== s.roomId) fail('Invalid bridge identity')
  if (edit.roomRevision !== s.revision || edit.baseHash !== base(s, m) ||
      edit.manifestation?.id !== m?.id || edit.manifestation?.revision !== m?.revision) {
    throw new SceneError('conflict', 'Bridge base revision changed')
  }
  if ((edit.level.variant === null) !== (m === null)) fail('Invalid bridge variant')
  const scene = parseScene(mapScene(edit.level.scene, false))
  // Avoid float noise from centimetre conversion on an unchanged editor pose.
  const previous = m?.scene ?? s.scene
  const original = mapScene(previous, true)
  const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)
  if (same(edit.level.scene.spawn, original.spawn)) scene.spawn = previous.spawn
  for (const o of scene.objects) {
    const prior = previous.objects.find(x => x.id === o.id)
    const ue = edit.level.scene.objects.find(x => x.id === o.id)!
    if (prior && same(ue.transform, toUnrealTransform(prior.transform))) o.transform = prior.transform
  }
  for (const l of scene.lights) {
    const prior = previous.lights.find(x => x.id === l.id)
    const ue = edit.level.scene.lights.find(x => x.id === l.id)!
    if (prior && same(ue.position, toUnrealPosition(prior.position))) l.position = prior.position
  }
  const attachments = checkAttachments(edit.level.attachments, scene)
  const manifestation = m && edit.level.variant ? parseManifestation({
    ...m, revision: m.revision + 1, scene,
    ...(same(edit.level.variant, mapVariant(m, true)) ? {
      navigation: m.navigation, obstacles: m.obstacles, anchors: m.anchors, fallback: m.fallback,
    } : mapVariant(edit.level.variant, false)),
  }) : null
  const before = new Map((m?.scene ?? s.scene).objects.map(o => [o.id, o]))
  const after = new Map(scene.objects.map(o => [o.id, o]))
  const changed = [...after.keys()].filter(id => before.has(id) &&
    canonical(before.get(id)) !== canonical(after.get(id)))
  return {
    roomRevision: s.revision,
    revision: m ? null : { baseRevision: s.revision, name: s.name, access: s.access, scene },
    manifestation, attachments,
    diff: {
      added: [...after.keys()].filter(id => !before.has(id)),
      removed: [...before.keys()].filter(id => !after.has(id)),
      changed,
    },
  }
}
