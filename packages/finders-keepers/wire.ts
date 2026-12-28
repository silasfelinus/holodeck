// What travels between a page of Finders Keepers and the room service: a hunt two
// people share, and the records. The service runs the shared hunt (shift.ts); a page
// sends what its own person does and is sent everything that happens. Pure, and
// used by both ends, so they agree on what a message is.
import { HUNT_VERSION } from './contract.ts'
import type { Vec3 } from './contract.ts'
import type { Seed } from './seed.ts'
import { hash } from './seed.ts'
import { BOARDS, jobOf } from './records.ts'
import type { BoardKind, Device, Filed, Job, Receipt, RecordRow } from './records.ts'
import { ROOMS } from './rooms/index.ts'
import type { Happening, ShiftState, Tally } from './shift.ts'
import { FLIGHT } from './loose.ts'
import { RACK } from './rack.ts'
import { STANCES, playSpace } from './space.ts'
import { FIGURES } from './figures.ts'
import { SHOW } from './shift.ts'
import { SKY } from './sky.ts'
import type { PlaySpace } from './space.ts'
import type { Turn } from './turn.ts'

/** Both ends must lay out the same rooms: a page from before an update is told to load again. */
export const HUNT_RULES = HUNT_VERSION + '-' + hash(JSON.stringify([ROOMS.map(({ id, items, zones, chomp, board, challenges }) => [id, items.map(({ model: _, coarse: _c, ...item }) => ({ ...item, traits: item.traits?.map(t => [t.id, t.options.map(o => [o.id, o.share, o.like])]) })), zones, chomp, board, challenges]), FLIGHT, RACK, FIGURES.map(({ id, stars }) => [id, stars]), SKY, SHOW])).toString(36)
export const MOST_HUNTERS = 2

/** One list for both, or a list each. */
export const LISTS = ['one', 'each'] as const
export type Lists = typeof LISTS[number]
export type Spot = [Vec3, Turn]
/** Where somebody is, and what they carry: head, left and right glove, and each thing in a hand. Metres from the middle of the floor. */
export type Pose = { head: Spot; left: Spot | null; right: Spot | null; carries: [number, Vec3, Turn][] }
export type Hunter = { id: number; /** 0 or 1: whose gloves, ticks and list are whose. */ kit: number; name: string; here: boolean; device: Device }
/** A shared hunt as whoever is in it sees it. `round` goes up with every new room. */
export type TableView = Job & { id: string; you: number; people: Hunter[]; lists: Lists; seed: Seed; space: PlaySpace; round: number }
/** The same for somebody looking for one. */
export type TableCard = Job & { id: string; host: string; people: number; full: boolean; running: boolean }

export type HuntSend =
  | { type: 'open'; job: Job; seed: Seed; space: PlaySpace; device: Device }
  | { type: 'join'; table: string; space: PlaySpace; device: Device }
  | { type: 'floor'; space: PlaySpace; device: Device }
  /** Another job, or the same with another room; without a seed any will do. */
  | { type: 'job'; job: Job; seed: Seed | null }
  | { type: 'lists'; lists: Lists }
  | { type: 'start' } | { type: 'quit' } | { type: 'leave' } | { type: 'state' }
  | { type: 'hold'; on: boolean }
  /** `n` counts what this person has done to things, so that both ends know what the other knew. */
  | { type: 'take'; round: number; n: number; id: number; how: 'reach' | 'point' }
  | { type: 'fling'; round: number; n: number; id: number }
  | { type: 'let'; round: number; n: number; id: number; at: Vec3; turn: Turn; push: Vec3; spin: Vec3; help: number }
  | { type: 'over'; round: number; n: number; id: number; at: Vec3; turn: Turn }
  /** Back to its own place with it. */
  | { type: 'home'; round: number; n: number; id: number; at: Vec3; turn: Turn }
  /** A drawer, lid or curtain: here `id` is its own. */
  | { type: 'pull'; round: number; n: number; id: number }
  | { type: 'feed'; round: number; n: number; id: number }
  /** A line between two stars. */
  | { type: 'line'; round: number; n: number; a: number; b: number }
  /** Has seen the Earth go before. */
  | { type: 'skip' }
  | { type: 'me'; pose: Pose }
  /** A hunt somebody plays alone begins now, and this is what came of it. */
  | { type: 'alone' } | { type: 'file'; receipt: Receipt }
  | { type: 'records'; job: Job; board: BoardKind }
  | { type: 'listed'; on: boolean }
