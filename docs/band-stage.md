# Band Stage (t-111)

Owner direction 2026-12-21: a working band in the hub, every instrument
playable live or set to auto, all on one beat, programmed from one screen in
VR. The Band Stage is the wing south of the launch hub, behind the spawn,
joined to it by an open doorway like the Media Room and Cube World.

## Playing

- **Drums**: a kit laid out like the owner's real one (below). Strike a pad
  into its face with either controller (harder is louder), or point at it and
  pull the trigger. The outer edge of the hi-hat sounds open, and A on the
  right controller is the kick. Ten sounds, five kits, and each sound can be
  retuned, lengthened and levelled per song.
- **Keyboard and synth**: rest a controller tip on a key to hold it, or point
  and hold the trigger. The keyboard has all 88 keys at their real size; the
  synth has two octaves, set on the screen.
- **Ukulele**: a concert ukulele at its real size. Swipe a controller down or up through the strings to strum the
  bar's chord, or point and pull the trigger. The chord panel above it holds
  one chord (press it again to follow the song).
- **Sax and accordion**: point at one and pull the trigger to pick it up. Tilt
  the right thumbstick to choose one of five notes (centre, left, up, right,
  down: the key's pentatonic scale), pull the right trigger to play (pressure
  is breath or bellows). It rides on the right controller with a small
  reminder of the controls, and a faint copy stays on the stand. Put it down
  with A, by pointing at the stand and pulling a trigger, with Put it down on
  its screen tab, or by walking out of the stage. Teleport and turning are
  paused while one is in hand.

- **Microphone**: point at the mic head and pull the trigger to switch it on;
  the browser asks for the microphone the first time. Six voices on the
  panel below it: clean, robot, deep, chipmunk, echo (in time with the song)
  and radio. Your voice goes from the microphone to the stage speakers and
  nowhere else: nothing is recorded or sent. It switches off when you press
  it again, remove it, or walk out of the stage.
- **Looper**: press the next empty layer on the desk panel. Recording starts
  on the next bar line and catches every instrument you play live, snapped to
  the sixteenth-note grid, for one, two or four bars; then the layer plays on
  every pass. Press a layer to mute it, and Clear all to start again. Up to
  four layers. Loops keep the notes you played, never sound, so the
  microphone is never looped.

- **Sax hero and accordion hero**: on the Sax or Accordion tab, choose Easy,
  Medium or Hard, a practice speed (50, 75 or 100 percent) and Loop, then
  Start. The instrument goes into your hand, the band plays the backing at
  that speed after four count-in clicks, and notes slide down the board
  between the two stands, one lane per note, with the stick direction for
  each lane under it. Play each note as it reaches the line: Perfect within
  70 ms, Good within 140 ms. Combos raise a multiplier up to four. At the end
  the board shows stars, accuracy and best combo; with Loop on, the same
  chart comes round again. Charts are made from the song's own key and
  progression (chord tones, one note at a time), so every chart is original.

On a flat screen every instrument answers a mouse click.

## Your own instruments, in the same place

Owner direction 2026-12-23: the drums, the keyboard and the ukulele are laid
out like his real ones, and can be moved so the drawn instrument lies over the
real one. `packages/band/rig.ts` holds where every part is, `bandRig.ts` draws
it and changes it, `bandRigShapes.ts` is the geometry. No maker's name or mark
is drawn.

- **The kit** is a 12-inch mesh snare, three 8-inch mesh toms, a 10-inch hi-hat
  pad, two 12-inch cymbals, a kick tower, two pedals and a module. **The
  keyboard** has 88 keys, 122.2 cm of them. **The ukulele** is 60 cm long; its
  pink capo goes on any fret up to 7 from its board.
- **Adjust the layout** on an instrument's board: point at a part (or put the
  controller on it) and hold the trigger to move it by hand, or press − and +
  for a centimetre or two degrees at a time. Whole kit moves, turns or spreads
  everything. The board shows each part's height, size and tilt in real
  numbers, so the real one can be set by them too.
