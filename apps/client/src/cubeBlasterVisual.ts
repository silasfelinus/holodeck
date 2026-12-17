import { Color3, MeshBuilder, Ray, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene, WebXRDefaultExperience } from '@babylonjs/core'

// Two small original arcade energy emitters, not controller replacement
// input devices. Controller target rays remain the only hit source.
export class CubeBlasterVisual {
  private roots: Record<'left' | 'right', TransformNode>
  private materials: StandardMaterial[] = []
  private ray = new Ray(Vector3.Zero(), Vector3.Forward())
  constructor(scene: Scene) {
    const material = (name: string, color: string) => {
      const m = new StandardMaterial(name, scene)
      m.diffuseColor = Color3.FromHexString(color)
      m.specularColor = Color3.Black()
      this.materials.push(m)
      return m
    }
    const shell = material('cube-emitter-shell', '#453a83')
    const left = material('cube-emitter-left', '#31d9d2')
    const right = material('cube-emitter-right', '#ffc357')
    this.roots = {
      left: new TransformNode('cube-emitter-left-root', scene),
      right: new TransformNode('cube-emitter-right-root', scene),
    }
    for (const hand of ['left', 'right'] as const) {
      const root = this.roots[hand]
      const add = (name: string, width: number, height: number, depth: number, y: number, z: number, m: StandardMaterial) => {
        const mesh = MeshBuilder.CreateBox(hand + '-' + name, { width, height, depth }, scene)
        mesh.parent = root
        mesh.position.set(0, y, z)
        mesh.material = m
        mesh.isPickable = false
      }
      const accent = hand === 'left' ? left : right
      add('energy-body', 0.08, 0.08, 0.14, -0.025, 0.08, shell)
      add('energy-core', 0.055, 0.055, 0.055, -0.025, 0.16, accent)
      add('energy-band', 0.088, 0.018, 0.065, 0.022, 0.075, accent)
      root.setEnabled(false)
    }
  }
  update(xr: WebXRDefaultExperience | undefined, enabled: boolean, hand: string, reduced: boolean) {
    let count = 0
    for (const side of ['left', 'right'] as const) {
      const root = this.roots[side]
      const input = enabled && (hand === 'both' || hand === side)
        ? xr?.input.controllers.find(c => c.inputSource.handedness === side &&
          c.inputSource.targetRayMode === 'tracked-pointer') : undefined
      root.setEnabled(!!input)
      if (input) {
        // Copy the tracked pose rather than parenting to a controller that
        // may be disposed on disconnect or when the XR session ends.
        input.getWorldPointerRayToRef(this.ray)
        root.position.copyFrom(this.ray.origin)
        root.lookAt(this.ray.origin.add(this.ray.direction))
        count++
      }
    }
    for (const mat of this.materials.slice(1)) mat.emissiveColor = mat.diffuseColor.scale(reduced ? 0.08 : 0.3)
    return count
  }
  dispose() {
    for (const root of Object.values(this.roots)) {
      root.parent = null
      root.dispose()
    }
    for (const material of this.materials) material.dispose()
  }
}
