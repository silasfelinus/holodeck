import { PRACTICE_LABELS, PRACTICE_STYLES, type PracticeStyle } from '../../../packages/hidden-worlds/practice-targets.ts'

export const AR_TARGETS_ENTRY = { x: 470, y: 400, width: 266, height: 46 } as const
type Rect = { x: number; y: number; width: number; height: number }
type Press = 'toggle' | 'back' | PracticeStyle
export type ArTargetsControl = { enabled: boolean; style: PracticeStyle; toggle(): void; choose(style: PracticeStyle): void }
export const arTargetsHit = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height
export const AR_TARGETS_CONTROLS: readonly { rect: Rect; action: Press }[] = [
  { rect: { x: 32, y: 174, width: 704, height: 62 }, action: 'toggle' },
  ...PRACTICE_STYLES.map((action, i) => ({ rect: { x: 32 + i * 238, y: 278, width: 228, height: 70 }, action })),
  { rect: { x: 32, y: 438, width: 704, height: 48 }, action: 'back' },
]
export function arTargetButtons(state: ArTargetsControl) {
  return AR_TARGETS_CONTROLS.map(({ rect, action }) => ({
    ...rect, action, label: action === 'toggle' ? 'Targets: ' + (state.enabled ? 'on' : 'off') :
      action === 'back' ? '← Room comfort' : PRACTICE_LABELS[action],
    active: action === 'toggle' ? state.enabled : action === state.style,
  }))
}
