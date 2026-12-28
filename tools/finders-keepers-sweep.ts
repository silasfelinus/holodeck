// A longer look than the tests take: fills every assignment of every location this many
// times on every floor, and prints the seed of any room that would not be fair.
//   node tools/finders-keepers-sweep.ts 1000, or for one location: 1000 1 curios
import { sweep } from '../packages/finders-keepers/check.ts'
import { ROOMS } from '../packages/finders-keepers/rooms/index.ts'
import { playSpace } from '../packages/finders-keepers/space.ts'

const count = Math.max(1, Number(process.argv[2]) || 1000), from = Math.max(1, Number(process.argv[3]) || 1), start = performance.now()
let rooms = 0, unfair = 0
for (const room of ROOMS.filter(r => !process.argv[4] || r.id === process.argv[4])) for (const challenge of room.challenges) for (const stance of ['walk', 'stand', 'sit'] as const) for (const size of stance === 'walk' ? [2, 2.5, 3] : [2]) for (const eye of stance === 'sit' ? [0.95, 1.15, 1.35] : [1, 1.35, 1.6, 1.9]) {
  const wrong = sweep(room, challenge, playSpace({ stance, size, eye }), from, count)
  rooms += count; unfair += wrong.length; for (const line of wrong) console.log(line)
}
console.log(`${rooms} rooms, ${unfair} complaints, ${((performance.now() - start) / 1000).toFixed(0)} s`)
process.exitCode = unfair ? 1 : 0
