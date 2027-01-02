type Look = { x: number; y: number; z: number }

/** Flat clients keep the low overlay; XR notices sit high and respect scene depth. */
export function cityNoticePose(look: Look, immersive: boolean) {
  const flat = Math.hypot(look.x, look.z)
  const x = flat > 1e-5 ? look.x / flat : 0
  const z = flat > 1e-5 ? look.z / flat : 1
  const yaw = Math.atan2(x, z)
  if (!immersive)
    return { x: x * 2.1, y: -0.52, z: z * 2.1, yaw, pitch: 0.2, group: 2 }

  const tilt = Math.atan2(look.y, flat)
  const forward = 2.1 * Math.cos(tilt) - 0.46 * Math.sin(tilt)
  const up = 2.1 * Math.sin(tilt) + 0.46 * Math.cos(tilt)
  return { x: x * forward, y: up, z: z * forward, yaw, pitch: -tilt, group: 0 }
}
