// A small picture of a 3D model for the Library (owner feedback 2026-12-21:
// "Hard to tell what objects look like without pictures"). Drawn from the
// model file itself in a separate, hidden 256 px canvas so the room's own
// scene and frame rate are untouched, one model at a time, and kept in this
// browser's cache so each model is drawn once per device. Larger files are
// left as the plain 3D tile rather than downloaded just for a picture.
import { Color3, Color4, DirectionalLight, Engine, FreeCamera, HemisphericLight, Scene, Vector3 } from '@babylonjs/core'
import type { AbstractMesh } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { modelExtension, readModelBytes } from './modelFormat'
import type { ModelAccess, ModelSource } from './modelFormat'
import { pictureView } from './modelPictureView'

/** Files up to this size get a picture by themselves (a short pause to read them, once). */
export const MODEL_PICTURE_BYTES = 12 * 1024 * 1024
const SIZE = 256
const CACHE = 'holodeck-model-pictures-v1'
const cacheKey = (source: ModelSource) =>
  '/__model-picture/' + encodeURIComponent(source.library) + '/' + encodeURIComponent(source.item) + '/' + source.bytes

async function registerLoader(ext: string) {
  if (ext === '.obj') await import('@babylonjs/loaders/OBJ')
  else if (ext === '.stl') await import('@babylonjs/loaders/STL')
  else if (ext === '.fbx') await import('@babylonjs/loaders/FBX')
}

let engine: Engine | undefined
function pictureEngine() {
  if (engine && !engine.isDisposed) return engine
  const canvas = document.createElement('canvas')
  canvas.width = SIZE; canvas.height = SIZE
  engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false, alpha: true }, false)
  engine.setHardwareScalingLevel(1)
  return engine
}

/** A picture this browser already drew, if any. */
export async function keptModelPicture(source: ModelSource) {
  try {
    const hit = await (await caches.open(CACHE)).match(cacheKey(source))
    return hit ? await hit.blob() : undefined
  } catch { return undefined }
}

async function draw(bytes: Uint8Array, ext: string) {
  const scene = new Scene(pictureEngine())
  try {
    scene.clearColor = new Color4(0, 0, 0, 0)
    const sky = new HemisphericLight('picture-sky', new Vector3(0, 1, 0), scene)
    sky.intensity = 1.1
    sky.groundColor = Color3.FromHexString('#3a2a55')
    const key = new DirectionalLight('picture-key', new Vector3(-.6, -1, -.4), scene)
    key.intensity = 1.6
    const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: ext, name: 'picture' + ext })
    container.addAllToScene()
    const meshes = container.meshes.filter((mesh: AbstractMesh) => mesh.getTotalVertices() > 0)
    if (!meshes.length) return undefined
    let min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)
    for (const mesh of meshes) {
      mesh.computeWorldMatrix(true)
      const box = mesh.getBoundingInfo().boundingBox
      min = Vector3.Minimize(min, box.minimumWorld); max = Vector3.Maximize(max, box.maximumWorld)
    }
    const view = pictureView([min.x, min.y, min.z], [max.x, max.y, max.z])
    const camera = new FreeCamera('picture-camera', Vector3.FromArray(view.eye), scene)
    camera.fov = view.fov
    camera.minZ = view.near; camera.maxZ = view.far
    camera.setTarget(Vector3.FromArray(view.target))
    scene.activeCamera = camera
    await scene.whenReadyAsync()
    scene.render()
    const canvas = scene.getEngine().getRenderingCanvas() as HTMLCanvasElement
    return await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .86)) ?? undefined
  } finally {
    scene.dispose()
  }
}

let line: Promise<unknown> = Promise.resolve()
/**
 * Draw (or reuse) the picture of one model. Resolves undefined for a file
 * that is too big, cannot be read or parsed here, or draws nothing.
 */
export function modelPicture(access: ModelAccess, source: ModelSource, fetcher: typeof fetch = fetch): Promise<Blob | undefined> {
  const turn = line.then(async () => {
    const kept = await keptModelPicture(source)
    if (kept) return kept
    const ext = modelExtension(source.name)
    if (!ext || source.bytes > MODEL_PICTURE_BYTES || typeof document === 'undefined') return undefined
    try {
      await registerLoader(ext)
      const bytes = await readModelBytes(access, source, fetcher)
      if (!bytes) return undefined
      const blob = await draw(bytes, ext)
      if (blob) {
        try { await (await caches.open(CACHE)).put(cacheKey(source), new Response(blob, { headers: { 'Content-Type': blob.type } })) } catch {}
      }
      return blob
    } catch { return undefined }
  })
  line = turn.catch(() => undefined)
  return turn
}
