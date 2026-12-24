// The bath nobody ran: a rubber duck as big as a house, at the end of the side street
// behind the circus, sitting in what is left of its own foam. The plughole in its
// chest is the way in to What the Duck?! (Finders Keepers, huntDoor.ts). There was
// no better place to put it, and nobody has admitted to putting it there.
//
// It is made facing north like the farm and the wood, about its own plughole, and
// turned a quarter at the end to look back down the street at whoever comes.
import { eye, kit, noticeWall } from './outskirts.ts'
import type { Entrance, Outskirt, OutskirtSign } from './outskirts.ts'
import type { Panel, Part, Solid, Vec3 } from './plan.ts'

/** The plughole, in the city. */
const AT = [125, -45] as const
const N = 0, E = Math.PI / 2, INK = '#1d1226', YELLOW = '#ffd22e', WING = '#f2b01e', BILL = '#ff7f27', CHROME = '#b9b6d2', PINK = '#d98aa6', ROSE = '#c06a8e', TEAL = '#2f9f98', GOLD = '#ffc93c', PLUM = '#5a2f80', FOAM = ['#fff6ff', '#e6dcff', '#cfeaff'] as const
const DOME: Part['outline'] = [[1, 0], [0.74, 0.68], [0, 1]]

const turned = ([x, y, z]: Vec3): Vec3 => [AT[0] - z, y, AT[1] + x]
const panel = <P extends Panel>(p: P): P => ({ ...p, at: turned(p.at), yaw: p.yaw - E })
const part = (p: Part): Part => ({ ...p, at: turned(p.at), ...(p.path ? { path: p.path.map(([x, y, z]) => [-z, y, x] as Vec3) } : { yaw: (p.yaw ?? 0) - E }) })
const solid = ({ min, max }: Solid): Solid => { const a = turned(min), b = turned(max); return { min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])] } }

