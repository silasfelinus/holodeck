// What Barkeep Vox asks of you (t-139, owner direction 2026-12-22: the
// Serendipity space bar gives quests). One at a time, in any order that is
// open. The last ones are Ione's: whose shoulder the casino stands on was never
// a settled question. Pure.
import { DEPOSITS, place } from './finds.ts'
import { encounter } from './encounters.ts'
import { affords, has } from './ledger.ts'
import type { Cargo, Ledger, Side } from './ledger.ts'
import type { Vec3 } from './sculpt.ts'

export type Goal =
  | { kind: 'bring'; cargo: Partial<Cargo> }
  | { kind: 'scan'; count: number }
  | { kind: 'win'; count: number }
  | { kind: 'go'; to: string }
export type Quest = { id: string; title: string; by: 'Vox' | 'Ione'; ask: string; goal: Goal; todo: string; thanks: string; credits: number; standing?: Partial<Record<Side, number>>; flag?: string; when?: (ledger: Ledger) => boolean }

const done = (id: string) => (l: Ledger) => l.quests.done.includes(id)
export const QUESTS: readonly Quest[] = [
  { id: 'table-four', by: 'Vox', title: 'Table four wobbles', ask: '"Table four wobbles. It has wobbled for nine hundred years and today somebody said so. Bring me 3 springsteel from the belt."', goal: { kind: 'bring', cargo: { springsteel: 3 } }, todo: 'Bring 3 springsteel to Serendipity', thanks: 'Table four is still. The regulars find it unsettling. Vox gives you fifty credits and a look.', credits: 50 },
  { id: 'regulars', by: 'Vox', title: 'The regulars', ask: '"Some of my regulars do not like to be seen. I like to know they are well. Find 2 of them out there and scan them. Quietly."', goal: { kind: 'scan', count: 2 }, todo: 'Scan 2 shy creatures', thanks: '"Eating? Good. Asleep on a ceiling? Also good." Vox puts two names back on the board and seventy credits on the bar.', credits: 70 },
  { id: 'last-orders', by: 'Vox', title: 'Last orders, Neptune', ask: '"Two pints of pond water for the koi at Neptune. They paid in advance, in 1911. Do not spill it. It dreams."', goal: { kind: 'go', to: 'koi' }, todo: 'Take the pints to the koi at Neptune', thanks: 'The koi drank, and for a moment there was a third fish. Vox writes PAID against 1911 and pays you sixty.', credits: 60 },
  { id: 'house-rules', by: 'Vox', title: 'House rules', ask: '"The casino upstairs says my customers never win. Win 3 hands of blackjack, please. For morale."', goal: { kind: 'win', count: 3 }, todo: 'Win 3 hands of blackjack', thanks: 'There is a cheer when you come back down. Somebody has kept score on the wall. Fifty credits, and your name in chalk.', credits: 50 },
  { id: 'glass', by: 'Vox', title: 'A longer sign', ask: '"The sign says SERENDIPIT. I cannot afford the Y. 3 lumenite would do it. The cold worlds have it."', goal: { kind: 'bring', cargo: { lumenite: 3 } }, todo: 'Bring 3 lumenite to Serendipity', thanks: 'It says SERENDIPITY. People stop to read all of it. Vox cries a little, in amber, and gives you a hundred.', credits: 100, flag: 'sign', when: done('table-four') },
  { id: 'itch', by: 'Ione', title: 'Ione has an itch', ask: 'A voice like weather, very gently: "They have built a roulette terrace on a nerve. I have asked for eleven years. If it stood on 4 velvetite, it would not hurt."', goal: { kind: 'bring', cargo: { velvetite: 4 } }, todo: 'Bring 4 velvetite for Ione', thanks: 'You feel it through the springs: a planet letting its shoulder down. "Oh," says Ione. "Oh, that is what that was like."', credits: 0, flag: 'itch', when: l => l.quests.done.length >= 1 },
  { id: 'deed', by: 'Ione', title: 'The deed', ask: '"They say I agreed to this. I was a child. There was no translator. The paper is in the Auditor\'s small desk by Mars. I would like to read it."', goal: { kind: 'go', to: 'auditor' }, todo: 'Fetch the deed from the Auditor\'s desk by Mars', thanks: '', credits: 0, flag: 'deed', when: done('itch') },
]
export const quest = (id: string | null) => QUESTS.find(q => q.id === id)
export const offered = (ledger: Ledger) => QUESTS.filter(q => !ledger.quests.done.includes(q.id) && (!q.when || q.when(ledger)))
export function met(ledger: Ledger, q: Quest): boolean {
  return q.goal.kind === 'bring' ? affords(ledger, q.goal.cargo) : ledger.quests.count >= (q.goal.kind === 'go' ? 1 : q.goal.count)
}
/** Where the armrest map and the autopilot point for the quest in hand, or null when it is wherever you like. */
export function questTarget(ledger: Ledger, mined: readonly string[]): { at: Vec3; reach: number; berth?: Vec3 } | null {
  if (has(ledger, 'medicine')) return place('camp')!
  const q = quest(ledger.quests.active)
  if (!q) return null
  if (q.id === 'deed' && has(ledger, 'deed')) return place('serendipity')!
  if (met(ledger, q)) return place('serendipity')!
  if (q.goal.kind === 'go') return encounter(q.goal.to)!
  if (q.goal.kind === 'win') return place('serendipity')!
  if (q.goal.kind === 'bring') { const cargo = q.goal.cargo, left = DEPOSITS.find(d => cargo[d.mineral] && !mined.includes(d.id)); return left ? { at: left.at, reach: 11 } : null }
  return null
}
