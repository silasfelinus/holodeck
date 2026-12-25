# Hands and bodies that make light (Conductor resonance-worlds t-006, t-008)

Movement is the second thing a music world answers to. It works with music and without, in a headset
and at a desk, through the same registry as everything that follows sound.

| Part | Where |
| --- | --- |
| What somebody does: pure, tested in node | `packages/resonance/motion.ts` |
| At once, on the music's beat, or on a slow beat of its own | `packages/resonance/motionTiming.ts` |
| The seven effects, their costs, and the sums behind their brightness and length | `packages/resonance/motionEffects.ts` |
| Reading hands, controllers, bare hands, or the page's pointer and keys | `apps/client/src/motionBody.ts`, and `bodySamples` in `main.ts` |
| Drawing it | `apps/client/src/motionMagic.ts`, `motionShaders.ts` |

## What a visitor can do

A gamepad holds the same keys: the left trigger is **V**, the top button **B** and up on the cross **N**
([controls](controls.md)).

| Movement | What comes of it | At a desk |
| --- | --- | --- |
| Sweep an arm | A ribbon of light behind that hand | Hold **V** and move the pointer |
| Bring both hands together before the chest | Sparks gather between them for as long as they stay | Hold **B** |
| Throw them apart | A lattice of light flies out, farther the longer they gathered | Let go of **B** |
| Draw a circle, in any plane | A spiral of sparks turns on there; drawn again it grows, the other way about it turns over | Hold **V** and draw one |
| Point (first finger out; with a controller, grip without trigger) | A shoal of small lights goes there | Hold **V** and keep still |
| Keep time with head or arms | Tiles light up over the floor in a wave for each step | Tap **N** in time |
| Walk | Footprints that glow for a while, in the colour of the way they go | Walk |
| Stand still | From two and a half seconds on, everything fades sooner and the place has itself back, in about ten | Let go |

Other visitors within nine metres (the nearest three) and items that are swung leave light too. Each device
works that out from the poses it is sent anyway: nothing more is sent, and nothing about movement is kept.

## Where, and where not

Wherever `motion` is among a world's `controls` ([effect profiles](effect-profiles.md)): the rooms and
[the Abyssal Symphony](abyssal-symphony.md#motion-magic), whose plankton answers too and where only the floor of the hall lights up. It rests where hands have other
work: the city, WizBattle, the hunts, the ward, the Band Stage, an armed walk in the desert, any game that is on, while a film sounds
or the PC's picture shows. One hand rests by itself while it holds or works the tablet, holds an item or a comic, is at a game table, or pulls
as a stick, and for a third of a second after.

## How it looks: the sandbox

**Looks > Sky and music > Music effects > Hands** on the tablet, **Settings > Music effects > Hands and body** on the page:

- **Motion sensitivity** decides how fast a hand has to go: 1.1 metres a second at the 60% everybody begins with, 0.4 at 100%. At 0 nothing is even read.
- **Timing**: on the beat (with music that has a clear one, and otherwise at once), at once, or on a slow inner beat of 66 that needs no music.
- **Colors**: where the hand is, C at the far left to B at the far right and brighter the higher; the chord that sounds; or all twelve notes in turn. All in the world's palette, or the one chosen over it.
- **Size**, **How long it stays** (a flick to ten seconds), **Mirrored** (up to eight times round the visitor), and each effect on or off. Patterns underfoot go by **Dance floor**.

The **Motion sandbox** preset turns the sound's effects off and motion all the way up. No preset changes what
somebody's hands make; saved profiles hold it.

## For a world

Every effect's frame has `motion` beside `sound`:

```ts
rack.mount(FISH_FOLLOW, ({ motion, values }) => {
  const to = aimPoint(motion.me, 4)          // where a finger leads, or null
  for (const mark of motion.marks) if (mark.kind === 'circle') school.ring(mark.at, mark.normal, mark.radius)
})
```

- Signals for `channels`, 0 to 1: `sweep`, `gather`, `spread`, `spin`, `dance`, `point`, `walk`, `still`.
- Events for `fires`: `together`, `apart`, `circle`, `dance-step`, `step`, `point`. They come on the beat for whoever asked for that; `motion.beat` has the phase.
- `motion.me` has both hands, what they gather, and where somebody stands; `motion.others` and `motion.things` the rest.
- `STYLES` in `motionEffects.ts` says how light behaves in a world: its palette, how long it hangs, how it rises and sways. The sea's is there.
- A world turns all of it on by listing `motion`.

## Safety and cost

Reduced effects stops all of it, and reduced flashing lets bursts only swell. However many people clap, two lattices begin at least half a
second apart, and two waves over the floor at least 340 ms. A wave is a narrow band: a test adds up every tile and
holds the floor's whole swing under the 20% of any full-field effect. The lattice is lines, never a filled ball, and everything goes out before it is in somebody's eye.

At most four draws, none while nothing happens: up to 510 sparks that the graphics chip moves, 11 ribbons, four lattices, 271 tiles; about 6,100
triangles, and 38,000 with everything mirrored eight times. Nothing is made before a hand first does something.

## Checked, and not

`test/motion.test.ts` plays written movement with the tremble of a hand: every gesture, and what must not be taken for one (waving, conducting,
reaching, a walk's swinging arms, turning, teleporting, snap turns, lost tracking). The browser smoke gathers, throws and sweeps on the page. The drawing was looked at
through a WebGL renderer without a browser.

Not tried: a physical headset, its frame rate, how readily real arms and bare hands are understood, and movement recorded from a person.
