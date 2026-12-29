// What a bloom in the sky draws (Conductor resonance-worlds t-030): points along a few
// strokes, one for each spark, so that a firework is a jellyfish in the sea and a cat over the
// club. A figure lies in a box from -1 to 1, x to the right and y up for whoever looks at it.
export type Point = readonly [number, number, number]
export type Figure = readonly Point[]
/** Sparks in one bloom. */
export const BLOOM_SPARKS = 52
const TAU = Math.PI * 2

/** Points at even steps along all the strokes together. */
export function along(strokes: readonly (readonly (readonly number[])[])[], many = BLOOM_SPARKS): Figure {
  const lines = strokes.map(s => { const far = [0]; for (let i = 1; i < s.length; i++) far.push(far[i - 1]! + Math.hypot(...[0, 1, 2].map(k => (s[i]![k] ?? 0) - (s[i - 1]![k] ?? 0)))); return { s, far, long: far.at(-1)! } })
  const whole = lines.reduce((sum, l) => sum + l.long, 0)
  return Array.from({ length: many }, (_, n): Point => {
    let at = (n + 0.5) / many * whole, line = 0
    while (line < lines.length - 1 && at > lines[line]!.long) at -= lines[line++]!.long
    const { s, far, long } = lines[line]!, d = Math.min(at, long); let i = 1
    while (i < far.length - 1 && far[i]! < d) i++
    const k = (d - far[i - 1]!) / Math.max(1e-6, far[i]! - far[i - 1]!)
    return [0, 1, 2].map(c => (s[i - 1]![c] ?? 0) + ((s[i]![c] ?? 0) - (s[i - 1]![c] ?? 0)) * k) as unknown as Point
  })
}
/** A stroke from a formula, t from 0 to 1. */
export const curve = (of: (t: number) => readonly number[], steps = 48) => Array.from({ length: steps + 1 }, (_, i) => of(i / steps))
const oval = (x: number, y: number, rx: number, ry = rx, from = 0, to = 1) => curve(t => { const a = (from + (to - from) * t) * TAU; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] }, 28)
const flip = (stroke: readonly (readonly number[])[]) => stroke.map(([x, ...rest]) => [-x!, ...rest])
/** A ball, for a bloom that only blooms. */
export const BALL: Figure = Array.from({ length: BLOOM_SPARKS }, (_, i): Point => { const y = 1 - 2 * (i + 0.5) / BLOOM_SPARKS, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r] })
const petals = (many: number, deep: number, turn = 0) => curve(t => { const a = t * TAU + turn, r = 1 - deep * (0.5 - 0.5 * Math.cos(a * many)); return [Math.sin(a) * r, Math.cos(a) * r] }, 120)
const pointed = (points: number, inner: number) => curve(t => { const k = t * points * 2, i = Math.floor(k), f = k - i, r = (n: number) => n % 2 ? inner : 1, a = (n: number) => n / (points * 2) * TAU, p = (n: number) => [Math.sin(a(n)) * r(n), Math.cos(a(n)) * r(n)]; const [ax, ay] = p(i) as [number, number], [bx, by] = p(i + 1) as [number, number]; return [ax + (bx - ax) * f, ay + (by - ay) * f] }, points * 2 * 8)

