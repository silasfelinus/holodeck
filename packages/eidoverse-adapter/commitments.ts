// Independent implementation of pinned CC0 protocol §12 and RFC 8785.
// Hash primitives only: the caller still validates envelopes, genesis,
// sequence, signatures, redaction authorization, features and fold semantics.
import { createHash } from 'node:crypto'
import { SceneError } from '../scene-protocol/index.ts'
import { parseLogLine } from './strict-json.ts'
import type { LogJson } from './strict-json.ts'

type Row = { [key: string]: LogJson }
const HEX = /^[a-f0-9]{64}$/
export const EMPTY_LOG_HEAD = '0'.repeat(64)
const invalid = (): never => { throw new SceneError('invalid', 'Invalid Eidoverse commitment or skeleton') }
const digest = (value: string | Uint8Array) => createHash('sha256').update(value).digest()

// Input always comes from the strict parser, or a projection of its values.
// JS string ordering is UTF-16 code-unit order, not locale or numeric order.
// Emit member names directly: JSON.stringify(object) would reorder integer keys.
function canonical(value: LogJson): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  return '{' + Object.keys(value).sort().map(k =>
    JSON.stringify(k) + ':' + canonical(value[k]!)).join(',') + '}'
}
export function canonicalLogLine(bytes: Uint8Array): string {
  return canonical(parseLogLine(bytes))
}
function row(value: LogJson | undefined): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  return value
}
function copy(value: Row): Row {
  return Object.assign(Object.create(null), value)
}
function salt(value: LogJson | undefined): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return invalid()
  const raw = Buffer.from(value, 'base64url')
  if (raw.length < 16 || raw.toString('base64url') !== value) return invalid()
  return value
}
function hex(value: LogJson | undefined): string {
  if (typeof value !== 'string' || !HEX.test(value)) return invalid()
  return value
}
function commitment(s: LogJson | undefined, value: LogJson): string {
  return createHash('sha256').update(salt(s), 'utf8').update(canonical(value), 'utf8').digest('hex')
}
function setSkeleton(input: Row, batch: boolean): Row {
  const common = batch ? ['op', 'id', 'comp'] : ['id', 'comp']
  if (typeof input.id !== 'string' || typeof input.comp !== 'string') return invalid()
  const redacted = Object.hasOwn(input, 'commitment')
  const fields = [...common, ...(redacted ? ['commitment'] : ['value', 'salt'])]
  if (Object.keys(input).length !== fields.length || fields.some(k => !Object.hasOwn(input, k))) return invalid()
  const out = copy(input)
  out.commitment = redacted ? hex(input.commitment) : commitment(input.salt, input.value!)
  delete out.value
  delete out.salt
  return out
}
function bodySkeleton(input: Row): Row {
  if (Object.hasOwn(input, 'commitment')) {
    if (Object.keys(input).length !== 1) return invalid()
    return { commitment: hex(input.commitment) }
  }
  // Unsalted or refused request bodies are not assigned an invented hash.
  // This deliberately restricted adapter refuses such bodies pending policy.
  const out = copy(input)
  delete out.salt
  return { commitment: commitment(input.salt, out) }
}
function skeleton(bytes: Uint8Array): Row {
  const entry = row(parseLogLine(bytes))
  const out = copy(entry)
  delete out.head
  delete out.sig
  const body = row(entry.body)
  switch (entry.kind) {
    case 'genesis':
    case 'redaction':
      return out
    case 'request':
    case 'say':
    case 'physics':
      out.body = bodySkeleton(body)
      return out
    case 'change':
      switch (entry.op) {
        case 'set':
          out.body = setSkeleton(body, false)
          return out
        case 'create':
        case 'delete':
          return out
        case 'batch': {
          if (!Array.isArray(body.ops)) return invalid()
          const batch = copy(body)
          batch.ops = body.ops.map(value => {
            const op = row(value)
            if (op.op === 'set') return setSkeleton(op, true)
            if (op.op === 'create' || op.op === 'delete') return op
            return invalid()
          })
          out.body = batch
          return out
        }
        default: return invalid()
      }
    // Reserved governance and unknown kinds cannot be hashed by this subset.
    default: return invalid()
  }
}
export function canonicalEntrySkeleton(bytes: Uint8Array): string {
  return canonical(skeleton(bytes))
}
// Computes a candidate chain link; never establishes authority by itself.
export function computeLogHead(previous: string, bytes: Uint8Array): string {
  const prior = Buffer.from(hex(previous), 'hex')
  return digest(Buffer.concat([prior, digest(canonicalEntrySkeleton(bytes))])).toString('hex')
}
