// Independent adapter for the audited CC0 Eidoverse transform convention.
// This is not a log reader, identity bridge, or network implementation.
import type { Transform, Vec3, Quaternion } from '../scene-protocol/index.ts'

export const EIDOVERSE_SPEC_PIN = {
  repository: 'anima-research/eidoverse-worlds',
  commit: '785b44f687f52a3e5a8a8a86b10737546b17cc5e',
  dialect: 'eidoverse-log',
  version: 4,
} as const

export type EidoRootTransform = { pos: Vec3; q: Quaternion; scale: Vec3 }
const fail = (): never => { throw Error('Unsupported or malformed root transform') }

function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return fail()
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row, k))) return fail()
  return row
}
function vector(value: unknown, length: number, min: number, max: number): number[] {
  if (!Array.isArray(value) || value.length !== length) return fail()
  return Array.from(value, n => {
    if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) return fail()
    // Canonicalize negative zero before any future Eidoverse serialization.
    return n === 0 ? 0 : n
  })
}
function checked(pos: unknown, q: unknown, scale: unknown): EidoRootTransform {
  const rotation = vector(q, 4, -1, 1)
  const norm = Math.hypot(...rotation)
  if (Math.abs(norm - 1) > 0.001) return fail()
  return { pos: vector(pos, 3, -1000, 1000) as Vec3,
    q: rotation.map(n => n === 0 ? 0 : n / norm) as Quaternion,
    scale: vector(scale, 3, 0.01, 100) as Vec3 }
}

// Both wire conventions are right-handed, Y-up, metres, xyzw quaternion.
// Babylon's existing handedness conversion belongs at its rendering edge.
export function toEidoRootTransform(value: Transform): EidoRootTransform {
  const row = exact(value, ['position', 'rotation', 'scale'])
  return checked(row.position, row.rotation, row.scale)
}

// Parent-local transforms cannot be silently flattened, particularly when
// nonuniform scale creates shear. The caller must prove root membership.
export function fromEidoRootTransform(value: unknown, parent: null): Transform {
  if (parent !== null) return fail()
  const row = exact(value, ['pos', 'q', 'scale'])
  const mapped = checked(row.pos, row.q, row.scale)
  return { position: mapped.pos, rotation: mapped.q, scale: mapped.scale }
}
