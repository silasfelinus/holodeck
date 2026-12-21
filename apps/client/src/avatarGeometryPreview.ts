import { buildCompanionMesh } from './companionMesh.ts'
import type { Channel } from './companionMesh.ts'
import { rigPalette, type RigKind } from './rigPalette.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

type Point = [number, number, number]
type Triangle = { points: [Point, Point, Point]; depth: number; color: string; channel: Channel }

/** Orthographic view of the actual shared rig mesh in its bind pose, without
 * another scene, skeleton, persistent state or WebGL context. */
export function projectAvatarGeometry(kind: RigKind, look: PlayerAppearance, yaw: number) {
  const triangles: Triangle[] = []
  const palette = rigPalette(kind, look)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const model = buildCompanionMesh(kind, look.pieces, look.head)
  for (const channel of Object.keys(model) as Channel[]) {
    const g = model[channel]
    const vertices: Point[] = []
    for (let i = 0; i < g.positions.length; i += 3) {
      const [x, y, z] = g.positions.slice(i, i + 3) as Point
      vertices.push([x * c + z * s, y, -x * s + z * c])
    }
    for (let i = 0; i < g.indices.length; i += 3) {
      const a = vertices[g.indices[i]!]!, b = vertices[g.indices[i+1]!]!, d = vertices[g.indices[i+2]!]!
      const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2]
      const vx = d[0]-a[0], vy = d[1]-a[1], vz = d[2]-a[2]
      const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx
      const length = Math.hypot(nx, ny, nz)
      if (length < 1e-9) continue
      const lighting = .53 + .47 * Math.abs((nx * -.25 + ny * .55 + nz * .797) / length)
      const rgb = palette[channel].slice(1).match(/../g)!.map(v => Math.round(parseInt(v, 16) * lighting))
      triangles.push({ points: [a,b,d], depth: (a[2]+b[2]+d[2])/3, color: 'rgb(' + rgb.join(',') + ')', channel })
    }
  }
  return triangles.sort((a,b) => a.depth-b.depth)
}

export function drawAvatarGeometry(ctx: CanvasRenderingContext2D, kind: RigKind, look: PlayerAppearance, yaw: number, side: number, faceOnly = false) {
  ctx.save()
  ctx.fillStyle = '#172b32'; ctx.fillRect(0, 0, side, side)
  ctx.fillStyle = '#21424a'; ctx.beginPath(); ctx.ellipse(side/2, side/2, side*.42, side*.47, 0, 0, Math.PI*2); ctx.fill()
  const scale = side / (faceOnly ? .53 : 2.24)
  const floor = faceOnly ? side/2 + 1.73*scale : side*.96
  if (!faceOnly) {
    ctx.fillStyle = '#101e26'; ctx.beginPath(); ctx.ellipse(side/2, floor, side*.15, side*.022, 0, 0, Math.PI*2); ctx.fill()
  }
  ctx.lineWidth = .65
  for (const triangle of projectAvatarGeometry(kind, look, yaw)) {
    ctx.beginPath()
    triangle.points.forEach(([x,y], i) => {
      if (i === 0) ctx.moveTo(side/2 + x*scale, floor-y*scale)
      else ctx.lineTo(side/2 + x*scale, floor-y*scale)
    })
    ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = triangle.color
    ctx.fill(); ctx.stroke()
  }
  ctx.restore()
}
