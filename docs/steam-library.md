# Steam library

The **Steam games** shelf lists the games installed in Steam on Ferngrotto and
starts one from inside Holodeck. The game runs on the PC as usual and reaches
the room through the [virtual PC desktop](virtual-desktop.md), on the same
in-room screen. Browsing and playing happen on the tablet in the headset; the
flat page has the same list in the PC desktop panel.

It is off until the host switches it on, it only works together with the
desktop, and only a Kind Robots admin can see or use it.

Status: built and covered by synthetic tests. **Nothing here has run against a
real Steam install, on Windows or in a headset yet.** See
[What is untested](#what-is-untested).

## Switch it on (Ferngrotto)

1. Have Steam installed and **signed in** on the PC, in the same Windows
   session that runs Holodeck. Holodeck never signs in to Steam, never asks for
   a Steam password, code or API key, and never reads Steam's account files.
2. In the Holodeck folder, pull main and run the usual start command with both
   switches:

   ```
   node tools/holodeck-up.mjs --media D:\holodeck-media --desktop on --steam on
   ```

   Steam is found from the registry. If it lives somewhere unusual, add
   `--steam-dir "D:\Steam"`. The command prints `Steam library: ON`.
   The choice is remembered until `--steam off`. Turning the desktop off turns
   the Steam shelf off with it.

## Playing a game in VR

1. Open the tablet, press **Desktop**, then **Steam games ▸**.
2. Covers show five at a time. **◀ / ▶** turn the page, **Sort** cycles
   Recently played, Name and Size on disk, and **Search…** opens the tablet's
   letter keys to filter by name.
3. Point at a cover to choose it. The line at the top shows its name, size and
   when it was last played.
4. Press **Play**. If the PC desktop is not running yet, Holodeck starts it
   first and then asks Steam to start the game, so it appears on the screen in
   front of you. Steam's own launch path is used (`steam.exe -applaunch`), so
   updates, launchers and cloud saves behave exactly as they do on the PC.
5. Use the game with the controller ray as a mouse (trigger is the left
   button), or switch **Game keys** on (below).
6. **Quit game** asks the game to close as if its close button were pressed,
   so it can offer to save. Press it again (it then reads **End game**) to end
   it outright if it does not close.

Leaving the room, signing out or stopping the desktop ends the picture and
releases every held key, but leaves the game running on the PC, so nothing
unsaved is lost. The shelf shows it as playing next time, and Quit closes it.

### Game keys

There is no game-controller driver on the PC, so Quest controllers drive
games through the keyboard keys most PC games already accept. With **Game
keys** on:

| Controller | Key on the PC |
| --- | --- |
| Left stick | W A S D |
| Right stick | Arrow keys |
| A (right) | Space |
| Press left stick | Shift |
| Press right stick | Enter |
| Trigger (pointing at the screen) | Left mouse button, as before |

While game keys are on, teleport and stick walking step aside so the sticks
belong to the game, and A no longer right-clicks. Switch it off on the tablet
to get them back. Games with their own key layout can usually be rebound in
the game's settings to match.

A real gamepad on the PC (so games see an Xbox controller) needs a driver such
as ViGEmBus installed on Ferngrotto. That install is Silas's decision and is
not part of this build.

## Rules

- **Admin only.** The library, covers, Play and Quit are refused unless a fresh
  check with Kind Robots says the account is an admin and a member of the room.
  Family accounts see a shared desktop as before, but no Steam shelf.
- **Only from the desktop's own addresses** (the same `HOLODECK_DESKTOP_ORIGINS`
  list), and only while the desktop is switched on at the host.
- **Play needs the desktop running for that admin**, so a game is never started
  out of sight. Spectators see it only if the admin shows the desktop to the
  room, exactly as for the desktop itself.
- **One game at a time.** Play is refused while Steam reports another game
  running or one is still starting.
- **Busy graphics card.** Play is refused when `nvidia-smi` shows ComfyUI,
  Ollama, Unreal Editor, Blender or a similar generation program using the GPU,
  or more than 85% of its memory in use. The button then reads **Launch
  anyway** and starts it regardless if pressed. Without `nvidia-smi` the check
  is skipped. The desktop stream itself does not check this.
- **Nothing from the network reaches Steam but an app number** that Holodeck
  itself listed from Steam's files. No path, launch option or command line comes
  from a browser. Quit only touches programs started from that game's own
  Steam folder.
- **What is read:** `steamapps\libraryfolders.vdf`, each library's
  `appmanifest_*.acf`, the `LastPlayed` values in the most recently used local
  account's `localconfig.vdf`, and Steam's cached cover pictures in
  `appcache\librarycache`. Nothing is written. Uninstalled games are not listed
  (that would need the Steam Web API and a key).

## Settings

`holodeck-up` writes these for the room service.

| Variable | Meaning |
| --- | --- |
| `HOLODECK_STEAM=1` | Switches the shelf on (only together with `HOLODECK_DESKTOP=1`). |
| `HOLODECK_STEAM_DIR` | Optional full path of the Steam folder. |

## How it works

- `apps/room-service/steam.ts` reads Steam's files, asks the registry which
  game is running (`RunningAppID`), starts games with Steam and holds the
  one-at-a-time and busy-GPU rules.
- `apps/room-service/steam-quit.ps1` closes the game's windows, and with the
  second press ends its processes.
- The room service adds `POST /rooms/:id/steam-library`, `steam-status`,
  `steam-cover`, `steam-launch` and `steam-quit`.
- `packages/scene-protocol/steam.ts` is the message format both sides check,
  and the shared sort and search.
- `apps/client/src/steamClient.ts` and `steamLayout.ts` are the shelf and the
  game keys; the tablet draws them in `creatorTablet.ts`.

## Limits

- SteamVR games cannot run inside the browser page. Handing off to Steam Link
  or Air Link outside Holodeck is an open question, not built.
- No sound from the PC yet (same as the desktop).
- Games with kernel anti-cheat may ignore injected keys and clicks.
- Some games run from a launcher outside their Steam folder; Quit cannot close
  those, and the shelf says so.
- Steam's own windows (updates, EULA prompts, the store) appear on the
  desktop and are answered there with the pointer, like any other window.

## What is untested

Tested here: reading library folders, manifests, last played and both cover
cache layouts from synthetic Steam files; the registry and `nvidia-smi`
readings; launch refusals (not installed, another game, busy GPU, no desktop)
and the override; quit; the launch being forgotten when the desktop ends; the
admin-only and origin-only routes against the real room service; the tablet
hit areas; and the game keys pressing and releasing.

Not tested anywhere yet:

- A real Steam install: the registry values, `steam.exe -applaunch`, Steam's
  current cover cache layout, and `localconfig.vdf` on Silas's account.
- The quit script on Windows.
- `nvidia-smi` on Ferngrotto and whether the busy rule is the right size.
- Any physical headset: Quest 2 at 72 FPS while a game plays, Quest 3, input
  latency on a controller-friendly game, and the game keys in the hand.
