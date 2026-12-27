# 3D and 180°/360° video (roadmap t-030)

Holodeck plays 3D films on the in-room cinema screen and wraps 180° and 360°
video around the viewer, with each eye seeing only its own picture.

## Formats

| Format | Where it plays |
| --- | --- |
| 2D (off) | The flat cinema screen, as before |
| 3D side by side (half or full) | The cinema screen, one half per eye |
| 3D top and bottom (half or full) | The cinema screen, one half per eye |
| 180° 2D, 180° 3D side by side, 180° 3D top and bottom | A half sphere in front of you |
| 360° 2D, 360° 3D top and bottom, 360° 3D side by side | A full sphere around you |

Half and full packing are told apart by the frame's shape (a 3840×1080 side
by side film has full-width eyes, 1920×1080 has squeezed ones), so the
picture keeps its proper shape. **Eyes: swapped** fixes a film whose right eye
comes first.

## How the format is chosen

1. **Your pick** for that film, kept on this device (headset or browser).
2. **The file's own 3D tags**, read from a few byte ranges when the film opens:
   MP4/MOV Spherical Video V2 (`st3d`, `sv3d` > `proj` > `equi`, whose bounds
   tell 180° from 360°), Google's older V1 spherical XML, and Matroska/WebM
   `StereoMode` and `Projection`. Converted films (MKV conversion fallback) are
   read from the original file, because conversion drops the tags.
3. **A title hint** for flat-screen 3D only: words such as `Half-SBS`, `H-SBS`,
   `3D.SBS`, `HOU` or `Half-OU` in the file name. 180° and 360° are never guessed
   from a name.
4. Otherwise 2D.

Cube maps, mesh projections, anaglyph (coloured-glasses) 3D and Apple's
MV-HEVC spatial video are reported as not supported yet instead of being
guessed; Apple spatial video plays in 3D once converted to side by side.

## Controls

- **Tablet:** **Playback** opens first. Play, pause, skip, scrub, or stop here.
  Choose **3D ▸** while a film plays to change its format. ◀ and the format button step through the list;
  **Eyes**, **Recenter view** (180°/360°: turn the picture to face where you
  look) and **Use the file's own 3D info** (forget your pick).
- **Desktop:** the 3D menu and Eyes button next to Subtitles. A flat browser
  shows the left eye; 180°/360° video can be looked around with the mouse.

Choosing a 3D format turns the in-room cinema screen on. In 180°/360° video
the room is hidden; your hands, the tablet, the help card and subtitles stay
visible. In a shared room session each viewer picks their own format; the
playback clock stays shared, gaze is never shared. **Back to Holodeck** at the
top of the tablet or browser hides your immersive projection without ending
the room session, stopping playback, or changing the film’s saved format.
Re-enable the in-room cinema or pick the format again to return to the video.

## Quest 2 notes (not yet measured on a headset)

- The browser decodes the film itself, so a file that plays flat plays in 3D.
  H.264 is the safe choice; films the headset cannot decode use the existing
  conversion fallback (`HOLODECK_VIDEO_FFMPEG`).
- A new video frame is uploaded only when the film moves on, so a 24 fps film
  costs 24 uploads a second rather than 72. Very large files (5.7K/8K 180°)
  may exceed what the Quest 2 decoder handles smoothly; 4K (3840×1920 or
  4096×2048) is the comfortable ceiling to try first.
- Comfort: 180°/360° video is fixed in the world and centred on each eye, so
  leaning does not swim; use Recenter after turning your chair. If a 3D film
  looks inside out or makes your eyes strain, try **Eyes: swapped**.
- If the headset browser renders both eyes in one pass (multiview), both eyes
  get the left picture: 2D, never broken.

## Convert an image or clip to 3D

On the usual Holodeck address, an administrator can choose **Convert to 3D**
on a supported Library item or while viewing it. The shortcut opens Admin
Video Gen for the same signed-in Kind Robots administrator and preselects
that file. It requests the existing private media grant, reads at most
100 MB, and transfers the bytes between those two browser tabs only. It
does not pass a URL or credential, publish a file, or start a room session.

Allow pop-ups if the browser blocks the handoff. If a headset does not
open new tabs from an immersive click, use the same shortcut in desktop
mode. Video Gen handles the conversion and any authorized private-folder save.
