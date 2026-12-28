// Curiosities & Questionable Decisions: a shop with too much on its shelves. Five sorts of
// curio fill them, each one model with a great many ways to be wrong: porcelain cats with
// opinions, dolls that were given back, eyes in jars, clocks with a view on the matter, and
// animals somebody stuffed from memory. Between them stand things there is only one of.
// What is wrong with a thing is what the manifest calls it by, or hints at.
import { HUNT_VERSION } from '../contract.ts'
import type { HuntItem, HuntRoom, Shape, Trait, Vec3 } from '../contract.ts'

type More = Partial<Shape>
const box = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const BOTH = [-1, 1] as const
const INK = '#1c1026', CREAM = '#fff1cf', WHITE = '#fff8e6', RED = '#d8402f', GOLD = '#f2bd2e', BRASS = '#c9922e', WOOD = '#8a4f34', DARK = '#5b3326', PLUM = '#5a2f66', TEAL = '#2f9f98', PINK = '#ff7fb0', ORANGE = '#ff8a2a', BONE = '#f0e2bf', STEEL = '#aab4cc'
/** An eye looking along z, and what it looks with. */
const eye = ([x, y, z]: Vec3, size: number, iris: string, look: readonly [number, number] = [0, 0], sides = 7): Shape[] => [ball([x, y, z], [size, size, size * 0.9], WHITE, { sides }), ball([x + look[0] * size * 0.2, y + look[1] * size * 0.2, z + size * 0.34], [size * 0.54, size * 0.54, size * 0.3], iris, { sides: 6, bare: true }), ball([x + look[0] * size * 0.25, y + look[1] * size * 0.25, z + size * 0.45], [size * 0.26, size * 0.28, size * 0.16], INK, { sides: 5, bare: true })]

// ---- Porcelain cats

const CAT = { coat: { at: [0, -0.03, -0.006] as Vec3, size: [0.09, 0.104, 0.084] as Vec3, front: true }, face: { at: [0, 0.036, 0.012] as Vec3, size: [0.088, 0.074, 0.07] as Vec3 } }
const cat: Shape[] = [
  ball(CAT.coat.at, CAT.coat.size, 'tint', { sides: 10, skin: 'coat' }), ball(CAT.face.at, CAT.face.size, 'tint', { sides: 11, skin: 'face' }),
  ...BOTH.flatMap(k => [tube([k * 0.027, 0.076, 0.006], [0.034, 0.036, 0.003], 'tint', { sides: 4, turn: [0, 45, k * -14] }), ball([k * 0.02, -0.073, 0.034], [0.026, 0.02, 0.028], 'tint', { sides: 6 })]),
  ball([0.04, -0.068, 0.006], [0.024, 0.024, 0.07], 'tint', { sides: 6, turn: [0, -24, 0] }),
]
const CAT_COATS: Trait = {
  id: 'coat', says: 'before', any: 'pattern', options: [
    { id: 'plain', name: 'plain', cell: 0, share: 4 }, { id: 'spotted', name: 'spotted', cell: 1, like: 'flowered', clue: 'Somebody dotted it.' }, { id: 'striped', name: 'striped', cell: 2, clue: 'It wears its lines well.' },
    { id: 'flowered', name: 'flowered', cell: 3, like: 'spotted', clue: 'It is in bloom, and resents it.' }, { id: 'mended', name: 'gold-mended', cell: 4, clue: 'It fell once. The repair cost more than the shop.' },
  ],
}
const CAT_FACES: Trait = {
  id: 'face', says: 'before', any: 'mood', options: [
    { id: 'disapproving', name: 'disapproving', cell: 8, share: 4 }, { id: 'appalled', name: 'appalled', cell: 9, clue: 'It saw what you did. It cannot blink.' }, { id: 'smug', name: 'smug', cell: 10, like: 'winking', clue: 'It knew before you did, and it is enjoying that.' },
    { id: 'sleeping', name: 'sleeping', cell: 11, clue: 'It cannot be bothered to look.' }, { id: 'winking', name: 'winking', cell: 12, like: 'smug', clue: 'It will not tell. Half of it will not, anyway.' },
    { id: 'furious', name: 'furious', cell: 13, like: 'disapproving', clue: 'Somebody has sat in its place.' }, { id: 'cross-eyed', name: 'cross-eyed', cell: 14, clue: 'It is watching its own nose very closely.' }, { id: 'heartbroken', name: 'heartbroken', cell: 15, clue: 'The dish was empty.' },
  ],
}
const CAT_WEARS: Trait = {
  id: 'wears', says: 'after', options: [
    { id: 'nothing', name: 'with nothing on', share: 7 },
    { id: 'fez', name: 'in a fez', clue: 'It has been abroad, going by the hat.', model: [tube([0, 0.092, 0.01], [0.046, 0.036, 0.034], RED, { sides: 8 }), tube([0.012, 0.106, 0.018], [0.004, 0.03, 0.004], GOLD, { sides: 3, turn: [40, 40, 0], bare: true })] },
    { id: 'bow', name: 'in a bow tie', clue: 'It is dressed for dinner.', model: [...BOTH.map(k => tube([k * 0.02, 0.0, 0.043], [0.034, 0.032, 0.008], TEAL, { turn: [0, 0, k * 90], sides: 4 })), ball([0, 0, 0.046], [0.014, 0.014, 0.014], GOLD, { sides: 5 })] },
    { id: 'glasses', name: 'in spectacles', clue: 'It reads.', model: [...BOTH.map(k => ring([k * 0.021, 0.04, 0.049], [0.038, 0.006, 1], INK, { turn: [90, k * 14, 0], sides: 9 })), box([0, 0.042, 0.052], [0.01, 0.005, 0.004], INK, { bare: true })] },
    { id: 'ruff', name: 'in a ruff', clue: 'It is dressed for a portrait.', model: [tube([0, 0.001, 0.004], [0.088, 0.008, 0.112], WHITE, { sides: 12 }), tube([0, 0.008, 0.004], [0.112, 0.008, 0.084], CREAM, { sides: 12 })] },
  ],
}

// ---- Dolls that were given back

