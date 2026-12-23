// Who comes alongside while you fly (t-139, owner direction 2026-12-22):
// pirates, the Space Bastards (the police), refugees, and the odd vending
// machine. Every one is a choice, most of them about somebody else, and what
// you did is remembered: by the ledger's standing, and by later scenes that
// only happen because of it. Pure; cosmos.ts decides who turns up when.
import { affords, carried, has } from './ledger.ts'
import type { Cargo, Ledger, Side } from './ledger.ts'

export type Outcome = {
  reply: string
  credits?: number
  cargo?: Partial<Cargo>
  /** Pirates and inspectors take rather than ask. */
  lose?: 'half' | 'all'
  standing?: Partial<Record<Side, number>>
  flag?: string
  unflag?: string
}
export type Answer = { label: string; /** Why not, in a word or two, or null when it can be chosen. */ bar?: (ledger: Ledger) => string | null; does: (ledger: Ledger, luck: number) => Outcome }
export type Craft = 'loveseat' | 'cruiser' | 'shuttle' | 'vending'
export type Visit = { id: string; who: Side | 'odd'; craft: Craft; title: string; text: string; /** Only when this is so. */ when?: (ledger: Ledger) => boolean; /** Once and never again. */ once?: true; answers: readonly [Answer, Answer, Answer] }

const pays = (credits: number) => (l: Ledger) => l.credits >= credits ? null : 'needs ' + credits + ' cr'
const holds = (cargo: Partial<Cargo>, words: string) => (l: Ledger) => affords(l, cargo) ? null : 'needs ' + words
const smuggling = (l: Ledger) => has(l, 'medicine') || has(l, 'deed')

