// The Department's own observatory, at the end of the side street across from the duck: a
// telescope as long as a train, put down the wrong way round, so that its large end lies at
// street level and can be walked into. Something at the other end is looking back. The lens
// is the way in to Constellation Prize (Finders Keepers, huntDoor.ts).
//
// It is made facing north like the farm and the wood, about its own lens, and turned a
// quarter at the end to look back down the street at whoever comes.
import { eye, kit, noticeWall } from './outskirts.ts'
import type { Entrance, Outskirt, OutskirtSign } from './outskirts.ts'
import type { Panel, Part, Solid, Vec3 } from './plan.ts'

/** The lens, in the city. */
const AT = [125, 45] as const
const N = 0, E = Math.PI / 2, INK = '#1d1226', BRASS = '#dba63a', OLD = '#a8702c', NIGHT = '#2b2a66', DEEP = '#1f1c4c', RED = '#c04a5a', TEAL = '#2f9f98', GOLD = '#ffd65a', CHINA = '#fff4e2', WOOD = '#7a4a34', DARK = '#4a2f2a'
const DOME: Part['outline'] = [[1, 0], [0.74, 0.68], [0, 1]]
/** How steeply it goes up, away from the street. */
const TILT = 0.4

const turned = ([x, y, z]: Vec3): Vec3 => [AT[0] - z, y, AT[1] + x]
const panel = <P extends Panel>(p: P): P => ({ ...p, at: turned(p.at), yaw: p.yaw - E })
const part = (p: Part): Part => ({ ...p, at: turned(p.at), ...(p.path ? { path: p.path.map(([x, y, z]) => [-z, y, x] as Vec3) } : { yaw: (p.yaw ?? 0) - E }) })
const solid = ({ min, max }: Solid): Solid => { const a = turned(min), b = turned(max); return { min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])] } }

