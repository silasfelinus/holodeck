// Server-side integration boundary. This is not an Eidoverse wire protocol,
// account federation, chain reader or transport. No network calls here.
import { createPublicKey, verify } from 'node:crypto'
import { parseAccess, roomIdentifier, roomRole, SceneError } from '../scene-protocol/index.ts'
import type { RoomAccess } from '../scene-protocol/index.ts'
import type { Principal } from '../kr-adapter/index.ts'
import { EIDOVERSE_SPEC_PIN } from './transform.ts'

export type SignedHead = { world: string; seq: number; head: string; sig: string }
export type Checkpoint = { world: string; seq: number; head: string }
export interface CheckpointStore {
  read(): Promise<Checkpoint | null>
  compareAndAdvance(expected: Checkpoint | null, next: Checkpoint): Promise<void>
}
export type WorldDescriptor = {
  dialect: string; v: number; requires: string[]; checkpoint: Checkpoint
}
export type RoomWorldBinding = {
  roomId: string; world: string; sequencerKey: string
  // Configuration, never a client-selected runtime mode.
  authority: 'native' | 'eidoverse'
}
export type SessionScope = {
  roomId: string; world: string; intent: 'read' | 'write'
}
export type Admission = {
  roomId: string; world: string; participant: string
  intent: 'read' | 'write'; checkpoint: Checkpoint
}
export type BoundaryDependencies = {
  // Mandatory trusted checkpoint store, scoped to this room/world/key binding.
  checkpoints: CheckpointStore
  // Only these first two functions receive the Kind Robots bearer.
  identify(bearer: string): Promise<Principal | null>
  currentAccess(bearer: string, roomId: string): Promise<RoomAccess | null>
  // Private server-side mapping; never derive actor names from KR IDs.
  mappedParticipant(actorId: number, world: string): Promise<string | null>
  // An opaque connection handle is issued/checked by a trusted host-side adapter,
  // not by an arbitrary client packet, display name or presence session field.
  authenticatedParticipant(connection: string, world: string): Promise<string | null>
  // Must verify genesis/world hash, pinned key, full signed-chain continuity
  // from prior (if any), and feature changes. A signature alone is insufficient.
  verifiedWorld(binding: Readonly<RoomWorldBinding>, prior: Checkpoint | null): Promise<WorldDescriptor | null>
}

const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }
const HEX = /^[a-f0-9]{64}$/
const WORLD = /^sha256:[a-f0-9]{64}$/
const PARTICIPANT = /^[a-z0-9-]{1,64}$/
function world(value: unknown): string {
  if (typeof value !== 'string' || !WORLD.test(value)) fail('invalid', 'Invalid Eidoverse world ID')
  return value
}
function seq(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) fail('invalid', 'Invalid checkpoint sequence')
  return value
}
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('invalid', 'Invalid boundary data')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row, k))) fail('invalid', 'Invalid boundary fields')
  return row
}
function decode(value: unknown, length: number): Buffer {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) fail('invalid', 'Invalid signature encoding')
  const bytes = Buffer.from(value, 'base64url')
  if (bytes.length !== length || bytes.toString('base64url') !== value) fail('invalid', 'Invalid signature encoding')
  return bytes
}
function key(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('ed25519:')) fail('invalid', 'Invalid sequencer key')
  decode(value.slice(8), 32)
  return value
}
export function parseCheckpoint(value: unknown): Checkpoint {
  const c = exact(value, ['world', 'seq', 'head'])
  if (typeof c.head !== 'string' || !HEX.test(c.head)) fail('invalid', 'Invalid checkpoint hash')
  return { world: world(c.world), seq: seq(c.seq), head: c.head }
}
function participant(value: unknown): string {
  if (typeof value !== 'string' || !PARTICIPANT.test(value) || value === 'system' || value === 'sim') {
    fail('forbidden', 'No authenticated participant')
  }
  return value
}
function scope(value: unknown): SessionScope {
  const s = exact(value, ['roomId', 'world', 'intent'])
  if (s.intent !== 'read' && s.intent !== 'write') fail('invalid', 'Invalid session intent')
  return { roomId: roomIdentifier(s.roomId), world: world(s.world), intent: s.intent }
}

// Implements the pinned section 12 signature MESSAGE, using Node Ed25519 and a
// previously trusted, externally validated sequencer key. Not a full strict
// Ed25519 conformance implementation, genesis validator, or chain verifier.
export function verifySignedHead(value: unknown, expectedWorld: string, trustedKey: string): Checkpoint {
  const h = exact(value, ['world', 'seq', 'head', 'sig'])
  const c = parseCheckpoint({ world: h.world, seq: h.seq, head: h.head })
  if (c.world !== world(expectedWorld)) fail('conflict', 'Checkpoint belongs to another world')
  const raw = decode(key(trustedKey).slice(8), 32)
  const signature = decode(h.sig, 64)
  const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw])
  const publicKey = createPublicKey({ key: spki, format: 'der', type: 'spki' })
  const message = Buffer.from('eidoverse-head:' + c.world + ':' + c.seq + ':' + c.head, 'utf8')
  if (!verify(null, message, publicKey, signature)) fail('forbidden', 'Invalid checkpoint signature')
  return c
}

