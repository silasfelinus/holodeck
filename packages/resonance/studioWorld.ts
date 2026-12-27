// A Studio-built world is a bounded stage plus a portable effect recipe. This
// first example uses only the same recipe controls as the web and tablet Studio.
import { GARDEN_RECIPE } from './composer.ts'
import type { EffectRecipe } from './composer.ts'

type Vec3 = [number, number, number]
export type StudioWorld = Readonly<{
  id: string; name: string; line: string; origin: Vec3; size: number
  floor: string; rim: string; sky: readonly [number, number, number]
  recipe: EffectRecipe
}>
export const CONSTELLATION_GARDEN: StudioWorld = {
  id: 'constellation-garden', name: 'Constellation Garden', line: 'Three living constellations made in Studio',
  origin: [0, 0, 2250], size: 20, floor: '#17282d', rim: '#69b79a', sky: [0.021, 0.035, 0.049], recipe: GARDEN_RECIPE,
}
export const studioWorlds: readonly StudioWorld[] = [CONSTELLATION_GARDEN]
export function studioWorldAt([x, , z]: Vec3) {
  return studioWorlds.find(world => Math.abs(x - world.origin[0]) <= world.size / 2 + 1 && Math.abs(z - world.origin[2]) <= world.size / 2 + 1)
}
export function studioArrival(world: StudioWorld) {
  const [x, y, z] = world.origin
  return { position: [x, y + 1.65, z - 7] as Vec3, target: [x, y + 2.55, z] as Vec3, floor: y }
}
