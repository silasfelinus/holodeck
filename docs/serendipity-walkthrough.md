# Serendipity test walkthrough

A step-by-step run, inside the Holodeck, through the Serendipity features that
are built but still wait on a live check. Each step says what to try, asks one
question, and saves the answer the moment a button is pressed. It opens only
for the owner (a Kind Robots administrator, signed in and in a room).

Status: built and covered by unit tests, a room-service integration test and a
short section of the browser smoke. **Nothing here has run on a real headset,
against the live Kind Robots site, or with the real PC desktop yet.**

## Where it is

- **In the headset:** the tablet's title turns into a **Walkthrough** button
  (with a count such as `Walkthrough · 3/25`) once Kind Robots has confirmed
  the owner. It opens the step page: **Works**, **Problem**, **Skip**, back and
  forward arrows, a stage button and **Results**.
- **On the flat page:** a **Serendipity test walkthrough** panel at the bottom
  right, with the same steps plus a note field, since typing is easy there.

Both draw one shared state, so a run can move between them.

## What a press does

- **Works**, **Skip** and a **Problem** reason each append one answer to the
  owner's Kind Robots account and move to the next step. Problem asks for a
  quick reason first (three specific ones per step and *Something else*).
- An answer that could not be sent stays queued in the page and goes out on
  the next press or reconnect. It is not kept across a page reload.
- Answering a step again appends a new answer; the earlier one stays in
  Kind Robots' history.
- The run reopens at the first unanswered step. Answers given to an older
  script version are history, not answers to the current step.

## Setting the stage

Each step can set up what it needs:

- **In the Holodeck**, the stage button opens the tablet page the step works on
  (Library, My avatar with the right sister selected, Desktop) or stands the
  owner where the step happens (in front of the sisters, or at the Media
  Room's screen). On the flat page it opens the matching panel or dialog.
- **On Serendipity's own page**, the walkthrough tells Kind Robots which step
  is current. The page at `/admin/serendipity` shows a *Holodeck walkthrough*
  banner and switches to the panel and companion the step needs (Serendipity
  or Sabrina Casanova, which also selects the standard or mature chat model),
  and opens the voice picker for the voice steps. The stage button sends the
  step again. The banner has **Stop following**.

The second half of the script tests Serendipity's page through the
[virtual PC desktop](virtual-desktop.md): start the room service with
`--desktop on`, start the desktop from the tablet, and open the Serendipity
page in the PC's browser. Sound comes from the PC's speakers and its own
microphone listens; the desktop picture carries no audio.

## Where the answers go

- Kind Robots keeps them (tables `HolodeckWalkthroughAnswer` and
  `HolodeckWalkthroughStage`). The room service relays validated data over
  `POST /account/walkthrough` (`load`, `answer`, `stage`, `report`) with the
  same account scope and limits as `/account/avatar`. It stores nothing.
- `GET /api/holodeck/walkthrough/report` on Kind Robots returns the newest
  answer per step and the full history to an administrator or an agent holding
  an admin credential.
- **Send to the agents** on the Results page files one issue on the public
  Kind Robots repository with the answers and notes, labelled
  `project:serendipity`. It takes two presses and never happens by itself.

## The script

The steps live in `apps/client/src/walkthroughScript.ts`: an id, a title, the
text, the question, three problem reasons, an optional Holodeck stage and an
optional Serendipity page stage. A unit test keeps every step inside what the
tablet can show and inside what Kind Robots accepts. To add or change a step,
edit that list; raise `WALK_SCRIPT_VERSION` when a step's meaning changes.

Version 1 covers, in order: sign-in and room; Serendipity and Sabrina standing
in the hall; dressing each sister and the looks surviving a reload; the tablet
Library (all libraries, Style, music, a film and a photo); the PC screen;
Serendipity's page following the steps; a typed question and spoken reply;
reply timing; conversation mode; Serendipity's and Sabrina's voices; the
portrait moving with speech; the drawn mouth shapes; the Media panel and
playback; a short video; and the Operations tiles (GitHub, inbox and
Alexandria, God Button preview).

## What is untested

- A physical Quest: the tablet page's legibility, the stage button's move in
  VR (it writes the same camera position the controller teleport does) and
  the Walkthrough entry replacing the tablet title.
- The live Kind Robots routes and migration, the banner and panel switching on
  the real Serendipity page, and the results issue.
- Every step's instructions against the real hardware: they quote the labels
  in the code as of 2026-12-20.

## Not covered by the walkthrough

These cannot be done from inside the Holodeck and stay separate:

- The local speech benchmark scripts and the lip-sync timing receipts, which
  run in PowerShell on Ferngrotto.
- The Windows microphone app, and the **Dedicated conversation** GPU handoff.
