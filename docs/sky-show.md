# The sky show, and things to bat about (Conductor resonance-worlds t-030)

Silas, after his first visit in a headset: "Every room need more interactibles and every room needs
more vibrant and expressive audio responses. The sky often feels underutilized". This is the part
that all the music worlds share: something overhead that answers the song, a light of one's own to
send up there, and floating things to hit. The [Abyssal Symphony](abyssal-symphony.md) has it first.

## Six acts

| Act | Follows | In the sea, for one |
| --- | --- | --- |
| Veils | The chord: each fold is one note, and climbs as it sounds | Curtains of light under the waves |
| Rings | Kick drums and bass notes | Rings run out under the surface |
| Blooms | Snares and struck chords, one now and then; a volley for a drop, a crescendo or a new part | Pearls draw jellyfish, starfish, seahorses and rays |
| Stars | Cymbals and everything high; each has a note of its own | Lights glimmer high up |
| Line | The melody, drawn as it goes up and down | A ribbon of light |
| Comets | Each new note of the melody | Something quick darts past |

Two or three lead in each part of a song (`PROGRAMMES`) and the others stay behind, so an album
never looks like one long firework. With no music there is a faint, still sky.

**A light of one's own.** Point up (more than about 20 degrees) and press at nothing else: a light leaves the hand and opens
overhead in a figure and a note that fits the chord. It hangs there for 45 seconds and lights when
its note is played. Five at most; the oldest makes room. A press lower down does what it always did.

**Floaters.** Bubbles, dandelion puffs, balls of light or balloons at the height of a hand. A hand
or a trigger bats them, and each blow sounds in tune with the song. One hit hard and upward sails
off and opens in the sky.

## In another world

`SKY_STYLES` already has a row for each of the four: what the veils are made of, what a spark is, the
figures, the heights and the words. Change your row, not the show.

```ts
this.sky = new SkyShowMesh(scene, root, home, SKY_STYLES.faerie, worldColor, order)
this.puffs = new FloaterMesh(scene, root, home, 'faerie', { look: 'puff', many: 14, … }, worldColor, order)
floaters.onOpen = (at, note) => sky.show.hang(at, note)   // from there into the sky
floaters.onHit = (at, note, hard, side) => { /* the world's own sound, and the hand */ }
show.onSend = …; show.onOpen = …                            // sounds, too
```

- `sky.listen(rack, on)` beside the world's own effects; `sky.update(deltaMs, eyes, look, pace)` and
  `floaters.step(deltaMs, eyes, sound, pace)`, then `mesh.draw(…)`, each frame. All places are the world's own metres.
- `sky.detail(0…3)` and `floaters.many` on the world's own levels of detail; `light(showLight)` when a
  [theatre screen](theatre-screens.md) hangs there, so that the show keeps clear of the picture.
- `floaters.poke(from, way, side)` for a trigger, last among what a press can mean, and then
  `sky.show.launch(from, way)`. `floaters.touch(hands, seconds)` for hands.
- `inTune(harmony, turn)` gives a note that fits what is playing, for anything somebody can strike.
- `broken()` names the paint when a graphics chip refuses it.

It uses the world's one `WorldColor`, so somebody's own palette holds up there as well.

## Louder answers everywhere

Two things under every world changed with it, and need nothing from a world:

- **The ears.** Records mastered to be loud never left the top tenth of the scale, so bass, middle and
  treble stood at 0.95 to 1 all song long and nothing seemed to answer. Each is now measured between
  the quietest and the loudest it has lately been. On a made-up loud record the low end swings five
  times as far each second as it did, and the middle twelve times.
- **What a setting gives** (`reach`). Immersive, where everybody starts, stands at 75%; that now gives
  86% of a world. Ambient stays where it was, 0 is still nothing and 100% still everything.

## What it costs, and what holds it back

The show is one mesh, one draw and about 2,900 triangles; floaters are one draw and two triangles
each. Nothing but numbers goes to the graphics chip each frame. On slower levels whole veils, stars and blooms are left out.

Vivid is not strobing: note light rises at most three times a second, rings keep 0.7 s apart, blooms
0.42 s and comets 0.85 s, and each is dim over most of the view. **Reduced flashing** lets levels only
swell and sends one bloom where there would be a volley. **Reduced effects** keeps the still sky; a
light somebody sends up themselves still opens.
In drawn frames of the sea at Immersive no patch of the picture flashed more than three times a second.

`test/sky-show.test.ts` plays it songs. The browser tour sends up a light by trigger and bats a bubble
by trigger and by hand. No real headset has been tried yet.
