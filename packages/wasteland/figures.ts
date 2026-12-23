// The people of the wasteland, as shapes. tools/wasteland-set/figures.py models them
// properly in Blender; the plain ones here stand in their places until that has come,
// and where it never does. Everybody faces north from nought, in metres. Whoever
// shoots is in pieces, each around the joint it turns on.
import { castThing } from './cast.ts'
import type { Cast, Look, Part, Shape, Vec3 } from './cast.ts'
import type { Foe } from './gulch.ts'
import type { FolkId } from './plan.ts'

export type FoeId = Foe | 'marshal'
/** Where a foe's pieces hang: the body from its hips, the arm from the shoulder, a leg from the hip on either side; how high it stands, and how thick it is to a bullet. */
export type Joints = { hip: number; shoulder: Vec3 | null; leg: Vec3 | null; /** A second pair, for whoever goes on four. */ back?: Vec3; high: number; wide: number; /** Its eyes, and where its shots come from. */ head: number }
export const JOINTS: Readonly<Record<FoeId, Joints>> = {
  slinger: { hip: 0.86, shoulder: [0.2, 0.56, 0.02], leg: [0.09, -0.06, 0], high: 1.95, wide: 0.27, head: 1.66 },
  mutant: { hip: 0.76, shoulder: [0.27, 0.5, 0.04], leg: [0.14, -0.04, 0], high: 1.95, wide: 0.36, head: 1.52 },
  ghoul: { hip: 0.72, shoulder: [0.19, 0.46, 0.02], leg: [0.09, -0.03, 0], high: 1.6, wide: 0.25, head: 1.42 },
  bones: { hip: 0.42, shoulder: null, leg: [0.07, -0.01, 0.22], back: [0.07, -0.01, -0.34], high: 0.85, wide: 0.26, head: 0.67 },
  wisp: { hip: 1.15, shoulder: null, leg: null, high: 2.1, wide: 0.27, head: 1.9 },
  marshal: { hip: 1.3, shoulder: [0.4, 0.88, 0.02], leg: [0.17, -0.1, 0], high: 3, wide: 0.44, head: 2.58 },
}
export const FOLK_IDS: readonly FolkId[] = ['zuzu', 'coyote', 'mags', 'mittens', 'peddler', 'ash', 'hester']
export const FOE_IDS: readonly FoeId[] = ['slinger', 'mutant', 'ghoul', 'bones', 'wisp', 'marshal']

const p = (shape: Shape, at: Vec3, size: Vec3, color: string, look: Look = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, ...more })
type Plain = { fur: string; coat: string; high: number; hat?: string; brim?: number; ears?: 'round' | 'long' | 'point'; sits?: boolean }
const PLAIN: Readonly<Record<FolkId, Plain>> = {
  zuzu: { fur: '#7f8790', coat: '#8a5636', high: 1.15, hat: '#dcb469', brim: 0.95, ears: 'round', sits: true }, coyote: { fur: '#a8794e', coat: '#59603c', high: 1.6, hat: '#4a3a2c', ears: 'point', sits: true },
  mags: { fur: '#9d8264', coat: '#48617c', high: 1.75, hat: '#5a4632', ears: 'long' }, mittens: { fur: '#7d7b7c', coat: '#6e7a68', high: 0.7, ears: 'round', sits: true }, peddler: { fur: '#a58c6a', coat: '#2d282e', high: 1.75, ears: 'long' },
  ash: { fur: '#262431', coat: '#3c3a40', high: 1.5, hat: '#2a2730', brim: 0.65 }, hester: { fur: '#e4dccb', coat: '#6b4a30', high: 1.8, hat: '#4a3324' },
}
function plainFolk({ fur, coat, high: h, hat, brim = 0.55, ears }: Plain): Part[] {
  const w = Math.min(0.75, h * 0.36), head = h * 0.76, r = Math.min(0.17, h * 0.17), parts = [p('tube', [0, 0, 0], [w, head - r * 0.5, w * 0.8], coat, 'cloth', { top: 0.45 }), p('ball', [0, head - r, 0], [r * 2.1, r * 2, r * 2], fur), p('ball', [0, head - r * 0.6, r * 0.8], [r * 0.6, r * 0.6, r * 0.6], '#1c1418')]
  if (ears) for (const s of [-1, 1]) parts.push(ears === 'round' ? p('ball', [s * r * 1.35, head - r * 0.1, 0], [r * 1.1, r * 1.1, r * 0.6], fur) : p('tube', [s * r * 0.5, head + r * 0.6, 0], [r * 0.5, ears === 'long' ? r * 2.4 : r * 1.2, r * 0.3], fur, 'plain', { top: 0.4, roll: -s * 0.2 }))
  if (hat) parts.push(p('tube', [0, head + r * 0.75, 0], [brim, 0.03, brim], hat, 'cloth'), p('tube', [0, head + r * 0.8, 0], [r * 1.9, r * 1.1, r * 1.9], hat, 'cloth', { top: 0.7 }))
  return parts
}
export function plainFolkCast(id: FolkId): Cast { return castThing(`folk-${id}`, plainFolk(PLAIN[id])) }

