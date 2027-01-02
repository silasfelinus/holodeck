// How many of the hundred toys work today: npm run toys (Conductor holodeck/t-240).
import { REGISTER, TOY_IDS, toyCount } from '../packages/toys/items.ts'

const { have, want, groups, extra, bodies, tried } = toyCount(), list = ids => ids.join(', ') || 'none yet'
console.log(`${have} of ${want} toys work.\n`)
for (const { group, want, have } of groups) console.log(`${group.padEnd(12)}${String(have.length).padStart(3)} of ${String(want).padEnd(4)}${list(have)}`)
console.log(`\nExtras, over the hundred: ${list(extra)}`)
console.log(`Half there: ${list(TOY_IDS.filter(id => REGISTER[id].missing).map(id => `${id} (${REGISTER[id].missing})`))}`)
console.log(`Bodies that are stand-ins: ${bodies.length}: ${list(bodies)}`)
console.log(`Tried on a real headset: ${list(tried.map(id => `${id} (${REGISTER[id].tried.on}${REGISTER[id].tried.changed ? ', changed since' : ''})`))}`)
