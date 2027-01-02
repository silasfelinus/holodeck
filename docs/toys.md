# Items that do something (the tablet's Assets tab)

Conductor holodeck/t-158. The owner on 2026-12-24: "Our assets tab needs to start with
actual generatable items. These are special ones that have in game abilities."

The tablet's third tab, **Assets**, opens on them. A press on a picture puts that item in the
hand chosen beside it; the same press again puts it away. The room's 3D models are behind the
button at the foot, for whoever may place them.

## Holding on and letting go

| | headset | page |
| --- | --- | --- |
| Call up | Assets tab, a picture | the same |
| Fire | trigger, held for more | click, held for more; dragging looks round meanwhile |
| Special | A or X of that hand, once the bar over it is full | T |
| Drop or throw | close the hand and open it | G |
| Take up | close a hand at it, or point at it from up to four metres | G |
| Put all away | Assets tab, Put away | the same |

A quick tap of the grip takes an item and keeps it; a hand that stays closed lets go by opening.
A hand with an item in it moves nobody in the city and presses nothing: the other one still does.
While a hand has the tablet, what it holds waits. One can be held in each hand. Up to twelve
lie about; then the oldest goes.

They work in the hall and its rooms, the Infinite Gallery, the city and the wasteland's town.
WizBattle, Finders Keepers, the wasteland's shooters and the Space Couch in flight have toys of
their own: there an item waits until its owner comes out.

## The items

| | what it does | special |
| --- | --- | --- |
| Superball launcher | Balls that keep their speed off every wall and hit harder after each. They lean a little toward whoever is near. The most at once is the owner's setting (8 to 48, Conductor holodeck/t-042), on the tab. | The Big One: a ball the size of a table that goes through everybody and ends as twelve small ones |
| Laser gun | Light that goes through whoever it meets and off up to three walls. What it catches is a heap of ash with two surprised eyes | Mirror ball: thrown up, it hangs there for five seconds and finds everybody it can see |
| Cat bazooka | Nine cats, all volunteers. They land on their feet or on somebody, whom they ride and scratch, and then stroll back and climb in again. Nothing can happen to a cat: there is no rule for it. With all nine out it is empty until one is home | Nine lives: every cat that is in, at once, each hitting harder |
| Trampoline | Thrown down by the trigger, it opens. Whoever comes down on it goes higher every time, up to about 27 metres, which is over many of the city's roofs. In a room it is a hop. The horde, cats and balls go up as well | To the moon: thrown down charged, its first bounce is 40 metres |
| Boomerang | A local virtual toy that curves back toward your hand. Grip and release it in VR, use the trigger for a short-motion throw, or click on desktop. Press again to recall. | None |

The boomerang sits upright by one end in either hand. It has one active flight, no scoring or player hits, and a forgiving automatic catch with an impact sound and a controller pulse when Comfort haptics are enabled.
If the path back is obstructed, it returns to your hand after a short wait; do not chase it.
Pick either hand in Assets; choosing the other hand transfers it instead of cloning it.
Putting it away, switching rooms or losing controller tracking cancels the flight.

### The deck of cards

Conductor holodeck/t-205. Silas on 2027-01-01: "I expect to be able to hold virtual deck that can be set to pull tarot
cards, kind robots resource objects like characters, or standard cards." There is one deck. Assets → **Card decks**
sets what is in it: the classic 52, Kind Robots with two Jokers, or a choice of cards from both. Tarot (t-206) and
resource cards (t-207) are more choices on that page. A card is only ever a card: none of them does or calls anything.

| | headset | page |
| --- | --- | --- |
| Draw | the other hand at the deck: grip or trigger | click the deck |
| Deal to where you point | trigger of the hand with the deck | click the felt, or the floor |
| Shuffle | A or X of that hand | T |
| Turn over | trigger: the cards in the hand, or the one it is at | click it |
| Play one | A or X: the front card goes where the hand points | click it in your hand, then a place |
| Lay down, throw | open the hand; over the deck they go back on it | |
| Take one up | grip at it, or point at it from up to four metres | |
| Put the deck down | open the hand; the trigger of an empty hand still draws from it | G |

Cards lie on tables and the floor, and on each other. AR does not know most real tables: lay a card on one gently
and there is a table from then on, an arm's length wide, which the next cards land on too. On the page they lie on a
felt before the picture. Everything a hand does is on the tablet as well, for one hand or a phone, and happens in the
room at once. Going somewhere else or putting the deck away brings every card home. There are two things that no
label mentions.

`packages/toys/decks.ts` knows which card is where, `cards.ts` how cards fan, lie and fly, `cardArt.ts` paints them,
`cardMesh.ts` draws all of them in one call, and `toyDeck.ts` is the hands. A new kind of card needs a `Deck` of cards
and, in `paintFace`, its face. The faces are painted in code; illustrated ones come with t-206.

### The Party shelf