export type HuntRefusal = 'gone' | 'full' | 'busy' | 'unfiled'
export type HuntTell =
  | { type: 'hall'; tables: TableCard[] }
  | { type: 'table'; table: TableView | null }
  /** The room as it is now, for a table's round. */
  | { type: 'state'; round: number; ack: number; state: ShiftState }
  | { type: 'did'; round: number; ack: number; tally: Tally; did: Happening[] }
  | { type: 'them'; id: number; pose: Pose }
  | { type: 'filed'; filed: Filed | null }
  /** `listed`: whether this account wants to be on any board at all. */
  | { type: 'records'; job: Job; board: BoardKind; rows: RecordRow[]; of: number; listed: boolean }
  | { type: 'no'; why: HuntRefusal }

const bad = (what: string): never => { throw Error('Invalid hunt ' + what) }
function fields(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) return bad('message')
  return value as Record<string, unknown>
}
const whole = (value: unknown, low: number, high: number): number => typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high ? value : bad('number')
const real = (value: unknown, most: number): number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= most ? value : bad('number')
const one = <T>(value: unknown, list: readonly T[]): T => list.includes(value as T) ? value as T : bad('choice')
const yes = (value: unknown): boolean => typeof value === 'boolean' ? value : bad('answer')
const row = (value: unknown, count: number): unknown[] => Array.isArray(value) && value.length === count ? value : bad('row')
const vec = (value: unknown, most: number): Vec3 => row(value, 3).map(n => real(n, most)) as Vec3
const turn = (value: unknown): Turn => { const t = row(value, 4).map(n => real(n, 1.001)) as Turn; return Math.abs(Math.hypot(...t) - 1) < 0.02 ? t : bad('turn') }
/** Nothing in a hunt is further from its middle than this. */
const FAR = 12
/** A tracked hand can be seen for a moment where no hand is. What comes of that is brought back to what may be said. */
export const inRange = ([x, y, z]: Vec3, most = FAR): Vec3 => { const k = Math.min(1, most / (Math.hypot(x, y, z) || 1)); return [x * k, y * k, z * k] }
const spot = (value: unknown): Spot => { const [at, t] = row(value, 2); return [vec(at, FAR), turn(t)] }
const seed = (value: unknown): Seed => whole(value, 1, 99999)
const jobIn = (value: unknown): Job => { const { room, job } = fields(value, ['room', 'job']); return typeof room === 'string' && typeof job === 'string' && jobOf({ room, job }) ? { room, job } : bad('job') }
const floor = (value: unknown): PlaySpace => { const s = fields(value, ['stance', 'size', 'eye', 'crouch']); one(s.stance, STANCES); real(s.size, 9); real(s.eye, 9); yes(s.crouch); return playSpace(s) }
const device = (value: unknown): Device => one(value, ['headset', 'page'] as const)
/** Most things one hunt can have been told to eat: more than any has. */
const MOST = 400
export function parseReceipt(value: unknown): Receipt {
  const r = fields(value, ['room', 'job', 'seed', 'space', 'device', 'seconds', 'outcome', 'fed'])
  if (!Array.isArray(r.fed) || r.fed.length > MOST) return bad('receipt')
  return { ...jobIn({ room: r.room, job: r.job }), seed: seed(r.seed), space: floor(r.space), device: device(r.device), seconds: Math.abs(real(r.seconds, 3600)), outcome: one(r.outcome, ['complete', 'expired'] as const), fed: r.fed.map(f => { const [time, id] = row(f, 2); return [Math.abs(real(time, 3600)), whole(id, 0, 999999)] as [number, number] }) }
}
export function parseHuntSend(value: unknown): HuntSend {
  const type = (value as { type?: unknown } | null)?.type, act = ['type', 'round', 'n', 'id'], on = (m: Record<string, unknown>) => ({ round: whole(m.round, 1, 1e6), n: whole(m.n, 1, 1e9), id: whole(m.id, 0, 9999) })
  switch (type) {
    case 'open': { const m = fields(value, ['type', 'job', 'seed', 'space', 'device']); return { type, job: jobIn(m.job), seed: seed(m.seed), space: floor(m.space), device: device(m.device) } }
    case 'join': { const m = fields(value, ['type', 'table', 'space', 'device']); return { type, table: typeof m.table === 'string' && /^[a-z0-9]{8}$/.test(m.table) ? m.table : bad('table'), space: floor(m.space), device: device(m.device) } }
    case 'floor': { const m = fields(value, ['type', 'space', 'device']); return { type, space: floor(m.space), device: device(m.device) } }
    case 'job': { const m = fields(value, ['type', 'job', 'seed']); return { type, job: jobIn(m.job), seed: m.seed === null ? null : seed(m.seed) } }
    case 'lists': return { type, lists: one(fields(value, ['type', 'lists']).lists, LISTS) }
    case 'start': case 'quit': case 'leave': case 'state': case 'alone': case 'skip': fields(value, ['type']); return { type }
    case 'hold': case 'listed': return { type, on: yes(fields(value, ['type', 'on']).on) }
    case 'take': { const m = fields(value, [...act, 'how']); return { type, ...on(m), how: one(m.how, ['reach', 'point'] as const) } }
    case 'fling': case 'feed': case 'pull': return { type, ...on(fields(value, act)) }
    case 'line': { const m = fields(value, ['type', 'round', 'n', 'a', 'b']); return { type, round: whole(m.round, 1, 1e6), n: whole(m.n, 1, 1e9), a: whole(m.a, 0, 999), b: whole(m.b, 0, 999) } }
    case 'let': { const m = fields(value, [...act, 'at', 'turn', 'push', 'spin', 'help']); return { type, ...on(m), at: vec(m.at, FAR), turn: turn(m.turn), push: vec(m.push, 60), spin: vec(m.spin, 60), help: Math.min(1, Math.abs(real(m.help, 2))) } }
    case 'over': case 'home': { const m = fields(value, [...act, 'at', 'turn']); return { type, ...on(m), at: vec(m.at, FAR), turn: turn(m.turn) } }
    case 'me': {
      const pose = fields(fields(value, ['type', 'pose']).pose, ['head', 'left', 'right', 'carries'])
      if (!Array.isArray(pose.carries) || pose.carries.length > 2) return bad('pose')
      return { type, pose: { head: spot(pose.head), left: pose.left === null ? null : spot(pose.left), right: pose.right === null ? null : spot(pose.right), carries: pose.carries.map(c => { const [id, at, t] = row(c, 3); return [whole(id, 0, 9999), vec(at, FAR), turn(t)] as [number, Vec3, Turn] }) } }
    }
    case 'file': return { type, receipt: parseReceipt(fields(value, ['type', 'receipt']).receipt) }
    case 'records': { const m = fields(value, ['type', 'job', 'board']); return { type, job: jobIn(m.job), board: one(m.board, BOARDS) } }
  }
  return bad('message')
}
/** What comes from the service is taken at its word, as long as it is one of its words. */
export function parseHuntTell(value: unknown): HuntTell {
  const type = (value as { type?: unknown } | null)?.type
  return ['hall', 'table', 'state', 'did', 'them', 'filed', 'records', 'no'].includes(type as string) ? value as HuntTell : bad('message')
}
