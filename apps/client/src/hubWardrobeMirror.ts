import { Color3, DynamicTexture, FreeCamera, MeshBuilder, RenderTargetTexture, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Scene } from '@babylonjs/core'
import { AVATAR_PRESETS } from './avatarWardrobe'
import type { AvatarWardrobe } from './avatarWardrobe'
import { followViewer, glassCamera, mirrorRefresh, WARDROBE_MIRROR } from './hubWardrobeLayout'
import type { Follow } from './hubWardrobeLayout'
import { reachArms } from './rigReach'
import type { Wrists } from './rigReach'
import { buildRigBody, lookHead, RIG_EYES } from './rigBody'
import type { RigBody } from './rigBody'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance'

// A local dressing mirror: the hub around you, the sisters, and you, in your
// own body on the shared costume rig, wearing the look the maker holds right
// now (unsaved edits included, so you can try things on). Your body exists
// only for the glass; nobody else sees it here, and only explicitly saved
// looks reach the account or the room.
//
// Owner feedback 2026-12-21 (Quest): a true per-eye reflection wobbled, and a
// magnifier made it worse. Owner direction the same day: make it act like a
// mirror looks, not like a mirror acts. So the glass now shows a picture from
// a fixed camera at the glass looking out at you, flipped left to right like
// a mirror, drawn once a frame for both eyes. It does not shift as your head
// moves. Your body there settles instead of resizing or spinning with every
// head move, and its arms reach for your gloves.
export function createHubWardrobeMirror(scene: Scene, wardrobe: AvatarWardrobe) {
  const { position, width, height } = WARDROBE_MIRROR
  const canvas = scene.getEngine().getRenderingCanvas()
  const frame = MeshBuilder.CreateBox('hub-wardrobe-frame', { width: width + .18, height: height + .18, depth: .14 }, scene)
  frame.position.copyFromFloats(...position)
  frame.isPickable = false
  frame.checkCollisions = true
  const trim = new StandardMaterial('hub-wardrobe-trim', scene)
  trim.diffuseColor = Color3.FromHexString('#b98d58')
  frame.material = trim

  const face = MeshBuilder.CreatePlane('hub-wardrobe-mirror', { width, height }, scene)
  face.position.copyFromFloats(position[0], position[1], position[2] - .08)
  // A flat picture on the glass, not a reflection: drawn by its own camera,
  // shown unlit, and flipped left to right (the plane is mirrored in x) so
  // your raised right hand appears on the right, as in a mirror.
  const shot = glassCamera()
  const previousCamera = scene.activeCamera
  const lens = new FreeCamera('hub-wardrobe-lens', Vector3.FromArray(shot.position), scene, false)
  if (scene.activeCamera === lens) scene.activeCamera = previousCamera
  lens.fov = shot.fov
  lens.minZ = shot.near
  lens.maxZ = shot.far
  lens.setTarget(Vector3.FromArray(shot.target))
  const reflection = new RenderTargetTexture('hub-wardrobe-picture', { width: 512, height: 768 }, scene, false)
  reflection.activeCamera = lens
  reflection.refreshRate = 0
  // A scene-level target draws once a frame, before the eyes, for both of them.
  scene.customRenderTargets.push(reflection)
  face.scaling.x = -1
  const glass = new StandardMaterial('hub-wardrobe-glass-material', scene)
  glass.diffuseColor = Color3.Black()
  glass.specularColor = Color3.Black()
  glass.emissiveTexture = reflection
  glass.emissiveColor = new Color3(.94, .94, .94)
  glass.disableLighting = true
  glass.backFaceCulling = false
  face.material = glass

  // A small sign above the glass says what selecting it does.
  const sign = MeshBuilder.CreatePlane('hub-wardrobe-sign', { width: 1.5, height: .28 }, scene)
  sign.position.copyFromFloats(position[0], position[1] + height / 2 + .27, position[2] - .08)
  sign.isPickable = false
  const signText = new DynamicTexture('hub-wardrobe-sign-text', { width: 512, height: 96 }, scene, false)
  const signMaterial = new StandardMaterial('hub-wardrobe-sign-material', scene)
  signMaterial.diffuseTexture = signText
  signMaterial.emissiveColor = Color3.White()
  signMaterial.disableLighting = true
  sign.material = signMaterial
  const ctx = signText.getContext() as CanvasRenderingContext2D
  ctx.fillStyle = '#20343c'
  ctx.fillRect(0, 0, 512, 96)
  ctx.strokeStyle = '#e4c38a'
  ctx.lineWidth = 4
  ctx.strokeRect(4, 4, 504, 88)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f8e6b9'
  ctx.font = 'bold 40px sans-serif'
  ctx.fillText('DRESS UP', 256, 46, 480)
  ctx.font = '24px sans-serif'
  ctx.fillStyle = '#e1f5ef'
  ctx.fillText('Select the mirror to change your look', 256, 80, 480)
  signText.update(true)

  // Your body, shown only while the reflection draws.
  let body: RigBody | null = null
  let bodyKey = ''
  const ownLook = (): PlayerAppearance => wardrobe.myLook() ?? AVATAR_PRESETS[0].appearance
  function dress() {
    const look = ownLook(), key = JSON.stringify(look)
    if (key === bodyKey) return
    bodyKey = key
    body?.dispose()
    body = buildRigBody(scene, 'hub-mirror-self', 'player', look)
    for (const mesh of body.meshes) mesh.isVisible = false
  }
  const detach = wardrobe.listen(dress)
  dress()

  // Everything near the mirror is reflected; refreshed once a second so new arrivals appear.
  const near = (mesh: AbstractMesh) => {
    if (mesh === face || mesh === frame || mesh === sign || !mesh.isEnabled()) return false
    const sphere = mesh.getBoundingInfo().boundingSphere
    return Vector3.Distance(sphere.centerWorld, face.position) - sphere.radiusWorld < 9
  }
  let listAge = Infinity
  const reflected: AbstractMesh[] = []
  reflection.renderList = reflected
  function gather() {
    reflected.length = 0
    for (const mesh of scene.meshes) if (near(mesh)) reflected.push(mesh)
    if (body) for (const mesh of body.meshes) if (!reflected.includes(mesh)) reflected.push(mesh)
  }
  // With your own gloves tracked, the real gloves are what the glass shows at
  // the ends of your arms; the rig's own glove shapes stay hidden.
  let realGloves = false
  reflection.onBeforeRenderObservable.add(() => {
    if (body) for (const mesh of body.meshes) mesh.isVisible = !(realGloves && mesh.name.endsWith('-gloves'))
  })
  reflection.onAfterRenderObservable.add(() => {
    if (body) for (const mesh of body.meshes) mesh.isVisible = false
  })

  let askedForLook = false
  let reach: () => Wrists = () => ({})
  let follow: Follow | null = null
  const forward = new Vector3()
  const place = scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera
    if (!camera) return
    const head = camera.globalPosition
    camera.getDirectionToRef(Vector3.Forward(), forward)
    const rate = mirrorRefresh([head.x, head.y, head.z], [forward.x, forward.y, forward.z])
    if (rate !== reflection.refreshRate) reflection.refreshRate = rate
    if (!rate || !body) { follow = null; return }
    if (!askedForLook) { askedForLook = true; wardrobe.loadMine() }
    if (listAge++ > 60 || !reflected.includes(body.meshes[0]!)) { listAge = 0; gather() }
    const pose = followViewer(follow, [head.x, head.y, head.z], [forward.x, forward.y, forward.z], RIG_EYES, scene.getEngine().getDeltaTime() / 1000)
    follow = { yaw: pose.yaw, scale: pose.scale }
    body.root.position.copyFromFloats(...pose.position)
    body.root.rotation.y = pose.yaw
    body.root.scaling.setAll(pose.scale)
    lookHead(body, pose.pitch, pose.headYaw)
    const reaching = reachArms(body, reach()) > 0
    if (reaching !== realGloves && canvas) canvas.dataset.mirrorReaching = String(reaching)
    realGloves = reaching
  })
  scene.onDisposeObservable.addOnce(() => { detach(); scene.onBeforeRenderObservable.remove(place); body?.dispose(); scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(reflection) >>> 0, 1); reflection.dispose(); lens.dispose() })
  return {
    /** Where your gloves are, for your reflection's arms (VR only; flat mode keeps arms at rest). */
    reachFor(wrists: () => Wrists) { reach = wrists },
    pick(hit: PickingInfo | null | undefined, from: Vector3, reach: number) {
      return hit?.pickedMesh === face && Vector3.Distance(from, face.position) <= reach
    },
  }
}
