# Effect profiles (Conductor resonance-worlds t-004)

How one person likes the music effects: four presets, the settings behind them, undo, and profiles
saved under a name. Each music world has one current set for each person.

| Part | Where |
| --- | --- |
| Presets, settings, worlds and checks. Pure, tested in node | `packages/resonance/profiles.ts` |
| The account's file on the room service (`/account/effect-profiles`) | `packages/resonance/profile-store.ts` |
| Current settings, undo, saving, two devices at once | `apps/client/src/effectProfiles.ts` |
| The tablet's pages | `apps/client/src/effectsTablet.ts` |
| The same on the page, with sliders and typed names | `apps/client/src/effectsPanel.ts` |

## Where it is

- **Tablet**, in the headset and beside the picture: the **Effects** tab. The first page
  has the presets and the controls, **Hands** how the light of [hands and bodies](motion-magic.md) looks, and the last the saved profiles and what is listened to. The
  strength alone, and a music world's screen, are on the **Media** tab too, beside what plays.
- **Page:** Settings > Music effects.

## Presets

| | Intensity | Bass | Motion | Particles | Creatures | Movement | Dance floor | Colors | DJs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ambient relaxation | 35% | 30% | 40% | 40% | 50% | 30% | 0% | its own | nobody |
| Immersive listening | 75% | 80% | 60% | 65% | 70% | 50% | 70% | its own | both |
| Full psychedelic rave | 100% | 100% | 90% | 100% | 100% | 90% | 100% | rainbow | both |
| Motion sandbox | 80% | 80% | 100% | 80% | 40% | 30% | 100% | rainbow | nobody, and no reaction to sound |

A preset leaves five things as they are: getting about, the theatre screen and how it hangs, how often [rare events](rare-events.md) come, reduced flashing and what somebody's [hands make](motion-magic.md). Movement
50% is a world's own pace, 100% twice that. A strength above the middle gives a little more than its number and one below a little less (`reach`:
30% gives 28, 75% gives 86). Somebody who has chosen nothing gets Immersive listening, as strong
as the room or the world is set to; **Reset** goes back there.

## Adding a world

One entry in `EFFECT_WORLDS`:

```ts
{ id: 'abyssal', label: 'The Abyssal Symphony', zones: ['abyssal'], own: { music: true, intensity: 0.75 },
  controls: ['bass', 'particles', 'creatures', 'movement', 'palette', 'djs'] }
```

`controls` lists what does something there now, and only that is shown. Visual intensity, Reacts to sound and
Reduced flashing are shown everywhere, because the rack answers to them. Motion sandbox, and the Hands page, are there once `motion` is listed.
The world's effects read the rest from their frame:

- `profile.settings.particles`, `.creatures`, `.motion`, `.dance`: 0 to 1, where 1 is all the world's budget allows.
- `paceOf(profile.settings, reduced)`: how fast things move by themselves, 1 being the world's own pace.
- `paletteFor(profile.settings, OWN_PALETTE)`: the world's palette, or the one chosen over it.
- `djsFor(profile.settings, mature)`: who stands at the desk. Sabrina only for accounts that allow mature content.
- `profile.settings.screen`: see [theatre screens](theatre-screens.md), which a world gets with `screens` in its entry.
- `rareWish(profile)`: what somebody wants of [rare events](rare-events.md), for a world that lists `rare`.
- `profile.settings.locomotion`.

Intensity and bass response are already in every channel. The room service needs no change for a new world.

## Reduced flashing

It belongs to the person: on in one world is on in all of them, new ones included. No preset, reset or saved
profile switches it off. It takes every beat, strike and drop out of what effects hear and lets the bands only
swell, on top of the limits in [the engine](resonance-engine.md#safety), which hold at every setting. Reduced
effects, on the Sky page, is the device's own switch and stops everything but rare events, which come in a calmer version.

How often **rare events** come belongs to the person in the same way ([how](rare-events.md)).

## Kept where

Every change is in this browser at once and, for somebody in a private room, on their account a moment later:
up to 24 saved profiles, checked, revisioned, one small file for each account. When two devices change things,
the second reads again and repeats its own change, so neither's saved profiles are lost; of one world's current
settings the newest stays. Somebody else signing in on the same browser gets their own.

Undo goes back 30 steps in each world until the page is closed; one pull of a slider is one step. What a person
had chosen on the former Pulse with sound page becomes their settings for the rooms.

## Evidence

`test/effect-profiles.test.ts`, the route in the room service's own tests, and a pass through both pages in the
browser smoke. Not tried in a physical headset.
