// What the card of the music worlds' speed test says and offers (Conductor
// resonance-worlds t-025). Words only: worldSpeedCard.ts draws them.
import { VERDICT_LABELS } from '../../../packages/gallery-core/speedTest.ts'
import { stepLabel, suggestedStart, worldSpeedLines, worldSpeedTitle } from '../../../packages/resonance/worldSpeed.ts'
import type { WorldSpeedResult } from '../../../packages/resonance/worldSpeed.ts'
import type { WorldSpeedTest } from './worldSpeedTest.ts'

export type CardButton = 'start' | 'stop' | 'use' | 'again' | 'done'
export type CardView = { title: string; lines: { text: string; quiet?: boolean }[]; buttons: { id: CardButton; label: string; strong?: boolean }[] }

/** What the card says now; null while there is nothing to say. `offered`: somebody came by a link that asks for the test. */
export function cardView(test: Pick<WorldSpeedTest, 'view' | 'kept'>, offered: boolean, used: WorldSpeedResult | null): CardView | null {
  const { state, step, at, of, before, target, result, message } = test.view
  if (state === 'preparing' || (state === 'running' && !step)) return { title: 'Speed test', lines: [{ text: 'Getting ready\u2026' }, { text: 'Stay where you are and look ahead. The worlds change round you.', quiet: true }], buttons: [{ id: 'stop', label: 'Stop' }] }
  if (step) return { title: 'Speed test \u00b7 ' + at + ' of ' + of + ' or more', lines: [{ text: stepLabel(step) }, ...(before ? [{ text: 'The last one: ' + Math.round(before.fps) + ' of ' + target + ' frames a second, ' + VERDICT_LABELS[before.verdict], quiet: true }] : []), { text: 'Look straight ahead. Nothing to do.', quiet: true }], buttons: [{ id: 'stop', label: 'Stop' }] }
  if (result) {
    const start = suggestedStart(result)
    return { title: worldSpeedTitle(result), lines: [...worldSpeedLines(result).map(text => ({ text })), { text: used === result ? 'In use here from now on.' : test.kept(result.id) ? 'Kept with your account.' + (result.immersive ? ' Its headset, frame rates and version may show on this Holodeck\u2019s public speed page.' : '') : 'Kept on this device. Join your room and it goes to your account.', quiet: true }],
      buttons: [...(start && used !== result ? [{ id: 'use' as const, label: 'Use what it held', strong: true }] : []), { id: 'again', label: 'Run it again' }, { id: 'done', label: 'Done' }] }
  }
  if (message) return { title: 'Speed test', lines: [{ text: message }], buttons: [{ id: 'done', label: 'Done' }] }
  return offered ? { title: 'Speed test of the music worlds', lines: [{ text: 'It takes you through every music world by itself, in four to ten minutes.' }, { text: 'It makes no sound, and brings you back here.', quiet: true }], buttons: [{ id: 'start', label: 'Start', strong: true }, { id: 'done', label: 'Not now' }] } : null
}