- **Line up**: put the real instrument anywhere in the play space, stand on the
  stage, and press Line up. **The drums map themselves** (`packages/band/motion.ts`):
  put the controllers down, take the sticks and play round the real kit, a few
  hits on each pad in any order. The places the sticks land in are gathered
  into pads, matched to the drawn ones by their shape, heights and the player's
  seat, and every drawn pad takes its real place. A disc shows each pad as it is
  found. Once a kit is known, four pads are enough. A stick's end is worked out
  from the grip, so this is good to about 5 cm; *Touch each pad instead* is the
  exact way: the front of a controller and the trigger, or a tracked fingertip
  and a pinch, on seven pads the first time and three after that. The keyboard
  takes a fingertip resting on its lowest key and one on its highest, held
  still, or the two touched one by one. The **player** is moved, not the stage,
  so the room stays put.
  The game cannot look at the real kit: a browser gives a page no camera
  pictures on Quest 2, which is why it watches the sticks.
  With the real one connected (below), just tap its pads or its two end keys
  with a fingertip or a controller, in any order: the hit itself measures.
- **Back to my spot** puts the player back over the real instrument after
  walking or teleporting off, until the headset is recentred.
- Put the controllers down and the headset draws the player's own tracked
  hands (`trackedHands.ts`), with a drumstick in a closed one on the stage.
- The layout is kept in this browser and, when signed in, on the Kind Robots
  account: `POST /band/rig` with `{ "action": "load" }` or `{ "action": "save",
  "saved" }`, one small file per account in `.band-rigs/`; the newest wins.

## Playing the real ones, and playing along

- **Play along** on an instrument's board (`bandPlayAlong.ts`,
  `bandFall.ts`): the song's own drum pattern, or a tune in its key, falls onto
  the pads and keys themselves, or its chords come in as strums, while the rest of the band plays. Three levels,
  fixed speeds, bars counted in, and the points, timing windows and combos
  of every Kind Band game (`packages/band/rig-trainer.ts`). Controllers, fingers
  on the keys and the real instruments all score. An extra tap on a drum is
  free; a wrong key breaks the combo.
  **Training** goes round until it is stopped, with no points, and says whether
  each hit was early, late or on the beat. **Score** plays it once.
- **Drum rhythms to learn** (`packages/band/rhythms.ts`, `bandBeatChart.ts`):
  the drum board's arrows pick the song's own part or one of twelve standard
  beats, easiest first, from a first beat to funk, with a fill, a paradiddle and
  sixteenths that say which stick. In Training the band plays the rhythm once
  (*Listen*), then it is the player's, four bars to a round. *Speed: builds up*
  starts at 60%, goes up 5% after a round that is 90% in time, down 5% after one
  under 60%, on the bar line, and is kept for each rhythm. After a round the
  panel says the one thing to mend. A chart over the kit shows two bars as a
  drummer counts them, with a line that sweeps it and a mark where each hit
  landed.
- **The foot is shown and heard, never scored** (owner, 2026-12-23), with a
  cable or without: a labelled bar falls across the kit, the game sounds a
  thump on the beat, with a knock in it for speakers that have no bass, the
  kick pad lights, and it has its own line on the chart.
- **No cable is needed** (`packages/band/motion.ts`, `BandRoom.watch`): the
  headset's hand tracking gives each stick's end, and a stroke is the end coming
  down fast and turning. It counts for the nearest pad, and between two pads
  for the one that is asked for. Fingers on the real keys are told the same way
  against the keys that are asked for. A steady delay is learned, as for every
  other way to play.
  Once an instrument is connected, its own notes are used instead.
