// Portable, declarative Studio recipes. Only allowlisted figures, particles,
// slow engine signals and bounded geometry: no code, URLs, shaders or media.
import { BALL, BLOOM_SPARKS, FIGURES } from './skyFigures.ts'
import { SPARK_LOOKS } from './skyStyles.ts'
import { STUDIO_SIGNALS } from './studio.ts'
import type { EffectSpec } from './effects.ts'

export const RECIPE_FIGURES = ['ball', ...Object.keys(FIGURES) as (keyof typeof FIGURES)[]] as const
export const RECIPE_MOTIONS = ['breathe', 'orbit', 'wave'] as const
export const RECIPE_PARTICLES = SPARK_LOOKS
export const RECIPE_SIGNALS = STUDIO_SIGNALS
export const MAX_RECIPE_LAYERS = 3
export const MAX_RECIPE_TEXT = 4096
export const RECIPE_POINTS = BLOOM_SPARKS
export const RECIPE_CORNERS = 8
export const RECIPE_VERTEX_COUNT = RECIPE_POINTS * (RECIPE_CORNERS + 1)
export const RECIPE_TRIANGLES = RECIPE_POINTS * RECIPE_CORNERS

export type RecipeLayer = Readonly<{
  figure: typeof RECIPE_FIGURES[number]
  motion: typeof RECIPE_MOTIONS[number]
  particle: typeof RECIPE_PARTICLES[number]
  signal: typeof RECIPE_SIGNALS[number]
  strength: number
}>
export type EffectRecipe = Readonly<{ version: 1; name: string; layers: readonly RecipeLayer[] }>
export const DEFAULT_RECIPE_LAYER: RecipeLayer = { figure: 'star', motion: 'breathe', particle: 'pearl', signal: 'energy', strength: 0.7 }
export const DEFAULT_RECIPE: EffectRecipe = { version: 1, name: 'My constellation', layers: [DEFAULT_RECIPE_LAYER] }
/** A proof composition, made using only the same controls available to a visitor. */
export const GARDEN_RECIPE: EffectRecipe = {
  version: 1, name: 'Constellation Garden',
  layers: [
    { figure: 'flower', motion: 'breathe', particle: 'petal', signal: 'energy', strength: 0.85 },
    { figure: 'butterfly', motion: 'wave', particle: 'pearl', signal: 'height', strength: 0.7 },
    { figure: 'moon', motion: 'orbit', particle: 'star', signal: 'build', strength: 0.6 },
  ],
}

function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid effect recipe')
  return input as Record<string, unknown>
}
function choice<T extends string>(choices: readonly T[], value: unknown): T {
  if (typeof value !== 'string' || !choices.includes(value as T)) throw Error('Unknown recipe option')
  return value as T
}
/** The profile store and share import both use this same parser. */
export function parseRecipe(input: unknown): EffectRecipe | null {
  if (input === null) return null
  const row = object(input)
  if (row.version !== 1 || typeof row.name !== 'string' || !Array.isArray(row.layers) ||
    row.layers.length < 1 || row.layers.length > MAX_RECIPE_LAYERS) throw Error('Invalid recipe version or layer count')
  const name = row.name.normalize('NFC').replace(/\s+/g, ' ').trim()
  if (!name || name.length > 48 || /[\u0000-\u001f\u007f<>]/.test(name)) throw Error('Invalid recipe name')
  const layers = row.layers.map(value => {
    const layer = object(value)
    if (typeof layer.strength !== 'number' || !Number.isFinite(layer.strength) || layer.strength < 0 || layer.strength > 1) throw Error('Invalid recipe strength')
    return { figure: choice(RECIPE_FIGURES, layer.figure), motion: choice(RECIPE_MOTIONS, layer.motion),
      particle: choice(RECIPE_PARTICLES, layer.particle), signal: choice(RECIPE_SIGNALS, layer.signal), strength: Math.round(layer.strength * 100) / 100 }
  })
  return { version: 1, name, layers }
}
export function exportRecipe(recipe: EffectRecipe) { return JSON.stringify(parseRecipe(recipe)) }
export function importRecipe(text: string): EffectRecipe {
  if (text.length > MAX_RECIPE_TEXT || new TextEncoder().encode(text).length > MAX_RECIPE_TEXT) throw Error('Recipe is too large')
  const recipe = parseRecipe(JSON.parse(text))
  if (!recipe) throw Error('No recipe in the share text')
  return recipe
}
export function editRecipe(recipe: EffectRecipe, at: number, patch: Partial<RecipeLayer>): EffectRecipe {
  if (!Number.isInteger(at) || at < 0 || at >= recipe.layers.length) throw Error('Unknown recipe layer')
  return parseRecipe({ ...recipe, layers: recipe.layers.map((layer, i) => i === at ? { ...layer, ...patch } : layer) })!
}
export function appendRecipeLayer(recipe: EffectRecipe): EffectRecipe {
  return parseRecipe({ ...recipe, layers: [...recipe.layers, DEFAULT_RECIPE_LAYER] })!
}
export function removeRecipeLayer(recipe: EffectRecipe, at: number): EffectRecipe | null {
  if (!Number.isInteger(at) || at < 0 || at >= recipe.layers.length) throw Error('Unknown recipe layer')
  const layers = recipe.layers.filter((_, i) => i !== at)
  return layers.length ? parseRecipe({ ...recipe, layers }) : null
}

