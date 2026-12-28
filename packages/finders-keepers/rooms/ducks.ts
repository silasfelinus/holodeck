// What the Duck?!: a bathtub the size of a lake, and rubber ducks by the hundred. They
// are all one duck, drawn once and copied; what tells them apart is their colour, what
// is painted on them, what they have on and the look on their face. The names of
// all four are what the manifest is written in.
import { HUNT_VERSION } from '../contract.ts'
import type { HuntItem, HuntRoom, Shape, Trait, Vec3 } from '../contract.ts'

const box = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: Partial<Shape> = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const INK = '#1c1026', CREAM = '#fff1cf', RED = '#d8402f', GOLD = '#f2bd2e', BILL = '#ff8a2a', PLUM = '#4a2a66', TEAL = '#2f9f98', PINK = '#ff7fb0'

/** Its middle and its size: the body carries the coat, the head the face. */
const BODY = { at: [0, -0.026, -0.01] as Vec3, size: [0.112, 0.082, 0.14] as Vec3 }, HEAD = { at: [0, 0.03, 0.026] as Vec3, size: [0.094, 0.086, 0.088] as Vec3 }
export const DUCK: Shape[] = [
  ball(BODY.at, BODY.size, 'tint', { sides: 10, skin: 'coat' }), ball(HEAD.at, HEAD.size, 'tint', { sides: 10, skin: 'face' }),
  tube([0, 0.002, -0.078], [0.056, 0.05, 0.004], 'tint', { turn: [-50, 0, 0], sides: 5 }),
  ball([0, 0.016, 0.076], [0.054, 0.018, 0.044], BILL, { sides: 7, turn: [-8, 0, 0] }),
]
/** For one that lies under others: what shows of it between them. */
export const UNDER: Shape[] = [
  ball(BODY.at, BODY.size, 'tint', { sides: 7, skin: 'coat', bare: true }), ball(HEAD.at, HEAD.size, 'tint', { sides: 7, skin: 'face', bare: true }),
  tube([0, 0.002, -0.078], [0.056, 0.05, 0.004], 'tint', { turn: [-50, 0, 0], sides: 3, bare: true }), box([0, 0.016, 0.078], [0.046, 0.014, 0.036], BILL, { bare: true }),
]
const COLOURS = [
  { name: 'yellow', color: '#ffd42e' }, { name: 'blue', color: '#3f93e6' }, { name: 'pink', color: '#ff86b6' }, { name: 'green', color: '#5dbb55' },
  { name: 'purple', color: '#9163cf' }, { name: 'orange', color: '#ff8d3c' }, { name: 'white', color: '#fff4e2' },
]
const petals = Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return ball([Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0], [0.02, 0.02, 0.008], '#fff8e6', { sides: 5, bare: true }) })
/** Moves a few solids that were made about the origin. */
const put = (shapes: readonly Shape[], [x, y, z]: Vec3, turn?: Vec3): Shape[] => shapes.map(s => ({ ...s, at: [s.at[0] + x, s.at[1] + y, s.at[2] + z], ...(turn ? { turn } : {}) }))