- **The real instruments** (`packages/band/gear.ts`): a Roland TD-17's factory
  notes and an 88-key keyboard, read with the browser's Web MIDI. Plugged into
  the device that shows the stage, *Listen to it* on the board asks the browser
  for them. Plugged into another computer, open `/gear.html` there and sign in
  with the same account: it hears them and passes each note to that account's
  headset. A real hit lights its pad, records into the looper and scores. It
  makes no sound from the game unless *Game sound* is on, because the
  instrument has its own. With the Play along board open, hitting the real
  crash twice, or the top key twice, starts it.
- **The real ukulele** has a jack, which carries sound and not notes, so it is
  listened to (`packages/band/listen.ts`, `ukeEar.ts`): through the headset's
  own microphone, or through a computer's audio input on `/gear.html`. Each
  strum is found and the notes in it told apart about a quarter of a second
  later. A strum in time counts, and the right chord makes it perfect; the
  board shows the shape to hold above the capo. Headphones keep the band out of
  the microphone.
- A hit is scored by when it was struck: the headset measures the other
  computer's clock, and learns how late this player's hits run from the hits.
- Room service socket: `/band/live`. The first message signs in,
  `{ "type": "join", "role": "gear" or "stage", "bearer" }`; after that notes
  pass between one account's own pages only, checked and rate limited
  (`packages/band/gear-relay.ts`). Nothing played is kept, and no sound is sent.

## The programming screen

The screen on the far wall has a tab per instrument in the song and a
transport bar (play, stop, click track, tempo). It shows the programming as
it plays: the drum grid, the chord lane and a piano roll of each auto part,
with a glowing playhead.

- **Band**: each instrument set to auto or live, mute, volume, program it,
  remove it; add any instrument (up to ten).
- **Song**: key, major or minor, 4/4 or 3/4, swing, nine chord progressions,
  and a generated song name.
- Each instrument's own tab: kit, pattern and steps for the drums; sound and
  auto style for the keys; preset, wave, style and patch for the synth;
  strum pattern and chord charts for the ukulele; auto style for the sax and
  the accordion; the voice for the microphone; loop length and layers for the
  looper.

The song is kept in this browser while you work. The **Save** tab keeps songs
on your Kind Robots account once you are signed in to Holodeck: Save (over the
song you loaded), Save as a copy, New song, Load and Delete (pressed twice),
up to 24 songs. They live in one small file per account in the room
service's private storage (`.band-songs/` under its root), written
atomically with a revision, so a second headset saving at the same time is
told instead of overwritten. Songs hold settings and played notes only.

Room service route: `POST /band/songs`, signed in, with `{ "action": "load" }`
or `{ "baseRevision", "action": "save", "id" (null for new), "song" }` or
`{ "baseRevision", "action": "delete", "id" }`. Answers the account's shelf;
409 for a stale revision or a full shelf.

## Sound and privacy

Every sound is synthesised in the headset with Web Audio: no sample file is
shipped, fetched or committed, and nothing is sent to the room service. The
band plays on the audio clock with a short look-ahead, so every auto part and
the click track land on the same sixteenth-note grid. The sky's music pulse
(t-105) follows the band while it plays. Outside the stage the band is
quieter, as music heard through an open door.

## Not measured yet

Physical headset frame rate (Quest 2, 72 FPS floor) with the full band on
auto, and the time from a live hit to its sound on Quest 2. How closely a
controller's front, or a tracked fingertip, measures a real pad, and how well
the headset follows hands that hold sticks: strokes, and the kit found from
them, have only met simulated hands (30 to 60 looks a second, a few centimetres
off, now and then out of sight).

## Kind Band heroes: the shared core

`packages/hero/` is the renderer-free core of the Kind Band hero games
(Conductor m14, t-125): Triangle Hero and Spoons Hero (t-129) in VR and on the
Kind Robots Play page.
Kind Robots carries the same files in `utils/kindBand/hero/`; change them
here first and copy them over whole.

- `scoring.ts`: timing windows, points, combo multiplier and tally. The sax
  and accordion trainers above score through it too.
- `instruments.ts`: one definition per instrument. The harmonica has its own,
  marked not ready.