export const FIGURES = {
  // The sea
  jellyfish: along([oval(0, 0.18, 0.78, 0.78, 0, 0.5), curve(t => [-0.78 + 1.56 * t, 0.18 - 0.09 * Math.abs(Math.sin(t * Math.PI * 4))]), ...[-0.5, -0.17, 0.17, 0.5].map((x, i) => curve(t => [x + 0.1 * Math.sin(t * 7 + i), 0.1 - t * (1 - 0.12 * (i % 2))]))]),
  starfish: along([petals(5, 0.62)]),
  seahorse: along([curve(t => { const a = t * 4.9; return t < 0.62 ? [-0.05 + 0.34 * Math.sin(t / 0.62 * 4.4 + 0.5), 0.62 - t / 0.62 * 1.1] : [0.02 + (0.32 - 0.26 * (t - 0.62) / 0.38) * Math.cos(a * 1.9 - 1.2), -0.66 + (0.28 - 0.22 * (t - 0.62) / 0.38) * Math.sin(a * 1.9 - 1.2)] }, 60), oval(0.12, 0.72, 0.2, 0.17), curve(t => [0.3 + 0.42 * t, 0.7 - 0.12 * t]), curve(t => [-0.22 - 0.24 * Math.sin(t * Math.PI), 0.32 - 0.5 * t])]),
  ray: along([[[-1, -0.12], [-0.45, 0.32], [-0.16, 0.46], [-0.1, 0.62], [0, 0.44], [0.1, 0.62], [0.16, 0.46], [0.45, 0.32], [1, -0.12]], curve(t => [-1 + t, -0.12 - 0.1 * Math.sin(t * Math.PI) - 0.24 * t * t]), flip(curve(t => [-1 + t, -0.12 - 0.1 * Math.sin(t * Math.PI) - 0.24 * t * t])), curve(t => [0.1 * Math.sin(t * 5), -0.36 - 0.6 * t])]),
  // The glen
  butterfly: along([...[1, -1].flatMap(m => [curve(t => { const a = t * TAU, x = 0.5 + 0.46 * Math.cos(a), y = 0.42 + 0.4 * Math.sin(a) + 0.3 * (x - 0.5); return [m * x, y] }, 30), curve(t => { const a = t * TAU, x = 0.4 + 0.32 * Math.cos(a), y = -0.42 + 0.34 * Math.sin(a) - 0.3 * (x - 0.4); return [m * x, y] }, 24), curve(t => [m * 0.24 * t, 0.42 + 0.5 * t ** 0.7])]), curve(t => [0, 0.4 - 0.95 * t])]),
  flower: along([petals(6, 0.5), oval(0, 0, 0.2)]),
  dandelion: along([oval(0, 0.3, 0.68), ...Array.from({ length: 9 }, (_, i) => curve(t => { const a = i / 9 * TAU; return [Math.sin(a) * 0.6 * t, 0.3 + Math.cos(a) * 0.6 * t] }, 6)), curve(t => [0.08 * Math.sin(t * 3), 0.3 - 1.3 * t])]),
  toadstool: along([oval(0, 0.05, 0.9, 0.8, 0, 0.5), curve(t => [-0.9 + 1.8 * t, 0.05 - 0.1 * Math.sin(t * Math.PI)]), curve(t => [-0.2 - 0.06 * t, -0.05 - 0.85 * t]), curve(t => [0.2 + 0.06 * t, -0.05 - 0.85 * t]), oval(-0.3, 0.42, 0.13), oval(0.3, 0.38, 0.1)]),
  // The club
  cat: along([[...curve(t => { const a = (0.5 - 0.36 + 0.72 * t) * TAU; return [0.76 * Math.sin(a), -0.14 + 0.68 * Math.cos(a)] }, 40)], [[-0.6, 0.3], [-0.72, 0.98], [-0.22, 0.53], [0.22, 0.53], [0.72, 0.98], [0.6, 0.3]], oval(-0.3, 0.06, 0.1, 0.07), oval(0.3, 0.06, 0.1, 0.07), [[-0.16, -0.36], [0, -0.26], [0.16, -0.36]], [[-0.5, -0.2], [-1, -0.1]], [[0.5, -0.2], [1, -0.1]]]),
  paw: along([oval(0, -0.44, 0.5, 0.4), oval(-0.76, 0.14, 0.17, 0.23), oval(-0.28, 0.54, 0.18, 0.26), oval(0.28, 0.54, 0.18, 0.26), oval(0.76, 0.14, 0.17, 0.23)]),
  heart: along([curve(t => { const a = t * TAU; return [0.95 * Math.sin(a) ** 3, 0.12 + (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17] }, 90)]),
  bolt: along([[[0.28, 1], [-0.42, 0.02], [0.04, 0.02], [-0.3, -1], [0.5, 0.24], [0.06, 0.24], [0.28, 1]]]),
  // The theatre
  star: along([pointed(5, 0.42)]),
  moon: along([oval(0, 0, 0.92, 0.92, 0.16, 0.84), curve(t => { const a = (0.16 + 0.68 * (1 - t)) * TAU; return [0.42 + 0.92 * Math.cos(a) * 0.72, 0.92 * Math.sin(a)] })]),
  mask: along([curve(t => { const a = t * TAU; return [0.8 * Math.sin(a), 0.1 + Math.cos(a) * (Math.cos(a) > 0 ? 0.62 : 0.95)] }, 60), oval(-0.32, 0.2, 0.17, 0.11), oval(0.32, 0.2, 0.17, 0.11), curve(t => [-0.4 + 0.8 * t, -0.22 - 0.26 * Math.sin(t * Math.PI)])]),
  note: along([oval(-0.42, -0.62, 0.27, 0.2), oval(0.5, -0.42, 0.27, 0.2), [[-0.16, -0.6], [-0.16, 0.66], [0.76, 0.86], [0.76, -0.4]], [[-0.16, 0.4], [0.76, 0.6]]]),
  // The beach
  atom: along([...[0, 1, 2].map(k => curve(t => { const a = t * TAU, x = Math.cos(a), y = 0.34 * Math.sin(a), q = k * Math.PI / 3; return [x * Math.cos(q) - y * Math.sin(q), x * Math.sin(q) + y * Math.cos(q)] })), oval(0, 0, 0.12)]),
  crab: along([oval(0, -0.12, 0.52, 0.34), ...[1, -1].flatMap(m => [[[m * 0.44, 0.06], [m * 0.72, 0.30]], curve(t => { const a = (0.10 + 0.78 * t) * TAU; return [m * (0.74 + 0.20 * Math.sin(a)), 0.52 + 0.24 * Math.cos(a)] }, 20), [[m * 0.46, -0.26], [m * 0.86, -0.22], [m * 0.98, -0.56]], [[m * 0.36, -0.36], [m * 0.66, -0.50], [m * 0.72, -0.86]]]), oval(-0.18, 0.34, 0.09), oval(0.18, 0.34, 0.09)]),
  palm: along([curve(t => [0.10 * Math.sin(t * 2.6) - 0.05, -1 + 1.35 * t]), ...[-2.3, -1.45, -0.6, 0.6, 1.45, 2.3].map(a => curve(t => [Math.sin(a) * 0.86 * t, 0.35 + Math.cos(a) * 0.62 * t + 0.32 * t * (1 - t) - 0.34 * t * t]))]),
  squid: along([curve(t => { const a = t * TAU; return [0.34 * Math.sin(a) * (1.1 - 0.5 * Math.cos(a)), 0.46 + 0.52 * Math.cos(a)] }), ...[-0.24, -0.09, 0.09, 0.24].map((x, i) => curve(t => [x * (1 + 1.4 * t) + 0.10 * Math.sin(t * 6 + i), -0.02 - 0.96 * t])), oval(-0.13, 0.18, 0.07), oval(0.13, 0.18, 0.07)]),
} as const satisfies Record<string, Figure>
