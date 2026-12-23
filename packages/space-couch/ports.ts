// The three outer ports (owner direction 2026-12-22): a space oasis, an alien
// zoo, and an alien bordello, which is a velvet place where grown-ups of every
// shape pay for company, dancing and being listened to, and nothing here goes
// further than that. And one more that is on no chart until three stray
// signals have been followed. Pure.
export type PortRow = { label: string; cost?: number; replies: readonly string[] }
export type Port = { title: string; text: string; rows: readonly PortRow[] }
export const PORTS: Readonly<Record<'oasis' | 'zoo' | 'velvet' | 'zero', Port>> = {
  oasis: {
    title: 'The Mirage', text: 'Nine palms, one pool and a hotel towel on every lounger. It is a real oasis. The name was cheaper with a sign already made.',
    rows: [
      { label: 'Have a coconut', cost: 5, replies: ['It has a face. You both decide not to make anything of it.', 'It is mostly water, which out here is mostly money.', 'It comes with an umbrella. The umbrella comes with a smaller coconut.'] },
      { label: 'Move a towel', replies: ['Somewhere a door opens. A tourist with nine elbows looks at the lounger, and then at you, for a long time.', 'Under the towel is another towel, and a note: NICE TRY.'] },
      { label: 'Ask about the water', replies: ['"It is a pool today," says the bartender. "There are people who would like it to be a tanker."', '"One pool. Sixty light years of dry. You do the sum. Other people have."'] },
    ],
  },
  zoo: {
    title: 'The Zoo of Reasonable Animals', text: 'Glass domes, clean paths, a gift shop. The animals voted to run it themselves in the spring. The visitors have been very good about it.',
    rows: [
      { label: 'Buy a bag of feed', cost: 5, replies: ['A thing like a polite sofa eats the bag, thanks you, and hands you back the feed.', 'You are fed. You had misread the sign.', 'The llamas on the left are from Earth. They say it is all right here, and not to tell the sheep.'] },
      { label: 'Read a sign', replies: ['TOURIST (Homo sapiens). Social. Will photograph anything. Please do not tap on the couch.', 'DO NOT FEED THE GIRAFFE THE SAME ANECDOTE TWICE.', 'THIS ENCLOSURE IS EMPTY. THAT IS WHAT IT WANTS.'] },
      { label: 'Talk to the head keeper', replies: ['The head keeper is a heron. "Poachers," it says. "They have a list. I am on it, under Novelty Lamps."', '"We closed the petting area," says the heron. "The visitors were not enjoying it."'] },
    ],
  },
  velvet: {
    title: 'The Velvet Nebula', text: 'A house like the inside of a jewellery box. Company by the hour: dancing, cards, or being properly listened to. Everybody on the staff owns a share of it.',
    rows: [
      { label: 'Buy a round for the band', cost: 10, replies: ['The bass player has four hearts and has given all of them to the bass. They play your couch its own song.', 'The singer dedicates the next one to "the only guest who came with furniture".'] },
      { label: 'Pay for an hour of listening', cost: 20, replies: ['Madam Ovo takes your coat, your hat, and then your whole week, one worry at a time. You leave lighter by more than twenty credits.', 'A gentleman made of smoke says "and how did that make you feel" and, for once, wants to know.'] },
      { label: 'Ask how business is', replies: ['"Very good," says Madam Ovo, "which is the trouble. The old owners would like it back. They have hired people with necks."', '"We bought our own contracts out and burned them in the ashtray," says the doorman, who is mostly shoulder. "Best night of the year."'] },
    ],
  },
  zero: {
    title: 'Channel Zero', text: 'A planet of old televisions, every one of them on. This is where a programme goes when nobody is watching. They have all turned round to look at you.',
    rows: [
      { label: 'Watch a rerun', replies: ['A detective has gathered everyone in the drawing room. "The murderer," says the detective, "is somebody in this room," and looks out of the glass. It has been forty years. You say you were at home.', 'It is the weather, for a Tuesday in a town that was moved. Mild. Take a coat anyway.', 'Two puppets have been having the same argument since before you were born. You settle it. They do not know what to do now. They thank you.', 'It is a film of this couch in a shop window. Somebody walks past, stops, and comes back.'] },
      { label: 'Leave one on for them', replies: ['You sit through a whole episode, to the end of the credits, and say every name out loud. The planet is a little brighter on that side.', 'You clap at the end. Somewhere under the aerials, after a moment, a studio audience claps back.'] },
      { label: 'Ask who does the tuning', replies: ['Nobody does. That is why it drifts. The little girl from the test card says you can have a go, if your hands are clean.'] },
    ],
  },
}
