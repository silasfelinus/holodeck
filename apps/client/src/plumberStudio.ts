import { ArcRotateCamera, Color3, Color4, Engine, HemisphericLight, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Mesh } from '@babylonjs/core'
import { CLIPS, GALLERY, HERO_HEIGHT, orientOffset, sampleMotion } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { Joint, Motion, Pose, V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { galleryAt } from '../../../packages/hidden-worlds/plumber-rig.ts'
import { PlumberController, ROPE_DEPTHS, ROPE_HEIGHT, ROPE_HALF_LENGTH, RopePracticeController } from '../../../packages/hidden-worlds/plumber-controller.ts'
import { DEFAULT_HEAD_FEATURES } from '../../../packages/scene-protocol/head-features.ts'
import { buildRigBody } from './rigBody.ts'
import type { RigBody } from './rigBody.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const labels = (id: string) => id.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())
const scale = HERO_HEIGHT / 1.84
const map: Record<Joint, number> = {
  hips: 0, chest: 2, head: 4, leftArm: 5, leftForearm: 6,
  rightArm: 11, rightForearm: 12, leftLeg: 8, leftShin: 9, rightLeg: 14, rightShin: 15,
}
// Retarget the authored joint channels to the existing 17-bone skinned body.
// Pose offsets remain cosmetic; controller coordinates stay separate.
function applyPose(body: RigBody, pose: Pose, origin: V3, yaw: number) {
  const offset = orientOffset(pose.offset, yaw)
  body.root.position.set(origin[0] + offset[0], origin[1] + offset[1], origin[2] + offset[2])
  body.root.rotation.y = yaw
  for (const id of Object.keys(map) as Joint[]) {
    const [x, y, z] = pose.angles[id]
    body.bones[map[id]]!.setRotation(new Vector3(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180))
  }
}
function start() {
  const canvas = $<HTMLCanvasElement>('stage')
  const engine = new Engine(canvas, true)
  const scene = new Scene(engine)
  scene.clearColor = new Color4(.09, .16, .24, 1)
  const camera = new ArcRotateCamera('seated-view', -Math.PI / 2, 1.11, 3.65, new Vector3(0, .32, 0), scene)
  camera.lowerRadiusLimit = 2.2
  camera.upperRadiusLimit = 5
  // No automatic camera tracking; the player is the spectator.
  const light = new HemisphericLight('softbox', new Vector3(.3, 1, -.3), scene)
  light.intensity = 1.3
  light.groundColor = Color3.FromHexString('#7E8E9F')
  const floor = MeshBuilder.CreateGround('practice-floor', { width: 3.1, height: 3.1 }, scene)
  const floorMat = new StandardMaterial('floor', scene)
  floorMat.diffuseColor = Color3.FromHexString('#38576B')
  floor.material = floorMat
  const markMat = new StandardMaterial('floor-markers', scene)
  markMat.diffuseColor = Color3.FromHexString('#68869A')
  markMat.specularColor = Color3.Black()
  for (let i = -3; i <= 3; i++) {
    for (const cross of [false, true]) {
      const line = MeshBuilder.CreateBox('floor-line', { width: cross ? 3.05 : .008, height: .003, depth: cross ? .008 : 3.05 }, scene)
      line.position.set(cross ? 0 : i * .5, .003, cross ? i * .5 : 0)
      line.material = markMat
    }
  }
  const body = buildRigBody(scene, 'plumber-stand-in', 'player', {
    body: 'default', skin: '#B87959', hair: '#35223B', outfit: '#D95B59', gloves: '#F2CA76', head: { ...DEFAULT_HEAD_FEATURES, hairstyle: 'pigtails' },
  })
  body.root.scaling.setAll(scale)
  const ropeMaterial = new StandardMaterial('rope-material', scene)
  ropeMaterial.diffuseColor = Color3.FromHexString('#D9B46C')
  const ropeMeshes: Mesh[] = []
  for (const z of ROPE_DEPTHS) {
    const cord = MeshBuilder.CreateCylinder('balance-rope', { height: 2 * ROPE_HALF_LENGTH, diameter: .024, tessellation: 12 }, scene)
    cord.rotation.z = Math.PI / 2
    cord.position.set(0, ROPE_HEIGHT - .012, z)
    cord.material = ropeMaterial
    ropeMeshes.push(cord)
    for (const x of [-ROPE_HALF_LENGTH, ROPE_HALF_LENGTH]) {
      const post = MeshBuilder.CreateCylinder('rope-post', { height: ROPE_HEIGHT, diameter: .075, tessellation: 12 }, scene)
      post.position.set(x, ROPE_HEIGHT / 2, z)
      post.material = ropeMaterial
      ropeMeshes.push(post)
    }
  }
  const controller = new PlumberController()
  const rope = new RopePracticeController()
  const selected = $<HTMLSelectElement>('clip'), facing = $<HTMLSelectElement>('facing')
  for (const id of GALLERY) selected.add(new Option(labels(id), id))
  let mode: 'free' | 'rope' | 'clip' | 'gallery' = 'free', time = 0, paused = false
  const keys = new Set<string>(), held = new Set<string>()
  const clearInput = () => { keys.clear(); held.clear() }
  const playing = () => mode === 'free' || mode === 'rope'
  const updateMode = (next: typeof mode) => {
    mode = next; time = 0; paused = false; clearInput()
    camera.radius = playing() ? 3.65 : 1.65
    camera.target.set(0, playing() ? .32 : .65, 0)
    for (const mesh of ropeMeshes) mesh.setEnabled(mode === 'rope')
    $('rope').setAttribute('aria-pressed', String(mode === 'rope'))
    for (const action of ['up', 'down', 'slide', 'crouch']) {
      const button = document.querySelector<HTMLButtonElement>('[data-move="' + action + '"]')!
      button.disabled = mode === 'rope'
    }
    document.querySelector<HTMLButtonElement>('[data-move="jump"]')!.textContent =
      mode === 'rope' ? 'Flip to other rope' : 'Jump / double jump'
    $('controls-hint').textContent = mode === 'rope' ? 'Left/right or stick to balance along the rope. Jump to flip to the opposite rope. All movement is the heroine, not the player.' : 'WASD/arrows · Space jump · Shift slide · C crouch. Gamepad: stick, A, B, X. Chain three running jumps after landing; crouch + jump for backflip.'
    $('free').setAttribute('aria-pressed', String(mode === 'free'))
    $('pause').setAttribute('aria-pressed', 'false')
    $<HTMLButtonElement>('pause').disabled = playing()
    $('pause').textContent = 'Pause preview'
    $('mode').textContent = mode === 'free' ? 'Free play' : mode === 'rope' ? 'Rope practice' : mode === 'gallery' ? 'Transition gallery' : 'Clip preview'
  }
  $('free').onclick = () => { controller.reset(); updateMode('free'); canvas.focus({ preventScroll: true }) }
  $('rope').onclick = () => { rope.reset(); updateMode('rope'); canvas.focus({ preventScroll: true }) }
  $('play').onclick = () => updateMode('clip')
  $('gallery').onclick = () => updateMode('gallery')
  selected.onchange = () => updateMode('clip')
  $('pause').onclick = () => {
    paused = !paused
    $('pause').textContent = paused ? 'Resume preview' : 'Pause preview'
    $('pause').setAttribute('aria-pressed', String(paused))
  }
  $('reset').onclick = () => { controller.reset(); rope.reset(); updateMode(mode === 'rope' ? 'rope' : 'free'); canvas.focus({ preventScroll: true }) }
  const movementKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyC'])
  window.addEventListener('keydown', e => {
    if (!playing() || !movementKeys.has(e.code) || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLButtonElement && e.code === 'Space')) return
    e.preventDefault(); keys.add(e.code)
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', clearInput)
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move]')) {
    const action = button.dataset.move!
    button.addEventListener('pointerdown', e => {
      e.preventDefault()
      if (!playing()) { controller.reset(); updateMode('free') }
      button.setPointerCapture(e.pointerId); held.add(action)
    })
    const release = () => held.delete(action)
    button.addEventListener('pointerup', release)
    button.addEventListener('pointercancel', release)
    button.addEventListener('lostpointercapture', release)
    button.addEventListener('keydown', e => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault(); if (!playing()) { controller.reset(); updateMode('free') }
        held.add(action)
      }
    })
    button.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') release() })
    button.addEventListener('blur', release)
  }
  const pressed = (action: string, ...codes: string[]) => held.has(action) || codes.some(code => keys.has(code))
  const report = (motion: Motion) => {
    const text = labels(motion)
    if ($('motion').textContent !== text) $('motion').textContent = text
  }
  updateMode('free')
  engine.runRenderLoop(() => {
    const dt = Math.min(.05, engine.getDeltaTime() / 1000)
    if (playing()) {
      const pad = navigator.getGamepads?.().find(p => p?.connected)
      const dead = (v = 0) => Math.abs(v) > .15 ? v : 0
      const x = Number(pressed('right','KeyD','ArrowRight')) - Number(pressed('left','KeyA','ArrowLeft')) + dead(pad?.axes[0])
      const z = Number(pressed('up','KeyW','ArrowUp')) - Number(pressed('down','KeyS','ArrowDown')) - dead(pad?.axes[1])
      const input = { x, z, jump: pressed('jump','Space') || !!pad?.buttons[0]?.pressed, slide: pressed('slide','ShiftLeft','ShiftRight') || !!pad?.buttons[1]?.pressed, crouch: pressed('crouch','KeyC') || !!pad?.buttons[2]?.pressed }
      const actor = (mode === 'rope' ? rope : controller).step(input, dt)
      applyPose(body, actor.pose, actor.position, actor.yaw)
      report(actor.motion)
    } else {
      if (!paused) time += dt
      const id = selected.value as Motion
      const frame = mode === 'gallery' ? galleryAt(time) : { motion: id, pose: sampleMotion(id, CLIPS[id].loop ? time : time % (CLIPS[id].seconds + .55)) }
      // Raised only for preview so both sides of portal animations are visible.
      applyPose(body, frame.pose, [0, .42, 0], Math.PI + Number(facing.value) * Math.PI / 2)
      report(frame.motion)
    }
    scene.render()
  })
  const resize = new ResizeObserver(() => engine.resize())
  resize.observe(canvas)
  window.addEventListener('pagehide', event => { if (!event.persisted) { resize.disconnect(); body.dispose(); scene.dispose(); engine.dispose() } })
}
try { start() } catch (error) {
  const message = $('error')
  message.hidden = false
  message.textContent = '3D renderer unavailable on this device. Try a browser with WebGL enabled.'
  console.error(error)
}