- `songs.ts`, `notation.ts`, `tempo.ts`: the setlist as note data. Four
  arrangements of public-domain music (Beethoven, 1801; Grieg, 1875; Offenbach,
  1858; two traditional Irish reels) and three originals.
- `nam/`: Triangle Hero: Nam Edition, described below.
- `chart.ts`, `run.ts`: charts for three levels, and one performance with
  rolls, golden passages and Grandeur. Holding on through a roll of spoons
  keeps them raking.
- `spoons-part.ts`: the spoons have a part of their own, not a thinned-out
  triangle part. It fills every beat the band plays with steady bounces, down
  on the knee and up into the palm, quicker as the song heats up: about 3 to 4
  notes a bar on Easy, 6 to 8 on Medium and 7 to 11 on Hard, up to 14. Flicks
  and rakes go on top, with time to reach the fingers and come back.
- `spoon-shape.ts`: the one spoon both versions draw.
- `samples.ts`, `synth.ts`, `stage-clock.ts`: all sound, worked out on the
  device. No audio file is shipped or committed here. What is fetched is Nam
  Edition's orchestra and voices, below.
- `beats.ts`: follows the beat through a recording the player opens. The
  recording stays on the device; it is never uploaded, stored or committed.

## Triangle Hero and Spoons Hero in VR

The hero theatre stands on the left wall as you walk in (Conductor holodeck
t-127; `heroStage.ts`, `heroStageLayout.ts`). Stand at the hanging triangle or
the cowbell on its post and strike it with either controller, or point and
pull the trigger. On a flat screen, click it. For Spoons Hero a pair of spoons
rides on the controller, and a brass knee and an open brass hand stand there
instead.

- **Desk**, at your right hand: triangle, cowbell or spoons, song, level, practice
  speed, Raise the curtain. While you play it has Unleash Grandeur and Leave
  the stage.
- **Parts**: each side of the triangle, and the heel, body and mouth of the
  bell, wears the colour of its lane on the runway. On Easy any strike counts.
- **Spoons**: the brass hand hangs a short swing above the knee, palm down, so
  a bounce of the wrist sounds both ways: down on the knee, up into the palm.
  A sweep sideways rakes the fingers. For a roll, sweep back and forth or hold
  the trigger. `spoonsMotion.ts` follows the direction of the swing, so a bounce
  that turns back just short still counts, a faster one is louder, and the
  bowls sit ahead of the controller so a turn of the wrist is enough. An extra
  clack inside a run costs nothing. Turn on Haptics in the tablet to feel each
  clack.
- **Grandeur**: hold a hand above your head once the meter is past half.
- **Your own copy**: open a song in Music, then press its name on the desk.
  The same signed-in grant that plays it there is read once more; the beat is
  found on the headset, and the sound stays in the page's memory until another
  song is read or the page closes. It is not uploaded, stored or committed.
  Earlier and Later move the notes by 10 ms.
- Starting a show stops the band and pauses Music. Walking out ends the show.
- Best scores and choices are kept in this browser.

## Triangle Hero: Nam Edition in VR

Herman, a Vietnam veteran, plays the triangle at Carnegie Hall for the first
time, and part of him is still in 1968. Choose **Nam Edition** on the desk with
the triangle in hand and raise the curtain. The room goes away: hands, desk and
tablet stay, and the hall, a dark jungle, a marsh, a burning village and the
edge of the light stand around you in turn, for about fourteen minutes, from
backstage to one light left on in the empty hall. There are no people in any of
them and nobody is hurt. An act can stop, and is then offered again.

- **Triangle**: its sides fly in out of the distance; strike each as it lands.
  In the marsh it hangs over your head. Away from the hall and the first dark
  jungle any extra ting counts.
- **Body**: duck, lean left or right about a hand's width, and bend your knees
  to go under the water. Everything is measured from your own height as the
  curtain rises, so it works sitting down. A round that finds you makes Herman
  flinch and costs him steadiness, nothing else.
