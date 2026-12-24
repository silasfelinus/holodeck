// Real recordings, for the sounds that ought to be recognised. One long file holds every take, one
// after another, and a list says where each begins, what note it is and whose recording it was.
import type { Origin, Take } from './recipe.ts'

export type Kit = { rate: number; takes: readonly { recipe: string; take: number; note: number | null; /** Where, in samples. */ at: number; long: number; src: readonly string[] }[]; sources: Record<string, { title: string; by: string; license: string }> }
/** Which recording to use in place of a recipe, and how much faster. */
export type Instead = Record<string, string | readonly [string, number]>
/** Cuts the long file up. It may have been decoded at another rate than it was made at. */
export function unpack(kit: Kit, long: Float32Array, rate = kit.rate): Take[] {
  const k = rate / kit.rate; return kit.takes.map(t => ({ id: `${t.recipe}.r${t.take + 1}`, recipe: t.recipe, take: t.take, note: t.note, samples: long.slice(Math.round(t.at * k), Math.round((t.at + t.long) * k)) }))
}
export const originsOf = (kit: Kit): Origin[] => kit.takes.map(t => ({ id: `${t.recipe}.r${t.take + 1}`, recipe: t.recipe, family: 'kitchen', kind: 'organic', tags: ['recorded'], take: t.take, seed: 0, version: 1, note: t.note, rate: kit.rate, by: 'recording', from: t.src.map(s => { const o = kit.sources[s]; return o ? `“${o.title}” by ${o.by}, ${o.license}, freesound.org/s/${s}` : s }).join('; ') }))