type Wear = 'hat' | 'crown' | 'cone' | 'cap' | null
export function pond(): Outskirt {
  const { b, big, end } = kit(), signs: OutskirtSign[] = []
  /** One of the public, a metre high: they have been waiting since Thursday. */
  const duck = (x: number, z: number, s: number, yaw: number, color: string, wears: Wear, y = 0) => {
    const at = (side: number, up: number, out: number): Vec3 => [x + (Math.cos(yaw) * side + Math.sin(yaw) * out) * s, y + up * s, z + (-Math.sin(yaw) * side + Math.cos(yaw) * out) * s]
    b.part('ball', at(0, 0, 0), [s * 0.86, s * 0.62, s * 1.08], color, 'plain', { yaw }); b.part('ball', at(0, 0.42, 0.24), [s * 0.66, s * 0.6, s * 0.62], color, 'plain', { yaw }); b.part('ball', at(0, 0.6, 0.6), [s * 0.4, s * 0.13, s * 0.34], BILL, 'plain', { yaw })
    b.part('cone', at(0, 0.36, -0.5), [s * 0.4, s * 0.4, s * 0.1], color, 'plain', { top: 0, yaw, tip: -0.7 })
    for (const k of [-1, 1]) b.part('ball', at(k * 0.15, 0.74, 0.5), [s * 0.17, s * 0.2, s * 0.1], INK, 'plain', { yaw })
    if (wears === 'hat') { b.part('tube', at(0, 0.98, 0.22), [s * 0.66, s * 0.05, s * 0.66], PLUM); b.part('tube', at(0, 1, 0.22), [s * 0.4, s * 0.42, s * 0.4], PLUM) }
    if (wears === 'crown') b.part('cone', at(0, 0.96, 0.24), [s * 0.42, s * 0.3, s * 0.42], GOLD, 'glow', { top: 1.3 })
    if (wears === 'cone') b.part('cone', at(0, 0.94, 0.24), [s * 0.44, s * 0.62, s * 0.44], TEAL, 'plain', { top: 0 })
    if (wears === 'cap') b.part('ball', at(0, 0.78, 0.2), [s * 0.64, s * 0.36, s * 0.62], '#e04a58', 'plain', { yaw })
    if (y < 0.1) b.solid([x, 0, z], [s * 0.8, s, s * 0.8])
  }
  let boards!: Pick<Entrance, 'poster' | 'medals' | 'best' | 'start'>
  big(() => {
    // The bathroom floor came with it.
    b.part('box', [0, 0, -3], [24, 0.05, 32], ROSE, 'plain')
    for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) if ((i + k) % 2) b.part('box', [-10 + i * 4, 0, -17 + k * 4], [3.9, 0.07, 3.9], PINK, 'plain')
    // Bath mats, as far as the plughole.
    for (const [z, w, yaw, tone] of [[10.6, 4.4, 0.05, TEAL], [6.4, 4.2, -0.07, '#45b8ae'], [2.6, 4.6, 0.03, TEAL]] as const) b.part('box', [0, 0, z], [w, 0.12, 3.3], tone, 'plain', { yaw })
    // The duck. It has seen you.
    b.part('ball', [0, -1.3, -8.8], [14.6, 10, 17.6], YELLOW); b.part('ball', [0, 6.2, -5.4], [9, 8.4, 8.8], YELLOW)
    b.part('cone', [0, 4.6, -16.4], [5.6, 6, 1.6], YELLOW, 'plain', { top: 0, tip: -0.62 })
    for (const s of [-1, 1]) { b.part('ball', [s * 6.9, 1.9, -9.4], [2.3, 4.8, 9], WING, 'plain', { yaw: s * 0.1, tip: 0.18 }); b.part('ball', [s * 7.3, 3.4, -13.2], [1.5, 2.5, 4], WING, 'plain', { yaw: s * 0.1, tip: 0.5 }) }
    b.part('ball', [0, 8.6, -0.9], [5.6, 1.5, 4.6], BILL, 'plain', { tip: -0.16 }); b.part('ball', [0, 7.8, -1.1], [4.2, 1, 3.4], '#d85a1a', 'plain', { tip: 0.1 }); for (const s of [-1, 1]) b.part('ball', [s * 0.6, 10, 0], [0.3, 0.2, 0.42], '#8a3010')
    eye(b, [2, 11.8, -1.7], 2.5, '#3f93e6', 0.2, 0.18); eye(b, [-2, 11.6, -1.7], 2.1, '#3f93e6', -0.05, 0.18)
    // One eyebrow each way, and a monocle the right way round. For now.
    for (const [x, y, roll] of [[2.1, 13.5, -0.32], [-2, 13, -0.2]] as const) b.part('ball', [x, y, -1.5], [2.3, 0.42, 0.6], INK, 'plain', { roll })
    b.part('ring', [2.3, 11.6, -0.35], [3.3, 0.36, 0], GOLD, 'glow', { tip: E, yaw: 0.2 }); b.part('hose', [3.9, 11.2, -0.7], [0.16, 0, 0.16], GOLD, 'glow', { path: [[0, 0, 0], [0.9, -1.8, -0.6], [1.4, -4, -0.9], [2.1, -5.4, -2.4]] })
    // The hat was already there.
    b.part('tube', [-1.1, 13.6, -5.6], [7, 0.45, 7], PLUM, 'plain', { roll: 0.2 }); b.part('cone', [-1.5, 13.9, -5.6], [4.4, 4.6, 4.4], PLUM, 'plain', { top: 1.16, roll: 0.2 }); b.part('tube', [-1.25, 14, -5.6], [4.65, 0.9, 4.65], '#e04a58', 'plain', { roll: 0.2 })
    b.solid([0, 0, -8.8], [10.4, 8.6, 13.4]); b.solid([0, 0, -8.8], [13.6, 6.4, 8.4]); b.solid([0, 0, -8.8], [5, 8, 16.4]); b.solid([0, 6.4, -5.4], [7, 7.6, 7]); b.solid([-1.4, 13.6, -5.6], [4.6, 5, 4.6])
    // The plughole, its chain, and its plug.
    b.part('turned', [0, -0.15, -1.6], [4.2, 3.8, 4.2], INK, 'plain', { tip: E, outline: [[1, 0], [1, 1], [0, 1]] }); b.part('box', [0, 0, 0.12], [3.3, 3.5, 0.1], '#120a18')
    b.part('ring', [0, 1.55, 0.2], [4.3, 0.44, 0], CHROME, 'plate', { tip: E }); b.part('ring', [0, 1.62, 0.4], [3.7, 0.24, 0], '#e8e6f6', 'plain', { tip: E })
    b.part('hose', [1.9, 3, 0.4], [0.17, 0, 0.17], CHROME, 'plain', { path: [[0, 0, 0], [0.8, 0.1, 0.4], [1.3, -1.4, 0.8], [1.9, -2.6, 1.1], [2.5, -2.72, 1.6]] }); b.part('cone', [4.9, 0.1, 2.3], [1.8, 0.5, 1.8], '#3a3450', 'plain', { top: 0.8, roll: 0.1 }); b.part('ring', [4.7, 0.5, 2.3], [0.6, 0.12, 0], CHROME, 'plain', { tip: E })
    // Foam, in heaps, to keep it warm.
    for (let i = 0; i < 34; i++) {
      const a = 0.62 + i / 33 * (Math.PI * 2 - 1.24), s = b.rnd(1.7, 3.6), r = b.rnd(0.98, 1.14), x = Math.sin(a) * 8 * r, z = -8.8 + Math.cos(a) * 9.4 * r
      if (z > -1.4 && x < -2.6) continue
      b.part('ball', [x, -s * 0.36, z], [s, s, s], FOAM[i % 3]!)
    }
    // The shower, which has been told about the water bill.
    b.part('hose', [9.6, 0, 1.4], [0.6, 0, 0.5], CHROME, 'plate', { path: [[0, 0, 0], [0, 6.4, 0], [-0.3, 7.6, 0], [-1.4, 8.3, 0], [-2.7, 7.9, 0]] }); b.solid([9.6, 0, 1.4], [0.7, 7, 0.7]); b.part('cone', [6.8, 6.7, 1.4], [2.6, 1.1, 2.6], CHROME, 'plate', { top: 0.26 }); b.part('tube', [6.8, 6.6, 1.4], [2.2, 0.12, 2.2], '#8ae6ff', 'glow')
    for (const [dx, long] of [[-0.6, 2.2], [0.2, 3.4], [0.7, 1.4]] as const) b.part('cone', [6.8 + dx, 6.5 - long, 1.4 + dx * 0.6], [0.16, long, 0.16], '#8ae6ff', 'glow', { top: 0.2 }); b.lamp([6.8, 6, 1.6], '#8ae6ff', 34)
    // The gate is a pair of taps. Both run cold.
    for (const s of [-1, 1]) {
      b.part('hose', [s * 5, 0, 12], [0.95, 0, 0.8], CHROME, 'plate', { path: [[0, 0, 0], [0, 3.4, 0], [-s * 0.2, 6.2, 0]] }); b.solid([s * 5, 0, 12], [0.9, 7, 0.9]); b.part('tube', [s * 5, 0, 12], [1.8, 0.4, 1.8], '#8a83a6', 'plate')
      const tone = s > 0 ? '#ff4a5a' : '#4aa8ff'; b.part('ball', [s * 4.8, 6.5, 12], [1.1, 0.8, 1.1], tone, 'glow'); for (let k = 0; k < 4; k++) b.part('box', [s * 4.8 + Math.sin(k * E + 0.4) * 0.85, 6.55, 12 + Math.cos(k * E + 0.4) * 0.85], [0.42, 0.42, 1.1], '#e8e6f6', 'plain', { yaw: k * E + 0.4 }); b.lamp([s * 4.8, 7.4, 13.6], tone, 26)
    }
    b.part('box', [0, 4.3, 12], [9.4, 2.2, 0.24], TEAL, 'plain', { roll: 0.02 }); b.solid([0, 4.3, 12], [9.2, 2.2, 0.3]); for (const s of [1, -1]) signs.push({ at: [0, 5.4, 12 + s * 0.17], yaw: s > 0 ? N : Math.PI, width: 8.6, height: 2.01, says: 'pond' })
    b.lamp([-5, 6, 7], '#ffe0a0', 110); b.lamp([5.4, 10, 5.4], '#fff0c0', 120); b.lamp([-9, 12, -4], '#ff9ad0', 60); b.lamp([10, 6, -12], '#8ae6ff', 50); b.lamp([0, 4, 15.6], '#ffe0b0', 30)
  })
  boards = noticeWall(b, signs, [-6.6, 0, 1.9], 'pond-notice', '#e8b0c4'); b.lamp([-4.4, 3.4, 5.4], '#ffe0a0', 22)
  // The queue. It has not moved, but nobody wants to be the first to say so.
  const wears: readonly Wear[] = ['hat', null, 'crown', 'cone', null, 'cap'], colors = ['#ff86b6', '#3f93e6', '#ffd42e', '#5dbb55', '#9163cf', '#fff4e2'] as const
  wears.forEach((w, i) => duck(3.6 + i * 0.34 + b.rnd(-0.1, 0.1), 4.6 + i * 1.34, i % 2 ? 0.92 : 1.1, Math.PI + b.rnd(-0.25, 0.25), colors[i]!, w))
  // Some have made themselves comfortable.
  duck(-9.4, -4.4, 1.7, 0.7, '#ff86b6', 'cone', 1.5); duck(8.8, -5.2, 1.5, -0.6, '#3f93e6', 'hat', 1.4); duck(4.6, -0.4, 1.1, -0.3, '#ff8d3c', null, 0.9)
  // And one is not in the queue at all.
  duck(-9.2, 8.6, 1.2, 0.9, '#5dbb55', 'crown')
  // House rules.
  b.part('box', [10.6, 1.2, 7], [0.2, 2.4, 5.6], '#e8b0c4'); for (const t of [-2.2, 2.2]) b.part('box', [10.8, 0, 7 + t], [0.24, 3.8, 0.24], CHROME, 'plate'); b.solid([10.7, 0, 7], [0.4, 3.8, 5.6]); signs.push({ at: [10.46, 2.4, 7], yaw: -E, width: 5.2, height: 2.07, says: 'pond-rules' }); b.lamp([8, 3.4, 7], '#ffe0a0', 12)
  // Bubbles that have not made up their minds.
  for (let i = 0; i < 14; i++) { const s = b.rnd(0.18, 0.5); b.part('ball', [b.rnd(-10, 10), b.rnd(2, 9), b.rnd(-2, 9)], [s, s, s], b.pick(['#8ae6ff', '#ffb0e0', '#d8c8ff']), 'glow') }
  for (const [x, z, w] of [[-3.4, 8.8, 1.8], [2.4, 1.2, 1.4], [-10, -1, 2]] as const) b.part('turned', [x, 0.05, z], [w, 0.1, w * 0.7], '#8ae6ff', 'goo', { outline: DOME, lumps: 0.08 })
  const made = end(), shut = solid({ min: [-1.9, 0, -0.9], max: [1.9, 3.6, 0.55] })
  const min = turned([-12, 0, 13]), max = turned([12, 0, -19])
  return {
    id: 'pond', parts: made.parts.map(part), small: made.small.map(part), solids: [...made.solids.map(solid), shut], lamps: made.lamps.map(l => ({ ...l, at: turned(l.at) })), signs: signs.map(panel),
    min: [min[0], min[2]], max: [max[0], max[2]],
    entrance: { hunt: 'what-the-duck', feet: turned([-2.4, 0, 6.6]), look: turned([-1.4, 1.9, 0]), mouth: panel({ at: [0, 1.78, 0.44], yaw: N, width: 3.5, height: 3.5 }), shut, poster: panel(boards.poster), medals: panel(boards.medals), best: panel(boards.best), start: panel(boards.start) },
  }
}
