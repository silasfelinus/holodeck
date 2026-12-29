// Where the speed test puts somebody in each music world (Conductor resonance-worlds
// t-025), in that world's own metres: in front of the booth where there is one, with as much of the place
// behind the sisters as there is to see, because that is the view a headset has to
// carry. A world in EFFECT_WORLDS that is not here fails test/world-speed.test.ts.
import { boothPoint as seaBooth, under } from '../abyssal/plan.ts'
import { boothPoint as glenBooth } from '../faerie/plan.ts'
import { boothPoint as clubBooth } from '../neon/plan.ts'
import { boothPoint as beachBooth } from '../sunset/plan.ts'
import { CONSTELLATION_GARDEN, studioArrival } from './studioWorld.ts'

type Vec3 = [number, number, number]
export type SpeedSpot = {
  /** The floor they stand on, and what they look at. */
  feet: Vec3; look: Vec3
  /** Its largest rare event, and how old it is as there comes to be most of it before them; null in a world that has none. */
  event: { id: string; age: number } | null
  /** It thins out by itself when frames come late (abyssal's DetailKeeper), so that its amounts can be tried one by one. */
  detail: boolean
}
const EYES = 1.65
/** So many metres out from the desk, looking at whoever plays. */
function before(booth: (p: Vec3) => Vec3, far: number, floor: (x: number, z: number) => number = () => 0): Pick<SpeedSpot, 'feet' | 'look'> {
  const [x, , z] = booth([0, 0, far]), at = booth([0, 1.3, 0]), y = floor(x, z)
  return { feet: [x, y, z], look: [at[0], Math.max(at[1], y + EYES - 0.35), at[2]] }
}
const garden = studioArrival(CONSTELLATION_GARDEN), gardenOrigin = CONSTELLATION_GARDEN.origin
const gardenLocal = (p: Vec3): Vec3 => [p[0] - gardenOrigin[0], p[1] - gardenOrigin[1], p[2] - gardenOrigin[2]]
export const SPEED_SPOTS: Readonly<Record<string, SpeedSpot>> = {
  abyssal: { ...before(seaBooth, 9, (x, z) => under(x, z, 1)), event: { id: 'abyss-leviathan', age: 13 }, detail: true },
  faerie: { ...before(glenBooth, 9), event: { id: 'faerie-gathering', age: 40 }, detail: true },
  neon: { ...before(clubBooth, 9), event: { id: 'neon-cat-god', age: 24 }, detail: true },
  // No booth and nothing rare: before the sofa, with the whole stage ahead.
  theatre: { feet: [0, 0, -2.6], look: [0, 4.6, 10], event: null, detail: true },
  // From beyond the dance floor: the band, and what stands in the sea behind it.
  sunset: { ...before(beachBooth, 9), event: { id: 'sunset-grunion-run', age: 16 }, detail: true },
  // Studio's stage is already built and has no rare-event or adaptive-world geometry of its own.
  [CONSTELLATION_GARDEN.id]: { feet: gardenLocal([garden.position[0], garden.floor, garden.position[2]]), look: gardenLocal(garden.target), event: null, detail: false },
}