export const COATS: Trait = {
  id: 'coat', says: 'before', any: 'pattern', options: [
    { id: 'plain', name: 'plain', cell: 0, share: 5 }, { id: 'spotted', name: 'spotted', cell: 1 }, { id: 'striped', name: 'striped', cell: 2, like: 'zigzag' }, { id: 'checked', name: 'checked', cell: 3 },
    { id: 'starry', name: 'starry', cell: 4, like: 'flowery' }, { id: 'flowery', name: 'flowery', cell: 5, like: 'starry' }, { id: 'rainbow', name: 'rainbow-winged', cell: 6 }, { id: 'zigzag', name: 'zigzag', cell: 7, like: 'striped' },
  ],
}
export const FACES: Trait = {
  id: 'face', says: 'before', any: 'mood', options: [
    { id: 'cheerful', name: 'cheerful', cell: 8, share: 4 }, { id: 'furious', name: 'furious', cell: 9 }, { id: 'sleepy', name: 'sleepy', cell: 10, like: 'smug' }, { id: 'alarmed', name: 'alarmed', cell: 11 },
    { id: 'smug', name: 'smug', cell: 12, like: 'sleepy' }, { id: 'weeping', name: 'weeping', cell: 13 }, { id: 'lovestruck', name: 'lovestruck', cell: 14 }, { id: 'dizzy', name: 'dizzy', cell: 15 },
  ],
}
export const WEARS: Trait = {
  id: 'wears', says: 'after', options: [
    { id: 'nothing', name: 'with nothing on', share: 9 },
    { id: 'top-hat', name: 'in a top hat', model: [tube([0, 0.071, 0.018], [0.098, 0.007, 0.098], PLUM, { sides: 9 }), tube([0, 0.104, 0.016], [0.054, 0.062, 0.064], PLUM, { sides: 8 }), tube([0, 0.082, 0.017], [0.058, 0.014, 0.059], RED, { sides: 8, bare: true })] },
    { id: 'crown', name: 'in a crown', model: [tube([0, 0.079, 0.02], [0.058, 0.02, 0.064], GOLD, { sides: 8 }), ...Array.from({ length: 5 }, (_, i) => { const a = i * Math.PI * 0.4; return tube([Math.sin(a) * 0.027, 0.1, 0.02 + Math.cos(a) * 0.027], [0.02, 0.026, 0.002], GOLD, { sides: 4 }) }), ball([0, 0.081, 0.052], [0.014, 0.014, 0.01], RED, { sides: 5, bare: true })] },
    { id: 'party-hat', name: 'in a party hat', model: [tube([0, 0.107, 0.018], [0.058, 0.082, 0.003], TEAL, { sides: 7 }), tube([0, 0.092, 0.018], [0.048, 0.013, 0.039], GOLD, { sides: 7, bare: true }), ball([0, 0.15, 0.018], [0.022, 0.022, 0.022], PINK, { sides: 5 })] },
    { id: 'propeller', name: 'in a propeller cap', model: [ball([0, 0.068, 0.02], [0.082, 0.05, 0.08], RED, { sides: 8 }), box([0, 0.066, 0.064], [0.05, 0.006, 0.03], GOLD), tube([0, 0.1, 0.02], [0.008, 0.022, 0.008], INK, { sides: 4, bare: true }), box([0, 0.112, 0.02], [0.098, 0.005, 0.018], GOLD, { turn: [0, 28, 0] })] },
    { id: 'daisy', name: 'with a daisy', model: put([ball([0, 0, -0.004], [0.064, 0.064, 0.008], INK, { sides: 9, bare: true }), ...petals, ball([0, 0, 0.004], [0.016, 0.016, 0.01], GOLD, { sides: 6 })], [0.03, 0.07, 0.045], [-30, 24, 0]) },
    { id: 'bow-tie', name: 'in a bow tie', model: [...[-1, 1].map(k => tube([k * 0.019, -0.022, 0.066], [0.034, 0.03, 0.008], RED, { turn: [0, 0, k * 90], sides: 4 })), ball([0, -0.022, 0.068], [0.014, 0.016, 0.014], GOLD, { sides: 5 })] },
    { id: 'shades', name: 'in sunglasses', model: [...[-1, 1].map(k => box([k * 0.023, 0.044, 0.068], [0.038, 0.03, 0.01], INK, { turn: [-10, k * 16, k * -7] })), box([0, 0.05, 0.073], [0.02, 0.006, 0.008], INK, { bare: true }), ...[-1, 1].map(k => box([k * 0.018, 0.05, 0.0755], [0.012, 0.005, 0.003], '#a9e6e4', { turn: [0, k * 16, 30], bare: true }))] },
    { id: 'moustache', name: 'with a moustache', model: [-1, 1].flatMap(k => [ball([k * 0.018, 0.029, 0.081], [0.036, 0.015, 0.014], '#5a2f1c', { turn: [0, 0, k * -14], sides: 6 }), tube([k * 0.04, 0.037, 0.075], [0.01, 0.024, 0.002], '#5a2f1c', { turn: [0, 0, k * -38], sides: 4 })]) },
    { id: 'headphones', name: 'in headphones', model: [ring([0, 0.032, 0.022], [0.112, 0.012, 1], INK, { turn: [90, 0, 0], sides: 10, bare: true }), ...[-1, 1].map(k => tube([k * 0.05, 0.03, 0.022], [0.042, 0.02, 0.036], PINK, { turn: [0, 0, k * -90], sides: 7 }))] },
    { id: 'monocle', name: 'wearing a monocle', like: 'monocle-back', model: [ring([0.024, 0.044, 0.07], [0.044, 0.008, 1], GOLD, { turn: [78, 16, 0], sides: 9 }), tube([0.046, 0.0, 0.056], [0.004, 0.07, 0.004], GOLD, { turn: [14, 0, 8], sides: 3 })] },
    { id: 'monocle-back', name: 'wearing a monocle back to front', like: 'monocle', share: 0.6, model: [ring([-0.014, 0.044, -0.017], [0.046, 0.008, 1], GOLD, { turn: [-78, 0, 0], sides: 9 }), tube([0.012, 0.002, -0.03], [0.004, 0.07, 0.004], GOLD, { turn: [16, 0, 8], sides: 3 }), ball([0.018, -0.032, -0.04], [0.012, 0.012, 0.012], GOLD, { sides: 4 })] },
  ],
}

