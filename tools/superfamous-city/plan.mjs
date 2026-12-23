// Writes the city's plan for city.py: its plain paint and the way every point
// faces, what lights it, and the things that Blender has better ones of.
//     node plan.mjs FILE
import { writeFileSync } from 'node:fs'
import { cityPlan } from '../../packages/superfamous/plan.ts'
import { rawCity } from '../../packages/superfamous/shape.ts'

const plan = cityPlan()
const round = list => list.map(v => Math.round(v * 1e4) / 1e4)
writeFileSync(process.argv[2], JSON.stringify({
  casts: [...rawCity(plan, 3.6)].map(cast => ({ ...cast, positions: round(cast.positions), normals: round(cast.normals), colors: round(cast.colors), faces: round(cast.faces) })),
  sculpts: plan.sculpts, lamps: plan.lamps,
  panels: [...plan.screens.map(p => ({ ...p, kind: 'screen' })), ...plan.fronts.map(p => ({ ...p, kind: 'front' })), ...plan.signs.map(p => ({ ...p, kind: 'sign' }))],
}))