const DOLL = { coat: { at: [0, -0.045, 0] as Vec3, size: [0.11, 0.1, 0.11] as Vec3, front: true }, face: { at: [0, 0.044, 0.004] as Vec3, size: [0.08, 0.08, 0.074] as Vec3 } }
const doll: Shape[] = [
  tube([0, -0.05, 0], [0.108, 0.094, 0.046], 'tint', { sides: 9, skin: 'coat' }), ball(DOLL.face.at, DOLL.face.size, 'tint', { sides: 11, skin: 'face' }),
  tube([0, -0.001, 0.002], [0.066, 0.01, 0.05], WHITE, { sides: 9 }), ...BOTH.flatMap(k => [tube([k * 0.036, -0.03, 0.008], [0.02, 0.052, 0.026], 'tint', { sides: 6, turn: [-14, 0, k * 26] }), ball([k * 0.046, -0.058, 0.018], [0.018, 0.018, 0.018], '#ffe0c8', { sides: 5 })]),
]
const lock = (color: string): Shape[] => [ball([0, 0.056, -0.01], [0.092, 0.08, 0.08], color, { sides: 9 }), ball([0, 0.082, 0.016], [0.07, 0.022, 0.05], color, { sides: 8 })]
const DOLL_FACES: Trait = {
  id: 'face', says: 'before', any: 'expression', options: [
    { id: 'smiling', name: 'smiling', cell: 8, share: 4 }, { id: 'button', name: 'button-eyed', cell: 9, clue: 'She sees with haberdashery.' }, { id: 'faceless', name: 'faceless', cell: 10, clue: 'Nobody has got round to her face. She waits.' },
    { id: 'cracked', name: 'cracked', cell: 11, clue: 'She is not herself since the stairs.' }, { id: 'weeping', name: 'weeping', cell: 12, clue: 'It drips at night. It is not the roof.' }, { id: 'scowling', name: 'scowling', cell: 13, clue: 'She has not forgiven the last family.' },
    { id: 'grinning', name: 'grinning', cell: 14, like: 'smiling', clue: 'More teeth than is usual. Do count them.' }, { id: 'stitched', name: 'stitched-up', cell: 15, clue: 'She was told to keep quiet, with thread.' },
  ],
}
const DOLL_HAIR: Trait = {
  id: 'hair', says: 'before', any: 'hair', options: [
    { id: 'brown', name: 'brown-haired', share: 3, model: lock('#7a4632') },
    { id: 'red', name: 'plaited', clue: 'Two plaits, and nobody plaits them.', model: [...lock('#d9552c'), ...BOTH.flatMap(k => [ball([k * 0.047, 0.028, 0.004], [0.022, 0.034, 0.022], '#d9552c', { sides: 5 }), ball([k * 0.051, 0.002, 0.008], [0.018, 0.03, 0.018], '#d9552c', { sides: 5 })])] },
    { id: 'white', name: 'white-haired', clue: 'Her hair turned overnight.', model: lock('#f3ead9') },
    { id: 'bald', name: 'bald', clue: 'The hair left first.', share: 0.8 },
    { id: 'bun', name: 'severely bunned', clue: 'Hair like a headmistress.', model: [...lock('#3a2a4a'), ball([0, 0.1, -0.012], [0.036, 0.03, 0.036], '#3a2a4a', { sides: 7 })] },
  ],
}
const DOLL_HOLDS: Trait = {
  id: 'holds', says: 'after', options: [
    { id: 'nothing', name: 'with empty hands', share: 6 },
    { id: 'scissors', name: 'with scissors', clue: 'She will do your fringe. She insists.', model: [...BOTH.flatMap(k => [box([0.044 + k * 0.005, -0.03, 0.032], [0.007, 0.05, 0.004], STEEL, { turn: [0, 0, k * 10] }), ring([0.044 + k * 0.009, -0.064, 0.032], [0.018, 0.005, 1], RED, { turn: [90, 0, 0], sides: 7 })])] },
    { id: 'candle', name: 'with a candle', clue: 'She is not afraid of the dark. She brought a light for you.', model: [tube([-0.046, -0.032, 0.026], [0.014, 0.05, 0.014], WHITE, { sides: 6 }), tube([-0.046, -0.056, 0.026], [0.03, 0.006, 0.034], BRASS, { sides: 7 }), ball([-0.046, 0.002, 0.026], [0.012, 0.022, 0.012], GOLD, { sides: 5 })] },
    { id: 'doll', name: 'with a smaller doll', clue: 'She has one of her own, and that one has one too.', model: [tube([0, -0.052, 0.05], [0.03, 0.034, 0.014], PINK, { sides: 6 }), ball([0, -0.026, 0.05], [0.024, 0.024, 0.022], '#ffe0c8', { sides: 6 }), ball([0, -0.02, 0.046], [0.028, 0.02, 0.022], DARK, { sides: 6 })] },
    { id: 'key', name: 'with a key in her back', clue: 'She is wound up already.', model: [tube([0.0, -0.02, -0.036], [0.008, 0.03, 0.008], BRASS, { turn: [90, 0, 0], sides: 5 }), ...BOTH.map(k => ring([k * 0.022, -0.02, -0.052], [0.036, 0.009, 1], BRASS, { turn: [90, 0, 0], sides: 7 }))] },
  ],
}

// ---- Eyes in jars

const jar: Shape[] = [
  tube([0, -0.016, 0], [0.1, 0.124, 0.1], 'tint', { sides: 11 }), tube([0, -0.081, 0], [0.108, 0.012, 0.104], '#d8ecec', { sides: 11 }), tube([0, 0.05, 0], [0.1, 0.014, 0.086], '#d8ecec', { sides: 11 }),
  box([-0.034, -0.012, 0.038], [0.008, 0.086, 0.004], '#ffffff', { turn: [0, -41, 0], bare: true }), box([0, -0.062, 0.0505], [0.052, 0.022, 0.003], CREAM), box([0, -0.06, 0.053], [0.036, 0.004, 0.002], INK, { bare: true }), box([0, -0.067, 0.053], [0.026, 0.003, 0.002], INK, { bare: true }),
]
const BLUE = '#3f8fe0', GREEN = '#5dbb55', HAZEL = '#b8752e', VIOLET = '#8a5cc4'
const JAR_EYES: Trait = {
  id: 'eyes', says: 'after', any: 'eyes', options: [
    { id: 'plenty', name: 'of assorted eyes', share: 3, model: [...eye([-0.022, 0.016, 0.036], 0.03, BLUE, [0.4, 0.2], 6), ...eye([0.02, 0.022, 0.037], 0.028, GREEN, [-0.3, 0], 6), ...eye([-0.004, -0.014, 0.043], 0.03, HAZEL, [0, 0.4], 6), ...eye([0.028, -0.02, 0.033], 0.026, VIOLET, [-0.5, 0.2], 6), ...eye([-0.031, -0.026, 0.031], 0.024, HAZEL, [0.4, 0.3], 6)] },
    { id: 'one', name: 'with one enormous eye', clue: 'It has only the one, but it is a good one.', model: eye([0, -0.002, 0.026], 0.074, GREEN, [0, 0], 10) },
    { id: 'pair', name: 'with a matching pair of eyes', clue: 'They have never been apart.', like: 'crossed', model: BOTH.flatMap(k => eye([k * 0.021, 0.002, 0.033], 0.04, BLUE)) },
    { id: 'crossed', name: 'with two eyes that disagree', clue: 'They have looked at it from both sides.', like: 'pair', model: BOTH.flatMap(k => eye([k * 0.021, 0.002 + k * 0.007, 0.033], 0.04, HAZEL, [k * -1.5, k * 1.2])) },
    { id: 'bloodshot', name: 'with a bloodshot eye', clue: 'It has not slept since the lid went on.', like: 'one', model: [...eye([0, -0.002, 0.026], 0.07, BLUE, [0, 0], 10), ...[20, 75, 130, 200, 255, 310].map(a => { const r = a * Math.PI / 180; return box([Math.cos(r) * 0.026, -0.002 + Math.sin(r) * 0.026, 0.0475], [0.014, 0.003, 0.004], RED, { turn: [0, 0, a + 12], bare: true }) })] },
    { id: 'lashes', name: 'with a glamorous eye', clue: 'It has lashes. It has had work done.', like: 'one', model: [...eye([0, -0.006, 0.026], 0.066, VIOLET, [0, 0], 10), ball([0, 0.012, 0.028], [0.068, 0.036, 0.064], '#e07ab0', { sides: 8 }), ...[-2, -1, 0, 1, 2].map(i => tube([i * 0.013, 0.031 - Math.abs(i) * 0.004, 0.054], [0.005, 0.02, 0.001], INK, { turn: [34, 0, i * -20], sides: 3, bare: true }))] },
    { id: 'specs', name: 'with eyes in reading glasses', clue: 'It could not find you until it put them on.', model: [...BOTH.flatMap(k => eye([k * 0.022, 0, 0.032], 0.036, GREEN)), ...BOTH.map(k => ring([k * 0.022, 0, 0.055], [0.044, 0.006, 1], INK, { turn: [90, k * 8, 0], sides: 8 })), box([0, 0.004, 0.057], [0.008, 0.005, 0.004], INK, { bare: true })] },
  ],
}
const JAR_LIDS: Trait = {
  id: 'lid', says: 'before', any: 'lid', options: [
    { id: 'brass', name: 'brass-topped', share: 4, model: [tube([0, 0.066, 0], [0.094, 0.02, 0.09], BRASS, { sides: 10 }), ball([0, 0.08, 0], [0.02, 0.018, 0.02], BRASS, { sides: 6 })] },
    { id: 'cork', name: 'corked', clue: 'It was meant to be opened again.', model: [tube([0, 0.07, 0], [0.066, 0.034, 0.078], '#c98a4a', { sides: 9 })] },
    { id: 'cloth', name: 'gingham-topped', clue: 'It could be jam, from behind.', model: [tube([0, 0.054, 0], [0.122, 0.014, 0.1], RED, { sides: 10 }), tube([0, 0.068, 0], [0.092, 0.016, 0.082], WHITE, { sides: 10 }), ring([0, 0.06, 0], [0.104, 0.008, 1], GOLD, { sides: 10, bare: true })] },
    { id: 'chained', name: 'chained', clue: 'Whoever shut it meant it.', model: [tube([0, 0.066, 0], [0.094, 0.02, 0.09], '#5a5470', { sides: 10 }), ...[0, 1, 2, 3, 4].map(i => ring([(i - 2) * 0.02, 0.083 - Math.abs(i - 2) * 0.002, 0.02], [0.026, 0.008, 1], STEEL, { turn: [i % 2 ? 90 : 0, 0, 0], sides: 6 })), box([0, 0.05, 0.053], [0.028, 0.026, 0.012], GOLD), box([0, 0.048, 0.06], [0.005, 0.01, 0.002], INK, { bare: true })] },
  ],
}

