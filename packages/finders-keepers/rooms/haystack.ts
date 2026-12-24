// The Haystack Incident: a needle of absurd size in a haystack, then smaller needles
// and more hay than anybody asked for. The first assignment teaches the job.
// Everything else that lies about is there to be fed to CHOMP by mistake, or on
// purpose: each thing has something printed on it and gets its own refusal.
import { HUNT_VERSION } from '../contract.ts'
import type { HuntItem, HuntRoom, Shape, Vec3 } from '../contract.ts'

const box = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const round = <T>(count: number, make: (angle: number, i: number) => T) => Array.from({ length: count }, (_, i) => make(i / count * 360, i))
/** Large eyes on anything: whites, and a pupil that looks where it should not. */
const eyes = (at: Vec3, gap: number, size: number, look: [number, number] = [0, 0], back = false): Shape[] => [-1, 1].flatMap(k => {
  const s = back ? -1 : 1
  return [ball([at[0] + k * gap, at[1], at[2]], [size, size * 1.25, size * 0.6], '#fff8e6', { sides: 8 }), ball([at[0] + k * gap + look[0] * size * 0.2, at[1] + look[1] * size * 0.2, at[2] + s * size * 0.22], [size * 0.42, size * 0.55, size * 0.3], '#1c1026', { sides: 6, bare: true })]
})

const STEEL = '#c3d2e6', SHINE = '#f1f7ff', INK = '#1c1026', RED = '#d8402f', CREAM = '#fff1cf', WOOD = '#a5673a', LEAF = '#5f9e3f', PINK = '#f29ab0'

