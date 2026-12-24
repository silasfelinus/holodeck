// The measurements a costume is cut to (Conductor resonance-worlds t-015), taken
// from a sister's own model as she stands in her file: metres, +x her left, +y up,
// +z where she faces. A limb is a tube round its bone with a radius for every
// height and direction, so that a band sits on her arm and a skirt keeps clear of
// her thigh whatever her body sliders say. Pure numbers, no renderer.
export type Vec3 = [number, number, number]
/** A placement as Babylon and glTF both keep one: sixteen numbers, the place in the last four. */
export type Mat = ArrayLike<number>

export const place = (m: Mat, [x, y, z]: Readonly<Vec3>): Vec3 => [m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!]
const TAU = Math.PI * 2
const minus = (a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Readonly<Vec3>, b: Readonly<Vec3>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: Readonly<Vec3>): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** What costumes hold on to and keep clear of. The first is where it begins, the second where it ends. */
export const LIMBS = {
  hips: ['Hips', 'Spine02'], neck: ['neck', 'Head'],
  leftThigh: ['LeftUpLeg', 'LeftLeg'], rightThigh: ['RightUpLeg', 'RightLeg'], leftShin: ['LeftLeg', 'LeftFoot'], rightShin: ['RightLeg', 'RightFoot'],
  leftArm: ['LeftArm', 'LeftForeArm'], rightArm: ['RightArm', 'RightForeArm'], leftForearm: ['LeftForeArm', 'LeftHand'], rightForearm: ['RightForeArm', 'RightHand'],
  // A hand has no bone after it: it goes on the way the forearm came.
  leftHand: ['LeftHand', 'LeftForeArm'], rightHand: ['RightHand', 'RightForeArm'],
} as const
export type Limb = keyof typeof LIMBS
/** What cloth is kept out of. */
export const BULK = ['hips', 'leftThigh', 'rightThigh', 'leftShin', 'rightShin', 'leftHand', 'rightHand'] as const satisfies readonly Limb[]

/** The skin of one tube: `rows` along it, `sides` round it, and how far out it is there. */
export class Tube {
  readonly from: Vec3; readonly along: Vec3; readonly long: number
  /** Straight ahead as far as the limb allows, and square to that: an angle grows from the first to the second. */
  readonly ahead: Vec3; readonly aside: Vec3
  readonly rows: number; readonly sides: number
  readonly radii: Float32Array
  /** The furthest out it gets. */
  most = 0
  constructor(from: Vec3, to: Vec3, rows: number, sides: number, radii?: ArrayLike<number>) {
    this.from = from; const way = minus(to, from); this.long = Math.hypot(...way) || 1e-6; this.along = unit(way)
    const { along } = this, k = along[2]
    this.ahead = unit([-along[0] * k, -along[1] * k, 1 - k * k])
    // Her left, for a limb that goes up or down.
    const a = this.ahead, side: Vec3 = [a[1] * along[2] - a[2] * along[1], a[2] * along[0] - a[0] * along[2], a[0] * along[1] - a[1] * along[0]]
    this.aside = side[0] < 0 ? [-side[0], -side[1], -side[2]] : side
    this.rows = rows; this.sides = sides; this.radii = Float32Array.from(radii ?? new Float32Array(rows * sides))
    for (const r of this.radii) if (r > this.most) this.most = r
  }
  /** Along it 0 to 1, the angle, and how far out. */
  find(p: Readonly<Vec3>): [t: number, angle: number, out: number] {
    const d = minus(p, this.from), x = dot(d, this.ahead), y = dot(d, this.aside)
    return [dot(d, this.along) / this.long, Math.atan2(y, x), Math.hypot(x, y)]
  }
  radius(t: number, angle: number): number {
    const { rows, sides, radii } = this, r = Math.max(0, Math.min(1, t)) * (rows - 1), a = ((angle / TAU) % 1 + 1) % 1 * sides
    const r0 = Math.min(rows - 2, Math.floor(r)), a0 = Math.floor(a) % sides, a1 = (a0 + 1) % sides, u = r - r0, v = a - Math.floor(a)
    return (radii[r0 * sides + a0]! * (1 - v) + radii[r0 * sides + a1]! * v) * (1 - u) + (radii[(r0 + 1) * sides + a0]! * (1 - v) + radii[(r0 + 1) * sides + a1]! * v) * u
  }
  /** On her, or `lift` metres off her. */
  point(t: number, angle: number, lift = 0): Vec3 {
    const r = this.radius(t, angle) + lift, c = Math.cos(angle) * r, s = Math.sin(angle) * r, { from, along, ahead, aside, long } = this
    return [0, 1, 2].map(i => from[i]! + along[i]! * t * long + ahead[i]! * c + aside[i]! * s) as Vec3
  }
  /** Takes the furthest of these points in every direction; gaps are filled from beside them. */
  wrap(points: Iterable<Readonly<Vec3>>): this {
    const { rows, sides, radii } = this
    radii.fill(0)
    for (const p of points) {
      const [t, angle, out] = this.find(p)
      if (t < -0.5 / rows || t > 1 + 0.5 / rows) continue
      const r = Math.round(Math.max(0, Math.min(1, t)) * (rows - 1)), a = Math.round(((angle / TAU) % 1 + 1) % 1 * sides) % sides, i = r * sides + a
      if (out > radii[i]!) radii[i] = out
    }
    for (let pass = 0; pass < rows + sides && radii.some(v => !v); pass++) {
      const was = radii.slice()
      for (let r = 0; r < rows; r++) for (let a = 0; a < sides; a++) {
        if (was[r * sides + a]) continue
        // Round the limb first, and only then along it, where it may be another thickness.
        const beside = [was[r * sides + (a + 1) % sides]!, was[r * sides + (a + sides - 1) % sides]!].filter(v => v), above = [r ? was[(r - 1) * sides + a]! : 0, r < rows - 1 ? was[(r + 1) * sides + a]! : 0].filter(v => v)
        const from = beside.length ? beside : above
        if (from.length) radii[r * sides + a] = from.reduce((x, y) => x + y) / from.length
      }
    }
    this.most = 0
    for (const r of radii) if (r > this.most) this.most = r
    return this
  }
}

