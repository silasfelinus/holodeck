# Dynamic skies (Conductor holodeck t-105)

The launch hub and every room show a living sky instead of a flat background
colour. The room's `environment.background` colour is still there underneath:
it shows whenever the sky is switched off, is still compiling, cannot run on a
device, or comes from a newer contract than the client understands.

## Skies

Eight skies, each its own pattern in one fragment shader (`apps/client/src/skyShader.ts`),
not a recolour of another:

| Calm | Psychedelic |
| --- | --- |
| Day with drifting clouds | Kaleidoscope |
| Sunset | Liquid plasma |
| Starfield and two moons | Tunnel |
| Aurora | Fractal bloom |

Every sky drifts and evolves by itself with no sound. All motion stays in the
sky: below the horizon each one settles into a still haze tinted by the room's
background colour, so the floor and horizon stay steady. There is no camera
shake, tilt or whole-world motion.

## Where it is set

- **Each person** (Settings > Sky and music effects on desktop, Tablet > Looks >
  Sky and music in VR): pick any sky, follow the room's sky, turn reduced effects
  on or off (default: follow the system's reduced-motion setting), or switch sky
  effects off entirely with one press. These choices stay in this browser
  (`localStorage` key `holodeck.sky`) and never change the room.
- **The room owner**: "Make this the room's sky" saves the sky they are looking
  at as the room's default. The room service accepts this only from the owner,
  as a new room revision (`{ type: 'sky', baseRevision, sky }`), so it has the
  usual history and rollback.
- A room without a saved sky gets a calm one picked from its background colour
  (light: day, middling: sunset, dark: starfield). The hub uses the day sky.

## Room contract

`environment.sky` is optional and additive in scene-protocol v1
(`packages/scene-protocol/sky.ts`):

```json
{ "version": 1, "preset": "aurora", "seed": 42, "reactive": true, "intensity": 0.6,
  "follow": { "music": true, "video": false } }
```

Rooms saved without it load unchanged. A sky with a newer `version` is dropped
by older clients and services, which show the background colour instead of
refusing the room. Only the look is stored; nothing about audio is.

Every client in a room computes the same sky from the room `seed` and the
clock, so the sky never travels over the network.

## Music pulse

Whatever is audibly playing and followed drives the sky and the room: the
music player, the jukebox and private music, and (when the room or the person
asks for it) film and shared video sound. Live voices never drive it. Each
client analyses its own sound with the [Resonance Engine](resonance-engine.md),
which every music effect in Holodeck runs on. Once the tempo is steady, beats are
predicted, so pulses land on the beat rather than just after it.

What pulses:

- **Sky**: pattern speed, colour, cloud and ray lighting and bloom follow the
  bands and beats. The song colours it: a psychedelic sky starts from the song's main colour and
  turns towards the mix of the chord sounding now. In the calm ones the chord lights the clouds or
  the river of stars and the song's second colour lies in their shade, and each of the aurora's
  three curtains takes one note of the chord. Each
  new section of the music and each drop (music suddenly much louder) moves the
  pattern further. When the sound stops, the sky eases back to its calm drift over
  a few seconds.
- **Lights**: the room's ambient light swings with the same capped brightness, at half size.
- **Glowing trim**: the hub's glow and doorway accents and the media station's frame.
- **Floor ripples**: a flower of light spreads out across the floor from you on strong beats: twelve petals, one a note, in the song's own shape, with the notes sounding now bright. See [colours](resonance-engine.md#colours-resonance-worlds-t-007).

Where the shared media element already has its spatial Web Audio graph, the
analyser hangs off that graph; otherwise it listens through `captureStream()`
in an analysis-only audio context that is never connected to the speakers.
Either way the sound keeps one playback route. Browsers without
`captureStream()` (Safari, and Firefox, whose `mozCaptureStream` would take the
sound off the speakers, so it is not used) show the calm sky without pulses
unless spatial audio is on. No audio or analysis data is sent to the room
service or kept anywhere.

For shared playback, everyone in the room hears the same sound at the same
shared playback position, and the sky's seed, clock and section changes (every 24
seconds) come from the room seed and that position, so everyone sees the same sky and
pulses. Private playback reacts only for the person listening, and its sections are
the ones heard in the music.

### Controls

How strongly the room follows sound, its bass response, pace, floor rings and colors, and whether it
follows sound at all, are a person's [effect profile](effect-profiles.md): **Looks > Sky and music >
Music effects** on the tablet, **Settings > Music effects** on the page. The sky's own settings
(Settings > Sky and what it listens to; on the tablet, the second page of Music effects) keep:

- **Follows / Listens to**: music, films, both or nothing.
- **Beat offset**: from -250 to +250 ms in 10 ms steps; positive makes pulses
  land later. Once the tempo is steady, negative values make them land earlier.

The room owner's "Make this the room's sky" also saves pulse on or off,
strength and what it follows as the room's defaults; a new room follows music
but not film sound. Whoever has chosen nothing gets the room's.

### Comfort and safety

- A hard limit of three full-field flashes a second at every strength
  (`FlashGuard`): a beat that would be the fourth inside one second is held
  below the flash level.
- The sky's brightness swing is capped at 20% at full strength, and the lights at 10%.
- Reduced effects (on, off, or following the system's reduced-motion setting)
  stops all reaction to sound and slows the drift; the psychedelic skies slow most.
- No camera shake, horizon tilt or whole-world motion; movement stays in the sky
  and the effects.
- One press turns everything off (Sky effects: off).
- The in-VR help card says that skies move and can pulse with sound, and where to
  turn them down or off.

## Performance

The shader is drawn into a small equirectangular texture that a 2,304-triangle
dome shows, so its cost is the texture size times how often it is redrawn, not
the headset's resolution. There is no full-screen post-processing pass. A
headset starts at 1024 × 512 redrawn every second frame and never climbs above
that; a desktop starts at 1024 × 512 every frame and may climb to 2048 × 1024.
If the frame rate stays under 90% of the target (72 FPS in a headset) for a
second and a half, the sky steps down a level; under 60% for a second, it drops
two levels at once. The lightest level is 256 × 128 redrawn every sixth frame.
It climbs back only after twenty smooth seconds, never above a step that has
already proved too heavy. The sky starts drawing once the page has loaded.

The pulse adds one frequency read of 1,024 values a frame, one of 4,096 values about
twenty times a second, three ring meshes and a handful of material colour changes.

Not yet measured on a physical Quest 2 or Quest 3: the 72 FPS floor with music
and the heaviest sky at full strength, and the beat-to-visual offset (target
under 50 ms; the model alone is within 35 ms of each click on a synthetic click
track) still need a headset.
