import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, VertexData } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'

export const TABLET_BODY = { width: .24, height: .17, depth: .006, radius: .013, bevel: .0014 }
export const TABLET_SCREEN_Z = -TABLET_BODY.depth / 2 - .0003

/** Both tracked hands use the same near-shell volume, with room for fingers and controller housings. */
export function nearTablet(x: number, y: number, z: number) {
  const dx = Math.max(0, Math.abs(x) - TABLET_BODY.width / 2)
  const dy = Math.max(0, Math.abs(y) - TABLET_BODY.height / 2)
  const dz = Math.max(0, Math.abs(z) - TABLET_BODY.depth / 2)
  return dx * dx + dy * dy + dz * dz <= .083 ** 2
}

export function createTabletShell(scene: Scene, root: TransformNode) {
  const { width, height, depth, radius, bevel } = TABLET_BODY
  const positions: number[] = [], indices: number[] = [], normals: number[] = []
  const count = 32
  const profile = [[bevel, -depth / 2], [0, -depth / 2 + bevel], [0, depth / 2 - bevel], [bevel, depth / 2]]
  for (const [inset, z] of profile) {
    for (let corner = 0; corner < 4; corner++) {
      const center = (corner + .5) * Math.PI / 2
      const cx = Math.sign(Math.cos(center)) * (width / 2 - radius)
      const cy = Math.sign(Math.sin(center)) * (height / 2 - radius)
      for (let step = 0; step < 8; step++) {
        const angle = (corner + step / 7) * Math.PI / 2
        positions.push(cx + (radius - inset) * Math.cos(angle), cy + (radius - inset) * Math.sin(angle), z)
      }
    }
  }
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < count; i++) {
      const a = ring * count + i, b = ring * count + (i + 1) % count
      indices.push(a, b, a + count, b, b + count, a + count)
    }
  }
  const back = (profile.length - 1) * count
  for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, back, back + i, back + i + 1)
  VertexData.ComputeNormals(positions, indices, normals)
  const geometry = new VertexData(); geometry.positions = positions; geometry.indices = indices; geometry.normals = normals
  const shell = new Mesh('tablet-shell', scene); geometry.applyToMesh(shell)
  const body = new StandardMaterial('tablet-body', scene)
  body.diffuseColor = Color3.FromHexString('#263c58')
  body.specularColor = new Color3(.32, .36, .41)
  body.specularPower = 72
  body.backFaceCulling = false
  shell.material = body; shell.parent = root; shell.isPickable = false

  const plate = MeshBuilder.CreatePlane('tablet-rear-inscription', { width: .191, height: .105 }, scene)
  plate.parent = root; plate.position.z = depth / 2 + .00025; plate.rotation.y = Math.PI
  plate.isPickable = false
  const texture = new DynamicTexture('tablet-rear-lettering', { width: 512, height: 282 }, scene, false)
  texture.hasAlpha = true
  const ink = texture.getContext() as unknown as CanvasRenderingContext2D
  ink.clearRect(0, 0, 512, 282)
  ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillStyle = '#fff4b5'
  ink.strokeStyle = '#181d2b'; ink.lineWidth = 7; ink.lineJoin = 'round'
  ink.font = '900 104px system-ui, sans-serif'
  for (const [line, y] of [['DON’T', 87], ['PANIC', 194]] as const) {
    ink.strokeText(line, 256, y, 486); ink.fillText(line, 256, y, 486)
  }
  texture.update()
  const lettering = new StandardMaterial('tablet-rear-ink', scene)
  lettering.diffuseTexture = texture
  lettering.useAlphaFromDiffuseTexture = true
  lettering.emissiveColor = Color3.White()
  lettering.disableLighting = true
  plate.material = lettering
  return body
}