// ---- Clocks

const clock: Shape[] = [
  box([0, -0.03, 0], [0.104, 0.086, 0.062], 'tint'), tube([0, 0.013, 0], [0.104, 0.062, 0.104], 'tint', { turn: [90, 0, 0], sides: 14 }), tube([0, 0.008, 0.032], [0.088, 0.006, 0.088], BRASS, { turn: [90, 0, 0], sides: 14 }), tube([0, 0.008, 0.0365], [0.074, 0.004, 0.074], CREAM, { turn: [90, 0, 0], sides: 14, bare: true }),
  ...[0, 90, 180, 270].map(a => box([Math.sin(a * Math.PI / 180) * 0.031, 0.008 + Math.cos(a * Math.PI / 180) * 0.031, 0.039], [0.004, 0.009, 0.002], INK, { turn: [0, 0, -a], bare: true })), box([0, -0.055, 0.032], [0.06, 0.018, 0.004], BRASS), box([0, -0.076, 0], [0.114, 0.012, 0.07], 'tint'),
]
/** Hands, in degrees from the top. */
const hands = (hour: number, minute: number, color = INK): Shape[] => ([[hour, 0.02, 0.007, 0.0405], [minute, 0.029, 0.005, 0.042]] as const).map(([a, long, wide, z]) => { const r = a * Math.PI / 180; return box([Math.sin(r) * long / 2, 0.008 + Math.cos(r) * long / 2, z], [wide, long, 0.002], color, { turn: [0, 0, -a], bare: true }) })
const CLOCK_TIMES: Trait = {
  id: 'time', says: 'after', any: 'time', options: [
    { id: 'ten-past', name: 'at ten past ten', share: 3, model: hands(305, 60) },
    { id: 'midnight', name: 'stopped at midnight', clue: 'It gave up when the guests arrived. The hour was all ones and twos.', like: 'half-six', model: hands(0, 0, RED) },
    { id: 'half-six', name: 'stopped at half past six', clue: 'Both its hands are down.', like: 'midnight', model: hands(195, 180) },
    { id: 'three', name: 'stopped at three', clue: 'It is time for tea, and has been for a century.', model: hands(90, 0) },
    { id: 'no-hands', name: 'with no hands', clue: 'It would tell you the time if it could point.' , model: [ball([0, 0.008, 0.04], [0.01, 0.01, 0.006], INK, { sides: 5, bare: true })] },
    { id: 'face', name: 'with a real face', clue: 'It has a face. It is using it.', model: [...BOTH.flatMap(k => eye([k * 0.014, 0.016, 0.038], 0.02, HAZEL, [0, -0.4], 6)), ball([0, -0.012, 0.039], [0.03, 0.01, 0.006], RED, { sides: 7 }), ball([0, 0.002, 0.041], [0.009, 0.011, 0.01], PINK, { sides: 5 })] },
  ],
}
const CLOCK_TOPS: Trait = {
  id: 'top', says: 'before', options: [
    { id: 'knob', name: 'knobbed', share: 5, model: [ball([0, 0.07, 0], [0.02, 0.022, 0.02], BRASS, { sides: 6 })] },
    { id: 'antlers', name: 'antlered', clue: 'Something about it is still in season.', model: BOTH.flatMap(k => [tube([k * 0.026, 0.074, 0], [0.01, 0.042, 0.006], BONE, { turn: [0, 0, k * -34], sides: 5 }), tube([k * 0.042, 0.088, 0], [0.007, 0.024, 0.003], BONE, { turn: [0, 0, k * 14], sides: 4 }), tube([k * 0.03, 0.09, 0], [0.006, 0.022, 0.003], BONE, { turn: [0, 0, k * 24], sides: 4 })]) },
    { id: 'bells', name: 'two-belled', clue: 'It shouts in the morning.', model: [...BOTH.map(k => ball([k * 0.027, 0.066, 0], [0.04, 0.03, 0.038], GOLD, { sides: 8 })), tube([0, 0.074, 0], [0.006, 0.03, 0.016], INK, { sides: 5 })] },
    { id: 'cuckoo', name: 'cuckoo', clue: 'Somebody lives in it, and has come out to complain.', model: [ball([0, 0.064, 0.012], [0.038, 0.036, 0.044], '#5fb8d8', { sides: 7 }), tube([0, 0.066, 0.042], [0.014, 0.024, 0.002], ORANGE, { turn: [90, 0, 0], sides: 4 }), ...BOTH.map(k => ball([k * 0.011, 0.073, 0.03], [0.011, 0.013, 0.008], WHITE, { sides: 5 })), tube([0, 0.088, 0.008], [0.012, 0.018, 0.002], RED, { sides: 4 })] },
  ],
}
const CLOCK_FEET: Trait = {
  id: 'feet', says: 'after', options: [
    { id: 'bun', name: 'on bun feet', share: 5, model: BOTH.map(k => ball([k * 0.042, -0.086, 0.012], [0.022, 0.014, 0.03], BRASS, { sides: 6 })) },
    { id: 'legs', name: 'on chicken legs', clue: 'It walks. Not while you look.', model: BOTH.flatMap(k => [tube([k * 0.03, -0.085, 0.01], [0.009, 0.014, 0.009], ORANGE, { sides: 5 }), ...[-28, 0, 28].map(a => tube([k * 0.03 + Math.sin(a * Math.PI / 180) * 0.014, -0.091, 0.022 + Math.cos(a * Math.PI / 180) * 0.012], [0.007, 0.034, 0.003], ORANGE, { turn: [90, a, 0], sides: 4 }))]) },
    { id: 'wheels', name: 'on wheels', clue: 'Time flies. This one rolls.', model: BOTH.flatMap(k => BOTH.map(j => tube([k * 0.04, -0.087, j * 0.026], [0.02, 0.012, 0.02], RED, { turn: [0, 0, 90], sides: 8 }))) },
  ],
}

// ---- Animals, stuffed from memory