/** The existing rack drives the recipe; it is never a new analyzer. All channels
 * ease slowly and drive motion only, never exposure, flashes or event cadence. */
export function recipeEffect(recipe: EffectRecipe): EffectSpec {
  const checked = parseRecipe(recipe)!
  const channels = Object.fromEntries(checked.layers.map((layer, i) => ['layer' + i, {
    mix: { [layer.signal]: layer.strength }, up: 900, down: 1500, light: false as const,
  }]))
  return { id: 'studio-constellation', label: checked.name, follows: 'Studio composition', channels,
    cost: { draws: checked.layers.length, triangles: checked.layers.length * RECIPE_TRIANGLES, particles: checked.layers.length * RECIPE_POINTS } }
}

/** Reusable bounded particle vertices: one octagonal fan for every point. */
export function recipeIndices() {
  const indices = new Uint16Array(RECIPE_TRIANGLES * 3)
  for (let p = 0, j = 0; p < RECIPE_POINTS; p++) {
    const base = p * (RECIPE_CORNERS + 1)
    for (let i = 0; i < RECIPE_CORNERS; i++) {
      indices[j++] = base; indices[j++] = base + 1 + i; indices[j++] = base + 1 + (i + 1) % RECIPE_CORNERS
    }
  }
  return indices
}
const clamp = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
/** Fill a fixed buffer without allocating particles or changing luminosity.
 * The three movements reuse the figure's original points and differ in motion,
 * not only colour. All movement is small and slow in world metres. */
export function writeRecipeVertices(out: Float32Array, layer: RecipeLayer, level: number, seconds: number, density = 1) {
  if (out.length !== RECIPE_VERTEX_COUNT * 3) throw Error('Invalid recipe vertex buffer')
  const points = layer.figure === 'ball' ? BALL : FIGURES[layer.figure]
  const amount = clamp(level), time = Number.isFinite(seconds) ? seconds % 628.3185307179587 : 0
  const turn = layer.motion === 'orbit' ? time * 0.2 : 0
  const c = Math.cos(turn), s = Math.sin(turn)
  const scale = layer.motion === 'breathe' ? 1.0 + 0.5 * amount : 1.05
  const count = Math.round(clamp(density) * RECIPE_POINTS)
  for (let i = 0; i < RECIPE_POINTS; i++) {
    const [px, py, pz] = points[i % points.length]!
    const x = scale * (px + amount * (px * c - pz * s - px)), y = scale * py + (layer.motion === 'wave' ? 0.35 * amount * Math.sin(2 * px + time * 0.65) : 0), z = scale * (pz + amount * (px * s + pz * c - pz))
    const radius = i < count ? 0.045 : 0
    const at = i * (RECIPE_CORNERS + 1) * 3
    out[at] = x; out[at + 1] = y; out[at + 2] = z
    for (let k = 0; k < RECIPE_CORNERS; k++) {
      const a = k * Math.PI / 4, cos = Math.cos(a), sin = Math.sin(a)
      let rx = cos, ry = sin
      if (layer.particle === 'pixel') { const div = Math.max(Math.abs(cos), Math.abs(sin)); rx /= div; ry /= div }
      if (layer.particle === 'petal') { rx *= 0.55; ry *= 1.7 }
      if (layer.particle === 'star' && k % 2) { rx *= 0.4; ry *= 0.4 }
      const j = at + 3 * (k + 1)
      out[j] = x + radius * rx; out[j + 1] = y + radius * ry; out[j + 2] = z
    }
  }
}
