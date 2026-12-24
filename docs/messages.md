# The tablet's Messages tab

Owner direction, 2026-12-23: a button for administrators that "records audio, transcribes it, and is read by
serendipity/sabrina for processing and response", whose notes are later "individual threads on the serendipity front
end"; then "This deserves a tablet tab": message individual bots, pick from whom he has chatted with, see past
messages, and "choose the text message responder".

## Who and where

- **Administrators only.** The page asks the room service (`/account/messages`, `status`) and shows the tab on its yes.
  The room service checks the account on every request, and so does Kind Robots. Everybody sees only their own.
- **Kind Robots keeps the conversations** (`ChatThread`, `ChatMessage`). A voice note is one of them, with its own
  title, and is on the Serendipity page of the site too. Holodeck stores nothing.
- **The home computer's own models answer.** Nothing goes to a paid service. A thread can have a model of its own;
  one that the home computer cannot run yet is listed and cannot be picked.

## A recording

`voiceRecorder.ts` records from the press, at most five minutes. `whisper.worker.ts` writes it down on the same device,
in pieces of up to 28 seconds while the talking goes on. The sound stays in memory until its words are there and is then
let go: it is never saved and never sent. A piece that cannot be written down is kept until it is tried again or thrown
away. The first use on a device fetches the speech model.

While the microphone is open the tab is red and counts the time, on every page of the tablet. Putting the tablet away
closes the microphone and keeps the words. A note begins with Serendipity; Sabrina is offered only where Kind Robots
shows her, and Kind Robots refuses a note to her while mature content is off.

## Code

- `packages/scene-protocol/messages.ts`: the requests and answers, read strictly on both sides.
- `packages/kr-adapter` (`messages`) and the `/account/messages` route: fixed Kind Robots paths, one request at a time.
- `tabletCamera.ts`: the camera of the tab, a small JPEG each time.
- `messages.ts`: what is on the tab and what a press does. `messagesTablet.ts`: one list of buttons for each view, both
  drawn and pressed. `messageFaces.ts`: pictures through the page's `/kr-face` proxy; the sisters are drawn from the
  look they wear.
- An open conversation is looked at every 2.5 seconds while an answer is awaited and every 12 otherwise, only while the
  tab is seen.

## A screenshot

Owner direction, 2026-12-23: "Optionally send a screenshot from my headset or screen?"; he picked **Qwen3-VL 8B** to read
them (2026-12-23 PT).

- **One press, one picture.** *What I see here* counts down from 3 and draws the scene once more from the viewer's eye,
  without the tablet (`tabletCamera.ts`). *My whole screen* is on the page only: the browser asks which screen or window,
  one frame is taken and the screen is let go. No picture is ever taken by itself.
- **Shown before it goes.** It is on the tablet until it is sent, replaced or thrown away. It goes with spoken or typed
  words, with a voice note, or with "What do you see in this picture?".
- **Kept with the text on Kind Robots**, at most 1280 pixels long and without metadata, for the account that sent it
  alone. One taken while mature content is on is hidden while it is off. Holodeck keeps none.
- **Read by a model on the home computer.** Kind Robots uses the thread's own model when it reads pictures and otherwise
  the first that does; with none, the buttons are off and say what to get. `PICTURE_OLLAMA_TAGS` in Kind Robots lists
  them, and Inkling joins there once it runs.