/** Point down and eye up, so that one stuck in something shows its eye. */
const needle: Shape[] = [
  tube([0, -0.13, 0], [0.004, 0.89, 0.05], STEEL, { sides: 7 }),
  ring([0, 0.425, 0], [0.105, 0.032, 2.3], STEEL, { turn: [90, 0, 0], sides: 10 }),
  box([0.013, 0.05, 0.014], [0.007, 0.36, 0.007], SHINE, { bare: true }),
]
const items: HuntItem[] = [
  {
    id: 'grand-needle', name: 'Needle, ceremonial', tags: ['needle', 'pointed'], long: 0.56, round: 0.065, rests: 'lies', sound: 'clink',
    label: 'PROPERTY OF THE DEPARTMENT. If found in haystack: yes, we know.',
    model: [...needle, tube([0.1, 0.31, 0], [0.008, 0.2, 0.008], RED, { turn: [0, 0, 32], sides: 4, bare: true }), box([0.165, 0.2, 0], [0.12, 0.17, 0.008], CREAM, { turn: [0, 0, 8] }), box([0.165, 0.235, 0.006], [0.085, 0.014, 0.004], RED, { turn: [0, 0, 8], bare: true }), box([0.167, 0.205, 0.006], [0.085, 0.009, 0.004], INK, { turn: [0, 0, 8], bare: true }), box([0.17, 0.18, 0.006], [0.07, 0.009, 0.004], INK, { turn: [0, 0, 8], bare: true })],
  },
  { id: 'needle', name: 'Needle', tags: ['needle', 'pointed'], long: 0.56, round: 0.05, rests: 'lies', sound: 'clink', label: 'One needle. Sharp end: not this one.', model: needle },
  {
    id: 'hay', name: 'Hay', tags: ['cover'], cover: true, long: 0.075, round: 0.125, rests: 'tumbles', sound: 'rustle',
    tints: [{ name: 'gold', color: '#efb93f' }, { name: 'straw', color: '#f6cf62' }, { name: 'old gold', color: '#dc9d30' }, { name: 'butter', color: '#fbdc85' }],
    model: [
      ball([0, 0, 0], [0.235, 0.125, 0.21], 'tint', { sides: 7 }),
      ...round(9, (a, i) => tube([Math.sin(a * Math.PI / 180) * 0.085, 0.022 * (i % 3 - 1), Math.cos(a * Math.PI / 180) * 0.085], [0.007, 0.17 + (i % 4) * 0.02, 0.005], i % 2 ? '#c98524' : '#ffe9a0', { turn: [58 + (i % 3) * 22, a + (i % 2 ? 24 : -18), 0], sides: 3, bare: true })),
    ],
  },
  {
    id: 'horse', name: 'Horse', tags: ['animal'], long: 0.17, round: 0.13, rests: 'stands', sound: 'whinny',
    label: 'HORSE. Contents may have shifted during transit.', refusal: 'That is not a needle. That is a horse.',
    tints: [{ name: 'bay', color: '#a85a34' }, { name: 'grey', color: '#b9b7c8' }, { name: 'palomino', color: '#e9bd6b' }],
    model: [
      ball([0, 0.0, -0.01], [0.13, 0.13, 0.24], 'tint', { sides: 8 }), tube([0, 0.085, 0.105], [0.09, 0.14, 0.06], 'tint', { turn: [34, 0, 0], sides: 7 }),
      ball([0, 0.145, 0.165], [0.075, 0.08, 0.14], 'tint', { turn: [22, 0, 0], sides: 8 }), ball([0, 0.118, 0.222], [0.07, 0.058, 0.056], CREAM, { sides: 7 }),
      ...[-1, 1].flatMap(k => [tube([k * 0.04, -0.115, 0.07], [0.046, 0.12, 0.034], 'tint', { sides: 6 }), tube([k * 0.04, -0.115, -0.085], [0.046, 0.12, 0.034], 'tint', { sides: 6 }), tube([k * 0.028, 0.196, 0.13], [0.026, 0.045, 0.003], 'tint', { sides: 5 })]),
      ...eyes([0, 0.162, 0.185], 0.034, 0.042, [0, 0.6]), box([0, 0.125, 0.07], [0.02, 0.15, 0.06], '#3a1d2c', { turn: [34, 0, 0] }), tube([0, 0.0, -0.15], [0.014, 0.15, 0.045], '#3a1d2c', { turn: [-30, 0, 0], sides: 6 }),
    ],
  },
  {
    id: 'hedgehog', name: 'Hedgehog', tags: ['animal', 'pointed'], long: 0.085, round: 0.12, rests: 'stands', sound: 'snuffle',
    label: 'Contains approximately 5,000 needles. All spoken for.', refusal: 'Technically five thousand needles. None of them are yours.',
    model: [
      ball([0, 0.005, -0.015], [0.19, 0.15, 0.21], '#6b4530', { sides: 9 }), ball([0, -0.015, 0.085], [0.115, 0.1, 0.11], '#f0cf9f', { sides: 8 }), ball([0, -0.012, 0.148], [0.032, 0.028, 0.026], INK, { sides: 6 }), ...eyes([0, 0.03, 0.118], 0.028, 0.034, [0.3, 0.2]),
      ...Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, up = 1 - i / 22 * 0.95, r = Math.sqrt(1 - up * up), d: Vec3 = [Math.sin(a) * r, up, Math.cos(a) * r - 0.25], n = Math.hypot(...d); return tube([d[0] / n * 0.105, 0.005 + d[1] / n * 0.088, d[2] / n * 0.115 - 0.015], [0.026, 0.06, 0.002], i % 3 ? '#4a2c22' : '#c99a62', { turn: [Math.acos(d[1] / n) * 180 / Math.PI, Math.atan2(d[0], d[2]) * 180 / Math.PI, 0], sides: 4, bare: true }) }),
      ...[-1, 1].map(k => ball([k * 0.045, -0.075, 0.05], [0.04, 0.025, 0.06], '#f0cf9f', { sides: 6 })),
    ],
  },
  {
    id: 'cactus', name: 'Cactus', tags: ['plant', 'pointed'], long: 0.15, round: 0.085, rests: 'stands', sound: 'squelch',
    label: 'Water twice a year. Compliment daily.', refusal: 'Overqualified. Also a cactus.',
    model: [
      tube([0, -0.1, 0], [0.095, 0.09, 0.13], '#d8703c', { sides: 9 }), tube([0, -0.052, 0], [0.145, 0.02, 0.145], '#e98a4e', { sides: 9 }), ball([0, 0.04, 0], [0.105, 0.21, 0.105], LEAF, { sides: 9 }),
      ball([0.068, 0.045, 0], [0.05, 0.05, 0.05], LEAF, { sides: 7 }), ball([0.084, 0.085, 0], [0.045, 0.085, 0.045], LEAF, { sides: 7 }), ball([-0.066, 0.015, 0], [0.05, 0.045, 0.045], LEAF, { sides: 7 }), ball([-0.08, 0.05, 0], [0.042, 0.075, 0.042], LEAF, { sides: 7 }),
      ...eyes([0, 0.075, 0.045], 0.022, 0.032, [0, -0.4]), box([0, 0.03, 0.053], [0.034, 0.006, 0.006], INK, { bare: true }), ball([0.01, 0.15, 0], [0.05, 0.035, 0.05], '#ff6fa0', { sides: 6 }),
    ],
  },
  {
    id: 'knitting-needle', name: 'Knitting needle', tags: ['pointed'], long: 0.15, round: 0.022, rests: 'lies', sound: 'clink',
    label: 'One of a pair. The other one said some things.', refusal: 'Right family. Wrong needle. This is awkward for everybody.',
    tints: [{ name: 'red', color: '#e2503f' }, { name: 'teal', color: '#2fa39a' }, { name: 'violet', color: '#8a5cc4' }],
    model: [tube([0, -0.01, 0], [0.003, 0.28, 0.012], 'tint', { sides: 6 }), ball([0, 0.135, 0], [0.034, 0.03, 0.034], CREAM, { sides: 7 })],
  },
  {
    id: 'nail', name: 'Nail', tags: ['pointed'], long: 0.085, round: 0.024, rests: 'lies', sound: 'clink',
    label: 'Holds a picture of a different nail.', refusal: 'You nailed it. Incorrectly.',
    model: [tube([0, -0.01, 0], [0.002, 0.15, 0.018], '#98a3b8', { sides: 6 }), tube([0, 0.072, 0], [0.046, 0.012, 0.046], '#b8c3d6', { sides: 9 })],
  },
  {
    id: 'compass', name: 'Compass', tags: [], long: 0.022, round: 0.09, rests: 'stands', sound: 'clink',
    label: 'Points north. Judges you for going any other way.', refusal: 'It contains a needle. So did the haystack. Look how that went.',
    model: [tube([0, 0, 0], [0.145, 0.034, 0.145], '#c9922e', { sides: 14 }), tube([0, 0.0185, 0], [0.12, 0.004, 0.12], CREAM, { sides: 14, bare: true }), box([0, 0.024, 0.022], [0.014, 0.005, 0.05], RED, { bare: true }), box([0, 0.024, -0.022], [0.014, 0.005, 0.05], INK, { bare: true }), ring([0, 0, 0.088], [0.04, 0.01, 1], '#c9922e', { sides: 8 })],
  },
  {
    id: 'record', name: 'Gramophone record', tags: [], long: 0.012, round: 0.14, rests: 'stands', sound: 'crackle',
    label: 'Side B: forty minutes of the Department\'s hold music.', refusal: 'This one wants a needle. It is not one. We have all been there.',
    model: [tube([0, 0, 0], [0.275, 0.01, 0.275], '#241a30', { sides: 18 }), tube([0, 0.0052, 0], [0.21, 0.003, 0.21], '#3a2c4a', { sides: 18, bare: true }), tube([0, 0.0072, 0], [0.1, 0.003, 0.1], '#ff7a45', { sides: 14, bare: true }), tube([0, 0.009, 0], [0.018, 0.003, 0.018], CREAM, { sides: 8, bare: true })],
  },
  {
    id: 'boot', name: 'Rubber boot', tags: [], long: 0.14, round: 0.11, rests: 'stands', sound: 'squelch',
    label: 'LEFT. The right one has made a new life for itself.', refusal: 'Somewhere, a farmer is hopping.',
    tints: [{ name: 'red', color: '#d9402c' }, { name: 'green', color: '#3f8f58' }, { name: 'yellow', color: '#f2c230' }],
    model: [tube([0, 0.03, -0.03], [0.095, 0.2, 0.115], 'tint', { sides: 9 }), ball([0, -0.085, 0.035], [0.105, 0.1, 0.2], 'tint', { sides: 9 }), box([0, -0.128, 0.02], [0.1, 0.022, 0.21], '#2c2233'), tube([0, 0.128, -0.03], [0.124, 0.022, 0.124], CREAM, { sides: 9 }), tube([0, 0.137, -0.03], [0.095, 0.012, 0.095], INK, { sides: 9, bare: true })],
  },
  {
    id: 'chicken', name: 'Rubber chicken', tags: [], long: 0.19, round: 0.075, rests: 'lies', sound: 'squawk',
    label: 'Serious enquiries only.', refusal: 'A rubber chicken. I have seen you work, and this is about right.',
    model: [
      ball([0, -0.02, 0], [0.125, 0.19, 0.115], '#ffd75e', { sides: 9 }), tube([0, 0.09, 0.004], [0.07, 0.11, 0.05], '#ffd75e', { sides: 7 }), ball([0, 0.155, 0.01], [0.075, 0.07, 0.075], '#ffd75e', { sides: 8 }), tube([0, 0.152, 0.062], [0.034, 0.06, 0.003], '#ff8a2a', { turn: [90, 0, 0], sides: 5 }),
      ball([0, 0.196, 0.0], [0.018, 0.04, 0.06], RED, { sides: 6 }), ball([0, 0.118, 0.045], [0.022, 0.035, 0.016], RED, { sides: 6 }), ...eyes([0, 0.168, 0.03], 0.026, 0.036, [0, 0.8]),
      ...[-1, 1].flatMap(k => [tube([k * 0.032, -0.14, 0], [0.012, 0.1, 0.014], '#ff8a2a', { sides: 5 }), ball([k * 0.032, -0.188, 0.018], [0.045, 0.014, 0.06], '#ff8a2a', { sides: 6 }), ball([k * 0.066, -0.01, 0], [0.03, 0.1, 0.07], '#f2b93a', { sides: 6 })]),
    ],
  },
  {
    id: 'gnome', name: 'Garden gnome', tags: [], long: 0.16, round: 0.08, rests: 'stands', sound: 'thud',
    label: 'Was here first. Has paperwork.', refusal: 'He says he was here before the hay. We are not getting involved.',
    model: [
      tube([0, -0.075, 0], [0.13, 0.15, 0.09], '#3f78b8', { sides: 9 }), ball([0, 0.02, 0], [0.095, 0.09, 0.09], '#f3b58e', { sides: 9 }), ball([0, -0.015, 0.03], [0.1, 0.11, 0.06], '#fff8e6', { sides: 9 }), ball([0, 0.022, 0.053], [0.032, 0.03, 0.03], '#ee7f62', { sides: 7 }),
      tube([0, 0.105, -0.005], [0.105, 0.13, 0.004], RED, { turn: [-8, 0, 6], sides: 9 }), ...eyes([0, 0.042, 0.042], 0.02, 0.028, [0.7, 0]), box([0, -0.085, 0.052], [0.1, 0.02, 0.02], INK), box([0, -0.085, 0.062], [0.026, 0.026, 0.008], '#f2c230', { bare: true }),
      ...[-1, 1].map(k => ball([k * 0.032, -0.148, 0.03], [0.05, 0.03, 0.08], INK, { sides: 7 })),
    ],
  },
  {
    id: 'clock', name: 'Alarm clock', tags: [], long: 0.1, round: 0.09, rests: 'stands', sound: 'alarm',
    label: 'Set for approximately Thursday.', refusal: 'Time is a construct. This is a clock. Neither is a needle.',
    model: [
      tube([0, 0, 0], [0.15, 0.065, 0.15], '#2fa39a', { turn: [90, 0, 0], sides: 14 }), tube([0, 0, 0.034], [0.122, 0.006, 0.122], CREAM, { turn: [90, 0, 0], sides: 14, bare: true }), box([0, 0.018, 0.04], [0.01, 0.045, 0.005], INK, { bare: true }), box([0.018, -0.004, 0.04], [0.036, 0.009, 0.005], INK, { turn: [0, 0, -18], bare: true }),
      ...[-1, 1].flatMap(k => [ball([k * 0.045, 0.08, 0], [0.06, 0.042, 0.055], '#f2c230', { sides: 8 }), tube([k * 0.045, -0.08, 0], [0.012, 0.04, 0.02], INK, { turn: [0, 0, k * -20], sides: 6 })]), tube([0, 0.092, 0], [0.012, 0.035, 0.026], INK, { sides: 6 }),
    ],
  },
  {
    id: 'egg', name: 'Egg', tags: [], long: 0.045, round: 0.036, rests: 'lies', sound: 'thud',
    label: 'Not a needle. Yet.', refusal: 'This is a chicken that has not decided.',
    tints: [{ name: 'brown', color: '#e8b088' }, { name: 'white', color: '#fff4e2' }, { name: 'blue', color: '#a9d4d8' }],
    model: [ball([0, -0.006, 0], [0.072, 0.076, 0.072], 'tint', { sides: 9 }), ball([0, 0.012, 0], [0.056, 0.068, 0.056], 'tint', { sides: 9, bare: true })],
  },
  {
    id: 'turnip', name: 'Turnip', tags: ['plant'], long: 0.09, round: 0.07, rests: 'lies', sound: 'thud',
    label: 'Voted Employee of the Month, March.', refusal: 'Root vegetable. Case closed. Not this case.',
    model: [ball([0, -0.01, 0], [0.13, 0.115, 0.13], '#f7e9dc', { sides: 9 }), ball([0, 0.012, 0], [0.128, 0.085, 0.128], '#b05a9a', { sides: 9 }), tube([0, -0.078, 0], [0.002, 0.05, 0.028], '#f7e9dc', { sides: 6 }), ...round(4, a => tube([Math.sin(a * Math.PI / 180) * 0.016, 0.08, Math.cos(a * Math.PI / 180) * 0.016], [0.012, 0.075, 0.03], LEAF, { turn: [24, a, 0], sides: 4 }))],
  },
  {
    id: 'cone', name: 'Traffic cone', tags: [], long: 0.13, round: 0.1, rests: 'stands', sound: 'boing',
    label: 'Marks a hole that has since been reassigned.', refusal: 'Medieval castle, third floor. How did it get here?',
    model: [box([0, -0.118, 0], [0.19, 0.022, 0.19], '#e85d1f'), tube([0, 0.005, 0], [0.14, 0.225, 0.028], '#ff7a2b', { sides: 12 }), tube([0, 0.0, 0], [0.105, 0.05, 0.082], CREAM, { sides: 12, bare: true })],
  },
  {
    id: 'sock', name: 'Odd sock', tags: [], long: 0.1, round: 0.07, rests: 'lies', sound: 'rustle',
    label: 'Partner last seen in Atlantis.', refusal: 'Its other half is in Atlantis. Do not get its hopes up.',
    tints: [{ name: 'pink', color: '#f07ba0' }, { name: 'green', color: '#6fae5a' }, { name: 'blue', color: '#5c8fd0' }],
    model: [tube([0, 0.03, 0], [0.056, 0.13, 0.062], 'tint', { sides: 8 }), ball([0, -0.05, 0.025], [0.058, 0.066, 0.12], 'tint', { sides: 8 }), tube([0, 0.088, 0], [0.067, 0.024, 0.067], CREAM, { sides: 8 }), ...[0, 1].map(i => tube([0, 0.055 - i * 0.045, 0], [0.0625, 0.014, 0.0635], CREAM, { sides: 8, bare: true })), ball([0, -0.055, 0.075], [0.052, 0.054, 0.04], CREAM, { sides: 7 })],
  },
  {
    id: 'pine', name: 'Pine twig', tags: ['plant', 'pointed'], long: 0.13, round: 0.055, rests: 'lies', sound: 'rustle',
    label: 'Needles sold separately.', refusal: 'Pine needles are filed under Trees. Trees is on the second floor.',
    model: [tube([0, 0, 0], [0.016, 0.25, 0.006], WOOD, { sides: 5 }), ...Array.from({ length: 20 }, (_, i) => tube([Math.sin(i * 2.4) * 0.026, -0.07 + i * 0.0095, Math.cos(i * 2.4) * 0.026], [0.009, 0.075, 0.001], i % 2 ? '#3f8f4a' : '#6fbf5a', { turn: [52, i * 137.5, 0], sides: 3, bare: true }))],
  },
  {
    id: 'cowbell', name: 'Cowbell', tags: [], long: 0.075, round: 0.06, rests: 'stands', sound: 'bell',
    label: 'There has been a request for more of it.', refusal: 'We do need more of it. Just not in here.',
    model: [tube([0, -0.01, 0], [0.125, 0.12, 0.075], '#d99a2b', { sides: 4, turn: [0, 45, 0] }), ring([0, 0.062, 0], [0.05, 0.014, 1], '#b87a1c', { turn: [90, 0, 0], sides: 8 }), ball([0, -0.07, 0], [0.03, 0.03, 0.03], INK, { sides: 6 })],
  },
  {
    id: 'small-haystack', name: 'Smaller haystack', tags: [], long: 0.075, round: 0.1, rests: 'stands', sound: 'rustle',
    label: 'Please do not look inside. We only have so many staff.', refusal: 'A smaller haystack. Nobody is to look inside it.',
    model: [tube([0, -0.03, 0], [0.19, 0.09, 0.15], '#e8ac36', { sides: 9 }), ball([0, 0.012, 0], [0.15, 0.12, 0.15], '#f6cf62', { sides: 9 }), ...round(7, (a, i) => tube([Math.sin(a * Math.PI / 180) * 0.075, -0.01 + (i % 3) * 0.02, Math.cos(a * Math.PI / 180) * 0.075], [0.006, 0.08, 0.003], '#fff0b0', { turn: [70, a, 0], sides: 3, bare: true })), tube([0.012, 0.085, 0], [0.002, 0.07, 0.006], STEEL, { turn: [0, 0, -14], sides: 5 })],
  },
  {
    id: 'duck', name: 'Rubber duck', tags: ['animal', 'duck'], long: 0.075, round: 0.075, rests: 'stands', sound: 'quack',
    label: 'Licensed for a different dimension.', refusal: 'Wrong dimension. The ducks will be told. They will not take it well.',
    model: [ball([0, -0.022, -0.01], [0.12, 0.095, 0.145], '#ffd42e', { sides: 10 }), ball([0, 0.04, 0.028], [0.08, 0.076, 0.078], '#ffd42e', { sides: 9 }), ball([0, 0.03, 0.074], [0.05, 0.02, 0.042], '#ff8a2a', { sides: 7 }), tube([0, 0.0, -0.08], [0.05, 0.05, 0.004], '#ffd42e', { turn: [-52, 0, 0], sides: 6 }), ...eyes([0, 0.058, 0.055], 0.022, 0.026, [0, 0.3])],
  },
  {
    id: 'toaster', name: 'Toaster', tags: [], long: 0.08, round: 0.11, rests: 'stands', sound: 'boing',
    label: 'Your toast is important to us. Please hold.', refusal: 'The toast is pending. Kindly return it to the queue.',
    model: [box([0, -0.005, 0], [0.2, 0.125, 0.12], '#d9d3e6'), box([0, -0.073, 0], [0.21, 0.016, 0.13], INK), ...[-1, 1].map(k => box([0, 0.058, k * 0.026], [0.15, 0.006, 0.024], INK, { bare: true })), box([0, 0.082, 0.026], [0.125, 0.06, 0.018], '#c98a4a', { turn: [0, 0, 5] }), box([0.108, 0.02, 0], [0.016, 0.018, 0.04], RED), ...eyes([0, 0.012, 0.062], 0.036, 0.036, [0, -0.5]), box([0, -0.028, 0.063], [0.05, 0.007, 0.006], INK, { bare: true })],
  },
  {
    id: 'pig', name: 'Money pig', tags: ['animal'], long: 0.075, round: 0.1, rests: 'stands', sound: 'snuffle',
    label: 'Contains the Department\'s entire budget.', refusal: 'That is the budget. Put the budget down.',
    model: [ball([0, 0.005, 0], [0.15, 0.125, 0.18], PINK, { sides: 10 }), tube([0, 0.0, 0.098], [0.06, 0.03, 0.054], '#e87a98', { turn: [90, 0, 0], sides: 8 }), ...[-1, 1].flatMap(k => [ball([k * 0.013, 0.0, 0.114], [0.012, 0.018, 0.006], INK, { sides: 5, bare: true }), tube([k * 0.045, 0.068, 0.045], [0.034, 0.036, 0.003], '#e87a98', { turn: [0, 0, k * -24], sides: 4 }), tube([k * 0.042, -0.06, 0.045], [0.034, 0.04, 0.034], PINK, { sides: 6 }), tube([k * 0.042, -0.06, -0.045], [0.034, 0.04, 0.034], PINK, { sides: 6 })]), ...eyes([0, 0.036, 0.077], 0.03, 0.032, [0.5, 0.4]), box([0, 0.066, -0.01], [0.012, 0.006, 0.045], INK, { bare: true })],
  },
]