export function observatory(): Outskirt {
  const { b, big, end } = kit(), signs: OutskirtSign[] = []
  /** A length of the telescope: its middle this far up it, how long, how wide at either end. */
  const along = (far: number): Vec3 => [0, 2.5 + Math.sin(TILT) * far, -4.4 - Math.cos(TILT) * far]
  const barrel = (far: number, long: number, wide: number, color: string, top = 1) => { const [x, y, z] = along(far); b.part('cone', [x, y - long / 2, z], [wide, long, wide], color, 'plate', { top, tip: E + TILT }) }
  /** A star with a stick to stand on, or without. */
  const star = (at: Vec3, s: number, color = GOLD) => { b.part('ball', at, [s, s, s], color, 'glow'); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; b.part('cone', [at[0] + Math.sin(a) * s * 0.62, at[1] + s * 0.16 + Math.cos(a) * s * 0.62, at[2]], [s * 0.5, s * 0.7, s * 0.34], color, 'glow', { top: 0, roll: -a }) } }
  let boards!: Pick<Entrance, 'poster' | 'medals' | 'best' | 'start'>
  big(() => {
    // A piece of night, laid out in slabs, and a path of brass over it.
    b.part('box', [0, 0, -3], [24, 0.05, 32], DEEP, 'plain')
    for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) if ((i + k) % 2) b.part('box', [-10 + i * 4, 0, -17 + k * 4], [3.9, 0.07, 3.9], NIGHT, 'plain')
    for (const [z, w, yaw] of [[10.8, 4.2, 0.05], [7.4, 3.8, -0.06], [4.2, 4.3, 0.04], [1.7, 4.8, 0]] as const) b.part('tube', [0, 0, z], [w, 0.11, 2.7], z === 7.4 || z === 1.7 ? BRASS : OLD, 'plain', { yaw })
    // The telescope: the hood of the big lens flat on the ground, and the rest of it going up in three lengths.
    b.part('turned', [0, -0.7, -2.2], [6.2, 5.2, 6.2], BRASS, 'plate', { tip: E, outline: [[0.86, 0], [0.94, 0.1], [0.96, 0.86], [1.06, 0.9], [1.06, 1], [0.8, 1]] })
    for (const z of [-4.3, -1.2]) b.part('ring', [0, 1.9, z], [6.5, 0.5, 0], RED, 'plain', { tip: E })
    barrel(3.6, 7.6, 5, BRASS); barrel(3.4, 0.7, 5.5, OLD); barrel(7.4, 0.8, 5.4, RED); barrel(10.6, 6.2, 3.8, '#e8bd58'); barrel(13.6, 0.7, 4.3, OLD); barrel(15.6, 3.6, 2.7, BRASS); barrel(17.6, 1, 3.5, INK, 0.8)
    // Whoever owns the other end. It has one eye, and all of it is in there.
    const [, ey, ez] = along(20.2); eye(b, [0, ey, ez], 3.6, '#9be04a', 0, 0.1); b.part('hose', [0, ey - 1.4, ez - 0.6], [1.1, 0, 1.6], '#7fc05a', 'plain', { path: [[0, 0, 0], [0.6, -2.2, -0.4], [-0.4, -4.6, 0.2], [0.5, -ey + 1.2, 0]] }); b.part('turned', [0, ey + 0.5, ez - 0.35], [4, 1.7, 4], '#7fc05a', 'plain', { outline: DOME, tip: -0.3 })
    b.part('turned', [0.4, 0, ez - 0.4], [5, 1.1, 4.4], '#7fc05a', 'plain', { outline: DOME, lumps: 0.1 })
    // Trestles. Two of them, and some books.
    for (const [far, wide] of [[6.2, 2.7], [13, 2.2]] as const) { const [, y, z] = along(far); for (const s of [-1, 1]) { b.part('hose', [s * wide, 0, z], [0.5, 0, 0.42], WOOD, 'plain', { path: [[0, 0, 0], [-s * wide * 0.32, y * 0.55, 0], [-s * wide * 0.5, y - 1, 0]] }); b.solid([s * wide * 0.86, 0, z], [0.9, Math.min(4, y), 0.7]) } b.part('box', [0, y * 0.42, z], [wide * 1.72, 0.34, 0.3], DARK) }
    b.solid([0, 0, -2.2], [6, 5.6, 5]); b.solid([0, 1.4, -7.2], [4.8, 5.8, 5.6]); b.solid([0, 4.6, -13.4], [3.6, 5, 7]); b.solid([0.4, 0, ez - 0.2], [3.4, ey + 2, 3])
    // The lens.
    b.part('tube', [0, 1.75, 0.2], [4.6, 0.1, 4.6], '#120a18', 'plain', { tip: E }); b.part('ring', [0, 1.55, 0.5], [4.3, 0.42, 0], GOLD, 'glow', { tip: E }); b.part('ring', [0, 1.55, 0.36], [5, 0.44, 0], OLD, 'plate', { tip: E })
    // Over it a constellation, held up with string: the Department calls it The Saucepan, and will not be drawn on why.
    const pan: readonly Vec3[] = [[-5.4, 8.6, 0.4], [-3.5, 9.5, 0.2], [-1.6, 8.9, 0.4], [0.3, 9.1, 0.3], [0.9, 7, 0.5], [3.8, 6.9, 0.4], [4.1, 9.3, 0.2]], ties = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] as const
    for (const [i, at] of pan.entries()) star(at, i % 3 ? 0.6 : 0.78, i === 0 || i === 5 ? (i ? '#4fe0d0' : '#ff6a5a') : GOLD)
    for (const [i, k] of ties) { const p = pan[i]!, q = pan[k]!; b.part('hose', [p[0], p[1] + 0.3, p[2]], [0.09, 0, 0.09], '#cfd8ff', 'glow', { path: [[0, 0, 0], [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2 - 0.12, (q[2] - p[2]) / 2], [q[0] - p[0], q[1] - p[1], q[2] - p[2]]] }) }
    for (const s of [-1, 1]) { b.part('hose', [s * 5.9, 0, 0.3], [0.36, 0, 0.24], DARK, 'plain', { path: [[0, 0, 0], [s * 0.2, 5, 0], [-s * 0.3, 9.6, 0]] }); b.solid([s * 5.9, 0, 0.3], [0.5, 6, 0.5]) } b.part('hose', [-5.6, 9.6, 0.3], [0.1, 0, 0.1], CHINA, 'plain', { path: [[0, 0, 0], [3, -0.1, 0], [7.4, 0.2, 0], [11.2, 0, 0]] })
    // A dome that came with it. There is nobody in; the light is on a timer.
    b.part('tube', [-7.4, 0, -12.4], [7.4, 2.6, 7.4], '#5b5aa0', 'stone'); b.part('tube', [-7.4, 2.6, -12.4], [7.9, 0.4, 7.9], CHINA); b.part('turned', [-7.4, 3, -12.4], [7.4, 3.6, 7.4], '#8a8ad0', 'plate', { outline: [[1, 0], [0.94, 0.4], [0.7, 0.75], [0.36, 0.95], [0, 1]] }); b.part('box', [-7.4, 3.4, -9.3], [1.5, 2.6, 0.9], '#ffe9a0', 'glow', { tip: -0.5 }); b.part('cone', [-7.4, 6.5, -12.4], [0.5, 1.7, 0.5], BRASS, 'plate', { top: 0 }); b.part('box', [-7.4, 0, -8.72], [1.7, 2.1, 0.2], RED); b.solid([-7.4, 0, -12.4], [6.8, 6, 6.8])
    // The gate: the moon on one side, who has had enough of it; something with a ring on the other, who has not.
    for (const s of [-1, 1]) { b.part('tube', [s * 5, 0, 12], [1.9, 1.1, 1.9], '#5b5aa0', 'stone'); b.part('cone', [s * 5, 1.1, 12], [1.2, 1.9, 1.2], '#8a8ad0', 'stone', { top: 0.6 }); b.solid([s * 5, 0, 12], [1.9, 6, 1.9]) }
    b.part('ball', [-5, 2.9, 12], [3, 3, 3], '#f2ecd8', 'glow'); for (const [x, y, w] of [[-5.9, 5, 0.6], [-4.3, 5.3, 0.4], [-5.6, 3.5, 0.5]] as const) b.part('ball', [x, y, 13.1], [w, w, 0.3], '#cfc8b0'); for (const k of [-1, 1]) b.part('box', [-5 + k * 0.55, 4.55, 13.42], [0.62, 0.13, 0.12], INK, 'plain', { roll: k * 0.16 }); b.part('box', [-5, 3.75, 13.4], [0.7, 0.11, 0.12], INK, 'plain', { roll: 0.08 }); b.part('cone', [-5.3, 5.5, 11.8], [1.9, 2, 1.9], '#4f63b8', 'plain', { top: 0.05, roll: 0.55 }); b.part('ball', [-6.55, 6.9, 11.8], [0.5, 0.5, 0.5], CHINA)
    b.part('ball', [5, 2.95, 12], [2.6, 2.6, 2.6], '#ff9a6a', 'glow'); b.part('ring', [5, 4.1, 12], [4.8, 0.4, 0], '#ffe0a0', 'glow', { tip: 0.3, roll: 0.24 }); for (const k of [-1, 1]) { b.part('ball', [5 + k * 0.42, 4.3, 13.05], [0.52, 0.62, 0.26], CHINA); b.part('ball', [5 + k * 0.42 - 0.08, 4.42, 13.2], [0.22, 0.28, 0.12], INK) } b.part('ball', [5, 3.62, 13.1], [0.7, 0.34, 0.24], '#8a2a30')
    b.part('box', [0, 6.7, 11.7], [11.6, 2.36, 0.26], DEEP, 'plain', { roll: 0.018 }); b.solid([0, 6.7, 11.7], [11, 2.3, 0.3]); for (const s of [1, -1]) signs.push({ at: [0, 7.88, 11.7 + s * 0.18], yaw: s > 0 ? N : Math.PI, width: 9.8, height: 2.3, says: 'observatory' }); for (const s of [-1, 1]) b.part('box', [s * 4.6, 5.2, 11.7], [0.24, 1.8, 0.24], DARK)
    b.lamp([0, 5.6, 4.4], '#ffd070', 40); b.lamp([-8, 8, -5], '#8a9aff', 58); b.lamp([8, 11, -4], '#ffc870', 58); b.lamp([0, 13, -15], '#b0ff8a', 46); b.lamp([0, 4, 15.4], '#ffe0b0', 28); b.lamp([-4.6, 5, 15], '#f2ecd8', 22); b.lamp([4.6, 5, 15], '#ff9a6a', 22)
  })
  boards = noticeWall(b, signs, [-6.6, 0, 2.3], 'observatory-notice', '#5b5aa0'); b.lamp([-4.4, 3.4, 5.8], '#ffe0a0', 12)
  // Deck chairs, for looking up from. One is taken, by a blanket with feet.
  for (const [x, z, tone, someone] of [[4.6, 4.2, TEAL, false], [6.6, 5, RED, true], [8.6, 4.4, '#8a5cc4', false]] as const) {
    b.part('box', [x, 0.34, z], [0.9, 0.12, 1.7], tone, 'plain', { tip: 0.12 }); b.part('box', [x, 0.36, z - 1.1], [0.9, 1.3, 0.12], tone, 'plain', { tip: -0.7 }); for (const s of [-1, 1]) b.part('box', [x + s * 0.5, 0, z - 0.2], [0.09, 0.62, 1.5], WOOD); b.solid([x, 0, z - 0.4], [1.1, 0.9, 2.1])
    if (someone) { b.part('ball', [x, 0.42, z - 0.1], [0.86, 0.6, 1.6], '#ffd9a0'); b.part('ball', [x, 1, z - 1.1], [0.52, 0.52, 0.5], '#7fb8a0'); for (const s of [-1, 1]) { b.part('ball', [x + s * 0.18, 0.5, z + 0.85], [0.24, 0.4, 0.2], '#7fb8a0'); b.part('cone', [x + s * 0.12, 1.3, z - 0.96], [0.16, 0.3, 0.16], INK, 'plain', { top: 1.3, tip: 0.9 }) } }
  }
  // A bucket of stars, some of them loose; and one that came down on its own, and is still warm.
  b.part('cone', [3.2, 0, 6.8], [1.1, 1, 1.1], '#8a83a6', 'plate', { top: 1.3 }); for (const [x, y, z, s] of [[3, 0.9, 6.7, 0.34], [3.45, 1, 6.95, 0.3], [3.15, 1.2, 7, 0.26], [4.2, 0.02, 7.7, 0.3]] as const) star([x, y, z], s); b.solid([3.2, 0, 6.8], [1.1, 1.3, 1.1])
  b.part('turned', [8.6, 0, -1.6], [4.4, 0.5, 4], DARK, 'plain', { outline: [[1, 0], [0.8, 0.9], [0.62, 1], [0.5, 0.3], [0, 0.1]], lumps: 0.1 }); star([8.6, 0.3, -1.6], 1.5, '#ffb04a'); b.solid([8.6, 0, -1.6], [3, 1.8, 3]); b.lamp([8.6, 2, 0], '#ffb04a', 20)
  // Books, holding up a corner of it. The Department has read the covers.
  for (const [i, tone] of [RED, '#4f86cf', GOLD, TEAL, '#8a5cc4', RED].entries()) b.part('box', [3.6 + (i % 2) * 0.12, i * 0.3, -6.4], [1.6 - (i % 3) * 0.16, 0.29, 1.2], tone, 'plain', { yaw: (i % 3 - 1) * 0.16 }); b.solid([3.6, 0, -6.4], [1.5, 1.8, 1.2])
  // House rules.
  b.part('box', [10.6, 1.2, 7.6], [0.2, 2.4, 5.6], '#5b5aa0'); for (const t of [-2.2, 2.2]) b.part('box', [10.8, 0, 7.6 + t], [0.24, 3.8, 0.24], DARK); b.solid([10.7, 0, 7.6], [0.4, 3.8, 5.6]); signs.push({ at: [10.46, 2.4, 7.6], yaw: -E, width: 5.2, height: 2.07, says: 'observatory-rules' }); b.lamp([8, 3.4, 7.6], '#ffe0a0', 12)
  const made = end(), shut = solid({ min: [-1.9, 0, -1.2], max: [1.9, 3.6, 0.45] }), min = turned([12, 0, -19]), max = turned([-12, 0, 13])
  return {
    id: 'observatory', parts: made.parts.map(part), small: made.small.map(part), solids: [...made.solids.map(solid), shut], lamps: made.lamps.map(l => ({ ...l, at: turned(l.at) })), signs: signs.map(panel),
    min: [min[0], min[2]], max: [max[0], max[2]],
    entrance: { hunt: 'constellation-prize', feet: turned([-2.4, 0, 6.6]), look: turned([-1.4, 1.9, 0]), mouth: panel({ at: [0, 1.78, 0.62], yaw: N, width: 3.5, height: 3.5 }), shut, poster: panel(boards.poster), medals: panel(boards.medals), best: panel(boards.best), start: panel(boards.start) },
  }
}
