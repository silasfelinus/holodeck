# Debbie free-play preview

Open the Movement Studio at `/plumber.html`. The Floor view loads Debbie automatically from the current build and runs the existing controller at the 18-inch scale. Use **Use stand-in** or return to **Use Debbie** under **Debbie character preview**. If GitHub or the verified bundle was unavailable at build time, the stand-in stays playable; the same panel accepts the exact reviewed GLB as a local fallback.

The generated binary lives in the public [Debbie v1 game-asset release](https://github.com/silasfelinus/holodeck/releases/tag/debbie-game-asset-v1), not in Git history. The client build downloads it from a fixed release, validates its size and SHA-256, and serves one same-origin file. No user asset or credentials go to GitHub at runtime. Meshy generated the original character and supplied its embedded preview rig and motions; those aren't independent assets offered for reuse.

Floor blends Idle, Walk, Run, Slide and starter jump/flip variants. Actual floor speed selects the gait, turns retain stride phase, and the slide restores local pelvis compression without shifting Debbie's collision position. Crouch, fall and land still use temporary poses. World position is entirely controlled by gameplay, not the baked clip. The procedural heroine still runs the original rope, pole, trapeze, pool and portal/clip previews until Debbie's contact pass.

This is a synthetic browser prototype, not an AR release or a physical Quest validation.

## Glide rehearsal

From **Floor**, open **Glide rehearsal**. **Start high** holds Debbie in a repeatable drop until you choose gear or Jump to release without it. Choose **Squirrel suit (G)** for a faster moving glide, **Umbrella (H)** for a gentler steerable float, or **Parachute (J)** for the slowest descent. Press the same button/key again to stow it. Normal Floor jumps can also deploy gear as they start falling; gear clears on contact or reset. Keep gear stowed to use the original airborne turns. Cannon flight keeps its existing behavior.

Rehearsal uses original placeholder meshes and procedural poses on Debbie’s existing rig. These are not catalog gear assets, headset-tested controls, hand-pinned poses, or a complete glide course pack.

## Rehearse entrances and exits

Open **Stage entrances** in Movement Studio and pick **Wall curtain** or **Floor trapdoor**. Enter from backstage, move normally on stage, then return to the gold mark and choose Exit. **Reset entrance** works mid-animation. The wall rehearsal opens a spotlit red curtain in a dark set and leads onto a low, authored stage platform. The trapdoor rehearsal climbs up through a visible opening and closes the lid after Debbie steps away.

These are fixed synthetic fixtures with the same Debbie rig as Floor, not placeable doors or room-scan features. The scenic panels do not change ordinary collision. Only the explicit entrance/exit route crosses the locked threshold. Ceiling hatches, placeable room anchors and Quest testing are still open.

## Arena concept: The Cage Big Top

- **Audience wall:** open sightlines through a wire-mesh section to layered big-top stands. Keep the mesh a visual boundary, not an invisible platform. Curtain it off for Rehearsal.
- **Crash wall:** checkerboard crash pads, with a readable subset that return Debbie into the course. Recover to the floor without losing the session.
- **Ramp wall:** a shallow practice ramp, a steeper launch ramp and progressively spaced ledges. Keep an open floor route around them.
- **Rig wall:** a ladder reaches successively offset pull-up bars, then a wall-mounted trapeze. Space each transfer for the existing movement envelope. Give every grip a readable target.
- **Ceiling:** a striped big-top ring visually anchors the high rope course. A rope-to-rope transfer leads to a mat or a safe way back to the floor.

Prototype the closed loop ramp → rebound pad → ladder → three bars → wall trapeze → rope crossing → crash mat. Give it a low route, a middle route and a high route, with at least two ways down, before adding more props. Rehearsal and Showtime share geometry and controls; Showtime reveals the cheering audience. Grade speed separately from performance. In AR the environment changes around a stable player view; no interaction requires approaching real walls or furniture. This is a design note, not a claim the arena is built.

- An unchosen fall flails on Debbie’s rig. During normal free flight or after clearing the cannon muzzle, tap **Q/E**, **LB/RB**, or an **Air turn** button under **Floor acrobatics** for one controlled spin. This does not alter collision, steering, gravity, or scoring. Deliberate flips and wall moves retain priority.

## Cat Room Playground

In the browser Cat Room hub, open **Cat Room Playground** from the room or **Places**. This loads a playable fictional rehearsal set, not a scan or an edit to your hub. Walk or jump between ramps, loft platforms, crash pads, the spring mat, the balance rope and the cannon. At gold rings, press **F**, click the left stick, or use the equipment button to grab the pole or trapeze, or enter the splash pool. Release or climb out to resume the same floor route. **Retry course** starts over. In **Level designer**, save a copy to keep edits to the existing placeable pieces; the themed shell and three gold-ring apparatus are fixed for now. **Back to Holodeck** restores the original Cat Room. No physical Quest room alignment, and this does not replace the existing Cat Room editor or private saved layout.

### Stage Cam

Open **Cat Room Playground** from Holodeck’s Cat Room (or load the course in Movement Studio). **Stage Cam: on** shows a live close-up of Debbie on the virtual rear wall. The feed follows with a small bounded lag; the player’s view does not move. Turn Stage Cam off in the movement controls. It starts off with the system’s Reduce Motion setting and pauses when the editor or another tab is showing.

The screen re-renders the game scene locally at up to 18 frames per second. It excludes its own geometry, does not access the headset or device camera and never records or uploads. The camera operator and scripted shots of the cat are separate work.

### High-dive rehearsal

In **Cat Room Playground**, walk Debbie to the long blue ladder and choose **Climb ladder**.
The new board stands 2.05 m above the synthetic stage floor, just below the scenic
ceiling. The whole drop stays in the steady spectator frame. Existing saved layouts
retain their short boards, also available in the editor as **High diving board**. The
new **Ceiling high dive** is a separate floor-based piece.
Use **Small bounce** or **Big bounce** to test the spring. Choose no rotation, a forward
flip, or a backward flip, then select **Straight dive**, **Tuck dive**, or **Pike dive**.
**Flip and land on board** rehearses a returning flip (forward by default), while
**Belly flop** deliberately keeps the splash and recovery broad. Every entry returns to
steerable swimming; **Climb out** returns to floor play.

For quick repeat takes open
`/plumber.html?start=cat-room&course=cat-room-playground&rehearsal=high-dive`.
Debbie finishes mounting the board and waits for your input. Nothing dives automatically.
**Retry course** returns you to the board in this opt-in route. Ordinary Playground entry
still starts on the floor. This rehearsal does not enter the goldfish-bowl scene.

### Midnight · ladder reaction

This is a live local rehearsal, not a video. In **Cat Room Playground** open the
**High diving board** panel and expand **Midnight · ladder reaction**. In **Midnight
GLB and optional meow WAV**, select the original `Midnight-Cat.glb` and, optionally,
`cat-meow.wav` together. The verified cat and recording stay on this browser page;
nothing is uploaded or installed, and a refresh requires choosing them again.

Leave **Stage Cam** on, then climb to the tall board or select **Retry course** when
using the board-start rehearsal URL. As Debbie finishes the mount, the wall screen
cuts to Midnight testing a lower rung, meowing (if loaded and unmuted), and backing
away, then restores the Debbie view. Your own camera never changes. Pick a dive
whenever you like; choosing it ends the cutaway, rather than delaying your input.
No automatic reaction plays with Reduce Motion on or Stage Cam off. Missing files
never stop the high dive.
