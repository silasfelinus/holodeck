// Two-bone arm reach for the shared costume rig: given where a shoulder is
// and where its wrist should be (both in the rig's own metres, +Y up, +Z the
// way the body faces), find the elbow and the two bone turns that put the
// hand there. Pure and unit tested; rigReach applies it to Babylon bones.
export type V3 = [number, number, number]
export type Quat = [number, number, number, number]

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const length = (a: V3) => Math.hypot(a[0], a[1], a[2])
const unit = (a: V3): V3 => { const l = length(a); return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 0] }

/** The shortest turn taking direction `from` onto direction `to`, as [x, y, z, w]. */
export function turnBetween(from: V3, to: V3): Quat {
  const a = unit(from), b = unit(to)
  const d = dot(a, b)
  if (d > 1 - 1e-9) return [0, 0, 0, 1]
  if (d < -1 + 1e-9) {
    // Opposite: half a turn about any axis square to `from`.
    const axis = unit(Math.abs(a[0]) < .9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]))
    return [axis[0], axis[1], axis[2], 0]
  }
  const c = cross(a, b), w = 1 + d, n = Math.hypot(c[0], c[1], c[2], w)
  return [c[0] / n, c[1] / n, c[2] / n, w / n]
}

/** Turn a vector by a quaternion [x, y, z, w]. */
export function rotate(q: Quat, v: V3): V3 {
  const u: V3 = [q[0], q[1], q[2]]
  const t = scale(cross(u, v), 2)
  return add(add(v, scale(t, q[3])), cross(u, t))
}
const inverse = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]

export type ArmRest = { shoulder: V3; elbow: V3; wrist: V3 }
export type ArmReach = { elbow: V3; wrist: V3; upper: Quat; fore: Quat; reached: boolean }

/**
 * Bend one arm so its wrist lands on `target` (or as near as the arm reaches).
 * `side` is -1 for the left arm, +1 for the right: the elbow bends down, a
 * little out to that side and a little back, the way an arm naturally folds.
 * `upper` is the upper arm's turn from its rest pose in the body's frame;
 * `fore` is the forearm's turn in the upper arm's turned frame, so each can
 * be set as its bone's local rotation when the chest above is unturned.
 */
export function reachArm(rest: ArmRest, target: V3, side: -1 | 1): ArmReach {
  const upperLength = length(sub(rest.elbow, rest.shoulder))
  const foreLength = length(sub(rest.wrist, rest.elbow))
  const toTarget = sub(target, rest.shoulder)
  const far = length(toTarget)
  const most = (upperLength + foreLength) * .999
  const least = Math.abs(upperLength - foreLength) + 1e-3
  const distance = Math.max(least, Math.min(most, far))
  const along = far > 1e-6 ? unit(toTarget) : unit(sub(rest.wrist, rest.shoulder))
  const wrist = add(rest.shoulder, scale(along, distance))
  // Law of cosines: how far along the reach the elbow sits, and how far off it.
  const a = (upperLength * upperLength - foreLength * foreLength + distance * distance) / (2 * distance)
  const h = Math.sqrt(Math.max(0, upperLength * upperLength - a * a))
  let bend = sub([side * .35, -1, -.45], scale(along, dot([side * .35, -1, -.45], along)))
  if (length(bend) < 1e-4) bend = sub([0, 0, -1], scale(along, dot([0, 0, -1], along)))
  const elbow = add(add(rest.shoulder, scale(along, a)), scale(unit(bend), h))
  const upper = turnBetween(sub(rest.elbow, rest.shoulder), sub(elbow, rest.shoulder))
  const fore = turnBetween(sub(rest.wrist, rest.elbow), rotate(inverse(upper), sub(wrist, elbow)))
  return { elbow, wrist, upper, fore, reached: far <= most + 1e-6 && far >= least - 1e-6 }
}

/** Where a turned arm puts its wrist, from the bone turns alone (for checking `reachArm`). */
export function wristFrom(rest: ArmRest, upper: Quat, fore: Quat): V3 {
  const elbow = add(rest.shoulder, rotate(upper, sub(rest.elbow, rest.shoulder)))
  // The forearm's turn is local to the turned upper arm: compose upper * fore.
  const [ax, ay, az, aw] = upper, [bx, by, bz, bw] = fore
  const both: Quat = [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
  return add(elbow, rotate(both, sub(rest.wrist, rest.elbow)))
}
