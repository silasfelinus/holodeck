// Ephemeral, room-scoped pose data. Never written to the scene store.
import type { Pose, Vec3, Quaternion } from './index.ts'
import { parsePlayerAppearance } from './player-appearance.ts'
import type { PlayerAppearance } from './player-appearance.ts'

export type PlayerPose = { mode: 'desktop' | 'xr'; head: Pose; left: Pose | null; right: Pose | null }
export type PoseUpdate = { type: 'pose'; revision: number; sequence: number; pose: PlayerPose }
export type PresenceFrame = { type: 'presence'; revision: number; self: string;
  players: { id: string; sequence: number; pose: PlayerPose; appearance?: PlayerAppearance }[] }

function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) {
    throw new Error('Invalid presence payload')
  }
  return value as Record<string, unknown>
}
function positive(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Error('Invalid sequence')
  return value
}
function tuple(value: unknown, count: number, limit: number): number[] {
  if (!Array.isArray(value) || value.length !== count ||
      value.some(n => typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > limit)) {
    throw new Error('Invalid coordinates')
  }
  return value as number[]
}
/** Metres from the middle of everything that somebody can be: each place stands in a stretch of its own, and the music worlds more than a kilometre off. */
export const FARTHEST = 5000
function pose(value: unknown): Pose {
  const row = object(value, ['position', 'rotation'])
  const p = tuple(row.position, 3, FARTHEST) as Vec3
  const q = tuple(row.rotation, 4, 1) as Quaternion
  if (Math.abs(Math.hypot(...q) - 1) > 0.001) throw new Error('Invalid rotation')
  return { position: [...p], rotation: [...q] }
}
function player(value: unknown): PlayerPose {
  const row = object(value, ['mode', 'head', 'left', 'right'])
  if (row.mode !== 'desktop' && row.mode !== 'xr') throw new Error('Invalid mode')
  if (row.mode === 'desktop' && (row.left !== null || row.right !== null)) throw new Error('Desktop hands not supported')
  return { mode: row.mode, head: pose(row.head),
    left: row.left === null ? null : pose(row.left),
    right: row.right === null ? null : pose(row.right) }
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{32}$/.test(value)) throw new Error('Invalid peer ID')
  return value
}
export function parsePoseUpdate(value: unknown): PoseUpdate {
  const row = object(value, ['type', 'revision', 'sequence', 'pose'])
  if (row.type !== 'pose') throw new Error('Invalid update')
  return { type: 'pose', revision: positive(row.revision), sequence: positive(row.sequence), pose: player(row.pose) }
}
export function parsePresenceFrame(value: unknown): PresenceFrame {
  const row = object(value, ['type', 'revision', 'self', 'players'])
  if (row.type !== 'presence' || !Array.isArray(row.players) || row.players.length > 127) throw new Error('Invalid presence frame')
  const self = id(row.self)
  const players = row.players.map(value => {
    const hasAppearance = !!value && typeof value === 'object' && Object.hasOwn(value, 'appearance')
    const p = object(value, hasAppearance ? ['id', 'sequence', 'pose', 'appearance'] : ['id', 'sequence', 'pose'])
    return { id: id(p.id), sequence: positive(p.sequence), pose: player(p.pose),
      ...(hasAppearance ? { appearance: parsePlayerAppearance(p.appearance) } : {}) }
  })
  const ids = players.map(p => p.id)
  if (ids.includes(self) || new Set(ids).size !== ids.length) throw new Error('Duplicate presence identity')
  return { type: 'presence', revision: positive(row.revision), self, players }
}
