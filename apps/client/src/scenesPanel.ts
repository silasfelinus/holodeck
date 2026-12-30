// Tablet panel: directory of soundstage rooms and general scenes.
// Local assets load from kindrobots/3d-assets/universe in Alexandria.
import { allScenes, matchesScene, type SceneEntry } from './scenesList'

export type ScenesHooks = {
  /** Go to a built-in place id (same as Places panel). */
  goPlace: (id: string) => void
  /** Load a local GLB from the universe folder and place the user inside. */
  loadLocal: (relativePath: string) => Promise<void>
  /** Return to the previous place. */
  returnTo: () => void
}

export function createScenesPanel(hooks: ScenesHooks) {
  const panel = document.getElementById('scenes-panel') as HTMLDetailsElement | null
  if (!panel) return null

  const list = document.getElementById('scenes-list')!
  const find = document.getElementById('scenes-find') as HTMLInputElement
  const status = document.getElementById('scenes-status')!

  const scenes = allScenes()
  const tiles = new Map<string, HTMLButtonElement>()

  const section = (title: string, items: SceneEntry[]) => {
    const sec = document.createElement('section')
    const h = document.createElement('h3')
    h.textContent = title
    const grid = document.createElement('div')
    grid.className = 'places__grid'
    for (const scene of items) {
      const tile = document.createElement('button')
      tile.type = 'button'
      tile.className = 'place'
      tile.dataset.go = scene.id
      tile.style.setProperty('--place', scene.color)
      const name = document.createElement('strong')
      name.textContent = scene.name
      const line = document.createElement('small')
      line.textContent = scene.line
      tile.append(name, line)

      tile.addEventListener('click', async () => {
        status.textContent = `Loading ${scene.name}…`
        try {
          if (scene.local) {
            await hooks.loadLocal(scene.source)
          } else {
            hooks.goPlace(scene.source)
          }
          status.textContent = `In ${scene.name}`
        } catch (err) {
          status.textContent = `Could not load ${scene.name}`
          console.error(err)
        }
      })

      tiles.set(scene.id, tile)
      grid.append(tile)
    }
    sec.append(h, grid)
    return sec
  }

  const soundstages = scenes.filter(s => s.category === 'soundstage')
  const general = scenes.filter(s => s.category === 'general')
  list.append(section('Soundstage rooms', soundstages))
  if (general.length) list.append(section('General scenes', general))

  find.addEventListener('input', () => {
    const words = find.value.trim()
    for (const scene of scenes) {
      const tile = tiles.get(scene.id)
      if (tile) tile.hidden = !matchesScene(scene, words)
    }
  })

  const returnBtn = document.getElementById('scenes-return')
  returnBtn?.addEventListener('click', () => {
    hooks.returnTo()
    status.textContent = 'Returned'
  })

  return {
    here(id: string) {
      for (const [key, tile] of tiles) {
        if (key === id) tile.setAttribute('aria-current', 'location')
        else tile.removeAttribute('aria-current')
      }
    },
  }
}
