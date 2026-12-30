// Wire the Scenes panel. Call from main.ts after createPlacesPanel.
// Default base path maps to kindrobots/3d-assets/universe via the media host.
import { createScenesPanel } from './scenesPanel'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import type { AssetContainer, Scene, Vector3 } from '@babylonjs/core'

export const UNIVERSE_BASE = '/media/libraries/3d-assets/content/universe'

export type ScenesWireOptions = {
  goPlace: (id: string) => void
  returnTo: () => void
  scene: Scene
  /** Place the camera at a sensible entry point after the container is added. */
  placeCamera: (position: Vector3, target: Vector3) => void
}

export function wireScenesPanel(opts: ScenesWireOptions) {
  return createScenesPanel({
    goPlace: opts.goPlace,
    loadLocal: async (rel: string) => {
      const url = `${UNIVERSE_BASE}/${rel}`
      const container: AssetContainer = await LoadAssetContainerAsync(url, opts.scene)
      container.addAllToScene()
      // Simple entry: look at the origin of the loaded content.
      const { TransformNode, Vector3 } = await import('@babylonjs/core')
      const root = container.rootNodes[0]
      const origin = root instanceof TransformNode ? root.position : new Vector3(0, 1.6, 0)
      opts.placeCamera(origin.add(new Vector3(0, 0, -3)), origin)
    },
    returnTo: opts.returnTo,
  })
}