- **Breath**: both hands up once the meter is past half.
- **Sully**, a voice in the dark who needs you to stop tinging, **Herman** and
  the **announcer** are recorded, and always in captions.
- **Between the acts** both hands up moves on, once you have seen that part
  before; in the last scene it does so after the first line.
- **The orchestra** stays for as long as you play what is written. Miss too much
  and the act stops: ring the triangle to go again, or put both hands up to go
  again and never be stopped. **He plays on** on the desk turns stopping off.
- **Noise**: in the first dark jungle a second meter fills with every ting that is
  not written. Sully warns twice, then the act stops. **Hears my room** on the desk lets the
  microphone count too, for that scene only. It is off until you turn it on, the
  browser asks first (take the headset off to answer the first time), and nothing
  is kept or sent.
- **Calm**, **It builds** or **It blazes** sets how far the light, rings and sparks grow while you keep
  time. How well it all went picks one of six endings.
- **Gentle flashes** on the desk swaps hard cuts and flashes for slow fades.
- On a flat screen: J K L strike, A S D lean and duck, Enter breathes.

`packages/hero/nam/` is the shared half: the music as note data (Tchaikovsky,
Grieg, Wagner, the Dies irae; all public domain), the sounds, the fire (a small
fluid simulation run once on the device), the script and the rules.
`show.ts` plays the running order in `scenes.ts` and hangs every place, shell,
light and line on the named moments in `landmarks.ts`; a recording only has to
say when each of them comes. `flashes.ts` turns what would be a fourth flash in
any one second into a glow. `stakes.ts` holds both meters, the glow and the
endings; `listen.ts` hears the room and takes out what the game itself plays.
`heroNight.ts` runs it here, `heroNightWorld.ts` builds the places as merged
unlit meshes (about 20 draw calls and 30 to 60 thousand triangles in view), and
`heroNightLayout.ts` holds the body rules.

Carnegie Hall is loaded: `heroNightHall.ts` casts the files that
[tools/nam-set](../tools/nam-set/README.md) makes, already lit, as about 25 unlit
meshes and 145 thousand triangles (150 thousand in the last act). They come from Kind Robots through
`/kr-set`, each checked against its digest. When a core file does not come, the
hall built in code stands in its place; any other missing file leaves out only
that piece. `show.ts` turns its curtain, lamps, roses and bare bulb (`hall`, read
each frame), and `hall.ts` says how each of them looks.

The show's
paintings (the bill on the easel, one for each act as it opens, the picture in
the morning paper) come from Kind Robots through the room service's
`/media/hero/nam/<name>`, for a signed-in player; without them the boards keep
their plain look. Nothing else is downloaded but the orchestra.

The orchestra is on record: six files, 14.3 MB in all, performed from the same
note data the charts are cut from (`scripts/kind-band-soundtrack/` in Kind
Robots, which also lists where every sound comes from and its license). The page
server forwards `/kr-sound/` to Kind Robots, the headset keeps what it has
fetched, and only the act being played and the next one are unpacked at a time.
If a recording is late, missing, or made from other notes (`recordings.ts`
compares them), `synth.ts` plays that act instead. Change the score, a tempo or
the length of an act and its recording has to be performed again.

`landmarks.ts` names the moments of each act (`found`, `turn`, `silence`). The
score is laid out on them, and places, moves, blows and lines hang from them, so
use a name and never a bar number for anything that follows the music.

So are the voices: Sully, Herman and the announcer, one small file for each
reading of a line, named by its line in the script (`voices.ts`,
`voice-pack.ts`; made by `scripts/kind-band-voices/` in Kind Robots). They come
the same way, while the stage is being set. A line whose file is
missing is read by the device's own voice, under its caption.

Not measured yet: Quest 2 frame rate with the theatre in view or inside Nam
Edition, the delay from
strike to sound, and how the reach and a fast bounce of the spoons feel in the
headset.
