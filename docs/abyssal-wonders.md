# Rare events of the Abyssal Symphony (Conductor resonance-worlds t-012)

Owner design 2026-12-24: "Some events should feel genuinely special rather than being constant visual noise", with
"cooldowns, musical prerequisites and configurable rarity. They should not happen predictably during every song."

| Event | What somebody sees | What it waits for | Lasts |
| --- | --- | --- | --- |
| **The Leviathan** | A whale 34 m long rises out of the deep past the arch with its lights on, swims over whoever is there and up into the light behind them. Twelve lines along its throat play the notes, one each. Fish, jellyfish, mantas and turtles give way, its shadow crosses the hall, and glowing plankton snows from it | A long rise to its top (`crescendo`, or `build` held for two seconds), or a quiet passage grown to the full height of the song | 73 s, 49 of them the whale |
| **The great spiral** | All three schools and the plankton wind round the hall in one spiral, inside the pillars and out over the lintels | A drop with a beat under it, or a sure beat that has gone on for 40 seconds | 52 s |
| **The coral moon** | Night falls in the water, a moon comes up behind the arch, a wave of light goes out over the beds, and every coral lets its pearls go | A hush with clear notes after something loud, or 45 seconds of notes with no beat | 84 s |

## When they come

`RareDirector` (`packages/resonance/rare.ts`) is for every world. A world declares its events as data:

```ts
export const LEVIATHAN = defineRare({
  id: 'abyss-leviathan', label: '...', follows: '...',
  moments: [{ on: ['crescendo'], now: { least: { active: 0.8 }, seconds: 0 } }, /* or another moment that would do */],
  chance: 0.25, lasts: 73, cooldown: 1200,
})
const began = director.update(sound, deltaMs, often, id => mayCome(id))   // once a frame; director.running says what is on
```

- A **moment** is signals held between bounds for some seconds, an event of the engine, what went before, or all of these.
- Each moment that would do draws **lots**: one in four, one in seven and one in five. One that passes without it makes the next
  8 in a hundred likelier. One draw for each event in a minute.
- **Cooldowns:** 20 minutes for the whale and 18 for the others, from the end of one to the next of its kind; five minutes between
  any two; and none in the first minute of music. They stand still while somebody is elsewhere, and start afresh with the page.
- **The conch calls.** Blown in the last five minutes, the next moment that would do is certain. It hurries no cooldown.
- `often` is 0 for never, 0.5 as declared, 1 for twice as likely. Here it is 0.5 while effects follow the music; the
  control for it, and cooldowns that outlast the page, are t-023. `begin(id, seed)` starts one that somebody else's page has begun (t-024).

An event outlives the music that called it. With effects turned off it fades within two seconds, and with Creatures at 0
only the moon comes. Reduced flashing leaves out drops, so the spiral comes there with a long beat.

## How they are made

`packages/abyssal/wonders.ts` says how much there is of each at any second, `leviathan.ts` is the whale's shape, way and
back. Both are plain sums of the event's age, tested in node. `apps/client/src/abyssWonders.ts` draws the whale, bent
along twelve points of its back in the vertex shader; the rest happens in `abyssShaders.ts` to what is there already:
each drifting speck leaves its place, dark for a moment, and is a speck of the spiral, snow from the whale or the pearl of
a coral of its own (`bed`).

It steers for whoever is there, as far as the hall goes, and always passes at least six metres from their eyes when they
stay where they were. Its shader is made while the world is built, so its first frame is no late one. Controllers hum as it goes over.

**Cost:** one draw and 2,552 triangles while the whale is there, and nothing otherwise. With it the widest view comes to
about 289,100 of 290,000 triangles, the sisters and their booth not counted ([they are over it](abyssal-symphony.md) where they are in view).

## Evidence

`test/rare-events.test.ts` plays an album of eleven songs, as signals, sixty times over: two to four events in forty-two
minutes, never two at once or one inside its cooldown, no event in any one song more than two times in three. It plays
an original piece through the real engine, where the rise calls the whale and the hush the moon; and it checks the
whale's way against ground, arch, lintels and eight places to be.

Films drawn in software: of any ten degrees of the view at most 15 in a hundred change by a
tenth of full light more than three times in a second, and that only while flying through the fish. WCAG 2.2 allows 25.

**Not tested:** a physical headset, frame time on a Quest 2, and commercial recordings, so how often a real album has these
moments in it is not known.
