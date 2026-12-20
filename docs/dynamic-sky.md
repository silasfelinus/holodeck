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

Not yet measured on a physical Quest 2 or Quest 3.
