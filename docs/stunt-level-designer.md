# Break a Leg! level designer

Open `/plumber.html`, then **Level designer → Edit layout**. Pick a platform, ramp, crash pad, spring mat or balance rope, then **Place with tap** and click the floor. On a keyboard or for precise placement, enter left/right, near/far, height and a quarter-turn and use **Add at coordinates**. Select a placed item in the room or the list to move, rotate or remove it. Height is the bottom of the piece in metres. **Play layout** returns to the existing Floor controller, with Debbie when the verified model is available.

- Platforms have stepped top landing surfaces, ramps have a walkable slope, crash pads stop lateral momentum on landing, and spring mats rebound after a fall. Land on an authored balance rope and walk along it at a slower pace; step off or jump to dismount. The existing articulated stand-in supplies the balancing poses until Debbie has her own.
- Obstacle-machine pieces have their own settings and joining ends; see [Obstacle machine pieces](obstacle-machine.md).
- These are top contacts, not solid-side collisions. Room walls and the existing standalone rope, trapeze, pole and pool stations are unchanged.
- **Save a copy** makes one named browser-local slot, up to 12. The current edits are not autosaved. **Load selected** restores a slot; **Export layout** saves a versioned JSON file for backup or a different device, and **Import layout JSON** copies it back into the draft. No account, room service, real-world coordinates, or upload is involved.
- This first pass is a synthetic room and does not require an AR headset. Nothing compels a player to move physically.

## Next pieces: The Rat-a-tat Tightrope

The rival troupe are anthropomorphic rat clowns. For their first act, pair the designer's balance rope with a configurable cross-lane toy cannon that sends a big striped circus ball across Debbie's path. A flag wave and visible lane cue make each gag readable before it starts, even with sound off. Give the player a safe waiting point and at least one other route through the room. Use the toy cannon and rat troupe as stage fiction, not room-mapping or physical interaction. This is a design brief only; neither the hazard nor the rats are implemented here.

## Tabletop placement foundation (not a live AR mode)

The Hidden Worlds tabletop adapter fits the existing three-metre practice layout onto a confirmed horizontal room surface, keeping a three-centimetre rim. Points, piece sizes and rotations use one shared transform; the existing movement controller and save format stay in local stage coordinates. Tagged hits on the confirmed surface can place pieces; wrong surfaces, missing surfaces and placements that overhang are rejected. Nothing about the room goes into a layout export.

The synthetic tabletop test plays a run and jump with the existing controller, lands on the projected crash pad, and checks the actor's path against the room geometry. This does not select or track a Quest surface, render in passthrough, or support a floor-to-table transfer. Those need the room-mapped play milestone and a physical Quest 3 pass.

## Floor acrobatics

In **Floor** or **Play layout**, open **Floor acrobatics** for four playable ground moves. On a keyboard use **Z** (somersault), **X** (cartwheel), **V** (front handspring), and **B** (back handspring). The gamepad D-pad maps **up / right / left / down** in the same order. The current move direction sets Debbie's facing; cartwheel travels to her right and back handspring travels backward. A move plays once per press and stops at walls or a change in support.

The poses animate Debbie's loaded rig rather than replacing her with the stand-in. The six ordinary movement clips and the verified rig file are unchanged. Contact-calibrated hand planting is not yet available.

Hold **R** (gamepad **Y** or **Hold wall run**) while jumping diagonally into a wall. Keep steering along it to run briefly; press jump to kick away, or release the hold to drop. Normal wall bouncing still works without the hold. This is the fixed practice-room wall, not room-mapped AR.

## Seated wall-route foundation (not a live AR mode)

Use Quest's configured room planes with permission, not the system safety-boundary polygon. Verify alignment from the seated viewpoint and explicitly confirm the usable surfaces during setup. A rectangular stage is useful as a framing envelope, not as a collider. The course picker prefers a visible pair of finite wall faces, falls back to one usable lane, and trims blocked portions. It does not turn a cabinet, doorway, unscanned gap, or safety-boundary edge into a wall. Room geometry and viewing pose stay transient: they are not saved in authored levels.

Verification uses invented room fixtures. A later headset integration must supply current confirmed planes and revalidate after tracking/reference-space changes. If planes are missing or denied, use an explicitly virtual stage or offer room setup; do not imply real-wall collision. Keep the player viewpoint stationary: Debbie moves, not the couch player.

## Quest room-plane input (adapter only)

The browser session requests optional plane detection with the normal consent prompt, then passes WebXR frames in one local-floor tracking space to the room-plane reader. It accepts axis-aligned rectangular plane-space polygons only for this pilot, transforms them into that tracking space, and returns a room preview plus wall candidates. The future overlay must present these candidates for deliberate confirmation before the couch course can use them. An unlabeled vertical plane can be confirmed after inspection; explicitly labeled doors, windows and furniture cannot be confirmed as stunt walls.

Call reset on a reference-space reset, tracking suspension or session end. Tracking loss, changed plane geometry, or meaningful pose drift invalidates previous confirmation; nothing about the room is saved. No camera imagery is requested. A session with no access or only unsupported geometry gets no real-wall candidates rather than an inferred room. In immersive AR the tablet's room page uses the same reader for toys, with its own yes and its own rules ([Your own room counts for toys](ar-room.md)); that is not Debbie gameplay or headset-verified room calibration. A detected wall rectangle that overlaps a tagged doorway or window is withheld from the pilot instead of filling the opening. Use another confirmed clear wall; earlier approval of the ambiguous face is revoked. A missing tag is not a clearance guarantee.

