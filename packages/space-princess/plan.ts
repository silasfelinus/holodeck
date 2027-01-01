// The bridge: where everything on it stands (docs/space-princess.md). Metres; the captain's
// eyes are over the origin, +z is ahead through the viewport, +x to the right. Owner direction,
// 2026-12-29: "seated captain, huge curved viewport looking into outer space ahead, with ship
// and crew visible across an open bridge behind".
export type V3 = [number, number, number]
export const RAD = Math.PI / 180

/** A seated captain's eyes over the top of the chair's step; whoever stands or is taller has the bridge brought up to them. */
export const EYE = 1.2
/** The deck that the crew stands on, below the chair's own step. */
export const DECK = -0.35
/** The middle of the shell: the captain's eyes. */
export const EYES: V3 = [0, EYE, 0]

/** Metres for each of the flight's own units: how big everything outside is. */
export const SCALE = 3

const SIDE = 78, EAR = 40, EAR_WIDE = 15
/** How far out the shell is, by compass: round ahead, longer behind. */
export function shellRadius(az: number): number { const k = Math.max(0, -Math.cos(az)); return 5.2 + 2.6 * k * k * (3 - 2 * k) }
/** The viewport's edge, in degrees up and down, at so many degrees to a side: a wide smile below and two cat's ears above. */
export function windowAt(degrees: number): { low: number; high: number } | null {
  const a = Math.abs(degrees); if (a > SIDE) return null
  const end = Math.sqrt(Math.max(0, 1 - ((a / SIDE) ** 6)))
  const ear = Math.max(0, 1 - Math.abs(a - EAR) / EAR_WIDE)
  return { low: 6 - 30 * end, high: 6 + (35 + 19 * ear) * end }
}
export const WINDOW_SIDE = SIDE
/** The open back of the bridge, in the same terms. */
export const ARCH = { side: 40, high: 33 } as const
export function archAt(degrees: number): { low: number; high: number } | null {
  const a = Math.abs(degrees); return a > ARCH.side ? null : { low: -90, high: -10 + (ARCH.high + 10) * Math.sqrt(1 - (a / ARCH.side) ** 2.6) }
}
/** A point of the shell, `inside` metres nearer than the wall. */
export function shellPoint(az: number, el: number, inside = 0): V3 {
  const r = shellRadius(az * RAD) - inside, c = Math.cos(el * RAD)
  return [Math.sin(az * RAD) * c * r, EYE + Math.sin(el * RAD) * r, Math.cos(az * RAD) * c * r]
}

/** The curved desk in front of the captain, and the picture on it. */
export const DESK = { near: 0.72, far: 1.12, low: 0.66, high: 0.86, half: 46, screen: 25 } as const
/** A point on the desk's slope: degrees to the side, and how far up it. */
export function deskPoint(az: number, up: number, above = 0): V3 {
  const r = DESK.near + (DESK.far - DESK.near) * up, slope = Math.atan2(DESK.high - DESK.low, DESK.far - DESK.near)
  const out = r - Math.sin(slope) * above
  return [Math.sin(az * RAD) * out, DESK.low + (DESK.high - DESK.low) * up + Math.cos(slope) * above, Math.cos(az * RAD) * out]
}
/** The desk's own buttons, on the picture: x and y from its top left corner, all out of 1. */
export const BUTTONS = [
  { id: 'go', x: 0.02, y: 0.60, w: 0.34, h: 0.36 },
  { id: 'calm', x: 0.385, y: 0.60, w: 0.18, h: 0.36 },
  { id: 'sound', x: 0.585, y: 0.60, w: 0.18, h: 0.36 },
  { id: 'leave', x: 0.785, y: 0.60, w: 0.195, h: 0.36 },
] as const
export type ButtonId = typeof BUTTONS[number]['id']
/** Where a line meets the desk's picture, from its top left corner, or null. */
export function deskHit(from: V3, way: V3): { x: number; y: number } | null {
  // The slope is a cone round the captain: walked along, then closed in on.
  const slope = (DESK.high - DESK.low) / (DESK.far - DESK.near), over = (t: number) => { const x = from[0] + way[0] * t, y = from[1] + way[1] * t, z = from[2] + way[2] * t; return y - DESK.low - (Math.hypot(x, z) - DESK.near) * slope }
  let a = 0, b = -1; for (let t = 0.02; t < 2.6; t += 0.02) { if (over(t) <= 0) { b = t; break } a = t }
  if (b < 0 || over(0) <= 0) return null
  for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (over(m) > 0) a = m; else b = m }
  const x = from[0] + way[0] * b, z = from[2] + way[2] * b, az = Math.atan2(x, z) / RAD, up = (Math.hypot(x, z) - DESK.near) / (DESK.far - DESK.near)
  return Math.abs(az) <= DESK.screen && up >= 0.06 && up <= 0.94 ? { x: (az / DESK.screen + 1) / 2, y: 1 - (up - 0.06) / 0.88 } : null
}
export const buttonAt = (hit: { x: number; y: number } | null, slack = 0.012): ButtonId | null => hit ? BUTTONS.find(b => hit.x >= b.x - slack && hit.x <= b.x + b.w + slack && hit.y >= b.y - slack && hit.y <= b.y + b.h + slack)?.id ?? null : null

/** The crew, as Kind Robots' bible of the cast has them: the color and the mark on the console are each pilot's own. */
export const CREW = [
  { id: 'azure', name: 'Azure', color: '#35e0ff', mark: 'needle', az: -124, far: 3.15, tall: 1.16, foot: 0.64 },
  { id: 'maribel', name: 'Maribel', color: '#ff5fb4', mark: 'petal', az: 124, far: 3.15, tall: 1.05, foot: 0.62 },
  { id: 'solenne', name: 'Solenne', color: '#ffd02e', mark: 'rings', az: -153, far: 4.5, tall: 1.12, foot: 0.72 },
  { id: 'vivi', name: 'Vivi', color: '#b98bff', mark: 'star', az: 153, far: 4.5, tall: 1.08, foot: 0.62 },
] as const
export type CrewId = typeof CREW[number]['id'] | 'lilt'
/** Lilt-7 keeps a light on the end of the desk. */
export const LILT = { at: [-1.18, 0.98, 0.78] as V3, tall: 0.36, color: '#ff6fd8' } as const
export const crewPlace = (c: { az: number; far: number }): V3 => [Math.sin(c.az * RAD) * c.far, DECK, Math.cos(c.az * RAD) * c.far]
export const NAMES: Record<CrewId, string> = { azure: 'Azure', maribel: 'Maribel', solenne: 'Solenne', vivi: 'Vivi', lilt: 'Lilt-7' }

/** The two paws under the viewport, where the shots come from. */
export const PAWS: readonly V3[] = [[-3.5, -1.75, 11.5], [3.5, -1.75, 11.5]]
