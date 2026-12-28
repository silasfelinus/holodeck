// A wall of shelves: bays side by side, rows of boards as high as arms go, and at the foot
// either trunks or drawers. Everything on it stands on a place of its own, so nothing is
// ever inside its neighbour. Some places are behind something that has to be opened first:
// a drawer, a lid or a curtain. Such a compartment is a `Nook`, and what lies in one lies
// where it is once that is open; how it gets there is only drawn.
import type { SpawnZone, Vec3 } from './contract.ts'
import type { Dice } from './seed.ts'
import { band, clearHalf, comfortable } from './space.ts'
import type { PlaySpace } from './space.ts'

/** Metres. `face`: from the clear floor to the front of the shelves; `still`: the same from somebody who stays put. */
export const RACK = {
  face: 0.2, still: 0.86, deep: 0.3, deepStill: 0.43, pitch: 0.25, place: 0.122, rows: [0.08, 0.21, 0.34], step: 0.028, board: 0.02,
  drawer: 0.2, slide: 0.17, trunk: 0.42, tray: 0.14, /** How much of a curtain is left hanging once it is drawn. */ gathered: 0.12, /** The most a thing on it may measure: half its height, and to either side. */ long: 0.1, round: 0.062,
} as const
/** `at`: the foot of its front, in the middle. `yaw`: which way that looks. */
export type Bay = { at: Vec3; yaw: number; width: number }
export type NookForm = 'drawer' | 'lid' | 'curtain'
/** `at`: the middle of its front when it is shut. */
export type Nook = { id: number; zone: string; bay: number; form: NookForm; at: Vec3; yaw: number; width: number; high: number }
/** Where one thing can stand: the middle under it. `row`: 0 in front. */
export type Place = { at: Vec3; yaw: number; row: number; nook: number }
/** One board of one bay; `nook`: the curtain before it. `at`: the middle of its top. */
export type Board = { zone: string; bay: number; at: Vec3; yaw: number; width: number; deep: number; nook: number }
type Zone = Extract<SpawnZone, { kind: 'rack' }>

const RAD = Math.PI / 180
/** A point of a bay's own: across to its right as somebody facing it has it, up, and out toward them. */
export function inBay({ at, yaw }: Pick<Bay, 'at' | 'yaw'>, across: number, up: number, out: number): Vec3 {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  return [at[0] - c * across + s * out, at[1] + up, at[2] + s * across + c * out]
}
/** The same the other way round. */
export function ofBay({ at, yaw }: Pick<Bay, 'at' | 'yaw'>, [x, y, z]: Vec3): Vec3 {
  const s = Math.sin(yaw), c = Math.cos(yaw), dx = x - at[0], dz = z - at[2]
  return [-c * dx + s * dz, y - at[1], s * dx + c * dz]
}
/** To which side a curtain is drawn, 1 to the right of somebody facing it: away from the middle of the floor, from where it would hide what is behind it. */
export function aside(nook: Nook) { return ofBay(nook, [0, 0, 0])[0] > 0.02 ? -1 : 1 }
/** Where a hand takes hold of it, shut or open. */
export function handleOf(nook: Nook, open: boolean): Vec3 {
  if (nook.form === 'drawer') return inBay(nook, 0, 0, open ? RACK.slide + 0.025 : 0.025)
  if (nook.form === 'lid') return inBay(nook, 0, open ? -0.03 : 0.02, 0.03)
  return inBay(nook, open ? aside(nook) * nook.width / 2 * (1 - RACK.gathered) : 0, open ? 0 : -0.02, 0.03)
}