const FUR = '#a8683a'
const plinth: Shape[] = [tube([0, -0.088, 0], [0.116, 0.02, 0.106], WOOD, { sides: 11 }), box([0, -0.087, 0.0545], [0.04, 0.012, 0.004], GOLD)]
/** Badly matched glass eyes, which is how one can tell. */
const glass = (y: number, z: number, gap: number, size: number): Shape[] => BOTH.flatMap(k => [ball([k * gap, y, z], [size * (k > 0 ? 1.25 : 1), size * (k > 0 ? 1.3 : 1), size * 0.7], WHITE, { sides: 7 }), ball([k * (gap + size * 0.12), y + k * size * 0.14, z + size * 0.28], [size * 0.42, size * 0.46, size * 0.3], INK, { sides: 5, bare: true })])
const BEASTS: Trait = {
  id: 'animal', says: 'noun', any: 'animal', options: [
    { id: 'squirrel', name: 'stuffed squirrel', clue: 'It put something away for the winter and is still looking for it.', model: [
      ball([0, -0.036, 0], [0.06, 0.086, 0.06], FUR, { sides: 8 }), ball([0, -0.034, 0.022], [0.038, 0.06, 0.03], '#f0cf9f', { sides: 7 }), ball([0, 0.026, 0.012], [0.056, 0.05, 0.056], FUR, { sides: 8 }), ball([0, 0.016, 0.038], [0.026, 0.02, 0.022], '#f0cf9f', { sides: 6 }), ball([0, 0.02, 0.05], [0.01, 0.008, 0.008], INK, { sides: 5 }),
      ball([0, -0.026, -0.042], [0.036, 0.074, 0.032], '#c98246', { sides: 7 }), ball([0, 0.02, -0.046], [0.042, 0.054, 0.034], '#c98246', { sides: 7, turn: [-24, 0, 0] }), ...BOTH.map(k => tube([k * 0.02, 0.056, 0.004], [0.016, 0.022, 0.002], FUR, { sides: 4 })), ...glass(0.034, 0.034, 0.015, 0.018), box([0, 0.004, 0.044], [0.008, 0.01, 0.004], WHITE),
    ] },
    { id: 'raven', name: 'stuffed raven', clue: 'It says one word. It will not say which.', model: [
      ball([0, -0.03, -0.006], [0.062, 0.076, 0.082], '#3a3458', { sides: 8, turn: [-24, 0, 0] }), ball([0, 0.028, 0.016], [0.052, 0.05, 0.054], '#3a3458', { sides: 8 }), tube([0, 0.022, 0.05], [0.022, 0.044, 0.003], '#d8a03a', { turn: [98, 0, 0], sides: 5 }), tube([0, -0.052, -0.044], [0.03, 0.05, 0.044], '#2a2444', { turn: [-124, 0, 0], sides: 4 }),
      ...BOTH.flatMap(k => [ball([k * 0.031, -0.028, -0.01], [0.018, 0.062, 0.07], '#2a2444', { sides: 6, turn: [-30, 0, 0] }), tube([k * 0.014, -0.072, 0.008], [0.007, 0.018, 0.007], '#d8a03a', { sides: 4 })]), ...glass(0.036, 0.036, 0.016, 0.018),
    ] },
    { id: 'toad', name: 'stuffed toad', clue: 'It was kissed. It made no difference.', model: [
      ball([0, -0.046, 0], [0.098, 0.066, 0.086], '#7c9a4a', { sides: 9 }), ball([0, -0.012, 0.014], [0.084, 0.05, 0.066], '#7c9a4a', { sides: 9 }), box([0, -0.016, 0.046], [0.056, 0.005, 0.006], INK, { bare: true }), ball([0, -0.05, 0.03], [0.07, 0.042, 0.04], '#d9d48a', { sides: 7 }), ...BOTH.flatMap(k => [ball([k * 0.026, 0.018, 0.014], [0.036, 0.034, 0.032], '#8fb054', { sides: 7 }), ball([k * 0.046, -0.068, 0.026], [0.03, 0.018, 0.036], '#7c9a4a', { sides: 6 }), ball([k * 0.032, -0.01, -0.026], [0.014, 0.01, 0.014], '#a9c060', { sides: 5 })]), ...glass(0.022, 0.028, 0.026, 0.022),
    ] },
    { id: 'jackalope', name: 'jackalope', clue: 'The hunter was sure of what he saw, and glued it back.', model: [
      ball([0, -0.044, -0.008], [0.072, 0.07, 0.08], '#c9a878', { sides: 8 }), ball([0, 0.008, 0.016], [0.056, 0.054, 0.058], '#c9a878', { sides: 8 }), ball([0, -0.002, 0.042], [0.028, 0.022, 0.022], CREAM, { sides: 6 }), ball([0, 0.005, 0.052], [0.01, 0.008, 0.008], PINK, { sides: 5 }), ball([0, -0.05, -0.05], [0.026, 0.026, 0.024], WHITE, { sides: 6 }),
      ...BOTH.flatMap(k => [ball([k * 0.012, 0.058, 0], [0.016, 0.062, 0.012], '#c9a878', { sides: 6, turn: [0, 0, k * -8] }), tube([k * 0.028, 0.048, 0.012], [0.008, 0.044, 0.005], BONE, { turn: [0, 0, k * -40], sides: 4 }), tube([k * 0.042, 0.068, 0.012], [0.006, 0.024, 0.002], BONE, { turn: [0, 0, k * 10], sides: 4 }), ball([k * 0.02, -0.076, 0.03], [0.022, 0.014, 0.034], '#c9a878', { sides: 6 })]), ...glass(0.018, 0.038, 0.016, 0.018),
    ] },
    { id: 'duckling', name: 'two-headed duckling', clue: 'It argues with itself, and loses.', model: [
      ball([0, -0.046, -0.004], [0.078, 0.062, 0.084], '#ffd84f', { sides: 9 }), ...BOTH.flatMap(k => [tube([k * 0.014, -0.012, 0.012], [0.034, 0.03, 0.028], '#ffd84f', { turn: [0, 0, k * -26], sides: 7 }), ball([k * 0.026, 0.014, 0.016], [0.046, 0.044, 0.044], '#ffd84f', { sides: 8 }), ball([k * 0.03, 0.008, 0.042], [0.024, 0.01, 0.024], ORANGE, { sides: 6, turn: [0, k * 14, 0] }), ...eye([k * 0.02, 0.022, 0.034], 0.014, HAZEL, [k * -1, 0], 5), ...eye([k * 0.038, 0.022, 0.032], 0.014, HAZEL, [k * -1, 0], 5), ball([k * 0.02, -0.076, 0.024], [0.026, 0.008, 0.034], ORANGE, { sides: 6 })]),
    ] },
    { id: 'fish', name: 'stuffed fish', clue: 'It stands up for itself. Nobody has told it.', model: [
      ball([0, -0.012, 0], [0.07, 0.118, 0.05], '#6fb0c0', { sides: 9 }), ball([0, -0.03, 0.014], [0.05, 0.074, 0.034], '#cfe8dc', { sides: 7 }), ring([0, 0.02, 0.024], [0.026, 0.01, 1], '#f08a7a', { turn: [80, 0, 0], sides: 7 }), ...BOTH.flatMap(k => [tube([k * 0.04, -0.02, 0], [0.034, 0.028, 0.012], '#4a8fa8', { turn: [0, 0, k * 118], sides: 4 }), tube([k * 0.016, -0.074, 0], [0.034, 0.03, 0.01], '#4a8fa8', { turn: [0, 0, k * 14], sides: 4 })]), tube([0, 0.0, -0.03], [0.06, 0.03, 0.02], '#4a8fa8', { turn: [-90, 0, 0], sides: 4 }), ...glass(0.038, 0.016, 0.02, 0.022),
    ] },
  ],
}
const BEAST_WEARS: Trait = {
  id: 'wears', says: 'after', options: [
    { id: 'nothing', name: 'with nothing on', share: 5 },
    { id: 'top-hat', name: 'in a top hat', clue: 'It dressed for the occasion. The occasion was this.', model: [tube([0, 0.054, 0.006], [0.062, 0.006, 0.062], PLUM, { sides: 9 }), tube([0, 0.074, 0.006], [0.036, 0.036, 0.042], PLUM, { sides: 8 }), tube([0, 0.062, 0.006], [0.039, 0.009, 0.04], RED, { sides: 8, bare: true })] },
    { id: 'bonnet', name: 'in a bonnet', clue: 'Somebody\'s aunt made it a hat.', model: [ball([0, 0.048, -0.002], [0.07, 0.044, 0.062], PINK, { sides: 9 }), ring([0, 0.036, 0.006], [0.084, 0.012, 1], WHITE, { sides: 11 }), ball([0.026, 0.056, 0.026], [0.02, 0.018, 0.014], RED, { sides: 6 })] },
    { id: 'medal', name: 'with a medal', clue: 'It was brave once, or it was given that by mistake.', model: [tube([0, -0.03, 0.05], [0.018, 0.022, 0.01], RED, { sides: 4 }), tube([0, -0.048, 0.052], [0.026, 0.006, 0.026], GOLD, { turn: [90, 0, 0], sides: 9 })] },
    { id: 'scarf', name: 'in a scarf', clue: 'It feels the cold, which is odd.', model: [ring([0, -0.014, 0.008], [0.076, 0.02, 0.95], TEAL, { sides: 10 }), box([0.02, -0.04, 0.046], [0.02, 0.044, 0.008], TEAL, { turn: [0, 0, 8] }), box([0.02, -0.056, 0.0515], [0.02, 0.006, 0.002], GOLD, { turn: [0, 0, 8], bare: true })] },
  ],
}

