// How the Space Couch flies (t-138). The couch and whoever sits on it never
// move: the room, the ground, the clouds and at last a whole small solar
// system move round them, so the couch, the rug and the lamp are a steady
// reference from the first shudder to the last landing. Pure and unit tested;
// spaceCouchRoom.ts draws what this says.
import { clamp, smooth } from './sculpt.ts'
import type { Vec3 } from './sculpt.ts'

/** Seconds after the button. */
export const TIMES = { roof: 0.9, open: 4.6, lift: 5.4, clouds: 23.6, cold: 27, coldest: 34.5, bubble: 39, warm: 42, arrive: 46.5 } as const
/** How high the clouds are over the house, and how high the couch is when it is all white. */
export const CLOUDS = { low: 104, high: 196, white: 150 }
/** The globe the ground turns into, in ascent metres, and how far off it is at the end. */
export const GLOBE = { radius: 300, near: 26, far: 1150 }

const LIFT_EASE = 6, LIFT_PUSH = 0.25, LIFT_GROW = 0.158
/** Metres above the living room floor: a slow float through the roof, then faster. */
export function heightAt(seconds: number) {
  const u = seconds - TIMES.lift
  if (u <= 0) return 0
  if (u < LIFT_EASE) return LIFT_PUSH * u * u
  const speed = 2 * LIFT_PUSH * LIFT_EASE
  return LIFT_PUSH * LIFT_EASE ** 2 + speed / LIFT_GROW * (Math.exp(LIFT_GROW * (u - LIFT_EASE)) - 1)
}
/** When the couch is in the middle of the white: the ground is swapped for the globe there, unseen. */
export const WHITE_AT = (() => { let low: number = TIMES.lift, high: number = TIMES.arrive; for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (heightAt(mid) < CLOUDS.white) low = mid; else high = mid } return high })()

export type Ascent = {
  /** Metres above the floor, while the ground is still the ground. */
  height: number
  /** Metres above the globe, once the clouds are below. */
  altitude: number
  /** The ground has become the globe. */
  above: boolean
  /** 0 shut, 1 wide open. */
  roof: number
  /** How thick the cloud is right here. */
  white: number
  /** Blue sky left, 1 to 0, and stars out, 0 to 1. */
  sky: number
  stars: number
  /** 0 comfortable, 1 bitter. */
  cold: number
  /** 0 none, 1 whole. */
  bubble: number
  /** 0 the ground's scale, 1 the solar system's. */
  arrive: number
  /** Trembling of what is loose, never of the view. */
  shake: number
  done: boolean
}
export function ascentAt(seconds: number): Ascent {
  const t = Math.max(0, seconds), above = t >= WHITE_AT, height = heightAt(Math.min(t, WHITE_AT + 3))
  const climb = clamp((t - WHITE_AT) / (TIMES.arrive - WHITE_AT))
  // Constant growth: the globe shrinks evenly to the eye, and settles at the end.
  const eased = climb < 0.8 ? climb : 0.8 + 0.2 * Math.sin((climb - 0.8) / 0.2 * Math.PI / 2) * 0.9 + 0.02 * smooth(0.8, 1, climb)
  return {
    height, above,
    altitude: GLOBE.near * (GLOBE.far / GLOBE.near) ** eased,
    roof: smooth(TIMES.roof, TIMES.open, t),
    white: smooth(CLOUDS.low + 14, CLOUDS.white - 8, height) * (above ? 1 - smooth(WHITE_AT + 0.4, WHITE_AT + 2.6, t) : 1),
    sky: 1 - smooth(WHITE_AT + 1.5, TIMES.coldest + 1, t),
    stars: smooth(TIMES.cold, TIMES.coldest + 2, t),
    cold: smooth(TIMES.cold, TIMES.coldest, t) * (1 - smooth(TIMES.bubble + 1, TIMES.warm + 2, t)),
    bubble: smooth(TIMES.bubble, TIMES.bubble + 1.9, t),
    arrive: smooth(TIMES.warm, TIMES.arrive, t),
    shake: smooth(1.2, TIMES.lift, t) * (1 - smooth(TIMES.lift + 1.5, TIMES.lift + 6, t)),
    done: t >= TIMES.arrive,
  }
}
/** Fahrenheit, on the armrest's dial. */
export function temperature(a: Pick<Ascent, 'cold'>) { return Math.round(70 - 146 * a.cold) }
/** The way home: the same road, faster, with the bubble kept until the clouds are above. */
export const HOME_SPEED = 2.6
export function descentAt(seconds: number): Ascent & { landed: boolean } {
  const t = TIMES.arrive - Math.max(0, seconds) * HOME_SPEED, end = TIMES.lift - 1
  // The last few metres come down gently.
  const low = 14, slow = t > low ? t : low - (low - t) * 0.55
  const a = ascentAt(Math.max(0, slow))
  return { ...a, cold: 0, shake: 0, bubble: smooth(TIMES.lift + 6, TIMES.lift + 11, slow), roof: slow > end ? 1 : smooth(end - 3.2, end, slow), landed: slow <= end - 3.2 }
}

