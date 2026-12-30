// Soundstage rooms first, then general scenes.
// Local GLBs live in kindrobots/3d-assets/universe (Alexandria).
export type SceneEntry = {
  id: string
  name: string
  line: string
  color: string
  category: 'soundstage' | 'general'
  /** Relative path under kindrobots/3d-assets/universe, or built-in place id. */
  source: string
  local?: boolean
  preview?: boolean
}

export const SOUNDSTAGES: SceneEntry[] = [
  {
    id: 'alien-space-bordello',
    name: 'Alien Space Bordello',
    line: 'Private soundscape room',
    color: '#ff6b9d',
    category: 'soundstage',
    source: 'alien-space-bordello/scene.glb',
    local: true,
  },
  {
    id: 'genie-lamp-spaceship',
    name: "Genie's Extremely Spacious Space Lamp",
    line: 'Private soundscape room',
    color: '#ffd166',
    category: 'soundstage',
    source: 'genie-lamp-spaceship/scene.glb',
    local: true,
  },
  {
    id: 'abyssal',
    name: 'Abyssal',
    line: 'Existing soundscape',
    color: '#4fd8c8',
    category: 'soundstage',
    source: 'abyssal',
  },
  {
    id: 'faerie',
    name: 'The Faerie Frequency',
    line: 'Existing soundscape',
    color: '#97db93',
    category: 'soundstage',
    source: 'faerie',
  },
  {
    id: 'neon',
    name: 'Neon Neko Underground',
    line: 'Existing soundscape',
    color: '#ed7abc',
    category: 'soundstage',
    source: 'neon',
  },
  {
    id: 'sunset',
    name: 'Sunset Beach',
    line: 'Existing soundscape',
    color: '#ff9c7a',
    category: 'soundstage',
    source: 'sunset',
  },
]

export const GENERAL_SCENES: SceneEntry[] = [
  // Expand here as more GLBs are added to kindrobots/3d-assets/universe
]

export function allScenes(): SceneEntry[] {
  return [...SOUNDSTAGES, ...GENERAL_SCENES]
}

export function matchesScene(scene: SceneEntry, words: string): boolean {
  const text = `${scene.name} ${scene.line} ${scene.category}`.toLowerCase()
  return words.toLowerCase().split(/\s+/).every(w => text.includes(w))
}
