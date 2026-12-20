// Engine-independent v1 wire contract. All incoming values are untrusted JSON.
import { parseSky } from './sky.ts'
import type { SkySpec } from './sky.ts'
export const SCHEMA_VERSION = 1 as const
export type Vec3 = [number, number, number]
export type Quaternion = [number, number, number, number]
export type Pose = { position: Vec3; rotation: Quaternion }
export type Transform = Pose & { scale: Vec3 }
export type AssetRef = { id: string; revision: number }
export type SceneObject = {
  id: string
  kind: 'prop' | 'character'
  asset: AssetRef | null
  characterId: number | null
  transform: Transform
  collision: boolean
  interaction: 'none' | 'inspect' | 'move'
}
export type RoomAccess = { ownerId: number; editors: number[]; viewers: number[] }
export type Scene = {
  spawn: Pose
  /** `sky` is optional and additive (sky.ts); `background` stays the fallback. */
  environment: { background: string; ambient: number; sky?: SkySpec }
  lights: { id: string; position: Vec3; color: string; intensity: number }[]
  objects: SceneObject[]
}
export type RoomDraft = {
  schemaVersion: 1
  roomId: string
  locationId: number
  name: string
  access: RoomAccess
  scene: Scene
}
export type Snapshot = RoomDraft & {
  revision: number
  parentRevision: number | null
  authoredBy: number
  createdAt: string
}
export type RevisionInput = {
  baseRevision: number
  name: string
  access: RoomAccess
  scene: Scene
}
export type Reference = { kind: 'location' | 'character'; id: number } |
  { kind: 'asset'; id: string; revision: number }