/** Where the couch is in the solar system, and which way it faces. Yaw 0 looks along +z. */
export type Flight = { at: Vec3; yaw: number; /** Metres a second along the heading, upward, and radians a second. */ speed: number; climb: number; turn: number }
/** Sticks or keys, each -1 to 1: ahead, to the right, up. */
export type Steer = { thrust: number; turn: number; climb: number }
export const STILL: Steer = { thrust: 0, turn: 0, climb: 0 }
export const FLYING = { speed: 17, back: 5, climb: 7, turn: 0.62, edge: 292, ceiling: 62, ease: 0.75, turnEase: 0.28 }
export type Body = { id: string; at: Vec3; radius: number }
/** How near the couch may come to a world: the bubble, and a little. */
export const CLEARANCE = 4.2

const stick = (value: number) => { const v = Number.isFinite(value) ? clamp(value, -1, 1) : 0, push = Math.abs(v); return push < 0.15 ? 0 : Math.sign(v) * ((push - 0.15) / 0.85) ** 1.4 }
export function steerFrom(thrust: number, turn: number, climb: number): Steer { return { thrust: stick(thrust), turn: stick(turn), climb: stick(climb) } }

/** One frame of flight. `pace` slows everything, for a gentle ride or a conversation. The couch stays level throughout. */
export function flyStep(flight: Flight, steer: Steer, seconds: number, bodies: readonly Body[], pace = 1): Flight {
  const dt = clamp(Number.isFinite(seconds) ? seconds : 0, 0, 0.1)
  if (!dt) return flight
  const ease = (now: number, want: number, time: number) => now + (want - now) * (1 - Math.exp(-dt / time))
  const speed = ease(flight.speed, steer.thrust * (steer.thrust > 0 ? FLYING.speed : FLYING.back) * pace, FLYING.ease)
  const climb = ease(flight.climb, steer.climb * FLYING.climb * pace, FLYING.ease)
  const turn = ease(flight.turn, steer.turn * FLYING.turn * Math.max(0.6, pace), FLYING.turnEase)
  const yaw = wrap(flight.yaw + turn * dt)
  let at: Vec3 = [flight.at[0] + Math.sin(yaw) * speed * dt, clamp(flight.at[1] + climb * dt, -FLYING.ceiling, FLYING.ceiling), flight.at[2] + Math.cos(yaw) * speed * dt]
  // Worlds are round and the bubble is springy: slide round, never through.
  for (const body of bodies) {
    const dx = at[0] - body.at[0], dy = at[1] - body.at[1], dz = at[2] - body.at[2], far = Math.hypot(dx, dy, dz), least = body.radius + CLEARANCE
    if (far >= least) continue
    const k = far > 1e-6 ? least / far : 0
    at = k ? [body.at[0] + dx * k, body.at[1] + dy * k, body.at[2] + dz * k] : [body.at[0], body.at[1] + least, body.at[2]]
  }
  const out = Math.hypot(at[0], at[2])
  if (out > FLYING.edge) at = [at[0] * FLYING.edge / out, at[1], at[2] * FLYING.edge / out]
  return { at, yaw, speed, climb, turn }
}
export const wrap = (angle: number) => { const a = (angle + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI }

/** The couch flies itself toward a place, and stops short of it. */
export function autopilot(flight: Flight, to: Vec3, stop: number, bodies: readonly Body[] = []): Steer & { there: boolean } {
  let aim = to
  const reach = Math.hypot(to[0] - flight.at[0], to[2] - flight.at[2])
  // A world in the way is passed on its nearer side.
  for (const body of bodies) {
    const bx = body.at[0] - flight.at[0], bz = body.at[2] - flight.at[2], along = (bx * (to[0] - flight.at[0]) + bz * (to[2] - flight.at[2])) / (reach || 1)
    if (along < 0 || along > reach - 1 || along > 90) continue
    const side = (bx * (to[2] - flight.at[2]) - bz * (to[0] - flight.at[0])) / (reach || 1), wide = body.radius + CLEARANCE + 5
    if (Math.abs(side) > wide || Math.abs(body.at[1] - flight.at[1]) > wide) continue
    const sign = side > 0 ? -1 : 1, rx = (to[2] - flight.at[2]) / (reach || 1), rz = -(to[0] - flight.at[0]) / (reach || 1)
    aim = [body.at[0] + rx * wide * sign, to[1], body.at[2] + rz * wide * sign]
    break
  }
  const dx = aim[0] - flight.at[0], dz = aim[2] - flight.at[2], off = wrap(Math.atan2(dx, dz) - flight.yaw), rise = to[1] - flight.at[1]
  const there = Math.hypot(reach, rise) <= stop
  return {
    there,
    turn: clamp(off * 1.8, -1, 1),
    thrust: there ? 0 : Math.max(0, Math.cos(off)) ** 3 * clamp((reach - stop * 0.8) / 22, 0.12, 1),
    climb: clamp(rise / 5, -1, 1),
  }
}

/** For anyone who asked their device for less motion: a handful of still views, each reached through a white fade. */
const STILLS = [0, 5.2, 11, 17, 22, 30, 36.5, 41, TIMES.arrive] as const
export function stillAt(seconds: number): { at: number; fade: number } {
  const i = STILLS.reduce<number>((n, s, k) => seconds >= s ? k : n, 0), next = STILLS[i + 1]
  const near = Math.min(seconds - STILLS[i]!, next === undefined ? Infinity : next - seconds)
  return { at: STILLS[i]!, fade: i === 0 && seconds < 1 ? 0 : 1 - smooth(0, 0.7, near) }
}
