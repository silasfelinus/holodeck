import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { PickingInfo, Scene } from '@babylonjs/core'
import type { AvatarWardrobe } from './avatarWardrobe'
import { drawAvatarWardrobe } from './avatarWardrobeView'
import { WARDROBE_MIRROR } from './hubWardrobeLayout'

// A local dressing mirror: the existing wardrobe preview, never a camera capture
// or a shared object. Only explicitly saved looks reach the account or roster.
export function createHubWardrobeMirror(scene: Scene, wardrobe: AvatarWardrobe) {
  const { position, width, height } = WARDROBE_MIRROR
  const frame = MeshBuilder.CreateBox('hub-wardrobe-frame', { width: width + .18, height: height + .18, depth: .14 }, scene)
  frame.position.copyFromFloats(...position)
  frame.isPickable = false
  frame.checkCollisions = true
  const trim = new StandardMaterial('hub-wardrobe-trim', scene)
  trim.diffuseColor = Color3.FromHexString('#b98d58')
  frame.material = trim

  const face = MeshBuilder.CreatePlane('hub-wardrobe-mirror', { width, height }, scene)
  face.position.copyFromFloats(position[0], position[1], position[2] - .08)
  const texture = new DynamicTexture('hub-wardrobe-glass', { width: 512, height: 768 }, scene, true)
  const glass = new StandardMaterial('hub-wardrobe-glass-material', scene)
  glass.diffuseTexture = texture
  glass.emissiveColor = Color3.White()
  glass.disableLighting = true
  face.material = glass
  const ctx = texture.getContext() as CanvasRenderingContext2D
  function refresh() {
    const view = wardrobe.current()
    const shade = ctx.createLinearGradient(0, 0, 512, 768)
    shade.addColorStop(0, '#294e59')
    shade.addColorStop(.5, '#142833')
    shade.addColorStop(1, '#40646b')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 512, 768)
    ctx.strokeStyle = '#e4c38a'
    ctx.lineWidth = 5
    ctx.strokeRect(16, 16, 480, 736)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#f8e6b9'
    ctx.font = 'bold 54px sans-serif'
    ctx.fillText('DRESS UP', 256, 94, 460)
    if (view.appearance) drawAvatarWardrobe(ctx, view.appearance, 40, 140, 432)
    ctx.fillStyle = '#e1f5ef'
    ctx.font = 'bold 38px sans-serif'
    ctx.fillText(view.name, 256, 624, 460)
    ctx.font = '30px sans-serif'
    ctx.fillText('Select mirror to edit', 256, 690, 460)
    texture.update(true)
  }
  const detach = wardrobe.listen(refresh)
  refresh()
  scene.onDisposeObservable.addOnce(detach)
  return {
    pick(hit: PickingInfo | null | undefined, from: Vector3, reach: number) {
      return hit?.pickedMesh === face && Vector3.Distance(from, face.position) <= reach
    },
  }
}
