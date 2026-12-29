# Rare events, everywhere (Conductor resonance-worlds t-012, t-023)

Something large that happens in a music world now and then, when the music gives it a reason, and never on order. Owner
design 2026-12-24: "Some events should feel genuinely special rather than being constant visual noise", with "cooldowns,
musical prerequisites and configurable rarity. They should not happen predictably during every song."

| World | Its three |
| --- | --- |
| [The Abyssal Symphony](abyssal-wonders.md) | The Leviathan, the great spiral, the coral moon |
| [The Faerie Frequency](faerie-frequency.md) | The Fairy Gathering, the Lantern Migration, the Grove Wakes |
| [Neon Neko Underground](neon-neko.md) | The Neon Cat God, Nine lives, the city dreams |
| [Nuclear Sunset](nuclear-sunset.md) | The green flash, Nana, the grunion run |

The Dream Theatre has none on purpose: it is the one to sit still in.

| Part | Where |
| --- | --- |
| Moments, lots, one at a time | `packages/resonance/rare.ts` (`RareDirector`, one for each world) |
| What all of them remember together | `packages/resonance/rareCalendar.ts`, one for each device: `apps/client/src/rareCalendar.ts` |
| Never to often | `packages/resonance/rarity.ts`, and `rare` in [the settings](effect-profiles.md) |

## How often

**Rare events** is on the tablet under Effects > Saved, more, and on the page under Settings > Music effects, in
every world that has any. It is for a person, as reduced flashing is: chosen in one world, it holds in all of them, and no
preset, reset or saved profile changes it.

| | A moment is the one | Cooldowns and rests | In 42 minutes of made-up songs |
| --- | --- | --- | --- |
| never | not by itself | | 0 |
| seldom | 0.4 times as likely | twice as long | about 2 |
| now and then (as they are declared) | one in three to one in seven | 18 to 20 minutes for the same one, 5 between any two | about 3 or 4 |
| often | 2.2 times as likely | under half: 8 or 9 minutes, and just over 2 | about 6 |

Whoever chooses never in the middle of one sees it fade in about two seconds.

## When one comes

- A **moment** is signals held between bounds for some seconds, an event of the engine, what went before, or all of these.
- Each moment that would do draws **lots**. One that passes without it makes the next 8 in a hundred likelier. One draw for each event in a minute.
- **None in the first minute** of music in a world.
- **Cooldowns are shared.** A whale in the ocean is followed by no Cat God a minute later in the club. They are kept in this browser
  and go on by the clock while the page is closed. An event that somebody closes the page on counts as seen.
- **Not the same place twice running.** Where in a song an event began is remembered for the last 200 songs. For 30 seconds on either side of
  it nothing rare comes the next time that place is heard, in any world; heard through without one, it is free again the time after. A song
  that is skipped before it gets there, or wound back, has not been heard there. Songs are kept as short sums and not by name.
  The band's own playing is new each time and has no places.

**Asked for.** The conch and the lucky cat make the next moment that would do certain, for five minutes, whatever is chosen, never included.
They hurry no cooldown and change no rule about places. The altar's **Call the fairies** begins a Gathering at once, once a visit.

**With company.** When somebody plays [for the room](visiting-together.md), one person in each world draws the lots for all, with their own rarity and cooldowns.

## The calmer versions

With **Reduced flashing** on, an event waits for the same music, drops included, and then comes in a version of its own. With **Reduced effects**
on, which stops everything else that follows sound, rare events still hear the music and come this way; choose never for none. No light in one
follows a beat, nothing that fills the view changes by more than two hundredths in a twentieth of a second, and controllers stay still.

| Event | Its calmer version |
| --- | --- |
| The Leviathan | It passes beside the hall and high up, at least 20 m from anybody. No shadow, no snow, and nothing flees |
| The great spiral | Slow to form, and turns at a fifth of its pace |
| The coral moon | A lighter night that takes 20 seconds to fall, and fewer pearls |
| The Fairy Gathering | Six in ten of the lights. They hardly turn, make no tower, and open slowly as the flower |
| The Lantern Migration | Softer lanterns, and nobody rocks from foot to foot |
| The Grove Wakes | Light takes 16 seconds to climb the trees, to six tenths; no petals fall |
| The Neon Cat God | It comes out of the dark where it stands, looks round, and holds up a paw. No wave of light, no wink |
| Nine lives | Nobody runs: nine stars come out one after another, and lines join them to a cat |
| The city dreams | The lights take 20 seconds to go down, and not all the way |

## For a new world

```ts
export const LEVIATHAN = defineRare({
  id: 'abyss-leviathan', label: '...', follows: '...',
  moments: [{ on: ['crescendo'], now: { least: { active: 0.8 }, seconds: 0 } }, /* or another moment that would do */],
  chance: 0.25, lasts: 73, cooldown: 1200,
})
rack.mount(defineEffect({ whenReduced: true, /* ... */ }), ({ heard, profile, deltaMs }) => {
  const began = director.update(heard, deltaMs, rareWish(profile), id => mayCome(id))
  // director.running: what is on. director.gentle: whether it is the calmer version. director.wanted: 1, or 0 to let it fade.
})
```

Give the director the page's calendar, list `rare` in the world's `controls`, and draw a calmer version of each event. `heard` is the sound before
reduced flashing takes anything out of it: it is for deciding when, and never for light. `begin(id, seed, age)` starts one that somebody else's page has begun (t-024).

## What counts as a drop

The engine's own `drop` is a sudden leap in loudness. A dance track's rise is loud already, so of eight made here, with gaps from none to
two seconds before the drop, it hears one. The Neon Cat God therefore also takes the lowest octave (`sub`) coming back in full after five seconds of
nothing there, with the whole song at its height. So it hears seven of the eight, within a second, and nothing in fifteen songs and
old tunes that have no drop. The engine itself is as it was, so whatever else follows `drop` still misses most of them.

## Evidence

`test/rare-everywhere.test.ts` plays an album twenty-four times over in every world at every setting, repeats songs, closes and opens
the page, and compares all nine calmer versions with the full ones. `test/rare-events.test.ts` has the director and the ocean's three.
All eighteen have been drawn in software and looked at.

**Not tested:** a physical headset, and commercial recordings, so how often a real album has these moments in it is not known. Cooldowns
are kept on each device, so a headset does not know what a desk has seen.
