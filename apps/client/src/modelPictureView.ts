// Where the Library's model picture camera stands: a three-quarter view from
// the front, a little above, far enough that the whole model fits the square.
// Pure, in Babylon's left-handed metres (+Z away from the viewer).
type V3 = [number, number, number]
export const PICTURE_FOV = 0.6

export function pictureView(min: V3, max: V3, fov = PICTURE_FOV) {
  const target: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  const radius = Math.max(1e-3, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2)
  const distance = radius / Math.sin(fov / 2) * 1.04
  // From the front-right and above, looking back at the model.
  const d: V3 = [.55, .42, -.72], length = Math.hypot(...d)
  const eye: V3 = [target[0] + d[0] / length * distance, target[1] + d[1] / length * distance, target[2] + d[2] / length * distance]
  return { eye, target, fov, near: Math.max(distance - radius * 1.5, distance / 1000), far: distance + radius * 1.5 }
}
