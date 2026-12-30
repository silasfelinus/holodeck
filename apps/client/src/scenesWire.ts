// Wire the Scenes panel. Call from main.ts after createPlacesPanel.
// Base path defaults to a relative media route; change if your host differs.
import { createScenesPanel } from './scenesPanel'

export const UNIVERSE_BASE = '/media/libraries/3d-assets/content/universe'

export function wireScenesPanel(goPlace: (id: string) => void, returnTo: () => void) {
  return createScenesPanel({
    goPlace,
    loadLocal: async (rel: string) => {
      // Relative path under kindrobots/3d-assets/universe
      const url = `${UNIVERSE_BASE}/${rel}`
      // TODO: replace with your real LoadAssetContainerAsync + place-user logic
      console.log('Load local scene from', url)
      // Example sketch:
      // const container = await LoadAssetContainerAsync(url, scene)
      // container.addAllToScene()
      // position camera inside bounding box
      throw new Error('loadLocal not fully wired yet — see docs/scenes-panel.md')
    },
    returnTo,
  })
}