const FEATHER = '#a78f78', BREAST = '#7a4632', GREEN = '#2f8f63'
const items: HuntItem[] = [
  {
    id: 'duck', name: 'Duck', tags: ['duck'], pile: true, floats: true, long: 0.069, round: 0.058, rests: 'stands', sound: 'squeak',
    tints: COLOURS, traits: [COATS, FACES, WEARS], skin: { coat: BODY, face: HEAD }, model: DUCK, coarse: UNDER,
    labels: [
      'Squeak at own risk.', 'Not a flotation device. Not a pension, either.', 'This way up. Other ways also up.', 'Has read your file.', 'If found, act natural.', 'One of a set of one.', 'Do not iron.', 'Dry clean only. Yes, we know.',
      'Previously owned by a submarine.', 'Certified buoyant. Emotionally, it varies.', 'Hollow, but not inside.', 'Your call is important to this duck.', 'Knows what it did.', 'May contain bath.', 'Allergy advice: contains duck, rubber.', 'Property of whoever is nearest.',
      'Do not leave unattended with other ducks.', 'Ask it about its podcast.', 'Tested on accountants.', 'Employee of the Month, briefly.', 'Not legal tender in Reno.', 'Seen it all. Mostly toes.', 'This duck is a decoy. So is that one.', 'Retired. Do not bring it work.',
    ],
  },
  {
    id: 'real-duck', name: 'Duck, actual', tags: ['duck', 'animal'], alive: true, long: 0.086, round: 0.07, rests: 'stands', sound: 'quack',
    label: 'NOT RUBBER. Came in for a swim in March. Has been too polite to say anything.',
    model: [
      ball([0, -0.03, -0.012], [0.11, 0.088, 0.156], FEATHER, { sides: 10 }), ball([0, -0.022, 0.036], [0.094, 0.082, 0.08], BREAST, { sides: 9 }), ...[-1, 1].map(k => ball([k * 0.05, -0.022, -0.022], [0.026, 0.056, 0.112], '#86705c', { sides: 7, turn: [0, k * 6, 0] })),
      tube([0, 0.012, 0.048], [0.06, 0.05, 0.042], GREEN, { sides: 8, turn: [8, 0, 0] }), tube([0, 0.002, 0.046], [0.062, 0.01, 0.06], '#fff8e6', { sides: 8, turn: [8, 0, 0], bare: true }), ball([0, 0.052, 0.054], [0.07, 0.068, 0.076], GREEN, { sides: 10 }),
      ball([0, 0.04, 0.104], [0.038, 0.013, 0.062], '#e6c23f', { sides: 7, turn: [6, 0, 0] }), tube([0, 0.0, -0.1], [0.04, 0.05, 0.004], '#fff4e2', { sides: 5, turn: [-58, 0, 0] }), ring([0, 0.022, -0.1], [0.026, 0.008, 1], INK, { sides: 6, turn: [0, 0, 90] }),
      // Two eyes that have not agreed on anything since it got here.
      ball([-0.021, 0.068, 0.08], [0.028, 0.036, 0.018], '#fff8e6', { sides: 8 }), ball([0.021, 0.07, 0.079], [0.034, 0.043, 0.02], '#fff8e6', { sides: 8 }), ball([-0.017, 0.064, 0.088], [0.01, 0.013, 0.008], INK, { sides: 5, bare: true }), ball([0.025, 0.077, 0.088], [0.012, 0.015, 0.008], INK, { sides: 5, bare: true }),
      ...[-1, 1].map(k => ball([k * 0.028, -0.079, 0.02], [0.034, 0.01, 0.044], BILL, { sides: 6 })),
    ],
  },
]

