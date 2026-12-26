# How the Abyssal Symphony hears music (Conductor resonance-worlds t-010)

Seventeen effects are on the [Resonance Engine](resonance-engine.md)'s registry while somebody is inside (Conductor t-010).
`packages/abyssal/effects.ts` declares them, `hearing.ts` beside it works out what each one does, in plain numbers that
node can test, and `AbyssPaint.hear` gives those to the shaders. All of them move or light what is drawn already.

| In the music | In the sea |
| --- | --- |
| Sub-bass | Kelp, corals and drifting light lean over in one long swell |
| Each bass note or kick drum | A ring of light runs out over the sand from the shell and lifts what grows there; another runs out over the skin of the water overhead |
| Voices, guitars, the middle | The gardens dance from side to side, in time once the tempo is sure |
| The beat | Jellyfish close their bells together and light up |
| Notes sounding now | Each lights its own pillar, and its pipe of the organ |
| Notes held in the chord | Corals light all over the gardens, each for one note |
| Cymbals and strings | Plankton glitters, and the tips of the corals with it |
| That there is music at all | The day draws in over some seconds, and what gives light of its own comes out: corals, meadows, patches of the sand. In silence it is day again |
| The melody | The first of eight squid takes the colour of the leading note, and it runs down the wedge from one to the next. Three schools of fish come to their stages and swim figures: ribbon, ring, ball, spiral, star or eight. The leading note chooses figure and colour (`figureOf`), one school after another. The ribbon rises and falls with the tune |
| The tempo | Mantas beat their wings once in four beats, lit along the edge; at each new part of the song they loop the loop |
| Parts of the song | Light wakes in the seams of one ruin and moves on: hall, arch, organ, hall, arch, temple |
| Snares and struck chords | Bubbles leave the feet of two pillars, one left and one right, and the squid overhead jet off |
| A long rise | All the plankton streams upward and grows brighter |
| A drop | A ball of light bursts from the shell through water, stone and plankton, and the fish scatter |
| The harmony | The far water takes on the colour of the song, no lighter and no darker by it |
| How big it is | Daylight opens: its shafts grow wide, and the net of light on the sand a little brighter |
| Silence | Rest: one slow light goes round the pillars, plankton and corals breathe as one, the fish string out on their rounds |

Over all of it is [the sky show](sky-show.md), which every music world has.

While music plays, what is not being played burns low, so that what is stands out.

[Effect profiles](effect-profiles.md) steer it: bass, particles, creatures, movement and colors. **Ambient** has the notes, the colours
and the fish with nothing that strikes. **Immersive** has all of it. **Rave** (visual intensity over 80%) adds that all three
schools change figure together, two ruins stay awake at once and the rings are brighter. Reduced flashing takes out rings, bubbles and the ball
of light, and everything else only swells. With effects off, or none allowed by the device, the sea is at rest.

The sounds of the sea and of the pieces are made in the page (`abyssSound.ts`), and the sea all but stops when music plays.
[Motion magic](abyssal-symphony.md#motion-magic) adds local hand effects alongside these music effects. Now and then something larger comes: [the Leviathan and two more](abyssal-wonders.md).