// ---- Things there is one of

const items: HuntItem[] = [
  {
    id: 'cat', name: 'Cat', tags: ['curio'], pile: true, long: 0.083, round: 0.05, rests: 'stands', sound: 'mrow', sheet: 'cats', watches: 'unseen', clue: 'Porcelain, and it thinks less of you.',
    tints: [{ name: 'white', color: '#fff4e2', clue: 'Pale as a saucer.' }, { name: 'blue', color: '#7fb2e6', clue: 'It has the blues.' }, { name: 'jade', color: '#7ccaa2', clue: 'Green, but not with envy.' }, { name: 'pink', color: '#f7a8bd', clue: 'It blushes for you.' }, { name: 'marmalade', color: '#f2a14c', clue: 'It goes with toast.' }, { name: 'lilac', color: '#bba0e4', clue: 'It matches the curtains.' }],
    traits: [CAT_COATS, CAT_FACES, CAT_WEARS], skin: CAT, model: cat,
    labels: ['Has read your diary. Found it thin.', 'NOT A MONEY BOX. Nobody ever asks what it is.', 'One of a set of forty. The set has met without you.', 'Judging since 1887.', 'Do not turn to the wall. It turns back.', 'Handle with care. It will not return the favor.', 'Sold twice. Came back twice, with notes.', 'It is not angry. It is taking minutes.', 'Fragile. You, we mean.', 'It preferred the other customer.'],
  },
  {
    id: 'doll', name: 'Doll', tags: ['curio'], pile: true, long: 0.098, round: 0.054, rests: 'stands', sound: 'giggle', sheet: 'dolls', watches: 'unseen', clue: 'Somebody\'s childhood gave her back.',
    tints: [{ name: 'red', color: '#d9483a', clue: 'Dressed like a warning.' }, { name: 'green', color: '#4f9e68', clue: 'Dressed like the lawn she was found under.' }, { name: 'yellow', color: '#f4c53c', clue: 'Dressed for a picnic nobody came home from.' }, { name: 'blue', color: '#4f86cf', clue: 'Dressed for the sea.' }, { name: 'purple', color: '#8e5cc0', clue: 'Dressed like a bishop.' }],
    traits: [DOLL_FACES, DOLL_HAIR, DOLL_HOLDS], skin: DOLL, model: doll,
    labels: ['CURSED (mildly).', 'Says "Mama". Will not say whose.', 'Returned by: everybody.', 'Please face her away from the other dolls. They talk.', 'Batteries not included. Batteries never were.', 'One careful owner. One who was not.', 'She was in the window this morning. We did not put her here.', 'Ages 3 to 300.', 'Do not tell her your name.', 'Her tea party is at four. You are on the list.'],
  },
  {
    id: 'jar', name: 'Jar', tags: ['curio'], pile: true, long: 0.088, round: 0.054, rests: 'stands', sound: 'glug', watches: 'always', clue: 'Pickled, and looking at you.',
    tints: [{ name: 'green', color: '#8cc85a', clue: 'It is kept in pond.' }, { name: 'amber', color: '#eaa43c', clue: 'It is kept in honey. It is not honey.' }, { name: 'violet', color: '#a884d8', clue: 'It is kept in grape. We think grape.' }, { name: 'blue', color: '#74bfe0', clue: 'It is kept in a little sky.' }, { name: 'pink', color: '#f09ab4', clue: 'It is kept in bubble gum.' }],
    traits: [JAR_EYES, JAR_LIDS], model: jar,
    labels: ['BEST BEFORE they saw you.', 'Pickled 1902. Still following current events.', 'Contents may stare.', 'Not olives. We had an incident.', 'Please do not wave. They cannot wave back, and it upsets them.', 'Keep an eye on this. It will do the same.', 'Shake gently to change the subject.', 'Refrigerate after eye contact.'],
  },
  {
    id: 'clock', name: 'Clock', tags: ['curio'], pile: true, long: 0.093, round: 0.056, rests: 'stands', sound: 'tock', clue: 'It counts, and you should not ask down to what.',
    tints: [{ name: 'mahogany', color: '#a5523a', clue: 'The wood is dark and red.' }, { name: 'black', color: '#4b4160', clue: 'It is in mourning.' }, { name: 'gilded', color: '#ecb63a', clue: 'All that glitters.' }, { name: 'green', color: '#4f9a86', clue: 'Painted like a garden gate.' }, { name: 'ivory', color: '#f3e3c2', clue: 'The color of old teeth.' }],
    traits: [CLOCK_TIMES, CLOCK_TOPS, CLOCK_FEET], model: clock,
    labels: ['Right twice a day. It will not say which day.', 'Loses an hour a week. We have a drawer of them.', 'Wound by hand. The hand is on the next shelf.', 'Do not be here when it strikes.', 'Runs backward on Thursdays.', 'Set to somebody else\'s bedtime.', 'It stopped when the old man died. He would like it back.', 'Ticks in the key of G.'],
  },
  {
    id: 'beast', name: 'Stuffed animal', tags: ['curio'], pile: true, long: 0.098, round: 0.058, rests: 'stands', sound: 'creak', clue: 'It was alive, and then somebody had a hobby.',
    traits: [BEASTS, BEAST_WEARS], model: plinth,
    labels: ['Stuffed by an amateur, from a description.', 'It died of natural causes. It was naturally very surprised.', 'Do not feed. It has had enough.', 'Taxidermy, second prize. There were two entries.', 'Moves a little when it thunders.', 'Glass eyes by a man who had never seen any.', 'Name: Gerald. They are all named Gerald.', 'If the seam opens, look away and hum.'],
  },

  { id: 'crystal-ball', name: 'Crystal ball', tags: ['oddity'], long: 0.072, round: 0.052, rests: 'stands', sound: 'clink', label: 'OUTLOOK: you, reading this.', refusal: 'It said you would do that.', model: [tube([0, -0.054, 0], [0.09, 0.034, 0.06], PLUM, { sides: 9 }), ball([0, 0.016, 0], [0.104, 0.104, 0.104], '#b8e0f0', { sides: 11 }), ball([-0.02, 0.034, 0.036], [0.026, 0.03, 0.016], '#ffffff', { sides: 6, bare: true }), ball([0.012, 0.004, 0.044], [0.03, 0.03, 0.014], PINK, { sides: 6, bare: true })] },
  { id: 'snow-globe', name: 'Snow globe', tags: ['oddity'], long: 0.072, round: 0.052, rests: 'stands', sound: 'clink', label: 'Contains a small shop. In it, somebody is holding a snow globe.', refusal: 'There is somebody in there waving. I am not getting involved.', model: [tube([0, -0.056, 0], [0.1, 0.03, 0.086], WOOD, { sides: 10 }), ball([0, 0.014, 0], [0.1, 0.1, 0.1], '#cfeaf2', { sides: 11 }), box([0, -0.002, 0.036], [0.036, 0.034, 0.03], RED), tube([0, 0.026, 0.036], [0.05, 0.024, 0.004], DARK, { sides: 4, turn: [0, 45, 0] }), ...[[-0.026, 0.03], [0.03, 0.036], [0.004, 0.05], [-0.034, 0.0]].map(([x, y]) => ball([x!, y!, 0.04], [0.008, 0.008, 0.006], '#ffffff', { sides: 4, bare: true }))] },
  { id: 'mannequin-hand', name: 'Hand, spare', tags: ['oddity'], long: 0.09, round: 0.045, rests: 'stands', sound: 'thud', label: 'LEFT. It waves when it thinks nobody will mention it.', refusal: 'I said please remove your hand, and you gave me a HAND.', model: [tube([0, -0.05, 0], [0.056, 0.076, 0.044], WHITE, { sides: 9 }), tube([0, -0.08, 0], [0.062, 0.016, 0.06], GOLD, { sides: 9 }), ball([0, 0.012, 0], [0.062, 0.062, 0.034], '#f3c7a4', { sides: 8 }), ...[-0.022, -0.007, 0.008, 0.022].map((x, i) => tube([x, 0.056 - Math.abs(i - 1.4) * 0.005, 0], [0.015, 0.056, 0.011], '#f3c7a4', { sides: 6, turn: [0, 0, (i - 1.5) * -7] })), tube([-0.034, 0.016, 0.006], [0.015, 0.042, 0.011], '#f3c7a4', { sides: 6, turn: [0, 0, 44] })] },
  { id: 'miniature', name: 'Portrait, miniature', tags: ['oddity'], long: 0.082, round: 0.05, rests: 'stands', sound: 'clink', watches: 'always', label: 'Great-Aunt Prudence. The eyes follow you. So does the rest, later.', refusal: 'She says no. She says it with her eyebrows.', model: [box([0, 0, 0], [0.098, 0.15, 0.016], GOLD), box([0, 0, 0.009], [0.074, 0.124, 0.006], '#5b7a68'), ball([0, -0.044, 0.012], [0.068, 0.056, 0.014], '#3a2a4a', { sides: 8 }), ball([0, 0.012, 0.014], [0.046, 0.058, 0.016], '#f0cfae', { sides: 9 }), ball([0, 0.038, 0.012], [0.056, 0.034, 0.014], '#d9d4e2', { sides: 8 }), ...BOTH.flatMap(k => eye([k * 0.011, 0.016, 0.019], 0.015, HAZEL, [0, 0], 5)), box([0, -0.006, 0.024], [0.016, 0.003, 0.003], RED, { bare: true }), box([0, -0.02, -0.03], [0.02, 0.11, 0.008], DARK, { turn: [22, 0, 0] })] },
  { id: 'candle', name: 'Candle, already lit', tags: ['oddity'], long: 0.095, round: 0.045, rests: 'stands', sound: 'thud', label: 'Lit 1911. We have been meaning to get to it.', refusal: 'Hot. HOT. Why is it hot?', model: [tube([0, -0.084, 0], [0.09, 0.012, 0.096], BRASS, { sides: 10 }), ring([0.052, -0.08, 0], [0.03, 0.007, 1], BRASS, { sides: 7 }), tube([0, -0.022, 0], [0.05, 0.112, 0.044], '#f4e6c0', { sides: 9 }), ...[[0.02, 0.012, 0.014], [-0.018, 0.0, 0.016], [0.004, 0.018, 0.022]].map(([x, y, z]) => ball([x!, y!, z!], [0.014, 0.05, 0.012], '#fff4d8', { sides: 5 })), ball([0, 0.058, 0], [0.024, 0.046, 0.024], ORANGE, { sides: 7 }), ball([0, 0.052, 0.006], [0.013, 0.026, 0.018], '#ffe27a', { sides: 5, bare: true })] },
  { id: 'teacup', name: 'Teacup', tags: ['oddity'], long: 0.045, round: 0.055, rests: 'stands', sound: 'clink', label: 'The leaves have been read. They have asked for a correction.', refusal: 'I am more of a coffee shredder.', model: [tube([0, -0.036, 0], [0.066, 0.01, 0.108], '#bfe0d8', { sides: 12 }), tube([0, 0.006, 0], [0.04, 0.066, 0.08], '#fff4e2', { sides: 10 }), tube([0, 0.039, 0], [0.068, 0.004, 0.068], '#a5673a', { sides: 10, bare: true }), ring([0.046, 0.008, 0], [0.036, 0.009, 1], '#fff4e2', { turn: [90, 0, 0], sides: 8 }), ...[0, 60, -60].map(a => ball([Math.sin(a * Math.PI / 180) * 0.031, 0.006, Math.cos(a * Math.PI / 180) * 0.031], [0.016, 0.016, 0.008], RED, { sides: 5, turn: [0, a, 0], bare: true }))] },
  { id: 'bottle-ship', name: 'Ship in a bottle', tags: ['oddity'], long: 0.05, round: 0.062, rests: 'stands', sound: 'glug', label: 'The crew have signed a petition. It is very small.', refusal: 'All hands on deck. All eleven of them. Tiny.', model: [...BOTH.map(k => box([k * 0.026, -0.043, 0], [0.012, 0.014, 0.06], WOOD)), tube([-0.01, 0.0, 0], [0.076, 0.086, 0.076], '#a8dccc', { turn: [0, 0, 90], sides: 10 }), tube([0.046, 0, 0], [0.024, 0.026, 0.05], '#a8dccc', { turn: [0, 0, -90], sides: 8 }), tube([0.062, 0, 0], [0.02, 0.012, 0.02], '#c98a4a', { turn: [0, 0, 90], sides: 7 }), box([-0.012, -0.012, 0.034], [0.044, 0.012, 0.012], DARK), ...[-0.026, -0.008, 0.008].map((x, i) => box([x, 0.008 + (i === 1 ? 0.004 : 0), 0.035], [0.014, 0.022 + (i === 1 ? 0.008 : 0), 0.004], WHITE))] },
  { id: 'doorknob', name: 'Doorknob', tags: ['oddity'], long: 0.055, round: 0.045, rests: 'stands', sound: 'clink', label: 'Opens a door in a house that is not there. Do not turn it to see.', refusal: 'Something knocked. From inside me.', model: [tube([0, -0.046, 0], [0.09, 0.014, 0.076], BRASS, { sides: 10 }), tube([0, -0.022, 0], [0.034, 0.036, 0.028], BRASS, { sides: 8 }), ball([0, 0.018, 0], [0.074, 0.064, 0.074], GOLD, { sides: 11 }), ball([-0.014, 0.032, 0.024], [0.018, 0.014, 0.012], '#fff3b8', { sides: 5, bare: true })] },
  { id: 'music-box', name: 'Music box', tags: ['oddity'], long: 0.07, round: 0.06, rests: 'stands', sound: 'bell', label: 'Plays the Department\'s hold music, slower.', refusal: 'I KNOW this one. I know this one and I hate it.', model: [box([0, -0.042, 0], [0.1, 0.054, 0.08], '#8e5cc0'), box([0, -0.012, 0], [0.106, 0.01, 0.086], GOLD), box([0, 0.024, -0.04], [0.1, 0.066, 0.01], '#8e5cc0', { turn: [-14, 0, 0] }), tube([0, 0.008, 0.004], [0.034, 0.028, 0.008], PINK, { sides: 7 }), ball([0, 0.034, 0.004], [0.022, 0.022, 0.022], '#f3c7a4', { sides: 6 }), ...BOTH.map(k => tube([k * 0.012, 0.036, 0.004], [0.006, 0.04, 0.005], '#f3c7a4', { turn: [0, 0, k * 30], sides: 4 })), tube([0.06, -0.044, 0], [0.008, 0.02, 0.008], BRASS, { turn: [0, 0, 90], sides: 5 })] },
  { id: 'skull', name: 'Skull, plaster', tags: ['oddity'], long: 0.06, round: 0.052, rests: 'stands', sound: 'thud', label: 'Alas. It was a novelty ashtray, Horatio.', refusal: 'Plaster. I can tell. Do not ask how I can tell.', model: [ball([0, 0.014, -0.004], [0.094, 0.086, 0.1], BONE, { sides: 10 }), box([0, -0.038, 0.022], [0.056, 0.036, 0.05], BONE), ...BOTH.map(k => ball([k * 0.021, 0.006, 0.043], [0.028, 0.03, 0.016], INK, { sides: 7, bare: true })), tube([0, -0.012, 0.048], [0.014, 0.016, 0.003], INK, { sides: 3, bare: true }), ...[-0.017, 0, 0.017].map(x => box([x, -0.042, 0.048], [0.003, 0.026, 0.003], INK, { bare: true }))] },

  // Dimensional contraband: furniture with nothing the matter with it.
  { id: 'side-table', name: 'Side table, SPLÖT', tags: ['flat-pack'], long: 0.055, round: 0.055, rests: 'stands', sound: 'thud', label: 'NORMÄL. SPLÖT side table. Nothing is wrong with it.', model: [box([0, 0.046, 0], [0.108, 0.016, 0.098], '#f6f2ea'), ...BOTH.flatMap(k => BOTH.map(j => box([k * 0.045, -0.008, j * 0.04], [0.012, 0.094, 0.012], '#f6f2ea')))] },
  { id: 'chair', name: 'Chair, FJUP', tags: ['flat-pack'], long: 0.09, round: 0.05, rests: 'stands', sound: 'thud', label: 'NORMÄL. FJUP chair. You could sit on it. That is all it does.', model: [box([0, -0.012, 0], [0.08, 0.012, 0.076], '#e8c48a'), ...BOTH.flatMap(k => [box([k * 0.034, -0.054, 0.03], [0.01, 0.072, 0.01], '#e8c48a'), box([k * 0.034, 0.0, -0.034], [0.01, 0.18, 0.01], '#e8c48a')]), ...[0.034, 0.062].map(y => box([0, y, -0.034], [0.07, 0.016, 0.007], '#e8c48a')), box([0, -0.002, 0.002], [0.074, 0.01, 0.068], '#f6f2ea')] },
  { id: 'bookcase', name: 'Bookcase, BLÅND', tags: ['flat-pack'], long: 0.093, round: 0.05, rests: 'stands', sound: 'thud', label: 'NORMÄL. BLÅND bookcase. Holds books. Holds no grudge.', model: [...BOTH.map(k => box([k * 0.043, 0, 0], [0.008, 0.186, 0.05], '#f6f2ea')), ...[-0.086, -0.03, 0.028, 0.088].map(y => box([0, y, 0], [0.084, 0.008, 0.05], '#f6f2ea')), box([0, 0, -0.024], [0.084, 0.18, 0.004], '#e6dfd2')] },
  { id: 'floor-lamp', name: 'Floor lamp, KNÄPP', tags: ['flat-pack'], long: 0.095, round: 0.04, rests: 'stands', sound: 'clink', label: 'NORMÄL. KNÄPP floor lamp. It is off because somebody switched it off.', model: [tube([0, -0.09, 0], [0.066, 0.008, 0.066], '#d8d4dc', { sides: 10 }), tube([0, -0.022, 0], [0.007, 0.13, 0.007], '#d8d4dc', { sides: 6 }), tube([0, 0.062, 0], [0.076, 0.062, 0.05], '#fbf6ea', { sides: 10 })] },
  { id: 'stool', name: 'Step stool, HÖPP', tags: ['flat-pack'], long: 0.05, round: 0.052, rests: 'stands', sound: 'thud', label: 'NORMÄL. HÖPP step stool. Supports 100 kg and all reasonable opinions.', model: [box([0, 0.042, -0.014], [0.09, 0.012, 0.05], '#e8c48a'), box([0, -0.006, 0.026], [0.09, 0.01, 0.036], '#e8c48a'), ...BOTH.flatMap(k => [box([k * 0.038, -0.008, -0.022], [0.009, 0.084, 0.03], '#e8c48a'), box([k * 0.038, -0.03, 0.026], [0.009, 0.04, 0.03], '#e8c48a')])] },
  { id: 'flat-box', name: 'Flat box, unopened', tags: ['flat-pack'], long: 0.09, round: 0.045, rests: 'stands', sound: 'thud', label: 'NORMÄL. Contents: a wardrobe, nine screws, a bag for eight.', model: [box([0, 0, 0], [0.09, 0.18, 0.026], '#cfa06a'), box([0, 0.0, 0.0135], [0.02, 0.18, 0.002], '#e6c79a', { bare: true }), box([0, 0.046, 0.015], [0.066, 0.034, 0.003], '#f6f2ea'), box([0, 0.05, 0.0175], [0.046, 0.006, 0.002], INK, { bare: true }), box([-0.006, 0.039, 0.0175], [0.034, 0.004, 0.002], INK, { bare: true })] },
]
const ODDITIES = items.filter(item => item.tags.includes('oddity')).map(item => item.id)