const TONES: Readonly<Record<FoeId, [string, string, string]>> = { slinger: ['#eadfc4', '#7a2342', '#211a22'], mutant: ['#8aa24a', '#7a5a3c', '#5c4028'], ghoul: ['#8f9c8a', '#5a4a58', '#5a4a58'], bones: ['#eadfc4', '#eadfc4', '#a8322a'], wisp: ['#1c1418', '#4a3468', '#4a3468'], marshal: ['#eadfc4', '#3a4450', '#1f1a22'] }
/** The plain pieces of somebody who came up out of Boot Hill: `foe-<id>-body`, `-arm`, `-leg`. */
export function plainFoeCasts(id: FoeId): Cast[] {
  const j = JOINTS[id], [skin, coat, hat] = TONES[id], up = j.high - j.hip, w = j.wide, out: Cast[] = [], put = (piece: string, parts: Part[]) => out.push(castThing(`foe-${id}-${piece}`, parts))
  if (id === 'bones') put('body', [p('tube', [0, -0.38, -0.04], [0.16, 0.72, 0.16], coat, 'plain', { tip: Math.PI / 2 }), p('ball', [0, 0.16, 0.42], [0.18, 0.18, 0.3], skin), p('tube', [0, 0.32, 0.38], [0.26, 0.03, 0.26], hat, 'cloth'), p('tube', [0, 0.33, 0.38], [0.15, 0.1, 0.15], hat, 'cloth'), p('ball', [0, 0.23, -0.58], [0.08, 0.12, 0.08], '#ffb52e', 'glow')])
  else put('body', [p('tube', [0, id === 'wisp' ? -0.8 : -0.3, 0], [w * 1.9, up * 0.75 + (id === 'wisp' ? 0.8 : 0.3), w * 1.5], coat, 'cloth', { top: 0.7 }), p('ball', [0, up * 0.68, 0.04], [w * 0.95, w, w], skin), p('ball', [w * 0.2, up * 0.68 + w * 0.45, 0.04 + w * 0.42], [w * 0.16, w * 0.16, w * 0.16], '#ffb52e', 'glow'), p('ball', [-w * 0.2, up * 0.68 + w * 0.45, 0.04 + w * 0.42], [w * 0.16, w * 0.16, w * 0.16], '#ffb52e', 'glow'),
    ...(id === 'wisp' ? [p('box', [0, 0.12, 0.5], [0.12, 0.17, 0.12], '#ffd27a', 'glow')] : [p('tube', [0, up * 0.68 + w * 0.8, 0], [w * 2.1, 0.03, w * 2.1], hat, 'cloth'), p('tube', [0, up * 0.68 + w * 0.8, 0], [w * 1.1, w * 0.5, w * 1.1], hat, 'cloth', { top: 0.7 })])])
  const k = id === 'marshal' ? 1.7 : 1
  if (j.shoulder) put('arm', [p('tube', [0, -0.21 * k, 0.21 * k], [0.12 * k, 0.42 * k, 0.12 * k], coat, 'cloth', { tip: Math.PI / 2 }), p('box', [0, -0.02 * k, 0.55 * k], [0.04 * k, 0.05 * k, 0.24 * k], '#6d6a72', 'iron')])
  if (j.leg) { const long = j.hip + j.leg[1]; put('leg', [p('tube', [0, -long, 0], [0.13 * k, long, 0.13 * k], id === 'bones' ? skin : '#2c2630', 'cloth')]) }
  return out
}
