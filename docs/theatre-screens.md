# Theatre screens (Conductor resonance-worlds t-020)

Owner design 2026-12-24: "music videos, visual albums and concerts, with floating configurable screens and
surrounding reactive scenery", as "an optional theatre-screen system that can be enabled in any of the other
worlds". The Abyssal Symphony has them first. The Dream Theatre itself is a later piece and can use the same parts.

| Part | Where |
| --- | --- |
| Settings, and what a world says of its places for a screen. Pure data | `packages/resonance/screenSettings.ts` |
| Poses, presses, the film's light, what follows a music video. Pure, tested in node | `packages/resonance/screens.ts` |
| The places in the Abyssal Symphony, the Faerie Frequency and Nuclear Sunset | `packages/abyssal/screens.ts`, `packages/faerie/screens.ts`, `packages/sunset/screens.ts` |
| The screen itself: picture, frame, halo, sparks | `apps/client/src/theatre.ts` |
| What it does to a world's own shaders | `apps/client/src/theatreLight.ts` |
| Its page on the tablet, and the same on the page | `theatreTablet.ts`, `theatrePanel.ts` |

## Where it is

- **In the world:** the sign **Open the theatre screen** hangs where the screen will be, and the guide board by the way in
  has a row for it. An open one has a bar at its foot ([Finding your way](finding-your-way.md)).
- **Tablet:** on and off on the **Media** tab, in a world that has them; the rest under Effects > **Theatre screen**.
- **Page:** Settings > Music effects > Theatre screen.

On and off; one screen, three side by side or six all round; one of the world's own places or **Before me**,
where one stands and looks; size; how far the lights go down; and what follows a music video. All of it goes
with the person's [effect profile](effect-profiles.md), and no preset changes it. Only its owner sees it.

A film, music video, concert or slideshow that is opened in such a world opens the screen by itself. Whoever
switches it off is left alone until they open something new.

## What it shows

One player, the one there always was (`sharedMediaPanel.ts`): the films and pictures of the Library, with their
subtitles, sound, resuming and conversion, private or shared with the room. The screen takes the shape of the film,
so it has no black bars. With no film it shows the cover of the music that plays, and with nothing at all a word on
how to begin. A press on it pauses and goes on, or opens the Library. Films in 3D are shown for each eye on the
big screen (`stereoScreen.ts`); 180° and 360° films surround one as before.

After a video of up to 15 minutes the next one of its folder follows, or a surprise, by the gallery's own shuffle, or
nothing. Longer ones are films, episodes and concerts, and end.

## The scenery

The [engine](resonance-engine.md) hears the film's sound: on a world's screen a film counts as the music, even for
somebody who follows music only. The world answers with everything it has, up to 45% more quietly the
further the lights are down. Two effects are the screen's own: a halo that breathes with the low end, each side in the
colours of that edge of the picture, and small lights that leave its edges with the high sounds.

So that nothing pulls the eye from it: the lights go down, most of all beside the picture; nothing that swims or drifts
is drawn in front of the big one; and the film's own light falls on the stone and the corals, eased so that a strobe on
the screen is a slow shade on the walls (`FilmLight`, a third of a second never sees more than a fifth). The film itself is shown as it is.

## Adding a world

1. Name the spots: `screens: { frame, spots }` and the control `'screen'` in its `EFFECT_WORLDS` entry. `frame` is one of the
   Infinite Gallery's surroundings, whose frames it takes. The test in `theatre-screens.test.ts` asks for each new world to
   be looked at for things that stand in the way.
2. Put `SHOW` and `SHOW_UNIFORMS` of `theatreLight.ts` into its shaders and hand them `theatre.lamp` once a frame.
3. In `main.ts`, give `theatreAt` its origin and send presses to `theatre.press`.

## What it costs

Four draws, for one screen or six, and fewer than 5,000 triangles. A frame of the film goes to the graphics chip only when
the film has moved on, and its colours are looked at six times a second at 8 by 5 points. **Not measured on a physical headset.**

## Evidence

`test/theatre-screens.test.ts`: every spot, shape and size in the sea stands clear of the ground with no pillar before
it, presses land, the light never flashes, the shuffle goes round, and the tablet's page. `apps/client/tests/theatre.mjs`: hung and
taken down from the tablet, a real film on it that a press pauses and that the next one follows, and a trigger on it
in an emulated Quest.
