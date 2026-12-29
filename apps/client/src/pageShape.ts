// How the picture and the tablet share the page (owner direction 2026-12-23: "option to
// override landscape or portrait tablet stacking or row versus screen, but we should be
// smart"). Pure sums; pageLayout.ts puts them on the page.
export type Arrange = 'auto' | 'side' | 'stack'
export const ARRANGE = ['auto', 'side', 'stack'] as const
export const ARRANGE_NAMES: Readonly<Record<Arrange, string>> = { auto: 'Auto', side: 'Side by side', stack: 'Stacked' }
export const isArrange = (value: unknown): value is Arrange => ARRANGE.includes(value as Arrange)
/** Width over height of the tablet's face. */
export const FACE = 1.5
const LEAST = 288, MOST = 672

const between = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
/** How wide the tablet is in a space of so many pixels, beside the picture or under it. */
export function tabletWidth(shape: 'side' | 'stack', width: number, height: number): number {
  const wide = shape === 'side'
    ? Math.min(between(width * 0.36, LEAST, Math.min(MOST, height * FACE)), width / 2)
    : Math.min(width, height * 0.42 * FACE)
  return Math.max(1, Math.round(wide))
}
/** Keep the scene the larger pane; the desktop face can use more of the spare height. */
export function desktopTabletWidth(width: number, height: number, tabletOnly: boolean): number {
  const frame = 24
  const fitting = Math.max(1, (height - frame) * FACE)
  const room = tabletOnly ? width : Math.min(width * 0.46, 900)
  return Math.max(1, Math.floor(Math.min(room, fitting)))
}
/** The part of a picture that is any use: a sliver, or a strip far wider than it is high, shows little more than its middle. */
const useful = (width: number, height: number) => width <= 0 || height <= 0 ? 0 : Math.min(width, height * 2) * Math.min(height, width * 1.3)
/** Beside each other or one over the other: as chosen, or else whichever leaves the larger picture. */
export function shapeOf(choice: Arrange, width: number, height: number): 'side' | 'stack' {
  if (choice !== 'auto') return choice
  const side = useful(width - tabletWidth('side', width, height), height)
  const stack = useful(width, height - tabletWidth('stack', width, height) / FACE)
  return side >= stack ? 'side' : 'stack'
}
