// Characters somebody made in Animator Studio on Kind Robots and sent here. A room keeps only a
// reference; Kind Robots keeps the model, and lets go of it when its maker takes it out.
import type { AssetRef, Quaternion, Vec3 } from './index.ts'

export type BuiltCharacter = { id: string; name: string }
/** Where one stands: its feet, in the room's metres, and the way it faces. */
export type CastSpot = { position: Vec3; yaw: number }
export type CastCommand =
  | { action: 'list' }
  | { action: 'place'; id: string; spot: CastSpot }
  | { action: 'move'; objectId: string; spot: CastSpot }
  | { action: 'remove'; objectId: string }

export const MAX_BUILT_BYTES = 2 * 1024 * 1024
/** Each is about twelve thousand triangles, so a headset can draw this many beside the room itself. */
export const MAX_CAST = 6
const ID = /^[a-f0-9]{16}$/, OBJECT = /^built-[0-9a-f-]{36}$/

export const builtReference = (owner: number, id: string): AssetRef => ({ id: `built-${owner}-${id}`, revision: 1 })
export function parseBuiltReference(ref: AssetRef | null | undefined): { owner: number; id: string } | null {
  const match = ref && ref.revision === 1 ? /^built-([1-9]\d{0,9})-([a-f0-9]{16})$/.exec(ref.id) : null
  return match && { owner: Number(match[1]), id: match[2]! }
}
export const spotRotation = (yaw: number): Quaternion => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]

const named = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 60 && !/[\u0000-\u001f\u007f]/.test(value)
export function parseBuiltCharacters(value: unknown): BuiltCharacter[] {
  if (!Array.isArray(value) || value.length > 100) throw Error('Invalid characters')
  return value.map(row => {
    if (!ID.test(String(row?.id)) || !named(row.name)) throw Error('Invalid character')
    return { id: String(row.id), name: row.name }
  })
}
/** Kind Robots lists every character of an account; only those that were sent are for here. */
export const sentCharacters = (value: unknown): BuiltCharacter[] =>
  parseBuiltCharacters(Array.isArray(value) ? value.filter(row => row?.holodeck === 'in' || row?.holodeck === 'behind') : value)

function spot(value: unknown): CastSpot {
  const row = value as Partial<CastSpot> | null
  const at = row?.position, near = (n: unknown, most: number) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= most
  if (!Array.isArray(at) || at.length !== 3 || !at.every(n => near(n, 1000)) || !near(row!.yaw, 7)) throw Error('Invalid spot')
  return { position: [at[0]!, at[1]!, at[2]!], yaw: row!.yaw! }
}
/** What the tablet may ask, without the room revision that comes with it. */
export function parseCastCommand(value: Record<string, unknown>): CastCommand {
  const keys = Object.keys(value).sort().join()
  if (value.action === 'list' && keys === 'action') return { action: 'list' }
  if (value.action === 'place' && keys === 'action,id,spot' && ID.test(String(value.id))) return { action: 'place', id: String(value.id), spot: spot(value.spot) }
  if (OBJECT.test(String(value.objectId))) {
    const objectId = String(value.objectId)
    if (value.action === 'move' && keys === 'action,objectId,spot') return { action: 'move', objectId, spot: spot(value.spot) }
    if (value.action === 'remove' && keys === 'action,objectId') return { action: 'remove', objectId }
  }
  throw Error('Unknown request')
}
