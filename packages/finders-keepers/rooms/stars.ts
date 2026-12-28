// Constellation Prize: the night sky, which somebody has filed wrong (Silas, 2026-12-23: "find
// the constellations! Silly ones"). A chart shows one with two of its stars colored; whoever
// draws a line between the same two in the sky has it. On the later jobs the Earth is in the
// way. The Department has a form for that, and a plunger.
import type { HuntRoom } from '../contract.ts'

export const STARS: HuntRoom = {
  version: 1, id: 'stars', name: 'Constellation Prize', tagline: 'The night sky has been filed wrong. Kindly join it up again.',
  items: [], zones: [],
  chomp: { bearing: -112, still: -112 }, board: { bearing: 0, still: 0, desk: true },
  challenges: [
    {
      id: 'look-up', name: 'Look Up', line: 'Three of them, and all night to do it.', classification: 'tutorial', act: 'join', want: {},
      targets: [3, 3], distractors: [12, 18], strayCount: [0, 0], window: null, mistakes: null, scale: 1, hidden: 'out', lessons: true,
      sky: { view: 'open', lines: true, tilt: 8, others: [0, 0], forged: [0, 0], size: [10.5, 12] },
      briefing: ['Welcome to Night Filing. The stars are where they have always been. It is the constellations that have come loose.'],
      order: 'Join the two colored stars. In the sky, please. Not on the chart.',
    },
    {
      id: 'refiled', name: 'Somebody Refiled the Sky', line: 'Five constellations, and a few loose ends.', classification: 'easy', act: 'join', want: {},
      targets: [5, 5], distractors: [44, 58], strayCount: [0, 0], window: 180, mistakes: null, scale: 1, hidden: 'out',
      sky: { view: 'open', lines: true, tilt: 16, others: [1, 1], forged: [0, 0], size: [9.2, 9.9] },
      briefing: ['Somebody has refiled the night sky alphabetically. {n} constellations no longer know who they are.', 'The old constellations were mostly bears. The public asked for something it could use. Here are {n}.', '{n} constellations were approved in a hurry, on a Friday, by a committee that had found the wine.'],
      order: 'Find them, and join the two colored stars.',
    },
    {
      id: 'dots', name: 'Dots, Unjoined', line: 'The lines are being cleaned.', classification: 'normal', act: 'join', want: {},
      targets: [5, 6], distractors: [84, 108], strayCount: [0, 0], window: 180, mistakes: null, scale: 1, hidden: 'out',
      sky: { view: 'open', lines: false, tilt: 26, others: [1, 1], forged: [0, 0], size: [9.2, 9.9] },
      briefing: ['The lines between the stars have been taken in for cleaning. {n} constellations are now, technically, dots.', 'Budget cuts. The Department can offer {n} constellations or the lines between them, and has already ordered the constellations.'],
      order: 'The big stars are ours. The small ones came with the sky.',
    },
    {
      id: 'in-the-way', name: 'The Earth Is in the Way', line: 'Half of the sky is behind it. We have a form.', classification: 'normal', act: 'join', want: {},
      targets: [6, 7], distractors: [88, 116], strayCount: [0, 0], window: 180, mistakes: null, scale: 1, hidden: 'out',
      sky: { view: 'earth', lines: true, tilt: 40, others: [3, 3], forged: [0, 0], size: [11, 13] },
      briefing: ['Complaint 1: half of the night sky cannot be seen from here. Cause: the Earth. It has been written to twice.', '{n} constellations are missing, believed to be behind a planet. The planet has been asked to step aside, and says it is orbiting.'],
      order: 'Press Start, and stand well back. You may use the lawn.',
    },
    {
      id: 'advanced', name: 'Advanced Stargazing', line: 'Forgeries about. Three wrong lines and it is over.', classification: 'hard', act: 'join', want: {},
      targets: [8, 9], distractors: [190, 230], strayCount: [0, 0], window: 180, mistakes: 3, scale: 1, hidden: 'out',
      sky: { view: 'earth', lines: true, tilt: 180, others: [4, 4], forged: [4, 4], size: [11, 13] },
      briefing: ['There are forgeries up there. In each, two of the stars are not where they should be. Neither is the forger.', 'Somebody is selling copies of {n} constellations. They are nearly right. Nearly right is how the last universe happened.'],
      order: 'Hold the chart up to the sky. Three wrong lines and you are back on bears.',
    },
  ],
  scenery: 'night', costume: 'astronomer', tune: 'hold-lullaby',
  words: {
    briefing: ['{n} {what} have been misfiled.'],
    orders: ['Look up. Then look at the chart. Then up again.', 'Point at one star, then at the other. The order is up to you.', 'You can take hold of the sky and turn it. Please wash your hands.', 'If a star waves, wave back. If it blinks, it is a plane.'],
    right: ['Correct! It has gone and lit itself.', 'Filed under S, for Sky.', 'Yes! It looks just like its picture. I am told that is rare.', 'That is one. The astronomers will be furious.', 'Joined! You can hardly see the seam.', 'Beautiful. I would eat it, but it is four hundred light years off.', 'It has been waiting for that since the Bronze Age.', 'There it is. I had it down as a smudge.'],
    cover: [],
    hungry: ['None of this is edible. I checked. With a very long tongue.', 'I was promised a light supper. This is not what I pictured.', 'Do take your time. The light has.', 'Is that one moving? No. It is me.', 'I once ate a meteorite. It was mostly parking.', 'They say we are all made of stars. I say: then where is the gravy.'],
    notices: ['QUIET.\nTHE STARS ARE\nWORKING.', 'DO NOT WISH\nWITHOUT A\nPERMIT.', 'LOST: ONE COMET.\nANSWERS TO\n"HERE, BOY".', 'NO FLASH.', 'MIND THE\nEDGE OF THE\nWORLD.'],
    cleared: '', heaps: '', many: 'constellations',
    streak: ['Two in a row! Somebody has been outside before.', 'Three! You are putting telescopes out of work.', 'FOUR! Slow down! No, don\'t!', 'FIVE! There is a queue of comets to shake your hand!', 'You are a danger to astrology and I LOVE it.'],
    expired: 'The window has closed. The sky has been put away for the night.',
    done: ['That is all of them. Look at it. Somebody should take a picture. Of me.', 'Every one of them back where it belongs. The bears have been informed.'],
    struck: 'Three wrong lines. The sky has asked for somebody else.',
    remarks: { struck: 'Three lines were drawn that lead nowhere. So do most.', done: 'The sky is in order. Astrologers have been advised to start again.', many: 'All found, along with several constellations nobody has ever needed.' },
  },
}
/** What CHOMP says to a line that is not on any chart. `forged`: when it was drawn on a copy. */
export const WRONG_LINES = {
  plain: ['Those two have never met.', 'No. That is a line between two stars. We have those at home.', 'Wrong two. They were very polite about it.', 'You have invented a constellation. It is called No.', 'The chart. The other thing in your hand. That.'],
  forged: ['A FORGERY! Look at it. Then at the chart. Then at your life.', 'That one is a copy. Two of its stars are out of place.', 'Fake! You can tell by the everything.'],
} as const
/** What is said while the Earth is being seen to, and when, in seconds from the start of it (shift.ts has how long it takes). */
export const EARTH = {
  lines: [
    [0.3, 'That is the Earth. It is directly in front of half of the stars.'],
    [3.7, 'We sent it a form. It replied that it is orbiting, and will not discuss it.'],
    [7.2, 'Everybody is out. They left a sign.'],
    [9.3, 'Do stay on the lawn. The lawn is insured.'],
    [11.9, 'Hm. That is usually louder.'],
    [15.0, 'THERE we are. Stars all the way down.'],
  ],
  /** When the fuse is lit, when it gives up, and when it changes its mind. */
  lit: 7.6, fizzles: 10.6, goes: 13.2,
  back: ['The Earth has been put back. Mostly.', 'The Earth is back where we found it. There was a piece over.', 'Everybody has gone home. Nobody noticed. They never do.'],
} as const