The Movement Studio opens with two optional **Try a stunt course** presets. **Wall-to-Pad** starts by the right wall; jump into it, then let go and drift toward the red pad. In **Two-Wall Rebound**, jump diagonally into the right/back corner, then steer backward and left toward its pad. **Retry course** restores the launch point immediately. Misses leave Debbie on the ordinary floor; neither route moves the spectator camera. Pad squash is visual only and respects reduced-motion settings. Layout copies retain the compact floor launch coordinates as part of version 1; existing layouts without them still launch from center. These are synthetic rooms, not Quest passthrough.

## Stunt scoring inputs
The move journal separates an authoritative accepted input or gameplay contact from a visual pose. A move has a stable ID and attempt number, and can start, complete, or be invalidated once. Landings have their own contact receipt. A retry changes the run generation so late callbacks cannot score a new run. The animation gallery never proposes scoring events. This is the shared event contract, not a score or HUD implementation.

## Performer cannon

Open **Across the Big Top** to rehearse without editing. With Debbie beside the cannon, choose **Enter cannon**, use the aim slider, and choose **Launch Debbie**. Straight ahead reaches the red crash pad. The camera stays seated and floor controls resume after the stunt. **Reset cannon stunt** or **Retry course** returns Debbie to the start. In Edit, place and rotate **Performer cannon** like any other piece. Its position and direction are included in save and JSON export. The prop itself is not a standing surface. This is virtual Movement Studio play, not physical-room passthrough placement.

The score reducer uses 60 Hz integer simulation ticks. Record accepted completions before their landing receipt on the same tick. A new move family adds variety, repeating one move reduces its value, and airborne chains need a landing to bank. A wipeout or a timed-out chain discards unbanked points, not earned score. The reducer is not wired to the game HUD yet.

### Cat Room Playground free play

Open **Cat Room Playground** in Movement Studio. This fictional set has four optional branches, not a scored course or checkpoints:

- **Loft (teal):** take the short ramp to the raised platform and return by the open middle.
- **Balance (brass):** jump onto the low rope and balance east onto the crash pad; walk back around it on the dry side.
- **Air (rose):** start at the performer cannon and cross to its crash pad, or take the floor directly to the climbing pole and trapeze.
- **Water (blue):** enter the splash pool from the dry landing, or climb the blue ladder for the full high dive. Climb out to return to the floor.

The paint and recessed room landmarks are scenery, not physical room bounds. Gold rings and the on-screen equipment prompts still identify the operating spots. Each apparatus returns Debbie to the same room without resetting the other routes. Saving makes a local copy of the authored pieces. The decorative ceiling support is not an extra climbable rope.

### Cat Room high diving board

In Cat Room Playground, walk to the blue ladder at the splash pool. Choose **Climb ladder**, then **Small bounce**, **Big bounce**, **Straight dive**, or **Belly flop**. The two water entries have different posture and splash, then hand control to the existing swim and climb-out system. **Retry course** starts over. A **High diving board** can be placed, edited, and saved like other pieces; swimming is only available in Cat Room layouts, and the board activates only if its launch faces the pool. The board-local underside contacts are available for a later hanging route. Tuck, pike, and selectable rotations are not part of this first pass.

### Seated VR in the authored Cat Room Playground

Open **Cat Room → Cat Room Playground**, then choose **Enter VR** on the Movement Studio page in a WebXR browser. A headset menu can always end the session; in the browser, choose **Back to Holodeck** to return to the Cat Room. When immersive VR is unavailable, the same free-play layout still works with keyboard, touch and standard gamepad. This is an authored virtual gym, not the Home scan or a passthrough mode, and does not require you to walk or act out the stunts.

- Right stick moves Debbie. Right trigger or **A** jumps, lets go of the trapeze, dismounts the pole, or dives from the high board; the same button dives or surfaces in the pool. Right grip slides, left grip crouches.
- Left trigger or **B** uses nearby equipment, including climbing the high-board ladder, entering/launching the cartoon cannon, or climbing out of the pool. The right stick aims while Debbie is loaded in the cannon.
- **X** retries the current layout; **Y** exits with both controllers connected. With one tracked controller, its stick and trigger move/jump, its grip slides and its secondary face button uses equipment. Use the headset menu to leave if no left **Y** is available.
- Gold rings identify equipment entrances. On the trapeze, up/down pumps the swing; on the pole, up climbs and down slides; in the pool, steer to swim and use equipment to climb out. The gym is free play: you can take a different route or retry at any time.

### Studio accessibility settings

**Sound effects** contains master volume and mute for stunt cues, the Clockworkestra rehearsal, and uploaded Bowl rehearsal splash cues. The band’s own mute still applies to the band alone. **Appearance and motion** lets you follow your device, reduce optional effects, or restore standard effects. Reduced effects switches off the automatic Stage Cam default, suppresses Midnight’s optional close-up and enlarging splash motion, quiets decorative Clockworkestra motion, and opens the Bowl paused. It never changes Debbie’s movement, collisions, or jumps. The Stage Cam switch remains available separately.

Larger text and high contrast affect the browser controls and the seated VR help card, not the authored set colors. Set them in the browser before entering VR. Settings stay in that browser across Studio visits; **Reset studio preferences** restores the defaults without changing the layout or progress. If storage is disabled, changes still apply until the page closes.
