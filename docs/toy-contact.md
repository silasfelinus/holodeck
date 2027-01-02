# Toys that knock into each other

Loose toys, juggling props, superballs, flying and walking cats, the boomerang and whatever a hand holds push, roll and
bounce off one another (Conductor holodeck/t-243). Nobody has to ask for it: what comes out of the toy box takes part.

Things to try: put a club down gently on its foot and it stands, so a few of them are bowling pins; bat a superball
with a held club; tap two held clubs together; roll a juggling ball past a cat on its way home.

## How it works

Each frame the toys move by their own rules against the room (`World.trace` and `under`, unchanged). Then
`packages/toys/contact.ts` looks at who met whom on the way, puts both where they met and shares the speed out by weight.
A fast ball cannot step over a thin club. What lies still asks for nothing until something reaches it.

| File | Holds |
| --- | --- |
| `packages/toys/stuff.ts` | Weight, bounce, grip on the floor and sound of each toy. Unlisted toys are middling plastic. |
| `packages/toys/contact.ts` | `Solid` (one round end, or two for a long thing), and `Contacts.step`. |
| `packages/toys/rods.ts` | Long things: turning over, standing, wobbling, falling, lying down. |
| `packages/toys/lying.ts` | A toy somebody let go of, round or long. |

## How a toy joins in

- **It is an item in `items.ts` and is dropped or thrown:** it already takes part. Give it a line in `stuff.ts`, and one in
  `LONG` (`rods.ts`) if it is long.
- **It leaves things about of its own** (surprises, balls, creatures): give its `Play` a `solids()` that returns one `Solid`
  for each, after `step` has moved them. Return the same object every frame for the same thing, with `ends[0].at` and
  `ends[0].v` set to where it is now. When something touches it, `met` is called with the new `at` and `v` already in
  `ends`: copy them back. `round(at, v, radius, weight, { springs, voice, met })` makes one. Or make it with `lie()` and call
  `move()` each frame, and falling, rolling and coming to rest come with it.
- **It is not in the toy box** (cards, a cauldron, a familiar): hand the same kind of `Solid` to `ToyScene.solids` in `main.ts`.
- `firm: true` pushes and is not pushed: a hand, a path of its own, an animal on its feet.
- `kin`: two with the same word never touch each other.
- `ToyBox.solids` is everything that was about in the last frame, for somebody who wants to look at it or chase it.

Sound and the pulse in the hand are the toy box's: one of each for a touch, none for a lean.

## Limits and cost

Twelve loose toys and the chosen number of superballs, as before. In Node on a cloud machine on 2027-01-01 PT, the toys' own
falling and the whole contact step took a median of 0.03 ms and 0.08 ms at the 95th percentile with 12 loose toys, 24
balls and 9 cats at once, and 0.002 ms with 12 toys at rest. That is arithmetic on a desktop processor, not a Quest 2.

The middle of a long toy meets other toys, but only its two ends meet the room, so a club can hang a little way through the
edge of a table. Toys do not touch a trampoline's frame, only its canvas. Nobody else in a room sees your toys yet.