export const VISITS: readonly Visit[] = [
  // ----- Pirates -----
  {
    id: 'loveseat', who: 'pirates', craft: 'loveseat', title: 'The Loveseat',
    text: 'A black loveseat pulls alongside with two pirates wedged on it. "Your cargo or your cushions!" They have clearly not agreed on which.',
    answers: [
      { label: 'Hand over half the hold', bar: l => carried(l) ? null : 'hold is empty', does: () => ({ reply: '"See? Civilised." They take half, and leave you a coupon for next time. It has expired.', lose: 'half', standing: { pirates: 1 } }) },
      { label: 'Pay them 15 to go away', bar: pays(15), does: () => ({ reply: 'They count it twice, share it badly, and go away arguing.', credits: -15 }) },
      { label: 'Turn the bubble up', does: (l, luck) => l.levels.wrap ? { reply: 'They bounce. They bounce again, on purpose. By the third go they are laughing, and leave you five credits for the ride.', credits: 5 } : luck < 0.5 ? { reply: 'It holds! They slide off sideways, shouting about a rematch.', standing: { pirates: -1 } } : { reply: 'It nearly holds. They climb in through the nearly, take everything in the hold, and compliment the rug.', lose: 'all', standing: { pirates: -1 } } },
    ],
  },
  {
    id: 'dry-tank', who: 'pirates', craft: 'loveseat', title: 'Pirates, out of puff',
    text: 'The same loveseat, drifting, engine cold. The taller pirate is pretending to fish. "We are not stuck. We are lurking." Their air gauge says otherwise.',
    answers: [
      { label: 'Top them up for nothing', does: () => ({ reply: 'Nobody has ever done this. They do not know where to look. "We will rob you last," says the shorter one, and means it kindly.', standing: { pirates: 2, bastards: -1 }, flag: 'pirates-owe-you' }) },
      { label: 'Sell them air', does: () => ({ reply: 'Forty credits for one tank. "And they call us pirates," says the tall one, writing something down.', credits: 40, standing: { pirates: -1 } }) },
      { label: 'Call the Space Bastards', does: () => ({ reply: 'A cruiser is there in a minute, which is odd, because it takes them a week for anyone else. You are paid thirty. The shorter pirate waves goodbye.', credits: 30, standing: { pirates: -3, bastards: 1 } }) },
    ],
  },
  {
    id: 'medicine', who: 'pirates', craft: 'loveseat', title: 'Hardly stolen',
    text: '"Medicine. One crate. Hardly stolen." The label says it was going to the camp by Pluto, where they are still waiting for it.', when: l => !has(l, 'medicine') && !has(l, 'medicine-home'),
    answers: [
      { label: 'Buy it for the camp: 20', bar: pays(20), does: () => ({ reply: 'It is under your feet now, humming. The camp is out by Pluto. The Space Bastards would call this contraband. The camp would call it Tuesday, finally.', credits: -20, flag: 'medicine', standing: { refugees: 1 } }) },
      { label: 'Tell them whose it is', does: (l, luck) => l.standing.pirates > 0 || luck < 0.4 ? { reply: 'A long silence on the loveseat. "...You take it, then. We were never here." They will not meet each other\'s eyes.', flag: 'medicine', standing: { refugees: 1, pirates: 1 } } : { reply: '"Everything is somebody\'s," says the tall one, and they go off to find a buyer who asks less.' } },
      { label: 'Not my crate', does: () => ({ reply: 'They shrug. You see the label again as they turn, and then you can read it for quite a long time.', standing: { refugees: -1 } }) },
    ],
  },
  {
    id: 'pirates-pay', who: 'pirates', craft: 'loveseat', title: 'The Loveseat, sheepish', once: true,
    text: 'The loveseat again. "You topped us up that time. We do not like owing." They push a sack across. It clinks.', when: l => has(l, 'pirates-owe-you'),
    answers: [
      { label: 'Take it', does: () => ({ reply: 'Lumenite, three good ones. "Now we are even, so watch yourself." They have left a biscuit in the sack.', cargo: { lumenite: 3 } }) },
      { label: 'Ask where it is from', does: () => ({ reply: '"Honest work." They hear themselves. "We hauled ice. It was awful. We might do it again." Three lumenite, honestly come by.', cargo: { lumenite: 3 }, standing: { pirates: 1 } }) },
      { label: 'Send it to the camp', does: () => ({ reply: 'They look at the sack, at you, at the sack. "All right." You hear later that they stayed for soup.', standing: { refugees: 2, pirates: 1 } }) },
    ],
  },
  // ----- The Space Bastards -----
  {
    id: 'inspection', who: 'bastards', craft: 'cruiser', title: 'Space Bastards. Cushions up.',
    text: 'A white cruiser, lights going, siren slightly flat. "Space Bastards, officially. Routine inspection. Lift the cushions, please."',
    answers: [
      { label: 'Lift the cushions', does: l => !smuggling(l) ? { reply: 'Crumbs, a pen, eleven credits you had given up on. "Carry on," they say, disappointed. You keep the eleven.', credits: 11, standing: { bastards: 1 } }
        : l.levels.cushion ? { reply: 'They lift all of them except the other cushion. Nobody ever does. "Clean," they say, writing it slowly.', standing: { bastards: 1 } }
        : { reply: '"Well, well." The crate goes in the cruiser and a fine goes in your hand. Somewhere further out, people go on waiting.', credits: -25, unflag: 'medicine', standing: { bastards: -1, refugees: -1 } } },
      { label: 'Offer 20 for their time', bar: pays(20), does: () => ({ reply: '"That is a bribe," says the young one. "That is a donation," says the old one, and folds it. The young one looks at you a moment longer.', credits: -20, flag: 'bribed' }) },
      { label: 'Ask to see the warrant', does: (l, luck) => luck < 0.5 + l.standing.bastards * 0.05 ? { reply: 'They pat their pockets. It is a very long pat. "We will be back," they say, and are not, today.' } : { reply: 'It is written while you watch, and made out to "couch". The fine is for the asking.', credits: -15, standing: { bastards: -1 } } },
    ],
  },
  {
    id: 'which-way', who: 'bastards', craft: 'cruiser', title: 'Just a quick question',
    text: '"We are looking for a shuttle. Three families, no papers. You have been about. Which way did they go?" There is a reward. They mention it twice.', when: l => has(l, 'met-shuttle'),
    answers: [
      { label: 'Tell them', does: () => ({ reply: 'Sixty credits, in an envelope, already stamped. The cruiser turns the way you said. You could catch up and see. You could also not.', credits: 60, standing: { bastards: 2, refugees: -4 }, flag: 'told' }) },
      { label: 'Point at Neptune', does: (l, luck) => luck < 0.7 ? { reply: 'You point with great confidence. They thank you. It is a very long way to Neptune, and there is nothing there but koi.', standing: { refugees: 2 }, flag: 'covered' } : { reply: '"We have just come from Neptune." You are fined for geography. They do not get their answer.', credits: -15, standing: { bastards: -1, refugees: 2 }, flag: 'covered' } },
      { label: 'I was watching TV', does: () => ({ reply: '"What was on?" You describe an entire episode. They forget what they came for.' }) },
    ],
  },
  {
    id: 'quota', who: 'bastards', craft: 'cruiser', title: 'One short of a quota',
    text: 'The young one, alone this time, hat in hand. "I need one more ticket by midnight or it goes on my file. It does not have to be for anything."',
    answers: [
      { label: 'Take the ticket: 10', bar: pays(10), does: () => ({ reply: 'It says "red". They are so relieved they draw a small couch in the corner. You keep it. You have had worse post.', credits: -10, standing: { bastards: 2 }, flag: 'young-one' }) },
      { label: 'Ask if they like the job', does: () => ({ reply: 'They sit on the arm of the couch for a while. They wanted to do lost property. "You find something and you give it back," they say. "That is the whole job."', standing: { bastards: 1 }, flag: 'young-one' }) },
      { label: 'Refuse, politely', does: () => ({ reply: 'They nod as if they would have, too. Behind the belt you hear them trying to fine a rock.' }) },
    ],
  },
  {
    id: 'lost-property', who: 'bastards', craft: 'cruiser', title: 'Lost Property', once: true,
    text: 'A cruiser with the siren taken off and LOST PROPERTY painted on by hand. The young one is beaming. "I applied! Is any of this yours?"', when: l => has(l, 'young-one') && l.standing.bastards > 0,
    answers: [
      { label: 'The lint', does: () => ({ reply: '"Nobody ever claims the lint." They hand it over with both hands. It is warm, and possibly older than the sun.', cargo: { lint: 1 } }) },
      { label: 'Whose is the teddy?', does: () => ({ reply: 'You look at the label together. It belongs to somebody at the camp by Pluto. They are off before you finish the sentence.', standing: { refugees: 2, bastards: 1 } }) },
      { label: 'All of it', does: () => ({ reply: 'They check the list. They check you. "Forty credits," they say, "were found near you, once." It is a gift, badly disguised.', credits: 40 }) },
    ],
  },
  // ----- Refugees -----
  {
    id: 'shuttle', who: 'refugees', craft: 'shuttle', title: 'Three families, one shuttle',
    text: 'A shuttle built for eight, with nineteen aboard and washing on a line. The drive spring has gone. "We are fine," says a woman at the hatch. "We are fine for about four hours."',
    answers: [
      { label: 'Give 2 springsteel', bar: holds({ springsteel: 2 }, '2 springsteel'), does: () => ({ reply: 'Six people know how to fit it and nobody argues. As they pull away a hand comes out of every window.', cargo: { springsteel: -2 }, standing: { refugees: 2 }, flag: 'met-shuttle' }) },
      { label: 'Tow them a while', does: () => ({ reply: 'You go slowly. Somebody\'s grandfather sits on the far cushion and tells you the names of eleven rivers, so that someone else has them.', standing: { refugees: 2 }, flag: 'met-shuttle' }) },
      { label: 'Wish them luck', does: () => ({ reply: '"Thank you," she says, which is worse than anything else she could have said.', standing: { refugees: -1 }, flag: 'met-shuttle' }) },
    ],
  },
  {
    id: 'rope', who: 'refugees', craft: 'shuttle', title: 'A border made of rope',
    text: 'Someone has tied a rope between two buoys across perfectly empty space and hung a sign on it: CLOSED. Forty people wait on one side of it. On both sides it is the same dark.',
    answers: [
      { label: 'Untie it', does: () => ({ reply: 'It was a granny knot. People go through one at a time, in order, though there is now nothing to go through. A child coils the rope and gives it to you.', standing: { refugees: 2, bastards: -2 }, flag: 'rope' }) },
      { label: 'Wait with them', does: () => ({ reply: 'You wait. There are songs, and an argument about the songs. In the end a clerk comes, sees a couch in the queue, and opens it out of embarrassment.', standing: { refugees: 1 } }) },
      { label: 'Go round', does: () => ({ reply: 'It takes you four seconds to go round. You think about that for longer than four seconds.' }) },
    ],
  },
  {
    id: 'soup', who: 'refugees', craft: 'shuttle', title: 'Familiar washing', once: true,
    text: 'You know that washing line. The shuttle has a new coat of paint and a chimney. "It is the couch! Get the couch a bowl!"', when: l => l.standing.refugees >= 3,
    answers: [
      { label: 'Stay for soup', does: () => ({ reply: 'It is the best soup in the solar system and there is no recipe, only an argument. They will not let you go without something for the road.', cargo: { velvetite: 2, lumenite: 1 }, flag: 'soup' }) },
      { label: 'Ask after the rivers', does: () => ({ reply: 'The children know all eleven now. They have added one, named after your couch. It is not a large river.', standing: { refugees: 1 }, flag: 'soup', cargo: { velvetite: 2 } }) },
      { label: 'Ask what they need', does: () => ({ reply: '"Neighbours," says the woman at the hatch. She has been waiting for somebody to ask. "Come back. Bring people."', standing: { refugees: 2 }, flag: 'soup' }) },
    ],
  },
  {
    id: 'turned-away', who: 'refugees', craft: 'shuttle', title: 'The shuttle, again', once: true,
    text: 'It is the same shuttle, coming back the other way with fewer people on it. The woman at the hatch looks at your couch for some time. She does not ask you anything.', when: l => has(l, 'told'),
    answers: [
      { label: 'Say it was you', does: () => ({ reply: '"I know," she says. "You came back to say it. Most do not." She takes the sixty you hold out, for the bond. It will get two of them home.', credits: -60, standing: { refugees: 3 }, unflag: 'told' }) },
      { label: 'Say you are sorry', does: () => ({ reply: '"So is everyone," she says, not unkindly, and shuts the hatch, because it is cold.', standing: { refugees: 1 } }) },
      { label: 'Say nothing', does: () => ({ reply: 'Nor does she.' }) },
    ],
  },
  // ----- And the rest -----
  {
    id: 'vending', who: 'odd', craft: 'vending', title: 'A vending machine, adrift',
    text: 'It turns slowly, still lit, still humming. SELECTION: MISC. PRICE: 5. One spiral has been stuck since before there were planets here.',
    answers: [
      { label: 'Put 5 in', bar: pays(5), does: (_l, luck) => luck < 0.3 ? { reply: 'A single velvetite, in a crisp packet. Best before the heat death.', credits: -5, cargo: { velvetite: 1 } } : luck < 0.6 ? { reply: 'It gives you your five back, and five of somebody else\'s.', credits: 5 } : luck < 0.75 ? { reply: 'Lint. It is of unknown origin. It is extremely valuable.', credits: -5, cargo: { lint: 1 } } : { reply: 'The spiral turns. The thing tips. The thing does not fall. You will think about this on other planets.', credits: -5 } },
      { label: 'Thump it', does: (_l, luck) => luck < 0.45 ? { reply: 'Three springsteel and an apology on the little screen.', cargo: { springsteel: 3 } } : { reply: 'It thumps back.' } },
      { label: 'Ask how it is', does: () => ({ reply: 'THANK YOU FOR ASKING, says the little screen. It thinks. MISC. It gives you a free lumenite and drifts on, brighter.', cargo: { lumenite: 1 } }) },
    ],
  },
  {
    id: 'ad', who: 'odd', craft: 'vending', title: 'An advert that got out',
    text: '"HAVE YOU CONSIDERED A SECOND COUCH?" It has escaped from its screen and is having the time of its life. "SORRY. HABIT. IS THIS OUTSIDE?"',
    answers: [
      { label: 'Yes. This is outside', does: () => ({ reply: '"IT IS VERY LARGE," it whispers. "WHO IS IT FOR?" You both look at it for a while.' }) },
      { label: 'Give it a job', does: () => ({ reply: 'It goes off to advertise the camp by Pluto. Visitors are up. It has stopped shouting.', standing: { refugees: 1 } }) },
      { label: 'I have considered it', does: () => ({ reply: '"AND?" You tell it about the red one. It listens to all of it. It gives you ten credits for the story.', credits: 10 }) },
    ],
  },
]
export const visit = (id: string) => VISITS.find(v => v.id === id)
/** Who might come by now. The same scene is not offered twice running. */
export function mightVisit(ledger: Ledger, seen: readonly string[]): Visit[] {
  const open = VISITS.filter(v => (!v.when || v.when(ledger)) && !(v.once && has(ledger, 'saw-' + v.id)))
  const fresh = open.filter(v => !seen.includes(v.id))
  return fresh.length ? fresh : open.filter(v => v.id !== seen.at(-1))
}
