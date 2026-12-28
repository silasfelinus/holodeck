// Curiosities & Questionable Decisions, the shop: a house with too many opinions, at the
// end of the side street behind the cemetery's back wall. It was not there last week, and
// the council has a drawing on which it is a pond. Its mouth is the way in to the hunt of
// the same name (Finders Keepers, huntDoor.ts), and it does look at whoever comes.
//
// Made facing north like the farm and the wood, about its own doorstep, and turned a
// quarter at the end to look back up the street, as the duck at the other end does.
import { eye, kit, noticeWall } from './outskirts.ts'
import type { Entrance, Outskirt, OutskirtSign } from './outskirts.ts'
import type { Panel, Part, Solid, Vec3 } from './plan.ts'

/** The doorstep, in the city. */
const AT = [-125, 45] as const
const N = 0, E = Math.PI / 2, INK = '#1d1226', BONE = '#f2e4c4', PLUM = '#5b3a7c', DUSK = '#432a5c', TEAL = '#2f7f7c', WOOD = '#6d4030', DARK = '#4a2f2a', RED = '#c9344a', GOLD = '#ffc93c', BRASS = '#dba63a', CHINA = '#fff4e2', GLOW = '#ffd670', GREEN = '#9be04a'
const DOME: Part['outline'] = [[1, 0], [0.74, 0.68], [0, 1]]

const turned = ([x, y, z]: Vec3): Vec3 => [AT[0] + z, y, AT[1] - x]
const panel = <P extends Panel>(p: P): P => ({ ...p, at: turned(p.at), yaw: p.yaw + E })
const part = (p: Part): Part => ({ ...p, at: turned(p.at), ...(p.path ? { path: p.path.map(([x, y, z]) => [z, y, -x] as Vec3) } : { yaw: (p.yaw ?? 0) + E }) })
const solid = ({ min, max }: Solid): Solid => { const a = turned(min), b = turned(max); return { min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])] } }

