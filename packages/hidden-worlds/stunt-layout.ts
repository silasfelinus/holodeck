import { fitsStage, isMachine, MACHINES, parseSettings, STAGE_TOP } from './machine-piece.ts'
import type { MachineSettings, PlacedMachine } from './machine-piece.ts'

// A synthetic local practice room, not a real-room snapshot or shared save.
export const PIECES = {
  platform: { label: 'Platform', size: [.66, .18, .65], color: '#3cb7a5', contact: 'solid' },
  ramp: { label: 'Ramp', size: [.58, .26, .88], color: '#f0b84e', contact: 'solid' },
  crash: { label: 'Crash pad', size: [.68, .10, .64], color: '#e16b74', contact: 'crash' },
  spring: { label: 'Spring mat', size: [.53, .10, .53], color: '#9876de', contact: 'spring' },
  cannon: { label: 'Performer cannon', size: [.40, .32, .52], color: '#e34968', contact: 'solid' },
  highBoard: { label: 'High diving board', size: [.34, .57, .74], color: '#60b7d2', contact: 'solid' },
  ceilingBoard: { label: 'Ceiling high dive', size: [.34, 2.05, .74], color: '#60b7d2', contact: 'solid' },
  rope: { label: 'Balance rope', size: [.18, .24, 1.24], color: '#e3bc6c', contact: 'rope' },
  // Obstacle-machine pieces carry their own settings; see machine-piece.ts.
  ...MACHINES,
} as const
export type PieceKind = keyof typeof PIECES
export type Piece = { id: string; kind: PieceKind; x: number; y: number; z: number; turn: number; set?: MachineSettings }
export type Level = { version: 1; name: string; pieces: Piece[]; start?: [number, number]; theme?: 'cat-playground' }
/** The obstacle-machine pieces among these, in layout order. */
export const machinesIn = (pieces: readonly Piece[]) => pieces.filter((p): p is PlacedMachine => isMachine(p.kind))
/** The crash pads on the floor, which is where a clear ball pops open. */
export const padsIn = (pieces: readonly Piece[]) => pieces.filter(p => p.kind === 'crash' && p.y < .05).map(({ x, y, z, turn }) => {
  const [w, h, d] = PIECES.crash.size
  return { x, z, w: (turn % 2 ? d : w) / 2, d: (turn % 2 ? w : d) / 2, top: y + h }
})
export function isHighBoard(kind:PieceKind):kind is 'highBoard'|'ceilingBoard' { return kind==='highBoard'||kind==='ceilingBoard' }
export type Landing = { height: number; contact: 'solid' | 'crash' | 'spring' | 'rope' }
export const MAX_PIECES = 40
export const MAX_LEVEL_BYTES = 32 * 1024
export const emptyLevel = (): Level => ({ version: 1, name: 'My stunt room', pieces: [] })
const num = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const readableName = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 60 && !/[\x00-\x1f\x7f]/.test(v)
export function parseLevel(value: unknown): Level {
  if (!record(value) || value.version !== 1 || !readableName(value.name) || !Array.isArray(value.pieces) || value.pieces.length > MAX_PIECES)
    throw new Error('Use a version 1 stunt-room layout with at most 40 pieces and a short name.')
  if (value.theme !== undefined && value.theme !== 'cat-playground') throw new Error('Unknown practice room theme.')
  let start: Level["start"]
  if (value.start !== undefined) {
    if (!Array.isArray(value.start) || value.start.length !== 2 || !num(value.start[0],-1.25,1.25) || !num(value.start[1],-1.25,1.25))
      throw new Error("Keep the launch point on the floor inside the room.")
    start = [value.start[0],value.start[1]]
  }
  const ids = new Set<string>()
  const pieces: Piece[] = value.pieces.map(p => {
    if (!record(p) || typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{1,50}$/.test(p.id) || ids.has(p.id) ||
      typeof p.kind !== 'string' || !Object.hasOwn(PIECES,p.kind) || !num(p.x,-1.4,1.4) || !num(p.z,-1.4,1.4) ||
      !num(p.y,0,isMachine(p.kind) ? STAGE_TOP : 1.4) || !num(p.turn,0,3) || !Number.isInteger(p.turn))
      throw new Error('A piece has an invalid type, placement, rotation, or duplicate identity.')
    const kind = p.kind as PieceKind
    if (isMachine(kind)) {
      const set = parseSettings(kind,p.set)
      const machine: PlacedMachine = {id:p.id,kind,x:p.x,y:p.y,z:p.z,turn:p.turn,...(set ? {set} : {})}
      if (!fitsStage(machine)) throw new Error('Keep the whole piece inside the room.')
      ids.add(p.id)
      return machine
    }
    const [w,,d] = PIECES[kind].size
    if (kind==='ceilingBoard' && p.y!==0) throw new Error('Keep the ceiling high dive on the floor.')
    const turn = p.turn
    const halfX = (turn % 2 ? d : w) / 2, halfZ = (turn % 2 ? w : d) / 2
    if (Math.abs(p.x)+halfX > 1.5 || Math.abs(p.z)+halfZ > 1.5)
      throw new Error('Keep the whole piece inside the room.')
    ids.add(p.id)
    return {id:p.id,kind,x:p.x,y:p.y,z:p.z,turn}
  })
  return {version:1,name:(value.name as string).trim(),pieces,...(start ? {start} : {}),...(value.theme==='cat-playground' ? {theme:value.theme} : {})}
}
export function parseLevelJson(raw: string): Level {
  if (new TextEncoder().encode(raw).byteLength > MAX_LEVEL_BYTES) throw new Error('This layout file is too large.')
  return parseLevel(JSON.parse(raw))
}
export type SaveSlot = { id: string; level: Level }
export function readSlots(raw: string | null): SaveSlot[] {
  if (!raw || raw.length > MAX_LEVEL_BYTES * 12) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value) || value.length > 12) return []
    const seen = new Set<string>()
    const slots: SaveSlot[] = []
    for (const item of value) {
      if (!record(item) || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]{1,50}$/.test(item.id) || seen.has(item.id)) continue
      try { slots.push({ id:item.id, level:parseLevel(item.level) }); seen.add(item.id) } catch { /* ignore damaged slot */ }
    }
    return slots
  } catch { return [] }
}
// Top contact only; designer fixtures intentionally do not pretend to be full
// volume, grip, or reflected-wall simulation. Highest reachable surface wins.
export function courseSurface(pieces: readonly Piece[], x: number, z: number, maxHeight: number): Landing {
  let best: Landing = { height:0, contact:'solid' }
  for (const p of pieces) {
    if (p.kind === 'cannon' || isHighBoard(p.kind) || isMachine(p.kind)) continue
    const dims = PIECES[p.kind]
    const [w,h,d] = dims.size
    const a = p.turn*Math.PI/2, cos = Math.cos(a), sin = Math.sin(a)
    const dx = x-p.x, dz = z-p.z
    const u = dx*cos-dz*sin, v = dx*sin+dz*cos
    if (Math.abs(u) > w/2+1e-7 || Math.abs(v) > d/2+1e-7) continue
    const height = p.y + (p.kind === 'ramp' ? Math.max(0,Math.min(1,v/d+.5))*h : h)
    if (height <= maxHeight+1e-7 && height >= best.height) best = { height, contact:dims.contact }
  }
  return best
}
