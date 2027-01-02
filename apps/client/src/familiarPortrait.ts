import { Color4, FreeCamera, RenderTargetTexture, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core'

/**
 * A familiar's own face for its card: only its meshes, never the room, a player or a
 * device camera. `face` is how far up the body to look and `near` how far off, in heights.
 */
export async function familiarPortrait(scene: Scene, anchor: TransformNode, meshes: AbstractMesh[],
  shot: () => { height: number; face: number; near: number }): Promise<ImageData | null> {
  const side = 48
  const camera = new FreeCamera('familiar card camera', Vector3.Zero(), scene, false)
  const target = new RenderTargetTexture('familiar card', side, scene, false)
  try {
    target.activeCamera = camera
    target.clearColor = new Color4(.14,.23,.30,1)
    target.renderParticles = target.renderSprites = false
    target.renderList = meshes
    const deadline = performance.now() + 10000
    while (!scene.isDisposed && performance.now() < deadline) {
      const frame = await new Promise<{pixels:ArrayBufferView|null}|null>((resolve,reject)=>{
        // WebXR framebuffer state is only valid inside the actual render frame.
        // Keep the avatar-only pass and framebuffer read in that same callback.
        const observer = scene.onAfterRenderObservable.addOnce(()=>{
          clearTimeout(timer)
          const enabled = anchor.isEnabled()
          try {
            anchor.setEnabled(true)
            const { height, face, near } = shot()
            const center = anchor.position.add(new Vector3(0, height * face, 0))
            const yaw = anchor.rotation.y, distance = height * near
            camera.position.copyFrom(center).addInPlaceFromFloats(Math.sin(yaw)*distance, .025*height, Math.cos(yaw)*distance)
            camera.setTarget(center)
            camera.fov = .18
            camera.minZ = .01
            camera.maxZ = 12
            camera.layerMask = 0xffffffff
            if (!target.isReadyForRendering()) { resolve(null); return }
            target.render()
            const reading=target.readPixels()
            if (reading) void reading.then(pixels=>resolve({pixels}),reject)
            else resolve(null)
          } catch (error) { reject(error) }
          finally { anchor.setEnabled(enabled) }
        })
        const timer = setTimeout(()=>{ scene.onAfterRenderObservable.remove(observer); resolve(null) },1000)
      })
      if (frame) {
        const { pixels } = frame
        if (!pixels) return null
        const raw = new Uint8Array(pixels.buffer,pixels.byteOffset,side*side*4)
        const portrait = new ImageData(side,side)
        let changed = 0
        for (let y=0;y<side;y++) {
          const strip=raw.subarray(y*side*4,(y+1)*side*4)
          portrait.data.set(strip,(side-1-y)*side*4)
          for (let x=0;x<strip.length;x+=4)
            if (Math.abs(strip[x]!-raw[0]!)+Math.abs(strip[x+1]!-raw[1]!)+Math.abs(strip[x+2]!-raw[2]!)>32) changed++
        }
        if(changed > side) return portrait
      }
      await new Promise(resolve => setTimeout(resolve,40))
    }
    return null
  } finally { target.dispose(); camera.dispose() }
}
