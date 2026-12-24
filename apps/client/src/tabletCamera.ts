// The Messages tab's camera ("Optionally send a screenshot from my headset or screen?"):
// one picture for each press, never one by itself. What the wearer or the page looks at
// is drawn once more off to the side, without the tablet; the whole screen goes through
// the browser's own question, for one frame, and is let go at once.
import { FreeCamera, Matrix, Quaternion, RenderTargetTexture, Texture, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Observer, Scene } from '@babylonjs/core'
import { PICTURE_MAX_BYTES } from '../../../packages/scene-protocol/messages.ts'
import type { MessagesCamera, Shot } from './messages.ts'

const WIDE = 1280, HIGH = 720, GIVE_UP_MS = 6000

const blobOf = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob>((done, fail) => canvas.toBlob(blob => blob ? done(blob) : fail(Error('No picture')), 'image/jpeg', quality))
async function base64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ''
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}
/** As good as fits in what may be sent. */
async function shotOf(canvas: HTMLCanvasElement, isMature: boolean): Promise<Shot> {
  for (const quality of [0.85, 0.7, 0.5, 0.3]) {
    const blob = await blobOf(canvas, quality)
    if (blob.size <= PICTURE_MAX_BYTES) return { jpeg: await base64(blob), isMature, image: canvas }
  }
  throw Error('Too large')
}
function sized(width: number, height: number) {
  const canvas = document.createElement('canvas'), scale = Math.min(1, WIDE / Math.max(width, height))
  canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale))
  return canvas
}

/** One picture of the scene from where the viewer is, with what that eye is shown and nothing that `hidden` names. */
async function drawView(scene: Scene, hidden: (mesh: AbstractMesh) => boolean): Promise<HTMLCanvasElement> {
  const engine = scene.getEngine()
  const target = new RenderTargetTexture('messages-camera', { width: WIDE, height: HIGH }, scene, false, true, undefined, false, Texture.BILINEAR_SAMPLINGMODE)
  const eye = new FreeCamera('messages-camera-eye', Vector3.Zero(), scene, false)
  let aimed: Observer<any> | null = null, drawn: Observer<any> | null = null, timer = 0
  try {
    await new Promise<void>((done, fail) => {
      timer = window.setTimeout(() => fail(Error('Nothing was drawn')), GIVE_UP_MS)
      // Added last, so the camera's layers are already what the room, a film or the night stage made of them.
      aimed = scene.onBeforeCameraRenderObservable.add(camera => {
        aimed?.remove(); aimed = null
        const from = camera.rigParent ?? camera
        eye.position.copyFrom(from.globalPosition)
        eye.rotationQuaternion = Quaternion.FromRotationMatrix(camera.getWorldMatrix().getRotationMatrix())
        eye.minZ = camera.minZ; eye.maxZ = camera.maxZ; eye.layerMask = camera.layerMask
        // A headset's eye is lopsided and far wider than a picture should be.
        const fov = from.getClassName() === 'WebXRCamera' ? 1.15 : camera.fov
        const lens = scene.useRightHandedSystem ? Matrix.PerspectiveFovRH(fov, WIDE / HIGH, eye.minZ, eye.maxZ, engine.isNDCHalfZRange) : Matrix.PerspectiveFovLH(fov, WIDE / HIGH, eye.minZ, eye.maxZ, engine.isNDCHalfZRange)
        eye.freezeProjectionMatrix(lens)
        eye.computeWorldMatrix()
        target.activeCamera = eye
        target.renderList = scene.meshes.filter(mesh => mesh.isEnabled() && mesh.isVisible && (mesh.layerMask & eye.layerMask) !== 0 && !hidden(mesh))
        target.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE
        drawn = target.onAfterRenderObservable.add(() => { drawn?.remove(); drawn = null; scene.onAfterRenderObservable.addOnce(() => done()) })
        scene.customRenderTargets.push(target)
      })
    })
    const pixels = await target.readPixels()
    if (!pixels) throw Error('Nothing was drawn')
    const canvas = sized(WIDE, HIGH), context = canvas.getContext('2d')!, picture = context.createImageData(WIDE, HIGH), from = new Uint8Array(pixels.buffer, pixels.byteOffset, WIDE * HIGH * 4)
    for (let y = 0; y < HIGH; y++) picture.data.set(from.subarray((HIGH - 1 - y) * WIDE * 4, (HIGH - y) * WIDE * 4), y * WIDE * 4)
    for (let i = 3; i < picture.data.length; i += 4) picture.data[i] = 255
    context.putImageData(picture, 0, 0)
    return canvas
  } finally {
    clearTimeout(timer)
    ;(aimed as Observer<any> | null)?.remove(); (drawn as Observer<any> | null)?.remove()
    const at = scene.customRenderTargets.indexOf(target)
    if (at >= 0) scene.customRenderTargets.splice(at, 1)
    target.dispose(); eye.dispose()
  }
}

/** One frame of what the person picks in the browser's question; null when they pick nothing. */
async function askScreen(): Promise<HTMLCanvasElement | null> {
  let stream: MediaStream
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }) }
  catch (error) { if ((error as Error).name === 'NotAllowedError') return null; throw error }
  const video = document.createElement('video')
  try {
    video.muted = true; video.playsInline = true; video.srcObject = stream
    await video.play()
    // The first frames can still show the question itself.
    await new Promise(done => setTimeout(done, 400))
    if (!video.videoWidth) throw Error('Nothing was shown')
    const canvas = sized(video.videoWidth, video.videoHeight)
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally { for (const track of stream.getTracks()) track.stop(); video.srcObject = null }
}

export function tabletCamera(scene: Scene, options: { mature(): boolean; immersed(): boolean; hidden(mesh: AbstractMesh): boolean }): MessagesCamera {
  return {
    view: async () => { const mature = options.mature(); return shotOf(await drawView(scene, options.hidden), mature) },
    screen: () => options.immersed() || typeof navigator.mediaDevices?.getDisplayMedia !== 'function' ? null : async () => {
      const mature = options.mature(), canvas = await askScreen()
      return canvas && shotOf(canvas, mature)
    },
    decode: async jpeg => {
      const image = new Image()
      image.src = 'data:image/jpeg;base64,' + jpeg
      await image.decode()
      return image
    },
  }
}
