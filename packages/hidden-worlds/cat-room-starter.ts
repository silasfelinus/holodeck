import type { V3 } from './plumber-motion.ts'

// Deliberately synthetic: no measured dimensions, photographs, or private room identifiers.
export const CAT_ROOM = { center: [0, 0, -119] as V3, width: 5.8, depth: 4.8, height: 2.55 }
export const CAT_SOFA = { x: -1.67, z: 1.44, width: 1.95, depth: .82 }
export function catRoomPoint(x: number, y: number, z: number): V3 {
  return [CAT_ROOM.center[0] + x, y, CAT_ROOM.center[2] + z]
}
export function inCatRoom(x: number, z: number) {
  return Math.abs(x - CAT_ROOM.center[0]) <= CAT_ROOM.width / 2 + .15 &&
    Math.abs(z - CAT_ROOM.center[2]) <= CAT_ROOM.depth / 2 + .15
}
export const CAT_ARRIVAL = { position: catRoomPoint(.92, 1.57, -1.91), target: catRoomPoint(-.35, .62, 1.02) }
const waypoints = [[.15, .03], [1.35, .57], [.68, 1.55], [-.62, .47]] as const
const speed = .46, pause = 1.15
const legs = waypoints.map(([x,z], i) => {
  const [nx,nz] = waypoints[(i + 1) % waypoints.length]!
  return { x,z, dx:nx-x, dz:nz-z, distance:Math.hypot(nx-x,nz-z) }
})
export const CAT_ROAM_SECONDS = legs.reduce((seconds, leg) => seconds + pause + leg.distance / speed, 0)

/** Walking crosses a clear patch of floor; the idle at each corner sells the turn. */
export function catRoomRoam(elapsed: number) {
  let time = Number.isFinite(elapsed) ? Math.max(0, elapsed) % CAT_ROAM_SECONDS : 0
  for (const [i, leg] of legs.entries()) {
    const walk = leg.distance / speed
    if (time < pause + walk || i === legs.length - 1) {
      const moving = time >= pause
      const along = Math.min(1, Math.max(0, (time - pause) / walk))
      const prior = legs[(i + legs.length - 1) % legs.length]!
      const a = Math.atan2(prior.dx, prior.dz), b = Math.atan2(leg.dx,leg.dz)
      const turn = Math.atan2(Math.sin(b-a), Math.cos(b-a))
      const yaw = a + turn * Math.min(1, time / .48)
      return { position: catRoomPoint(leg.x + leg.dx * along, 0, leg.z + leg.dz * along), yaw, motion: moving ? 'run' as const : 'idle' as const }
    }
    time -= pause + walk
  }
  throw new Error('No cat-room roam route')
}