const STRAYS = items.filter(item => !item.cover && !item.tags.includes('needle')).map(item => item.id)
const POINTED = ['knitting-needle', 'nail', 'compass', 'pine', 'hedgehog', 'cactus', 'record']
export const HAYSTACK: HuntRoom = {
  version: HUNT_VERSION,
  id: 'haystack', name: 'The Haystack Incident', tagline: 'One needle. It is not difficult. Please try.',
  items,
  zones: [
    { id: 'stack', kind: 'heap', bearing: [-62, 62], still: [-50, 50], layers: 4, cell: 0.17 },
    { id: 'left-bale', kind: 'top', bearing: [-160, -128], still: null, height: 0.3, deep: 0.34 },
    { id: 'right-bale', kind: 'top', bearing: [134, 164], still: null, height: 0.3, deep: 0.34 },
    { id: 'crate', kind: 'top', bearing: [170, 194], still: null, height: 0.46, deep: 0.34 },
  ],
  chomp: { bearing: 97, still: 80 }, board: { bearing: -95, still: -78 },
  challenges: [
    {
      id: 'orientation', name: 'Orientation', line: 'One needle. Bring both hands.', classification: 'tutorial', act: 'feed', want: { item: 'grand-needle' },
      targets: [1, 1], distractors: [15, 19], strayCount: [9, 11], window: null, mistakes: null, scale: 1, hidden: 'out', lessons: true,
      strays: ['horse', 'boot', 'chicken', 'gnome', 'turnip', 'cowbell', 'duck', 'egg', 'cone', 'toaster', 'hedgehog', 'pig'],
    },
    {
      id: 'large-needles', name: 'Large Needles, Loosely Filed', line: 'Merely enormous. Some hay is involved.', classification: 'easy', act: 'feed', want: { item: 'needle' },
      targets: [3, 4], distractors: [44, 60], strayCount: [11, 14], window: 180, mistakes: null, scale: 0.36, girth: 1.5, hidden: [0, 1], strays: STRAYS,
    },
    {
      id: 'needles', name: 'Needles, Regular', line: 'The traditional problem, in the traditional hay.', classification: 'normal', act: 'feed', want: { item: 'needle' },
      targets: [5, 7], distractors: [95, 135], strayCount: [13, 18], window: 180, mistakes: null, scale: 0.21, girth: 1.9, hidden: [1, 2], strays: STRAYS,
    },
    {
      id: 'legal-limit', name: 'More Hay Than Is Legal', line: 'Small needles, and things that wish they were. Six mistakes.', classification: 'hard', act: 'feed', want: { item: 'needle' },
      targets: [8, 9], distractors: [150, 168], strayCount: [14, 18], window: 180, mistakes: 6, scale: 0.135, girth: 2.2, hidden: [1, 3],
      strays: [...POINTED, 'horse', 'egg', 'chicken', 'small-haystack'],
    },
  ],
  scenery: 'farm', costume: 'farmhand', tune: 'hold-hoedown',
  words: {
    briefing: [
      'A needle has been reported in a haystack. Witnesses describe it as "extremely difficult to miss". Eleven people have missed it.',
      '{n} {what} entered this haystack voluntarily and have stopped answering letters.',
      'The haystack denies everything. {n} {what} say otherwise.',
      'Following a clerical error, {n} {what} were filed under H. The hay was filed under N. Only one of these can be fixed by you.',
      'A farmer sat down on Tuesday. He would like {n} {what} removed, and a chair.',
      'This field was certified needle-free in March. The certificate has since been found in the hay, pinned there by one of {n} {what}.',
      'Hay fever has been traced to {n} {what}. The hay has asked for an apology.',
    ],
    orders: ['Recover them. Do not ask the cow.', 'Remove them. The hay may stay.', 'Proceed on foot. Yours.', 'Do not make eye contact with the cow.', 'Locate, lift, shred. Safely relocate, we mean. Relocate.'],
    right: [
      'Delicious! I mean, successfully transported.', 'Sharp work.', 'Pointy. Well aged. Notes of barn.', 'One needle, converted into paperwork.', 'Mmm. Iron.', 'That went straight to the archive. The archive is fine.', 'I felt that one all the way down.', 'Relocated! Please do not ask where.', 'Threaded it. Did you see? I threaded it.',
    ],
    cover: ['That is hay. We have hay.', 'Hay. Bold.', 'I am watching my fibre.', 'Hay again. Is this a hint?', 'Hay? Hey.', 'You are thinking of a horse.'],
    hungry: [
      'I am so hungry I could eat a horse. Please do not feed me the horse.', 'Take your time. I will simply waste away.', 'Somebody is on the clock and it is not the hay.', 'I can see one from here. I am not allowed to say.', 'My stomach is making the noise. The other noise.',
      'Is it warm? It might be warm. I am a shredder.', 'The cow has moved. Just so you know.',
    ],
    notices: [
      'EVERY OBJECT HAS A HOME.\nSOME HAVE\nRESTRAINING ORDERS.', 'THIS FENCE IS\nELECTRIFIED.\nTHIS FENCE IS NOT\nELECTRIFIED.', 'EMPLOYEE OF THE MONTH\n(MISSING SINCE FEBRUARY)', 'DO NOT READ\nTHIS SIGN.', 'PLEASE DO NOT FEED CHOMP\nAFTER THE INVENTION\nOF MIDNIGHT.',
    ],
    cleared: 'Hay disturbed', heaps: 'The objects are safe. The haystack is now more of a hay rumour.',
  },
}
