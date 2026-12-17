import { Color3, DynamicTexture, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { Camera, Scene } from '@babylonjs/core'
import type { MicState } from './micState'

const labels: Record<MicState, [string, string]> = {
  off: ['MIC OFF', 'Join voice on the room panel'],
  joining: ['MIC PENDING', 'Waiting for consent'],
  muted: ['MIC MUTED', 'Hold right B to talk'],
  live: ['MIC ACTIVE', 'Release B to mute'],
  unavailable: ['MIC UNAVAILABLE', 'Check microphone / leave voice'],
}

// Private head-relative indicator, not a scene object or network signal.
// Draw only on state changes; do not read audio samples or store any content.
export function createXRVoiceIndicator(scene: Scene, camera: Camera, canvas: HTMLCanvasElement) {
  const plane = MeshBuilder.CreatePlane('private-xr-microphone-indicator', { width: 0.48, height: 0.115 }, scene)
  plane.parent = camera
  plane.position.set(0, -0.34, 1.35)
  plane.isPickable = false
  plane.checkCollisions = false
  plane.renderingGroupId = 3
  const texture = new DynamicTexture('private-xr-microphone-label', { width: 512, height: 128 }, scene, false)
  const material = new StandardMaterial('private-xr-microphone-surface', scene)
  material.diffuseTexture = texture
  material.emissiveTexture = texture
  material.diffuseColor = Color3.Black()
  material.specularColor = Color3.Black()
  material.disableLighting = true
  material.backFaceCulling = false
  material.disableDepthWrite = true
  plane.material = material
  plane.setEnabled(false)
  let previous: MicState | undefined
  let disposed = false
  function update(visible: boolean, state: MicState) {
    if (disposed) return
    plane.setEnabled(visible)
    canvas.dataset.xrMic = visible ? state : 'hidden'
    if (!visible || previous === state) return
    previous = state
    const context = texture.getContext()
    const accent = state === 'live' ? '#ffb1a8' : state === 'unavailable' ? '#ffd287' : '#b5d9f5'
    context.fillStyle = '#102131'
    context.fillRect(0, 0, 512, 128)
    context.fillStyle = accent
    context.fillRect(0, 0, 12, 128)
    context.font = 'bold 40px sans-serif'
    context.fillText(labels[state][0], 28, 52, 460)
    context.font = '26px sans-serif'
    context.fillText(labels[state][1], 28, 99, 460)
    texture.update()
  }
  scene.onDisposeObservable.addOnce(() => {
    disposed = true
    canvas.dataset.xrMic = 'hidden'
    plane.dispose()
    material.dispose()
    texture.dispose()
  })
  update(false, 'off')
  return { update }
}
