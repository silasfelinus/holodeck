// Writes the wasteland's plan for build.py: its plain paint and the way every point
// faces, what lights it, and who stands where.
//     node plan.mjs FILE
import { writeFileSync } from 'node:fs'
import { SKYLIGHT, SUN, SUNLIGHT, castGround, rawParts } from '../../packages/wasteland/cast.ts'
import { FOE_IDS } from '../../packages/wasteland/figures.ts'
import { wastePlan } from '../../packages/wasteland/plan.ts'
import { GROUND_LIGHT, planMark } from '../../packages/wasteland/set.ts'

const plan = wastePlan(), round = list => list.map(v => Math.round(v * 1e4) / 1e4)
const ground = castGround([], 420, 90)
writeFileSync(process.argv[2], JSON.stringify({
  mark: planMark(plan), sun: { way: SUN, light: SUNLIGHT, sky: SKYLIGHT }, picture: GROUND_LIGHT,
  casts: [...rawParts(plan.parts, 2.2)].map(cast => ({ name: cast.name, positions: round(cast.positions), normals: round(cast.normals), colors: round(cast.colors), faces: round(cast.faces), rims: round(cast.rims), indices: cast.indices })),
  ground: { positions: round(ground.positions), indices: ground.indices },
  lamps: plan.lamps, flames: plan.flames, folk: plan.folk, foes: FOE_IDS,
}))
