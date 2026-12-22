import { Color3, DynamicTexture, FreeCamera, Matrix, MeshBuilder, RenderTargetTexture, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Camera } from '@babylonjs/core'
import { LEFT_EYE_LAYER, RIGHT_EYE_LAYER } from './stereoScreen'
import type { AbstractMesh, PickingInfo, Scene } from '@babylonjs/core'
import { AVATAR_PRESETS } from './avatarWardrobe'
import type { AvatarWardrobe } from './avatarWardrobe'
import { followViewer, mirrorEye, mirrorRefresh, WARDROBE_MIRROR } from './hubWardrobeLayout'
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
// Owner feedback 2026-12-21 (Quest): Babylon's MirrorTexture wobbled, a
// magnifier made it worse and a fixed picture came out white. Owner asked for
// the common VR approach, which this is: for each eye, a camera at that eye's
// reflection behind the glass draws through an off-centre frustum fitted to
// the glass into its own texture, and that eye alone sees its texture on the
// glass (one face per eye, on the per-eye layers the stereo video screen
// uses). The body there settles instead of resizing or spinning with every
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
  // Clicks and the sign still go to `face`; it is the left eye's glass (and
  // flat mode's), a second face shows the right eye's picture.
  const engine = scene.getEngine()
  const eyes = ([['left', LEFT_EYE_LAYER], ['right', RIGHT_EYE_LAYER]] as const).map(([side, layer], index) => {
    const glassMesh = index === 0 ? face : face.clone('hub-wardrobe-mirror-right')!
    if (index) glassMesh.isPickable = false
    glassMesh.layerMask = layer
    // Mirrored in x so the picture's left edge sits at the glass's right edge.
    glassMesh.scaling.x = -1
    const camera = new FreeCamera('hub-wardrobe-eye-' + side, Vector3.Zero(), scene, false)
    camera.rotation.set(0, Math.PI, 0)
    const projection = Matrix.Identity()
    const picture = new RenderTargetTexture('hub-wardrobe-reflection-' + side, { width: 512, height: 768 }, scene, false)
    picture.activeCamera = camera
    picture.refreshRate = 0
    picture.level = .94
    const material = new StandardMaterial('hub-wardrobe-glass-' + side, scene)
    material.diffuseColor = Color3.Black()
    material.specularColor = Color3.Black()
    material.emissiveColor = Color3.Black()
    material.emissiveTexture = picture
    material.disableLighting = true
    material.backFaceCulling = false
    glassMesh.material = material
    scene.customRenderTargets.push(picture)
    return { glassMesh, camera, projection, picture, material, layer }
  })
  const glassCentre = (): [number, number, number] => [face.position.x, face.position.y, face.position.z]
  // Point one eye's mirror camera at that eye; false when it has nothing to draw.
  function aim(index: number, eye: Vector3) {
    const view = mirrorEye([eye.x, eye.y, eye.z], glassCentre(), width, height, 30, engine.isNDCHalfZRange)
    const slot = eyes[index]!
    if (!view) return false
    slot.camera.position.copyFromFloats(...view.position)
    slot.camera.minZ = view.near
    slot.camera.maxZ = view.far
    Matrix.FromArrayToRef(view.projection, 0, slot.projection)
    slot.camera.freezeProjectionMatrix(slot.projection)
    return true
  }
  // Each eye sees only its own glass face. Only add the eye's bit when it is
  // missing and take back only that bit: the stereo video screen saves and
  // restores whole masks around the same camera, and a second whole-mask
  // restore here would undo its restore and leave the room hidden.
  const added = new Set<Camera>()
  const beforeEye = scene.onBeforeCameraRenderObservable.add(camera => {
    if (eyes.some(slot => slot.camera === camera)) return
    const bit = camera.isRightCamera ? RIGHT_EYE_LAYER : LEFT_EYE_LAYER
    if (camera.layerMask & bit) return
    camera.layerMask |= bit
    added.add(camera)
  })
  const afterEye = scene.onAfterCameraRenderObservable.add(camera => {
    if (!added.delete(camera)) return
    camera.layerMask &= ~(camera.isRightCamera ? RIGHT_EYE_LAYER : LEFT_EYE_LAYER)
  })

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
    if (mesh === frame || mesh === sign || eyes.some(slot => slot.glassMesh === mesh) || !mesh.isEnabled()) return false
    const sphere = mesh.getBoundingInfo().boundingSphere
    return Vector3.Distance(sphere.centerWorld, face.position) - sphere.radiusWorld < 9
  }
  let listAge = Infinity
  const reflected: AbstractMesh[] = []
  for (const slot of eyes) slot.picture.renderList = reflected
  function gather() {
    reflected.length = 0
    for (const mesh of scene.meshes) if (near(mesh)) reflected.push(mesh)
    if (body) for (const mesh of body.meshes) if (!reflected.includes(mesh)) reflected.push(mesh)
  }
  // With your own gloves tracked, the real gloves are what the glass shows at
  // the ends of your arms; the rig's own glove shapes stay hidden.
  let realGloves = false
  for (const slot of eyes) {
    slot.picture.onBeforeRenderObservable.add(() => {
      if (body) for (const mesh of body.meshes) mesh.isVisible = !(realGloves && mesh.name.endsWith('-gloves'))
    })
    slot.picture.onAfterRenderObservable.add(() => {
      if (body) for (const mesh of body.meshes) mesh.isVisible = false
    })
  }

  let askedForLook = false
  let reach: () => Wrists = () => ({})
  let follow: Follow | null = null
  const forward = new Vector3()
  const place = scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera
    if (!camera) return
    const head = camera.globalPosition
    camera.getDirectionToRef(Vector3.Forward(), forward)
    let rate = mirrorRefresh([head.x, head.y, head.z], [forward.x, forward.y, forward.z])
    // In VR each eye's camera follows that eye; flat mode has one view and uses the left glass.
    const rig = camera.rigCameras.length >= 2 ? camera.rigCameras : []
    const leftEye = rig.find(eye => !eye.isRightCamera) ?? camera, rightEye = rig.find(eye => eye.isRightCamera)
    leftEye.computeWorldMatrix(); rightEye?.computeWorldMatrix()
    const drawLeft = rate > 0 && aim(0, leftEye.globalPosition)
    const drawRight = rate > 0 && !!rightEye && aim(1, rightEye.globalPosition)
    if (!drawLeft && !drawRight) rate = 0
    // Setting the rate, even to what it is, asks Babylon for one more drawing: set on every frame, both glasses
    // were drawn all the time, everywhere in the Holodeck (about 60 draw calls and 70,000 triangles nobody saw).
    // Every frame while the glass is in view, as it has looked since 2026-12-21, and not at all otherwise.
    for (const [slot, draw] of [[eyes[0]!, drawLeft], [eyes[1]!, drawRight]] as const) {
      const every = draw ? 1 : 0
      if (slot.picture.refreshRate !== every) slot.picture.refreshRate = every
    }
    eyes[1]!.glassMesh.setEnabled(!!rightEye)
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
  scene.onDisposeObservable.addOnce(() => { detach(); scene.onBeforeRenderObservable.remove(place); body?.dispose(); scene.onBeforeCameraRenderObservable.remove(beforeEye); scene.onAfterCameraRenderObservable.remove(afterEye)
    for (const slot of eyes) {
      const at = scene.customRenderTargets.indexOf(slot.picture)
      if (at >= 0) scene.customRenderTargets.splice(at, 1)
      slot.picture.dispose(); slot.camera.dispose(); slot.material.dispose()
    }
  })
  return {
    /** Where your gloves are, for your reflection's arms (VR only; flat mode keeps arms at rest). */
    reachFor(wrists: () => Wrists) { reach = wrists },
    pick(hit: PickingInfo | null | undefined, from: Vector3, reach: number) {
      return hit?.pickedMesh === face && Vector3.Distance(from, face.position) <= reach
    },
  }
}
