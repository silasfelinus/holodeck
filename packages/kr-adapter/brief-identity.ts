// Media reads ask who someone is before and after every file they touch, and a
// single page or tile touches several. Asked one by one, each of those was a
// trip to Kind Robots: some nine for a comic page, and about twenty a second
// for a city full of billboards. Here one answer serves every media read for a
// few seconds, so a withdrawn sign-in stops media at most that much later.
// Only a yes is kept: a no, or no answer, is never reused. Room commands, the
// desktop and account changes do not come through here and still ask each time.
import { createHash } from 'node:crypto'
import type { IdentityAdapter, Principal } from './index.ts'

export const BRIEF_MS = 5000
const MOST = 64
type Known = { who?: Principal; at: number; asking?: Promise<Principal | null> }

export function briefIdentity(identity: IdentityAdapter, keep = BRIEF_MS, now: () => number = () => performance.now()): IdentityAdapter {
  const known = new Map<string, Known>()
  const ask = (key: string, bearer: string) => {
    let row = known.get(key)
    if (row?.asking) return row.asking
    if (!row) { row = { at: -Infinity }; known.set(key, row); while (known.size > MOST) known.delete(known.keys().next().value!) }
    const mine = row, at = now()
    const asking = identity.identify(bearer).then(who => {
      if (who) { mine.who = { id: who.id, admin: who.admin }; mine.at = at } else mine.who = undefined
      return who
    }).finally(() => { mine.asking = undefined; if (!mine.who && known.get(key) === mine) known.delete(key) })
    mine.asking = asking
    return asking
  }
  return Object.assign(Object.create(identity) as IdentityAdapter, {
    async identify(bearer: string) {
      const key = createHash('sha256').update(bearer).digest('hex'), row = known.get(key), age = row?.who ? now() - row.at : Infinity
      if (age >= keep) return ask(key, bearer)
      // In steady use the next answer is fetched before this one runs out.
      if (age >= keep / 2) void ask(key, bearer).catch(() => {})
      return { ...row!.who! }
    },
  })
}
