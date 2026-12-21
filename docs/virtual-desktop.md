# Virtual PC desktop

The **PC desktop** shows the Ferngrotto Windows desktop on the cinema screen of a
private room and lets a signed-in Kind Robots admin use it: point, click, drag,
scroll and type. It is off until the host switches it on, and nothing is captured
until an admin presses **Start desktop**.

It is not a second screen or a second sign-in. The picture sits on the existing
in-room screen, the controls are a page of the existing tablet, and the person is
whoever the Kind Robots sign-in says they are.

Status: built and covered by synthetic tests. **Nothing here has run on a real
Windows desktop or a real headset yet.** See [What is untested](#what-is-untested).

## Switch it on (Ferngrotto)

1. Have FFmpeg on the PC. If `where ffmpeg` in a terminal prints a path, it is
   already there (the MKV/WebM playback fallback uses the same program).
2. In the Holodeck folder, pull main and run the usual start command with
   `--desktop on`:

   ```
   node tools/holodeck-up.mjs --media D:\holodeck-media --desktop on
   ```

   Add `--ffmpeg C:\path\to\ffmpeg.exe` if FFmpeg is not on PATH. The command
   prints `Virtual desktop: ON, at` followed by the tailnet address and any
   `--public-host` names such as `holodeck.kindrobots.org`.
3. Open Holodeck at either address, sign in with Kind Robots, join a private
   room, open **PC desktop** at the bottom of the page and press **Start desktop**.

The choice is remembered: later runs of `holodeck-up` keep the desktop on until
you run it with `--desktop off`, which is also the host-side stop. It restarts
the room service, which ends any desktop in progress.

Run `holodeck-up` from your own signed-in Windows session, as usual. A room
service started as a Windows service has no desktop to capture.

No driver, no Windows account and no new port: the desktop rides the room
service's existing port, FFmpeg captures, and a small PowerShell script shipped in
the repository (`apps/room-service/desktop-input.ps1`) passes the pointer and keys
to Windows.

## Using it

**On a flat screen.** Click the picture to take control. The mouse, wheel and
keyboard then go to the PC and the camera stops moving. Click anywhere off the
picture, or switch window, to let go. Shortcuts the browser keeps for itself
(Ctrl+W, Alt+Tab, the Windows key) never reach the page; use the tablet keys for
those.

**In a headset.** Point a controller at the picture: the pointer follows the ray.
Trigger is the left button (hold it to drag). **A** on the right controller is
the right button. The hand holding the tablet does not move the pointer.

**On the tablet.** The **Desktop** button in the tablet header opens the desktop
page: Start/Stop, next screen, Show to the room, Guests can control, Scroll up and
down, Right click, Esc, Enter and **Keyboard**. The keyboard fills the tablet face
with letters, a symbols and F-keys layer, a Win key, and one-shot Shift, Ctrl and
Alt (so Ctrl+C and Alt+Tab work).
A Bluetooth keyboard paired with the headset types into the PC while the picture
has focus in the flat page; in immersive VR, browsers do not pass keyboard events
to the page reliably, so the tablet keyboard is the supported way there.

**More than one monitor.** One monitor is shown at a time. The screen button
steps through them.

## Who can see and control it

- **Owner.** One person at a time, and only a Kind Robots admin. Admin status is
  re-read from Kind Robots when the ticket is issued, when the desktop socket
  joins, and on every room heartbeat. It comes from the account itself, so it is
  the same whichever way the person signed in (the username and password box, a
  remembered session on the device, or the kindrobots.org window). Family
  accounts can watch a shared desktop but never start or control it unless the
  owner turns on guest control.
- **Private by default.** Only the owner receives the picture.
- **Show to the room** is an explicit switch for the room the owner is in, for
  this session only. People in the room then see the picture. They cannot control
  it.
- **Guests can control** is a second explicit switch, off by default, and it goes
  off again whenever sharing ends.
- **Everything ends** when the owner presses Stop, closes the page or loses the
  desktop connection, has been out of the room for 45 seconds, signs out, loses
  admin, starts it on another device, or when the host runs `--desktop off` or
  stops. After a short network drop the owner's page reconnects and starts the
  private picture again; sharing and guest control stay off until switched on
  again. Ending stops the capture,
  disconnects the viewers and releases any key or mouse button still held down.

## Network and trust

- Tickets and the desktop socket only accept the browser origins listed in
  `HOLODECK_DESKTOP_ORIGINS`. `holodeck-up` sets that to the PC's tailnet client
  address and every `--public-host` name (Silas's decision, 2026-12-19), so the
  desktop opens through `holodeck.kindrobots.org` too. Under a public name the
  page forwards `/desktop` to the room service the same way it forwards rooms
  and media, with no new port. Any other origin gets 403 and no panel.
- Through a public name, control of this PC rests on the Kind Robots admin
  sign-in. To keep it to the tailnet, set `HOLODECK_DESKTOP_ORIGINS` to the
  tailnet address alone in the room service's environment.
- The Kind Robots sign-in is sent as a header to get a single-use ticket; the
  socket then joins with that ticket. Nothing secret goes in a URL, in room state
  or in a log. Typed text and key presses are never logged.
- The service only accepts a fixed list of key codes, whole-number scroll steps
  and pointer positions inside the picture. It never accepts a command line, a
  path or a program name from a browser.

## Settings

`holodeck-up` writes these for the room service. The optional ones can be added
to the room service's environment by hand.

| Variable | Meaning |
| --- | --- |
| `HOLODECK_DESKTOP=1` | Switches the host on. |
| `HOLODECK_DESKTOP_FFMPEG` | Full path of FFmpeg. |
| `HOLODECK_DESKTOP_ORIGINS` | Browser origins allowed to use it (comma separated, a subset of the room origins). |
| `HOLODECK_DESKTOP_CAPTURE` | Optional. `auto` (default), `ddagrab`, `gdigrab`, or `test` / `test-vp8` for a synthetic picture with no input. |
| `HOLODECK_DESKTOP_FPS` | Optional, 5 to 60, default 30. |
| `HOLODECK_DESKTOP_HEIGHT` | Optional, 360 to 2160, default 1080. Larger desktops are scaled down. |
| `HOLODECK_DESKTOP_KBPS` | Optional, 500 to 40000, default 6000. |

With `auto`, the host tries Desktop Duplication with the NVIDIA encoder first,
then Desktop Duplication with a software encoder, then the older screen grab with
each encoder, and remembers what worked. If none produces a picture within ten
seconds the page says the capture failed and the room service log has a line
starting `Holodeck desktop:` with FFmpeg's reason.

## How it works

- `apps/room-service/desktop-stream.ts` runs FFmpeg and splits its H.264 output
  into pictures.
- `apps/room-service/desktop.ts` holds the rules above (owner, share, guest
  control, endings).
- `apps/room-service/desktop-input.ts` and `desktop-input.ps1` pass input to
  Windows with `SendInput`.
- `packages/scene-protocol/desktop.ts` is the message format both sides check.
- The room service adds `POST /rooms/:id/desktop-ticket` and a `/desktop` socket.
- The client decodes with the browser's own video decoder (WebCodecs) and draws
  each picture onto a plane just in front of the cinema screen
  (`apps/client/src/desktopClient.ts`, `desktopScreen.ts`, `desktopLayout.ts`).
  The poster wall docks while the desktop shows.

## Limits

- Windows shows elevated windows, UAC prompts and the lock screen on a separate
  secure desktop. They cannot be captured or controlled.
- No sound from the PC yet.
- No game controller. That needs a driver install on the PC and is a separate
  decision. The [Steam library](steam-library.md) adds "game keys" (the Quest
  sticks and buttons as keyboard keys) instead.
- Any Kind Robots admin can be the owner, one at a time.
- Scrolling in VR is on the tablet; the thumbstick stays teleport and turn.
- The older screen grab can crop wrongly when monitors use different display
  scaling. Desktop Duplication does not have that problem.
- The stream does not check whether the GPU is busy with ComfyUI, Ollama or
  Unreal before it starts.

## What is untested

Tested here: the message checks, the owner/share/guest rules and every way they
end, pointer mapping across monitors, the stream splitting against real FFmpeg
output, the tablet layout and keyboard, the room service routes, and (in the
browser smoke) a synthetic moving picture decoded in Chromium with a click and a
key press arriving at a stand-in for the PC.

Not tested anywhere yet:

- Capturing a real Windows desktop: the FFmpeg capture and NVIDIA encoder options,
  and which of the four capture paths Ferngrotto ends up on.
- The PowerShell input script on Windows at all: pointer position, clicks, drag,
  scroll, typing, display scaling and monitor numbering.
- Any physical headset. Quest 2 and Quest 3 decode, frame rate against the 72 FPS
  floor with the stream playing, controller pointing, and the tablet keyboard in
  the hand.
- Latency from hand to screen, and the encoder's load on the GPU beside other
  jobs.
- A Bluetooth keyboard in the Quest browser.

In VR, clicking a writable field on the streamed Windows desktop (such as
Chrome's address bar) opens the tablet keyboard when Windows reports an
editable focus. This is for the desktop owner only. Holodeck checks only
whether the focused control can be edited, not its label or contents; password
fields and apps that do not report editable focus still use the manual
**Keyboard** button. This does not change the keyboard in the headset's own
browser.