Asked for on 2026-12-26 ("things that will make good dance party effects. Sparklers, air painting
with rainbows, etc."). The buttons over the pictures choose the shelf; in a music world Party is
the one that is open. While a song plays there these follow it: how loud it is, its beat, its
notes and its drops (`apps/client/src/toySong.ts` rides on the Resonance Engine). Without one they
do everything they do, to a slow time of their own.

| | what it does | special |
| --- | --- | --- |
| Rainbow butterfly robot | A mechanical rainbow bot on a handheld dock. Tap trigger or click once to release it; tap again to recall it. It searches only the air nearby and comes home after a short flight. | Come home |
| Sparkler | Writes in the air while the trigger is held; the writing stays seven seconds. It spits harder with the song. Touch two tips together and they burst | Fountain |
| Rainbow brush | Paints a musical rainbow or solid marker ink. Under Assets → Party → Rainbow brush, cycle Ink, turn on Eraser and touch the drawing with the tip, or choose Clear drawing. Clear drawing leaves other toys and effects alone. Solid ink lasts for the current visit within the drawing budget. Save on device keeps one portable sketch; Clear drawing never deletes that slot. With empty drawing space, Open ahead places the saved sketch in front of your current view, not at a remembered real-world location. | Over the rainbow: a whole one, where it points |
| Fire poi | Swings from the hand and leaves its trail; the held trigger spins it in time | Fire flower: five petals for eight seconds |
| Confetti cannon | Confetti, and about twice as much on a drop | Ticker tape: it rains from above |
| Bubble fish | Bubbles, each with a note in it. A hand, a sparkler or a poi bursts them; on the page the pointer does | The Whale: one the size of a car, full of small ones |
| Pocket disco | Thrown down by the trigger it opens as a floor of squares, each a note under anybody's feet, and a mirror ball over it. Close a hand at the box to pack it up | Big night: beams, and confetti on the drops |

The butterfly is local to your visit. Putting it away, switching items or leaving the play area clears the flight. Reduced motion steadies its wings and hover path.

Nothing here strobes: a square or a band starts a new flash at most three times a second, and
Reduced flashing and Reduced effects slow and thin all of it. Paint, sparks, bubbles and confetti
live in rings of a fixed size (`ribbons.ts`, `partyFx.ts`), so the oldest goes first and a room
never fills up. What a Quest really makes of them has not been measured.

## Your own floor, walls and tables in AR

The tracked floor supports drops and rebounds by itself. Walls, tables, the couch and the ceiling join in after one press on the
tablet: see [Your own room counts for toys](ar-room.md). A trampoline opens on the floor and bounces virtual toys, never the
player's camera. AR does not change the headset boundary or room geometry.

## They knock into each other

Loose toys, clubs, balls, cats, the boomerang and what a hand holds push and bounce off one another, each with its own weight.
A club set down gently on its foot stands. See [Toys that knock into each other](toy-contact.md), also for how a new toy joins in.

## Horde mode

Only when somebody asks for it, on the tab. What Slim City ever recalled comes back and wants a
refund: Chatterboxes (teeth), Jacks, Gasbags and, every fourth wave, The Smile. Five hearts;
waves come faster and tougher without end. A shot off walls is worth as many times more as it
had walls, up to six, and kills close together build a multiplier. It counts for the weapon it was
started with; what another weapon or a fall off a trampoline does scores nothing. Nobody is hurt: they are toys, and come apart as toys do.

## Leaderboards

Every weapon has a board of its ten best hordes, and the trampoline one of its highest bounces
(what a jetpack adds does not count). They are kept on the device under three letters
(`holodeck.toy-scores.v1`), which are the ones used in the city's games until they are changed.
In a joined room the board that shows is the room's, shared by everybody in it
(`apps/room-service/toyScores.ts`, `toy-scores.json` beside the room). Scores are made in the
browser and taken at its word.

While a horde is on, a double tap on either stick still opens or stows the tablet.

## Adding one

An entry in `packages/toys/items.ts`, a shape in `packages/toys/shapes.ts`, and what its trigger
does as a `Play` (`apps/client/src/toyStage.ts`), named in `toyBox.ts`. Holding, throwing, the
special's bar, the horde and its board come with it. An item says its `shelf`; one that is no weapon
has no board and says its `tips` instead. A `Play` may also have `hold` (every frame in a hand),
`rest` (when it leaves one) and `tips` (the ends of it that can touch something). Its picture is asked for at `/kr-item/<id>.webp`; a party item's
is painted from its own shape (`toyPicture.ts`).

It also needs a line in `REGISTER`, at the foot of `items.ts`: where it works, its group of the
hundred, whether its body is a custom mesh, and its last try on a real headset. The cauldron, the
cards, the targets and the familiars have theirs there too. `npm run toys` prints how many of the
hundred work. `sameAs` marks another look at a toy and `missing` one that is half there; neither
counts. An emulator is never written down as a headset try.

`packages/toys` is rules and shapes only and is tested without a browser (`test/toys.test.ts`,
`test/toy-shapes.test.ts`). Every shape is made in code when the first item is called up: there
are no model files.

## Not there yet

- Every visitor has their own: others in a room do not see an item, its shots, a horde, or what is painted in the air.
- Checked in a browser and an emulated headset only. How they lie in a real hand, and the frame
  rate on a Quest 2 with a full wave, are untried.

### Cartoon wall marks in AR

Once the room counts ([how](ar-room.md)), a direct hit on any of it from the
virtual Laser gun can leave a small, lavender cartoon crack. The tablet labels
the effect as visual only. The drawing stays within the confirmed outline, lasts
six seconds, and never covers, cuts, or changes collision with the physical
surface. The bare floor, parts that are switched off, and hits too close to the edge leave no
mark. Only ten can be visible at a time. Reduced motion skips the fade animation;
Clear all FX, tracking or confirmation loss, and exiting AR remove the marks.
They are never saved, shared, or added to room capture.