export class Rack {
  readonly zone: string
  readonly foot: Zone['foot']
  readonly bays: Bay[] = []
  readonly boards: Board[] = []
  readonly places: Place[] = []
  readonly nooks: Nook[] = []
  readonly deep: number
  /** The lowest board, where the open shelves begin, and the highest board there is. */
  readonly base: number; readonly open: number; readonly top: number
  /** Rows of drawers, or 1 for trunks; 0 where there is no room for either. */
  readonly feet: number
  constructor(zone: Zone, space: PlaySpace, roll: Dice, firstNook: number) {
    this.zone = zone.id; this.foot = zone.foot
    const span = space.stance === 'walk' ? zone.bearing : zone.still!, mid = (span[0] + span[1]) / 2, half = (span[1] - span[0]) / 2, { low, high } = band(space), walk = space.stance === 'walk'
    this.deep = walk ? RACK.deep : RACK.deepStill
    if (walk) {
      const face = clearHalf(space) + RACK.face, wide = 2 * Math.min(space.size / 2 - 0.2, (face + 0.06) * Math.tan(half * RAD)), count = Math.max(1, Math.round(wide / 0.5)), a = mid * RAD
      for (let i = 0; i < count; i++) { const across = ((i + 0.5) / count - 0.5) * wide; this.bays.push({ at: [Math.sin(a) * face + Math.cos(a) * across, 0, Math.cos(a) * face - Math.sin(a) * across], yaw: a + Math.PI, width: wide / count }) }
    } else {
      const count = Math.max(1, Math.round(half * 2 / 30)), each = half * 2 / count
      for (let i = 0; i < count; i++) { const a = (span[0] + (i + 0.5) * each) * RAD; this.bays.push({ at: [Math.sin(a) * RACK.still, 0, Math.cos(a) * RACK.still], yaw: a + Math.PI, width: 2 * RACK.still * Math.tan(each / 2 * RAD) }) }
    }
    this.base = space.crouch ? 0.1 : low - 0.05
    const room = high - this.base
    this.feet = zone.foot === 'trunks' ? room > 1.3 ? 1 : 0 : Math.max(1, Math.min(2, Math.floor(room * 0.45 / RACK.drawer)))
    this.open = this.base + (zone.foot === 'trunks' ? this.feet * RACK.trunk : this.feet * RACK.drawer + 0.03)
    const levels: number[] = []
    for (let y = this.open; y <= high - RACK.long + 0.001; y += RACK.pitch) levels.push(y)
    this.top = levels.at(-1)!
    const cells = this.bays.flatMap((_, bay) => levels.map((_, level) => ({ bay, level }))), drawn = roll.shuffle(cells.filter(c => levels.length < 3 || (c.level > 0 && c.level < levels.length - 1))).slice(0, zone.curtains)
    const rows = RACK.rows.filter(r => r < this.deep - 0.05)
    const nook = (bay: number, form: NookForm, up: number, high: number): number => {
      const b = this.bays[bay]!, id = firstNook + this.nooks.length
      this.nooks.push({ id, zone: zone.id, bay, form, at: inBay(b, 0, up, 0), yaw: b.yaw, width: b.width - 0.03, high })
      return id
    }
    const set = (bay: number, up: number, outs: readonly number[], step: number, id: number, squeeze = 0) => {
      const b = this.bays[bay]!, wide = b.width - 0.03 - squeeze, count = Math.floor(wide / RACK.place + 0.001)
      outs.forEach((out, row) => { for (let i = 0; i < count; i++) this.places.push({ at: inBay(b, (i - (count - 1) / 2) * (wide / count), up + row * step, out), yaw: b.yaw, row, nook: id }) })
    }
    this.bays.forEach((b, bay) => {
      if (this.foot === 'trunks') { if (this.feet) set(bay, this.base + 0.03, [-0.085, -0.215], 0, nook(bay, 'lid', this.base + RACK.tray + 0.04, 0.22), 0.03) }
      else for (let r = 0; r < this.feet; r++) set(bay, this.base + r * RACK.drawer + 0.025, [RACK.slide - 0.062, RACK.slide - 0.18], 0, nook(bay, 'drawer', this.base + (r + 0.5) * RACK.drawer, RACK.drawer - 0.012), 0.03)
      levels.forEach((y, level) => {
        const id = drawn.some(c => c.bay === bay && c.level === level) ? nook(bay, 'curtain', y + RACK.pitch / 2 - 0.01, RACK.pitch - 0.015) : -1
        this.boards.push({ zone: zone.id, bay, at: inBay(b, 0, y, -this.deep / 2), yaw: b.yaw, width: b.width, deep: this.deep, nook: id })
        set(bay, y, rows.map(r => -r), RACK.step, id)
      })
    })
    // Whatever could not be reached without stretching is no place at all.
    this.places = this.places.filter(({ at: [x, y, z] }) => comfortable(space, [x, y + 0.05, z]) && comfortable(space, [x, y + RACK.long, z]))
  }
}