export const DUCKS: HuntRoom = {
  version: HUNT_VERSION,
  id: 'ducks', name: 'What the Duck?!', tagline: 'Every duck squeaks. One of them is only being polite.',
  items,
  zones: [
    { id: 'drift', kind: 'heap', top: 0.8, bearing: [-64, 62], still: [-52, 52], layers: 3, cell: 0.118, step: 0.082, under: 0.004, cushion: 0.05 },
    { id: 'back-drift', kind: 'heap', top: 0.8, bearing: [134, 226], still: null, layers: 3, cell: 0.118, step: 0.082, under: 0.004, cushion: 0.05 },
  ],
  chomp: { bearing: 97, still: 82 }, board: { bearing: -95, still: -80 },
  challenges: [
    {
      id: 'unlicensed', name: 'Blue Ducks, Unlicensed', line: 'This dimension is licensed for yellow.', classification: 'easy', act: 'feed', want: { item: 'duck', tint: 'blue' },
      targets: [4, 5], distractors: [54, 60], strayCount: [0, 0], window: 180, mistakes: null, scale: 1, hidden: [0, 0], facing: 50, only: { tint: ['yellow'], coat: ['plain'], wears: ['nothing'] },
      briefing: ['{n} {what} have infiltrated a dimension exclusively licensed for yellow ducks. Their intentions remain unclear.', 'An inspector looked in and counted {n} {what}. There should be none. There is a form for this, and it is yellow.', '{n} {what} have been here since Tuesday, telling everybody they are "a sort of yellow".'],
      order: 'Recover the unauthorized ducks. Do not negotiate.',
    },
    {
      id: 'dress-code', name: 'The Dress Code', line: 'Never mind the color. What are they wearing?', classification: 'normal', act: 'feed', want: { item: 'duck' }, asks: { lines: [3, 3], by: [['wears']] },
      targets: [6, 8], distractors: [128, 146], strayCount: [0, 0], window: 180, mistakes: null, scale: 1, hidden: [0, 1], facing: 70, only: { coat: ['plain', 'spotted', 'striped'] },
      briefing: ['There was a party in the bath. {n} guests are still dressed for it, and the Department needs the hats back.', '{n} ducks came as somebody else. The somebody elses have complained.', 'Formal wear is not permitted in water. {n} ducks have been told.'],
      order: 'Go by the list. Any color will do.',
    },
    {
      id: 'eleven', name: 'The Blue Eleven', line: 'All blue. Not all the blue ones.', classification: 'hard', act: 'feed', want: { item: 'duck' }, asks: { lines: [4, 4], by: [['tint', 'coat'], ['tint', 'wears'], ['tint', 'face']], all: { tint: 'blue' } },
      targets: [11, 11], distractors: [212, 236], strayCount: [0, 0], window: 180, mistakes: 8, scale: 1, hidden: [0, 1], facing: 85, near: 0.34,
      briefing: ['Eleven blue rubber ducks escaped from a line-up. The other blue ducks here are just blue.', 'Somebody has formed a team. It has eleven players, a strip and no ball. Break it up.', 'Eleven blue ducks owe the bath money. Kindly do not shred the witnesses.'],
      order: 'Eight mistakes and CHOMP walks out.',
    },
    {
      id: 'actual-duck', name: 'One Actual Duck', line: 'It thinks nobody has noticed. Listen.', classification: 'hard', act: 'feed', want: { item: 'real-duck' }, odd: true,
      targets: [1, 1], distractors: [212, 236], strayCount: [0, 0], window: 180, mistakes: 4, scale: 1, hidden: [0, 1], facing: 80,
      briefing: ['Dimensional contraband. Among these ducks is an actual duck. It is extremely confused, and has started squeaking.', 'A duck came in for a swim, met some very quiet people, and stayed. Its family would like it back.', 'One of these ducks is breathing. We have checked twice. The others were very good about it.'],
      order: 'Find it. It will be sent to a nice pond. Really.',
    },
    {
      id: 'monocle', name: 'Monocle, Wrong Way Round', line: 'Read the list. Then read it again.', classification: 'expert', act: 'feed', want: { item: 'duck' },
      asks: { lines: [5, 5], first: { tint: 'blue', traits: { wears: 'monocle-back' } }, by: [['tint', 'coat', 'wears'], ['tint', 'face', 'wears'], ['coat', 'face', 'wears'], ['tint', 'coat', 'face']] },
      targets: [10, 10], distractors: [304, 326], strayCount: [0, 0], window: 120, mistakes: null, scale: 1, hidden: [0, 1], facing: 100, near: 0.5,
      briefing: ['Ten ducks, five descriptions, two minutes. The witness was very specific and is now lying down.', 'A blue duck has been seen with its monocle back to front. It can see where it has been. Others are helping it.'],
      order: 'Check the monocle. Check which end it is on.',
    },
  ],
  scenery: 'bath', costume: 'bather', tune: 'hold-bossa',
  words: {
    briefing: ['{n} {what} have been mislaid in the bath. The bath was mislaid first.'],
    orders: ['Recover them. Do not negotiate.', 'Pick one up. If it squeaks, that is normal. If it apologizes, call us.', 'Do not sit on anything.', 'Remember: they can smell confidence.', 'What you throw overboard stays overboard. Mostly.'],
    right: ['Bouncy! I mean, successfully transported.', 'Mmm. Hint of shampoo.', 'It squeaked going down. They all do. I am fine.', 'One duck, converted into paperwork.', 'Chewy. Is it meant to be chewy?', 'That one looked me in the eye.', 'Relocated! It has a lovely new bath. Somewhere.', 'I will be squeaking until Friday.', 'Duck received. Duck denied everything.'],
    cover: [],
    hungry: ['Three hundred ducks and nobody has thought of me.', 'Take your time. I am only getting pruney.', 'The big one has moved. Do not look now.', 'I can see one from here. I am not allowed to say.', 'Is the water getting cold? It is Thursday water.', 'Somebody is making bubbles. I would like it known that it is not me.', 'I skipped lunch for this. Lunch was a duck.'],
    notices: ['NO DIVING.\nNO FLOATING.\nNO SINKING.', 'BATH TIME IS\nAPPROXIMATELY\nTHURSDAY.', 'CAUTION:\nWATER MAY BE\nWET.', 'LIFEGUARD OFF DUTY\n(SINCE 1974)', 'DO NOT TELL\nTHE DUCKS.'],
    cleared: 'Ducks overboard', heaps: 'The ducks are safe. The ones in the water have formed a government.', many: 'ducks',
    streak: ['Two ducks! They were friends.', 'Three! I am mostly squeak now.', 'FOUR! Slow down! No, don\'t!', 'FIVE! That is a flock! I have eaten a FLOCK!', 'You are a menace to bath time and I LOVE it.'],
    expired: 'The window has closed. Somebody has pulled the plug.',
    nearly: {
      tint: ['Wrong color. I can taste the difference.', 'Lovely duck. Lovely wrong color.'], coat: ['Right duck, wrong paint job.', 'Look at the pattern. LOOK at it.'],
      wears: ['Check what it is wearing. No, really check.', 'So close. Different tailor.'], face: ['Wrong attitude. I mean the duck\'s.', 'Look it in the eyes. Now read the list.'], other: ['No. That duck is innocent.', 'It is a duck. It is not THE duck.', 'Returned to bath. Bath did not miss it.', 'That one is a character witness.'],
    },
  },
}
