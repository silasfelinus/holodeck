# Scenes tablet panel

Starts with soundstage rooms, then expands to general scenes.
Local GLBs live in `kindrobots/3d-assets/universe` (Alexandria).

## Files
- `apps/client/src/scenesList.ts` — directory (soundstages first)
- `apps/client/src/scenesPanel.ts` — tablet UI + load/return

## HTML insertion
Inside `#sheets` in `apps/client/index.html`, after the places-panel:

```html
<details id="scenes-panel" class="places"><summary>Scenes</summary>
  <p class="hint">Soundstage rooms first, then general scenes. Local GLBs load from kindrobots/3d-assets/universe in Alexandria.</p>
  <input id="scenes-find" type="search" maxlength="40" placeholder="Find a scene" aria-label="Find a scene" />
  <div id="scenes-list"></div>
  <p id="scenes-status" class="hint" role="status"></p>
  <button id="scenes-return" type="button">Return</button>
</details>
```

Also add a button in the More list:
```html
<button type="button" data-panel="scenes-panel">Scenes</button>
```

## Wiring in main.ts
```ts
import { createScenesPanel } from './scenesPanel'

const scenes = createScenesPanel({
  goPlace: (id) => { /* same as places panel go */ },
  loadLocal: async (rel) => {
    // Load from Alexandria: kindrobots/3d-assets/universe/{rel}
    // Use LoadAssetContainerAsync or your existing media host path.
    const url = `/alexandria/kindrobots/3d-assets/universe/${rel}`
    // ... instantiate and place the user inside
  },
  returnTo: () => { /* restore previous place */ },
})
```

## Soundstage rooms (initial)
- Alien Space Bordello → `alien-space-bordello/scene.glb`
- Genie's Extremely Spacious Space Lamp → `genie-lamp-spaceship/scene.glb`
- Plus existing soundscapes (abyssal, faerie, neon, sunset)

Drop downloaded GLBs into the universe folder; they appear when you add them to `scenesList.ts` (or later auto-scan the folder).