export function curio(): Outskirt {
  const { b, big, end } = kit(), signs: OutskirtSign[] = []
  /** A porcelain cat this high, that has been told about you. */
  const cat = (x: number, y: number, z: number, s: number, yaw: number, color: string, mood: number) => {
    const at = (side: number, up: number, out: number): Vec3 => [x + (Math.cos(yaw) * side + Math.sin(yaw) * out) * s, y + up * s, z + (-Math.sin(yaw) * side + Math.cos(yaw) * out) * s]
    b.part('ball', at(0, 0, 0), [s * 0.62, s * 0.7, s * 0.56], color, 'plain', { yaw }); b.part('ball', at(0, 0.5, 0.06), [s * 0.56, s * 0.46, s * 0.46], color, 'plain', { yaw })
    for (const k of [-1, 1]) {
      b.part('cone', at(k * 0.17, 0.84, 0.05), [s * 0.2, s * 0.22, s * 0.12], color, 'plain', { top: 0, yaw, roll: k * -0.2 }); b.part('ball', at(k * 0.12, 0, 0.24), [s * 0.17, s * 0.12, s * 0.2], color, 'plain', { yaw })
      b.part('ball', at(k * 0.12, 0.67, 0.25), [s * 0.17, s * 0.1, s * 0.07], '#f4d35e', 'glow', { yaw }); b.part('ball', at(k * 0.12, 0.675, 0.285), [s * 0.035, s * 0.09, s * 0.03], INK, 'plain', { yaw }); b.part('box', at(k * 0.12, 0.765, 0.27), [s * 0.2, s * 0.035, s * 0.05], INK, 'plain', { yaw, roll: k * mood })
    }
    b.part('ball', at(0, 0.6, 0.285), [s * 0.06, s * 0.045, s * 0.04], '#ff7fa0', 'plain', { yaw }); b.part('ball', at(0.3, 0.02, -0.08), [s * 0.14, s * 0.14, s * 0.46], color, 'plain', { yaw: yaw - 0.4 })
  }
  let boards!: Pick<Entrance, 'poster' | 'medals' | 'best' | 'start'>
  big(() => {
    // Flagstones, laid by somebody who was looking over his shoulder.
    b.part('box', [0, 0, -3], [24, 0.05, 32], '#3d3358', 'stone')
    for (let i = 0; i < 26; i++) b.part('box', [b.rnd(-10.6, 10.6), 0, b.rnd(-1.6, 11.6)], [b.rnd(1.1, 2), 0.06 + i * 0.0015, b.rnd(1, 1.7)], i % 3 ? '#4c4169' : '#5a4d78', 'plain', { yaw: b.rnd(-0.3, 0.3) })
    // A stair carpet, out here, up to the mouth.
    b.part('box', [0, 0, 6.6], [3.2, 0.125, 11.2], RED, 'plain'); for (const s of [-1, 1]) b.part('box', [s * 1.42, 0, 6.6], [0.16, 0.14, 11.2], GOLD, 'plain')
    // The house. It leans one way, thinks better of it, and leans the other.
    b.part('box', [0, 0, -9.2], [12.6, 5.4, 12.4], PLUM, 'plate'); b.part('box', [0, 5.3, -9.2], [13.6, 0.5, 13.4], WOOD, 'plain'); b.part('box', [0.35, 5.7, -9], [13.4, 5.2, 13.2], TEAL, 'plate', { roll: -0.035 }); b.part('box', [0.2, 10.7, -9], [14.4, 0.5, 14.2], WOOD, 'plain', { roll: -0.035 })
    for (const x of [-6.2, -2.2, 2.4, 6.4]) b.part('box', [x + 0.35, 5.8, -2.36], [0.34, 5, 0.2], DARK, 'plain', { roll: -0.035 })
    b.solid([0, 0, -9.2], [12.8, 11.2, 12.6])
    // Its hat.
    b.part('cone', [-0.1, 10.9, -9], [18.6, 5.4, 17.6], DUSK, 'shutter', { top: 0.42, roll: 0.05 }); b.part('cone', [0.2, 15.9, -9], [8, 5, 7.6], DUSK, 'shutter', { top: 0.34, roll: -0.16 }); b.part('cone', [1.2, 20.3, -9], [2.8, 3.6, 2.7], DUSK, 'plain', { top: 0, roll: -0.62 }); b.part('ball', [2.6, 22.4, -9], [0.9, 0.9, 0.9], GOLD, 'glow')
    b.solid([0, 11, -9], [11, 4, 10.6])
    // Two windows upstairs, that follow.
    eye(b, [3.3, 8.6, -2.2], 3.1, GREEN, 0.12, 0.2); eye(b, [-2.7, 8.4, -2.2], 2.6, GREEN, -0.1, 0.2)
    for (const [x, y, w, roll] of [[3.3, 10.3, 3.9, -0.24], [-2.7, 9.95, 3.3, 0.2]] as const) b.part('box', [x, y, -1.7], [w, 0.55, 1.1], DARK, 'plain', { roll })
    for (const x of [3.3, -2.7]) { b.part('box', [x, 6.45, -1.9], [3.2, 0.22, 0.9], WOOD, 'plain'); for (const k of [-1, 0, 1]) b.part('ball', [x + k * 0.9, 6.6, -1.75], [0.5, 0.56, 0.5], k ? '#c04a86' : '#8a5cc4') }
    // A turret with a clock on it that has seen the time and does not care for it.
    b.part('tube', [-6.9, 0, -5.2], [4.4, 14.4, 4.4], '#6b4a8c', 'plate'); b.part('tube', [-6.9, 13.9, -5.2], [5.2, 0.5, 5.2], WOOD); b.part('cone', [-6.9, 14.3, -5.2], [6.2, 6.4, 6.2], DUSK, 'shutter', { top: 0, roll: 0.12 }); b.solid([-6.9, 0, -5.2], [3.6, 18, 3.6])
    b.part('tube', [-6.6, 9.3, -2.9], [3.5, 0.4, 3.5], BRASS, 'plate', { tip: E }); b.part('tube', [-6.6, 9.35, -2.72], [3, 0.3, 3], CHINA, 'glow', { tip: E }); b.part('box', [-6.6, 9.55, -2.5], [0.22, 1.15, 0.1], INK, 'plain', { roll: 0.5 }); b.part('box', [-6.25, 9.3, -2.5], [0.18, 0.85, 0.1], INK, 'plain', { roll: -1.2 })
    for (const s of [-1, 1]) b.part('ball', [-6.6 + s * 0.62, 10, -2.55], [0.36, 0.44, 0.14], INK)
    // The porch, which is a mouth. The door was taken off after an incident.
    b.part('box', [0, 0, -1.75], [6.2, 5, 2.4], '#7a4a34', 'plain'); b.part('wedge', [0, 4.9, -1.5], [7.4, 1.9, 3.5], DUSK, 'shutter'); b.solid([0, 0, -1.75], [6.2, 5.6, 2.3])
    b.part('box', [0, 0, -0.45], [3.5, 3.6, 0.7], INK); b.part('box', [0, 0, -0.05], [3.3, 3.55, 0.24], '#120a18'); b.part('ring', [0, 1.5, 0.12], [4.5, 0.62, 0], '#c04a5a', 'plain', { tip: E }); b.part('ring', [0, 1.55, 0.36], [3.9, 0.22, 0], '#ff8f9c', 'plain', { tip: E })
    for (let i = 0; i < 6; i++) { const k = i - 2.5; b.part('cone', [k * 0.5, 3.42 - Math.abs(k) * 0.16, 0.44], [0.42, 0.62, 0.3], BONE, 'plain', { top: 0, roll: Math.PI }) }
    // The window, and whoever is in it.
    b.part('box', [4.5, 1, -2.76], [3, 3.1, 0.36], GOLD, 'plain'); b.part('box', [4.5, 1.2, -2.62], [2.6, 2.7, 0.2], GLOW, 'glow'); b.part('box', [4.5, 0.9, -2.3], [3.3, 0.24, 1.1], WOOD, 'plain'); for (const [x, w] of [[4.5, 0.12], [3.6, 0.08], [5.4, 0.08]] as const) b.part('box', [x, 1.2, -1.9], [w, 2.7, 0.08], DARK); b.part('box', [4.5, 2.6, -1.9], [2.7, 0.09, 0.08], DARK)
    for (let i = 0; i < 6; i++) b.part('box', [3.05 + i * 0.58, 4.1, -1.75], [0.58, 0.14, 1.9], i % 2 ? CHINA : RED, 'plain', { tip: 0.42 })
    cat(3.95, 1.14, -2.24, 1.3, 0.2, CHINA, 0.3)
    // A jar of eyes. They were going cheap.
    b.part('tube', [5.35, 1.14, -2.3], [0.9, 1.15, 0.8], '#a8e070', 'glow'); b.part('tube', [5.35, 2.29, -2.3], [0.94, 0.2, 0.86], BRASS); for (const [x, y, s] of [[5.2, 1.4, 0.42], [5.56, 1.66, 0.36], [5.24, 1.9, 0.32]] as const) { b.part('ball', [x, y, -1.98], [s, s, s * 0.6], CHINA); b.part('ball', [x, y + s * 0.3, -1.76], [s * 0.42, s * 0.42, 0.1], INK) }
    // The gate: a cat on either side, twelve feet high, neither of them impressed.
    for (const s of [-1, 1]) { b.part('box', [s * 5, 0, 12], [1.9, 1.2, 1.9], '#6b5a8c', 'stone'); b.part('box', [s * 5, 1.2, 12], [2.2, 0.24, 2.2], '#8a78ac'); b.solid([s * 5, 0, 12], [1.9, 6.4, 1.9]); cat(s * 5, 1.4, 12, 3.4, s * -0.12, s > 0 ? CHINA : '#8fb8e8', 0.26); b.part('tube', [s * 5, 5.6, 11.6], [0.26, 2.2, 0.26], BRASS, 'plate'); b.lamp([s * 4.6, 6, 14.2], s > 0 ? '#ffd9a0' : '#a8c8ff', 26) }
    b.part('box', [0, 6.6, 11.7], [11.4, 2.36, 0.26], DUSK, 'plain', { roll: -0.022 }); b.solid([0, 6.6, 11.7], [11, 2.3, 0.3]); for (const s of [1, -1]) signs.push({ at: [0, 7.78, 11.7 + s * 0.18], yaw: s > 0 ? N : Math.PI, width: 9.8, height: 2.3, says: 'curio' })
    b.lamp([0, 5.4, 4], '#ff9a6a', 36); b.lamp([4.4, 3, 1.4], GLOW, 30); b.lamp([-8, 12, 1], '#b08aff', 60); b.lamp([8, 13, 0], '#8ae6c8', 52); b.lamp([0, 4, 15.4], '#ffd9b0', 28)
    // A tree that has been dead for some time, and is not letting it stand in its way.
    b.part('hose', [9.7, 0, -4.6], [1.3, 0, 0.3], '#33244a', 'plain', { path: [[0, 0, 0], [0.4, 2.6, 0.2], [-0.5, 5, 0.6], [0.7, 7.4, 0.2], [0.1, 9.6, 0.9]] }); b.solid([9.7, 0, -4.6], [1.2, 6, 1.2])
    for (const [y, x, up, out, w] of [[3.6, -2.6, 2.2, 1.4, 0.5], [4.8, 2.3, 2.6, 0.6, 0.46], [6.6, -2.2, 1.9, -0.6, 0.4], [7.4, 1.9, 2.1, 1.2, 0.36]] as const) b.part('hose', [9.8, y, -4.2], [w, 0, 0.08], '#33244a', 'plain', { path: [[0, 0, 0], [x * 0.5, up * 0.3, out * 0.4], [x * 0.8, up * 0.4, out * 0.8], [x, up, out]] })
  })
  boards = noticeWall(b, signs, [-6.6, 0, 1.9], 'curio-notice', '#7a5a8c'); b.lamp([-4.4, 3.4, 5.4], '#ffe0a0', 12)
  // Cats on the roof, on the wall, and one that came with the tree.
  cat(-5.2, 3.95, 1.9, 0.9, 0.25, '#f2a14c', 0.3); cat(2.4, 5.35, 0.2, 1.1, -0.15, '#7ccaa2', 0.34); cat(-3.9, 11.2, -1.4, 1.5, 0.1, '#f7a8bd', 0.26); cat(6.4, 11.1, -1.8, 1.3, -0.3, CHINA, 0.3)
  // Dolls, who have been returned, and are waiting for somebody to notice.
  const doll = (x: number, z: number, s: number, yaw: number, dress: string, hair: string) => {
    const at = (side: number, up: number, out: number): Vec3 => [x + (Math.cos(yaw) * side + Math.sin(yaw) * out) * s, up * s, z + (-Math.sin(yaw) * side + Math.cos(yaw) * out) * s]
    b.part('cone', at(0, 0, 0), [s * 0.8, s * 0.74, s * 0.8], dress, 'plain', { top: 0.34, yaw }); b.part('ball', at(0, 0.62, 0), [s * 0.56, s * 0.54, s * 0.52], '#ffe2cc', 'plain', { yaw }); b.part('ball', at(0, 0.7, -0.05), [s * 0.64, s * 0.54, s * 0.54], hair, 'plain', { yaw })
    for (const k of [-1, 1]) { b.part('ball', at(k * 0.12, 0.8, 0.25), [s * 0.14, s * 0.15, s * 0.05], CHINA, 'plain', { yaw }); b.part('ball', at(k * 0.12, 0.835, 0.275), [s * 0.075, s * 0.085, s * 0.04], INK, 'plain', { yaw }); b.part('ball', at(k * 0.34, 0.28, 0.12), [s * 0.16, s * 0.34, s * 0.16], dress, 'plain', { yaw, roll: k * 0.4 }) }
    b.part('ball', at(0, 0.71, 0.27), [s * 0.12, s * 0.04, s * 0.03], RED, 'plain', { yaw }); b.solid([x, 0, z], [s * 0.7, s, s * 0.7])
  }
  doll(3.4, 3.2, 1.1, 0.2, '#d9483a', '#7a4632'); doll(4.4, 4.5, 0.95, 0, '#4f86cf', '#f3ead9'); doll(3.5, 5.9, 1.2, -0.2, '#f4c53c', '#d9552c')
  // A tall clock that is on its way somewhere, and has seen you looking.
  b.part('box', [8, 0.5, 3], [1.1, 0.8, 0.8], DARK, 'plain', { yaw: -0.5 }); b.part('box', [8, 1.2, 3], [0.8, 2.3, 0.6], WOOD, 'plain', { yaw: -0.5 }); b.part('box', [8, 3.4, 3], [1.2, 1.2, 0.8], WOOD, 'plain', { yaw: -0.5 }); b.part('cone', [8, 4.55, 3], [1.5, 0.7, 1.1], DARK, 'plain', { top: 0.1, yaw: -0.5 }); b.part('tube', [7.76, 3.9, 3.42], [0.96, 0.1, 0.96], CHINA, 'glow', { tip: E, yaw: -0.5 }); b.part('box', [7.74, 3.98, 3.5], [0.06, 0.36, 0.04], INK, 'plain', { yaw: -0.5 }); b.part('box', [7.84, 3.94, 3.5], [0.3, 0.06, 0.04], INK, 'plain', { yaw: -0.5 })
  for (const s of [-1, 1]) { b.part('hose', [8 + s * 0.28, 0.55, 3], [0.16, 0, 0.12], '#ffb43c', 'plain', { path: [[0, 0, 0], [s * 0.16, -0.24, 0.1], [s * 0.04, -0.5, 0]] }); b.part('ball', [8 + s * 0.3 - 0.06, 0, 3.12], [0.4, 0.14, 0.5], '#ffb43c') } b.solid([8, 0, 3], [1, 4.6, 0.8])
  // Something flat, in brown cardboard. Nobody ordered it. It has all its screws.
  b.part('box', [-9.6, 0, 6.6], [2, 0.5, 1.4], '#c9a27a', 'plain', { yaw: 0.3 }); b.part('box', [-9.5, 0.5, 6.5], [1.8, 0.4, 1.2], '#d8b48c', 'plain', { yaw: 0.16 }); b.part('box', [-9.5, 0.9, 6.5], [0.5, 0.01, 1.21], '#7fb0e0', 'plain', { yaw: 0.16 }); b.solid([-9.6, 0, 6.6], [1.9, 0.9, 1.4])
  // House rules.
  b.part('box', [10.6, 1.2, 7.6], [0.2, 2.4, 5.6], '#7a5a8c'); for (const t of [-2.2, 2.2]) b.part('box', [10.8, 0, 7.6 + t], [0.24, 3.8, 0.24], DARK); b.solid([10.7, 0, 7.6], [0.4, 3.8, 5.6]); signs.push({ at: [10.46, 2.4, 7.6], yaw: -E, width: 5.2, height: 2.07, says: 'curio-rules' }); b.lamp([8, 3.4, 7.6], '#ffe0a0', 12)
  // Candles, in case.
  for (const [x, z, s] of [[-3.1, 0.9, 0.9], [-3.5, 1.35, 0.6], [2.9, 1.4, 0.8], [2.6, 1.9, 0.5]] as const) { b.part('tube', [x, 0, z], [s * 0.34, s, s * 0.34], CHINA); b.part('cone', [x, s, z], [s * 0.2, s * 0.42, s * 0.2], GOLD, 'glow', { top: 0 }) }
  // What is under the floor has found a way up, and it waves.
  for (const [x, z, w] of [[-10, 1.6, 2], [6.6, 9.4, 1.7]] as const) b.part('turned', [x, 0.05, z], [w, 0.1, w * 0.7], '#8a5cff', 'goo', { outline: DOME, lumps: 0.08 })
  const made = end(), shut = solid({ min: [-1.9, 0, -1.2], max: [1.9, 3.6, 0.45] }), min = turned([12, 0, -19]), max = turned([-12, 0, 13])
  return {
    id: 'curio', parts: made.parts.map(part), small: made.small.map(part), solids: [...made.solids.map(solid), shut], lamps: made.lamps.map(l => ({ ...l, at: turned(l.at) })), signs: signs.map(panel),
    min: [min[0], min[2]], max: [max[0], max[2]],
    entrance: { hunt: 'curio-shop', feet: turned([-2.4, 0, 6.6]), look: turned([-1.4, 1.9, 0]), mouth: panel({ at: [0, 1.78, 0.44], yaw: N, width: 3.5, height: 3.5 }), shut, poster: panel(boards.poster), medals: panel(boards.medals), best: panel(boards.best), start: panel(boards.start) },
  }
}