export class SceneError extends Error {
  readonly code: 'invalid' | 'forbidden' | 'conflict' | 'not-found' | 'corrupt'
  constructor(code: SceneError['code'], message: string) {
    super(message)
    this.name = 'SceneError'
    this.code = code
  }
}
function invalid(message: string): never { throw new SceneError('invalid', message) }
function object(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid('Expected a plain object')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== fields.length ||
      fields.some(key => !Object.hasOwn(row, key))) invalid('Missing or unknown fields')
  return row
}
function integer(value: unknown, min = 1): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) invalid('Invalid integer')
  return value
}
function number(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid('Number outside bounds')
  return value
}
function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max || !value.trim() ||
      /[\u0000-\u001f\u007f]/.test(value)) invalid('Invalid text')
  return value.trim()
}
function identifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value)) invalid('Invalid identifier')
  return value
}
export function roomIdentifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) invalid('Invalid room UUID')
  return value
}
function array<T>(value: unknown, limit: number, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > limit) invalid('Invalid array length')
  return Array.from(value, parse)
}
function unique<T>(values: T[]): T[] {
  if (new Set(values).size !== values.length) invalid('Duplicate IDs')
  return values
}
function vec(value: unknown, min: number, max: number): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) invalid('Expected three coordinates')
  return Array.from(value, x => number(x, min, max)) as Vec3
}
function quaternion(value: unknown): Quaternion {
  if (!Array.isArray(value) || value.length !== 4) invalid('Expected quaternion')
  const q = Array.from(value, x => number(x, -1, 1)) as Quaternion
  if (Math.abs(Math.hypot(...q) - 1) > 0.001) invalid('Quaternion must be normalized')
  return q
}
function pose(value: unknown): Pose {
  const p = object(value, ['position', 'rotation'])
  return { position: vec(p.position, -1000, 1000), rotation: quaternion(p.rotation) }
}
function transform(value: unknown): Transform {
  const t = object(value, ['position', 'rotation', 'scale'])
  return { position: vec(t.position, -1000, 1000), rotation: quaternion(t.rotation), scale: vec(t.scale, 0.01, 100) }
}
function asset(value: unknown): AssetRef {
  const a = object(value, ['id', 'revision'])
  return { id: identifier(a.id), revision: integer(a.revision) }
}
function color(value: unknown): string {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) invalid('Expected RGB hex color')
  return value.toLowerCase()
}
function sceneObject(value: unknown): SceneObject {
  const o = object(value, ['id', 'kind', 'asset', 'characterId', 'transform', 'collision', 'interaction'])
  if (o.kind !== 'prop' && o.kind !== 'character') invalid('Unknown object kind')
  if (typeof o.collision !== 'boolean') invalid('Invalid collision flag')
  if (o.interaction !== 'none' && o.interaction !== 'inspect' && o.interaction !== 'move') invalid('Unknown interaction')
  if (o.kind === 'prop' && (o.asset === null || o.characterId !== null)) invalid('Prop needs asset, not character')
  if (o.kind === 'character' && o.characterId === null) invalid('Character requires catalog ID')
  return { id: identifier(o.id), kind: o.kind, asset: o.asset === null ? null : asset(o.asset),
    characterId: o.characterId === null ? null : integer(o.characterId),
    transform: transform(o.transform), collision: o.collision, interaction: o.interaction }
}
export function parseScene(value: unknown): Scene {
  const s = object(value, ['spawn', 'environment', 'lights', 'objects'])
  const withSky = !!s.environment && typeof s.environment === 'object' && Object.hasOwn(s.environment, 'sky')
  const env = object(s.environment, withSky ? ['background', 'ambient', 'sky'] : ['background', 'ambient'])
  // A sky from a newer contract parses to undefined and is dropped: the background colour stands in.
  const sky = withSky ? parseSky(env.sky, invalid) : undefined
  const lights = array(s.lights, 16, value => {
    const l = object(value, ['id', 'position', 'color', 'intensity'])
    return { id: identifier(l.id), position: vec(l.position, -1000, 1000),
      color: color(l.color), intensity: number(l.intensity, 0, 10) }
  })
  const objects = array(s.objects, 256, sceneObject)
  unique([...lights.map(l => l.id), ...objects.map(o => o.id)])
  return { spawn: pose(s.spawn), environment: { background: color(env.background), ambient: number(env.ambient, 0, 2), ...(sky ? { sky } : {}) }, lights, objects }
}
export function parseAccess(value: unknown): RoomAccess {
  const a = object(value, ['ownerId', 'editors', 'viewers'])
  const ownerId = integer(a.ownerId)
  const editors = array(a.editors, 128, x => integer(x))
  const viewers = array(a.viewers, 128, x => integer(x))
  unique([ownerId, ...editors, ...viewers])
  return { ownerId, editors, viewers }
}
function draftFields(row: Record<string, unknown>): RoomDraft {
  if (row.schemaVersion !== SCHEMA_VERSION) invalid('Unsupported schema version')
  return { schemaVersion: SCHEMA_VERSION, roomId: roomIdentifier(row.roomId),
    locationId: integer(row.locationId), name: text(row.name, 120),
    access: parseAccess(row.access), scene: parseScene(row.scene) }
}
const DRAFT_FIELDS = ['schemaVersion', 'roomId', 'locationId', 'name', 'access', 'scene']
export function parseDraft(value: unknown): RoomDraft { return draftFields(object(value, DRAFT_FIELDS)) }
export function parseSnapshot(value: unknown): Snapshot {
  const row = object(value, [...DRAFT_FIELDS, 'revision', 'parentRevision', 'authoredBy', 'createdAt'])
  const revision = integer(row.revision)
  const parentRevision = row.parentRevision === null ? null : integer(row.parentRevision)
  if (parentRevision !== (revision === 1 ? null : revision - 1)) invalid('Broken revision chain')
  const createdAt = row.createdAt
  if (typeof createdAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(createdAt) ||
      !Number.isFinite(Date.parse(createdAt)) || new Date(createdAt).toISOString() !== createdAt) invalid('Invalid UTC timestamp')
  return { ...draftFields(row), revision, parentRevision, authoredBy: integer(row.authoredBy), createdAt }
}
export function parseRevision(value: unknown): RevisionInput {
  const row = object(value, ['baseRevision', 'name', 'access', 'scene'])
  return { baseRevision: integer(row.baseRevision), name: text(row.name, 120), access: parseAccess(row.access), scene: parseScene(row.scene) }
}
export function roomRole(access: RoomAccess, actor: number): 'owner' | 'editor' | 'viewer' | null {
  integer(actor)
  if (actor === access.ownerId) return 'owner'
  if (access.editors.includes(actor)) return 'editor'
  if (access.viewers.includes(actor)) return 'viewer'
  return null
}
export function references(room: RoomDraft): Reference[] {
  const refs: Reference[] = [{ kind: 'location', id: room.locationId }]
  for (const o of room.scene.objects) {
    if (o.characterId !== null) refs.push({ kind: 'character', id: o.characterId })
    if (o.asset) refs.push({ kind: 'asset', ...o.asset })
  }
  return [...new Map(refs.map(ref => [JSON.stringify(ref), ref])).values()]
}