/** Points of her model: where each is, and the bone that has most to say about it. */
export type Skin = { positions: ArrayLike<number>; bones: readonly string[]; boots?: boolean }
/** The bone that each point goes with, out of the four it may hang on. */
export function heaviest(indices: ArrayLike<number>, weights: ArrayLike<number>, names: readonly string[]): string[] {
  return Array.from({ length: weights.length / 4 }, (_, i) => { let best = i * 4; for (let k = 1; k < 4; k++) if (weights[i * 4 + k]! > weights[best]!) best = i * 4 + k; return names[indices[best]!] ?? '' })
}

/** Everything about her that a costume is cut to. */
export type Body = {
  /** Where every bone begins. */
  at: Readonly<Record<string, Vec3>>
  limbs: Readonly<Record<Limb, Tube>>
  /** Round both legs and the waist together, from her knees to her ribs. */
  girth: Tube
  /** The middle of her belt, how high. */
  belt: number
  /** How high her boots come. */
  boots: number
  /** How high her hair, or her bare head, is over a place on her head: her left, and ahead. */
  crown(x: number, z: number): number
}
/** Bones whose skin a limb's tube takes in, where that is more than the bone it begins at. */
const MORE: Partial<Record<Limb, readonly string[]>> = { hips: ['Hips', 'Spine02'], leftShin: ['LeftLeg', 'LeftFoot'], rightShin: ['RightLeg', 'RightFoot'] }
const LOWER = new Set(['Hips', 'Spine02', 'Spine01', 'Spine', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'])
/** From the middle of her hips up to her belt: both sisters wear one there. */
const BELT = 0.08
const CELL = 0.02
/** From her wrist to her fingertips. */
const HAND = 0.17, PALM = 0.045

/** Takes her measurements. `head` is what is highest on her: her hair, or without any her head. */
export function measure(at: Readonly<Record<string, Vec3>>, skins: readonly Skin[], head: ArrayLike<number>): Body {
  const by = new Map<string, Vec3[]>()
  for (const { positions, bones } of skins) bones.forEach((bone, i) => { const list = by.get(bone); const p: Vec3 = [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!]; if (list) list.push(p); else by.set(bone, [p]) })
  const reach = (from: Vec3, elbow: Vec3): Vec3 => { const way = unit(minus(from, elbow)); return [from[0] + way[0] * HAND, from[1] + way[1] * HAND, from[2] + way[2] * HAND] }
  const hips = at.Hips!, limbs = Object.fromEntries(Object.entries(LIMBS).map(([limb, [from, to]]) => {
    // Her hips reach down to where her legs are two, and stand upright whatever way the spine leans.
    const tube = limb === 'hips' ? new Tube([0, hips[1] - 0.17, hips[2]], [0, hips[1] + 0.2, hips[2]], 9, 24) : new Tube(at[from]!, limb.endsWith('Hand') ? reach(at[from]!, at[to]!) : at[to]!, 9, 16)
    // Fingers are thin and seldom together: what cloth meets there is the palm.
    if (limb.endsWith('Hand')) return [limb, new Tube(tube.from, reach(at[from]!, at[to]!), 9, 16, new Float32Array(9 * 16).fill(PALM))]
    return [limb, tube.wrap((MORE[limb as Limb] ?? [from]).flatMap(bone => by.get(bone) ?? []))]
  })) as unknown as Record<Limb, Tube>
  const knee = (at.LeftLeg![1] + at.RightLeg![1]) / 2
  const girth = new Tube([0, knee, hips[2]], [0, hips[1] + 0.25, hips[2]], 19, 36).wrap([...by].flatMap(([bone, list]) => LOWER.has(bone) ? list : []))
  const heights = new Map<number, number>(), key = (x: number, z: number) => Math.round(x / CELL) * 4096 + Math.round(z / CELL)
  let top = -Infinity
  for (let i = 0; i < head.length; i += 3) { const y = head[i + 1]!, k = key(head[i]!, head[i + 2]!); if (y > (heights.get(k) ?? -Infinity)) heights.set(k, y); if (y > top) top = y }
  let boots = 0
  for (const skin of skins) if (skin.boots) for (let i = 1; i < skin.positions.length; i += 3) boots = Math.max(boots, skin.positions[i]!)
  return { at, limbs, girth, belt: hips[1] + BELT, boots, crown(x, z) {
    let most = -Infinity
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) most = Math.max(most, heights.get(key(x + a * CELL, z + b * CELL)) ?? -Infinity)
    return most === -Infinity ? top : most
  } }
}
