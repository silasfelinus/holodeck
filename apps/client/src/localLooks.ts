import { ColorCurves } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { LOOKS } from './visualLooks'
import type { LookId } from './visualLooks'

// Material-side processing avoids adding an extra full-screen render pass.
// The original scene's processing configuration is restored on reset.
export function createLocalLooks(scene: Scene) {
  const config = scene.imageProcessingConfiguration
  const original = {
    exposure: config.exposure,
    contrast: config.contrast,
    colorCurves: config.colorCurves,
    colorCurvesEnabled: config.colorCurvesEnabled,
  }
  let current: LookId = 'original'
  return (id: LookId) => {
    if (current === id) return
    current = id
    if (id === 'original') {
      config.exposure = original.exposure
      config.contrast = original.contrast
      config.colorCurves = original.colorCurves
      config.colorCurvesEnabled = original.colorCurvesEnabled
      return
    }
    const look = LOOKS[id]
    const curves = new ColorCurves()
    curves.globalSaturation = look.saturation
    config.exposure = look.exposure
    config.contrast = look.contrast
    config.colorCurves = curves
    config.colorCurvesEnabled = true
  }
}