function descriptor(value: unknown): Checkpoint {
  const d = exact(value, ['dialect', 'v', 'requires', 'checkpoint'])
  if (d.dialect !== EIDOVERSE_SPEC_PIN.dialect || d.v !== EIDOVERSE_SPEC_PIN.version) {
    fail('conflict', 'Unsupported Eidoverse dialect or version')
  }
  // No optional semantics have been implemented in this slice. In particular
  // do not advertise object-root support just because the upstream host has it.
  if (!Array.isArray(d.requires) || d.requires.length !== 0) fail('conflict', 'Unsupported required Eidoverse features')
  return parseCheckpoint(d.checkpoint)
}

export function parseRoomWorldBinding(value: unknown): RoomWorldBinding {
  const b = exact(value, ['roomId', 'world', 'sequencerKey', 'authority'])
  if (b.authority !== 'native' && b.authority !== 'eidoverse') fail('invalid', 'Invalid authority mode')
  return {
    roomId: roomIdentifier(b.roomId), world: world(b.world),
    sequencerKey: key(b.sequencerKey), authority: b.authority,
  }
}

// One configured logical room -> world binding. Revalidate identity and
// current room ACL on every admission, including reconnects and writes. The
// host still applies upstream permissions, locks, consent and request rules.
// This class never performs a mutation or translates native writes.
export class WorldSessionBoundary {
  readonly #binding: Readonly<RoomWorldBinding>
  readonly #deps: BoundaryDependencies
  constructor(binding: RoomWorldBinding, deps: BoundaryDependencies) {
    this.#binding = Object.freeze(parseRoomWorldBinding(binding))
    this.#deps = deps
  }
  async admit(bearer: string, connection: string, requested: unknown): Promise<Admission> {
    const s = scope(requested)
    const b = this.#binding
    if (b.authority !== 'eidoverse') fail('forbidden', 'Native room has no Eidoverse admission')
    if (s.roomId !== b.roomId || s.world !== b.world) fail('forbidden', 'Room/world scope mismatch')
    if (typeof bearer !== 'string' || !bearer || bearer.length > 8192 ||
        typeof connection !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(connection)) {
      fail('forbidden', 'Missing trusted authentication context')
    }
    const principal = await this.#deps.identify(bearer)
    if (!principal || !Number.isSafeInteger(principal.id) || principal.id < 1) fail('forbidden', 'Kind Robots identity required')
    const actorId = principal.id
    const mapped = participant(await this.#deps.mappedParticipant(actorId, b.world))
    const actual = participant(await this.#deps.authenticatedParticipant(connection, b.world))
    if (mapped !== actual) fail('forbidden', 'Participant binding mismatch')
    const saved = await this.#deps.checkpoints.read()
    const prior = saved === null ? null : parseCheckpoint(saved)
    if (prior && prior.world !== b.world) fail('conflict', 'Stored checkpoint belongs to another world')
    const verified = await this.#deps.verifiedWorld(b, prior ? { ...prior } : null)
    if (verified === null) fail('forbidden', 'Verified world checkpoint required')
    const next = descriptor(verified)
    if (next.world !== b.world) fail('conflict', 'Verified checkpoint belongs to another world')
    if (prior && (next.seq < prior.seq || (next.seq === prior.seq && next.head !== prior.head))) {
      fail('conflict', 'Checkpoint rollback or conflicting signed head')
    }
    // Fresh ACL and actor after potentially slow upstream verification.
    const refreshedMapping = participant(await this.#deps.mappedParticipant(actorId, b.world))
    const refreshedConnection = participant(await this.#deps.authenticatedParticipant(connection, b.world))
    if (refreshedMapping !== actual || refreshedConnection !== actual) fail('forbidden', 'Participant binding changed')
    const current = await this.#deps.identify(bearer)
    const access = await this.#deps.currentAccess(bearer, b.roomId)
    if (!current || current.id !== actorId || access === null) fail('forbidden', 'Room access revoked')
    const role = roomRole(parseAccess(access), actorId)
    if (role === null || (s.intent === 'write' && role === 'viewer')) fail('forbidden', 'Room role does not allow intent')
    // The store compares the verified prior and publishes atomically. Never
    // grant admission when the durable anchor could not be recorded.
    await this.#deps.checkpoints.compareAndAdvance(prior, { ...next })
    return { ...s, participant: actual, checkpoint: { ...next } }
  }
}
