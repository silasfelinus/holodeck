// Fixed stylized presentation, not body measurement or skeletal tracking.
// Inputs and output use Babylon's left-handed coordinates. The head can
// pitch/roll independently; the torso follows its horizontal forward bearing.
export type BodyPosition = { x: number; y: number; z: number }
export type BodyRotation = { x: number; y: number; z: number; w: number }
export const TORSO_OFFSET = 0.47
export function previewTorso(head: BodyPosition, rotation: BodyRotation, previousYaw: number) {
  const { x, y, z, w } = rotation
  const fx = 2 * (x * z + w * y)
  const fz = 1 - 2 * (x * x + y * y)
  // At a vertical look angle the bearing is undefined; retain the last
  // visible direction rather than flipping or tilting the torso.
  const yaw = Math.hypot(fx, fz) >= 0.08 ? Math.atan2(fx, fz) : previousYaw
  return { position: { x: head.x, y: head.y - TORSO_OFFSET, z: head.z }, yaw }
}
