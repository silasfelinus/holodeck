// Kind Robots games on a surface (t-045): what a point on the picture means,
// when a hand is touching it, and where a page's question is answered. Pure,
// so it is unit tested.
import { GAME_PICTURE } from '../../../packages/scene-protocol/games.ts'

export const GAME_ASPECT = GAME_PICTURE.width / GAME_PICTURE.height

/** Texture coordinates (v up) as fractions of the page from its top left. */
export function surfacePoint(u: number, v: number): { x: number; y: number } | null {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  return { x: clamp(u), y: clamp(1 - v) }
}

/** A hand counts as on the picture from this far in front, presses this near, and lets go a little further out. */
export const TOUCH = { near: 0.09, press: 0.006, release: 0.022, through: -0.12 }
/**
 * A controller's tip in the picture's own space (x right, y up, the reader at
 * -z): where it points and whether it presses; null when it is not at the picture.
 */
export function touchDepth([x, y, z]: [number, number, number], size: { width: number; height: number }, pressing: boolean) {
  const front = -z, u = x / size.width + 0.5, v = y / size.height + 0.5
  if (u < 0 || u > 1 || v < 0 || v > 1 || front > TOUCH.near || front < TOUCH.through) return null
  // Coming up from under the table is not a press.
  if (front < 0 && !pressing) return front < -0.03 ? null : { at: surfacePoint(u, v)!, pressed: true }
  return { at: surfacePoint(u, v)!, pressed: front < (pressing ? TOUCH.release : TOUCH.press) }
}

/** The question card's size, as fractions of the picture, in its middle. */
export const DIALOG_CARD = { width: 0.56, height: 0.45 }
/** The answer a press gives: true OK, false Cancel, null neither. The buttons are the card's bottom third. */
export function dialogButtonAt(x: number, y: number, choice: boolean): boolean | null {
  const u = (x - 0.5) / DIALOG_CARD.width + 0.5, v = (y - 0.5) / DIALOG_CARD.height + 0.5
  if (u < 0.05 || u > 0.95 || v < 0.7 || v > 0.96) return null
  if (!choice) return true
  return u > 0.52 ? true : u < 0.48 ? false : null
}
