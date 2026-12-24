# The Abyssal Symphony (Conductor resonance-worlds t-009)

Owner design 2026-12-24: "An underwater sanctuary filled with bioluminescent coral, giant jellyfish,
manta rays, luminous plankton and submerged ruins", to be "enjoyable even when you're sitting still and
listening to an album". It is the first of the Resonance Worlds and the pattern for the others. This is its
opening: the place, what lives there, how one gets about and the way in. It is alive with no music.

## Getting in

- **On foot:** the sluice at the end of Slag Causeway, south of the cemetery (`packages/superfamous/sluice.ts`).
  A brass ring stands open in the last wall of the city's drains, with the sea upright in it. Walk in. The stone
  ring behind you leads back out (`through()` of `packages/wasteland/rift.ts`, as in Zuzu's accident).
- **From a list:** The Abyssal Symphony on the page's Places, on the tablet's Places tab, on the city's ring of
  signs and on its deck. `?start=abyssal` in the page's address starts there.

It is a space of its own (`ABYSS_SPACE` in `spaceLayout.ts`, zone `abyssal`). Nothing in it is shared with a room yet.

## Being there

| | Page | Headset |
| --- | --- | --- |
| Go | W A S D, the way one looks; Shift is faster; a tap on the ground | The walking stick, the way one looks; or teleport along the ground |
| Up, down | Space or E, C or Q | A, or look up or down and push the stick |
| Use something | Click it | Point and press, or touch it |

Nobody sinks: whoever lets go hangs where they are, and close to the ground they walk (`packages/abyssal/swim.ts`).
Gentle comfort takes the glide away. Three shells to sit in: on the steps of the hall, in the temple up the
west slope, and at the edge of the drop-off.

## What is there

`packages/abyssal/plan.ts` is the layout, in metres: a round hall of twelve pillars, one for each note; a path from
the ring; a temple; an organ of basalt pipes; a broken arch, and then deep water with lit needles of rock far down.
Gardens grow round it by seed, so they are the same for everybody. `life.ts` has the mantas, turtles, schools and
jellyfish and where each is at any second; `shapes.ts` makes every mesh.

Six pieces were modelled for it (Kind Robots, `public/holodeck/sets/abyssal-symphony`), and come the way every set
does, checked by digest (`roomSet.ts`, `packages/abyssal/model.ts`, `abyssModels.ts`). Until they are here, and
beyond 20 m, plain shapes of the same size stand in.

| Piece | Does now |
| --- | --- |
| Seashell console, middle of the hall | Is the [music player](music-player.md) ([in a world](world-player.md)): its three crystals are back, play and on, the cover lies in its hollow, and the rest rises over it as a sheet of light for whoever is within 3 m, sits on the steps or presses the shell |
| Giant clam | Opens on its pearl, and shuts |
| Conch | Calls; the pillar of A answers |
| Singing coral | Five tubes, a pentatonic run. Each lights the pillar of its note |
| Drowned bell | Swings and rings |
| Pearl lantern | Comes along at one's side, and lights what is near. Again, and it stays there |

## Music

Sixteen effects are on the [Resonance Engine](resonance-engine.md)'s registry while somebody is inside (Conductor t-010).
`packages/abyssal/effects.ts` declares them, `hearing.ts` beside it works out what each one does, in plain numbers that
node can test, and `AbyssPaint.hear` gives those to the shaders. All of them move or light what is drawn already.

| In the music | In the sea |
| --- | --- |
| Sub-bass | Kelp, corals and drifting light lean over in one long swell |
| Each bass note or kick drum | A ring of light runs out over the sand from the shell and lifts what grows there |
| Voices, guitars, the middle | The gardens dance from side to side, in time once the tempo is sure |
| The beat | Jellyfish close their bells together and light up |
| Notes sounding now | Each lights its own pillar, and its pipe of the organ |
| Notes held in the chord | Corals light all over the gardens, each for one note |
| Cymbals and strings | Plankton glitters |
| The melody | Three schools of fish come to their stages and swim figures: ribbon, ring, ball, spiral, star or eight. The leading note chooses figure and colour (`figureOf`), one school after another. The ribbon rises and falls with the tune |
| The tempo | Mantas beat their wings once in four beats, lit along the edge; at each new part of the song they loop the loop |
| Parts of the song | Light wakes in the seams of one ruin and moves on: hall, arch, organ, hall, arch, temple |
| Snares and struck chords | A puff of bubbles leaves the foot of a pillar, left and right by turns |
| A long rise | All the plankton streams upward and grows brighter |
| A drop | A ball of light bursts from the shell through water, stone and plankton, and the fish scatter |
| The harmony | The far water takes on the colour of the song, no lighter and no darker by it |
| How big it is | Daylight opens: its shafts grow wide, and the net of light on the sand a little brighter |
| Silence | Rest: one slow light goes round the pillars, plankton and corals breathe as one, the fish string out on their rounds |

While music plays, what is not being played burns low, so that what is stands out.

[Effect profiles](effect-profiles.md) steer it: bass, particles, creatures, movement and colors. **Ambient** has the notes, the colours
and the fish with nothing that strikes. **Immersive** has all of it. **Rave** (visual intensity over 80%) adds that all three
schools change figure together, two ruins stay awake at once and the rings are brighter. Reduced flashing takes out rings, bubbles and the ball
of light, and everything else only swells. With effects off, or none allowed by the device, the sea is at rest.

The sounds of the sea and of the pieces are made in the page (`abyssSound.ts`), and the sea all but stops when music plays.
What hands do is t-011, and the Leviathan t-012.

## What it may cost

`BUDGET` in `packages/abyssal/detail.ts`, for a Quest 2 with everything in view: 90 draws, 290,000 triangles, 2,300
drifting specks. No live lights, shadows, reflections or screen passes; one small texture made in the page and one
1,024 px picture for each piece. `DetailKeeper` takes specks, shafts, fish and outer growth away in four steps when
frames come late and gives them back once there has been room for a while. The fixed foveation that WizBattle uses is on here too.

Widest view measured in a software renderer: 66 draws, 284,000 triangles, and 2,520 more since the plankton grew thicker. **Not measured on a physical headset.**

## Evidence

`test/abyssal.test.ts`: the way in both ways, that everything can be walked or swum to and nobody leaves the water,
that seats and arrival are clear, the clearance of what swims, the budget, the detail steps, the effects in silence
and in sound, and the reader of the models. `test/abyssal-hears.test.ts` gives each part of the music to the sea by itself and looks that only its own
answer comes, plays it an original piece in all three presets, and checks reduced flashing, the figures' room and the loops.
A film of 73 seconds, drawn in software in all three presets, had more than three flashes a second in half a percent of the picture at most
(WCAG 2.2 allows them in a quarter of the middle of the view). `apps/client/tests/abyssal.mjs` goes in, up, down, out and in on the page
and in an emulated Quest.