export const CURIOS: HuntRoom = {
  version: HUNT_VERSION,
  id: 'curios', name: 'Curiosities & Questionable Decisions', tagline: 'You look, you touch, you own it. It owns you back.',
  items,
  zones: [
    { id: 'front', kind: 'rack', foot: 'trunks', curtains: 2, bearing: [-46, 46], still: [-60, 60] },
    { id: 'back', kind: 'rack', foot: 'drawers', curtains: 1, bearing: [134, 226], still: [122, 238] },
  ],
  chomp: { bearing: 94, still: 88 }, board: { bearing: -92, still: -88 },
  challenges: [
    {
      id: 'stock-take', name: 'Stock Take', line: 'Two sorts of wrong. The shop has a few.', classification: 'easy', act: 'feed', want: { tag: 'curio' },
      asks: { lines: [2, 2], by: [], of: [{ item: 'cat', by: [['face'], ['wears']] }, { item: 'doll', by: [['face'], ['holds']] }, { item: 'jar', by: [['eyes']] }, { item: 'clock', by: [['top'], ['feet']] }, { item: 'beast', by: [['animal']] }] },
      targets: [4, 5], distractors: [48, 58], strayCount: [6, 8], strays: ODDITIES, window: 180, mistakes: null, scale: 1, hidden: [0, 0], tucked: [0, 1], facing: 20,
      briefing: ['The shop has been asked for a list of what is in it. {n} items on the list have asked not to be.', '{n} curios are wanted back by the dimensions that threw them out. There has been an apology, and a fruit basket.', 'An inspector came in to look around. She has bought a doll and stopped writing. Kindly finish her list of {n}.'],
      order: 'Open things. That is what the handles are for.',
    },
    {
      id: 'suspiciously-normal', name: 'Suspiciously Normal', line: 'Everything here is wrong. Almost everything.', classification: 'normal', act: 'feed', want: { tag: 'flat-pack' },
      lump: { name: 'Perfectly normal thing', clue: 'There is nothing wrong with it. That is what is wrong with it.' },
      targets: [5, 6], distractors: [122, 140], strayCount: [8, 10], strays: ODDITIES, window: 180, mistakes: null, scale: 1, hidden: [0, 0], tucked: [1, 2], facing: 40,
      briefing: ['Dimensional contraband. {n} pieces of perfectly ordinary furniture have been smuggled into this shop. The dolls are frightened.', 'Somebody has been selling things here that work. {n} of them. They came with instructions.', 'Reports of {n} sensible objects on the premises. They are small, pale, and the screws are all there.'],
      order: 'If you would have it at home, shred it.',
    },
    {
      id: 'committee', name: 'The Disapproval Committee', line: 'They have met about you. Break it up.', classification: 'normal', act: 'feed', want: { item: 'cat' },
      asks: { lines: [3, 3], by: [['face'], ['wears'], ['tint', 'face']] },
      targets: [6, 8], distractors: [122, 142], strayCount: [5, 7], strays: ODDITIES, window: 180, mistakes: null, scale: 1, hidden: [0, 0], tucked: [1, 2], facing: 30, near: 0.3,
      briefing: ['{n} porcelain cats have formed a committee. It has one item on the agenda, and it is you.', 'The cats have voted. {n} of them voted twice. Remove the irregularities.', 'A complaint has been received from {n} cats. It is about your shoes.'],
      order: 'Do not argue with them. They minute everything.',
    },
    {
      id: 'itemized', name: 'Cursed, Itemized', line: 'Four sorts, and one is a riddle. Six mistakes.', classification: 'hard', act: 'feed', want: { tag: 'curio' },
      asks: { lines: [4, 4], by: [], riddles: 1, of: [{ item: 'cat', by: [['tint', 'face'], ['coat', 'wears']] }, { item: 'doll', by: [['tint', 'face'], ['hair', 'holds'], ['tint', 'holds']] }, { item: 'jar', by: [['tint', 'eyes'], ['eyes', 'lid']] }, { item: 'clock', by: [['tint', 'top'], ['time', 'feet'], ['time', 'top']] }, { item: 'beast', by: [['animal', 'wears']] }] },
      targets: [8, 9], distractors: [152, 160], strayCount: [6, 9], strays: ODDITIES, window: 180, mistakes: 6, scale: 1, hidden: [0, 0], tucked: [2, 3], facing: 45, near: 0.4,
      briefing: ['The insurance company has asked which of these are cursed. All of them are, but {n} are cursed in a way that is not covered.', '{n} curios have been leaving the shop at night and coming back with other curios.', 'A customer opened a drawer and is now in it. They have sent out a list of {n} things that must go first.'],
      order: 'Six mistakes and CHOMP walks out. The dolls will clap.',
    },
    {
      id: 'last-will', name: 'The Last Will of Lady Crumb', line: 'She left it all in riddles. Eight mistakes.', classification: 'hard', act: 'feed', want: { tag: 'curio' },
      asks: { lines: [4, 4], by: [], riddles: 4, of: [{ item: 'cat', by: [['face'], ['wears'], ['tint', 'coat']] }, { item: 'doll', by: [['face'], ['holds'], ['hair']] }, { item: 'jar', by: [['eyes'], ['tint', 'lid']] }, { item: 'clock', by: [['time'], ['top'], ['feet']] }, { item: 'beast', by: [['animal']] }] },
      targets: [8, 8], distractors: [152, 160], strayCount: [6, 9], strays: ODDITIES, window: 180, mistakes: 8, scale: 1, hidden: [0, 0], tucked: [2, 4], facing: 45, near: 0.2,
      briefing: ['Lady Crumb left {n} things to somebody she could not name, in words she would not explain. The lawyers have given up and taken a clock.', 'The late Lady Crumb would like {n} of her curios back. She has been quite clear, for her.', 'A will has been read. Nobody understood it. It asks for {n} things, and it is still talking.'],
      order: 'Read slowly. She did.',
    },
  ],
  scenery: 'shop', costume: 'clerk', tune: 'hold-waltz',
  words: {
    briefing: ['{n} {what} have been filed in the wrong century.'],
    orders: ['Mind the shelves. They mind you.', 'Look behind things. Then behind you.', 'If something winks, it is not on the list. Unless it is.', 'You break it, you become it.', 'Do not ring the bell for service. Service comes.'],
    right: ['Mmm. Haunted.', 'That one hummed on the way down.', 'One curse, converted into paperwork. The paperwork is cursed.', 'Dusty. Notes of attic. A long finish.', 'Successfully relocated! It said thank you. In Latin.', 'I can feel it looking around in there.', 'Crunchy outside, regrets inside.', 'Gone! And yet I hear it breathing.', 'That was somebody\'s heirloom. Was.'],
    cover: [],
    hungry: ['The dolls moved. I am not saying which.', 'Take your time. The clocks certainly have.', 'Everything in here is staring at me, and I am the one with teeth.', 'I can see one from here. I am not allowed to say.', 'Have you tried opening something? I love it when you open something.', 'One of those cats just shook its head. At ME.', 'There is a draft. It is behind you. It has been behind you for a while.', 'Is that clock closer? It was not that close.'],
    notices: ['ALL SALES FINAL.\nSOME SALES\nETERNAL.', 'CUSTOMERS MUST BE\nACCOMPANIED BY\nTHEMSELVES.', 'NO REFUNDS.\nNO RETURNS.\nTHEY COME BACK\nANYWAY.', 'SHOPLIFTERS WILL BE\nPUT ON A SHELF.', 'CLOSED ON\nAPPROXIMATELY\nTHURSDAY.'],
    cleared: '', heaps: 'The objects are safe. The shop is only resting its eyes. All of them.', many: 'curios',
    streak: ['Two! The shelves are getting nervous.', 'Three! I taste lavender and dread.', 'FOUR! Slow down! No, don\'t!', 'FIVE! I am haunted from the WAIST DOWN!', 'You are a danger to antiques and I LOVE it.'],
    expired: 'The window has closed. The shop has not. The shop never does.',
    nearly: {
      tint: ['Right thing. Wrong color. It minds.', 'Close. Try it in another shade.'], face: ['Wrong expression. On it, I mean. Yours is perfect.', 'Look it in the face. Then look at the list. Then apologize.'], wears: ['Check what it has on.', 'Wrong outfit. It dressed in the dark. They all do.'],
      coat: ['Look at the pattern, not at the eyes. Never at the eyes.'], hair: ['Wrong hair. She heard that.'], holds: ['Look at what she is holding. Actually, do not.', 'Right doll, wrong hobby.'], eyes: ['Wrong eyes. They saw you pick them.', 'Count the eyes. Then look at the eyes. Then wash your hands.'], lid: ['Check the lid.'],
      time: ['Wrong time. Story of my life.'], top: ['Look at what is on top of it.'], feet: ['Look at its feet. Yes, it has feet.'], animal: ['Wrong animal. Easily done. The man who stuffed it did it too.'],
      other: ['No. That one is only odd.', 'Returned to shelf. The shelf sighed.', 'It is horrible, but it is not on the list.', 'That one has a buyer. Pray for them.'],
    },
  },
}
