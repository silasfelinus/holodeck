// The Serendipity test walkthrough's script: what the owner tries at each
// step, the question they answer, and what the step needs set up first.
// Pure data. Every label quoted here is the wording on screen in Holodeck or
// on Kind Robots' Serendipity page; the unit test keeps each step inside what
// fits on the tablet. Raise WALK_SCRIPT_VERSION when a step's meaning changes,
// so an old answer is never read as an answer to the new step.
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { WalkMode, WalkPanel } from '../../../packages/scene-protocol/walkthrough.ts'

export const WALK_SCRIPT_VERSION = 1
export const WALK_PARTS = { room: 'In the Holodeck', page: "Serendipity's page on the PC screen" } as const
export type WalkPart = keyof typeof WALK_PARTS
/** A tablet page the step works on (the flat page opens its own matching panel). */
export type WalkOpen = 'library' | 'avatar-wardrobe' | 'desktop'
export type WalkSpot = 'sisters' | 'media-room'
export type WalkGo = { label: string; open?: WalkOpen; subject?: CompanionSlug; spot?: WalkSpot }
export type WalkStep = {
  id: string
  part: WalkPart
  title: string
  text: string
  ask: string
  /** Three quick reasons for a Problem answer; "Something else" is always offered too. */
  problems: readonly [string, string, string]
  /** What "set the stage" does inside the Holodeck. */
  go?: WalkGo
  /** What the Serendipity page shows while this step is current. */
  page?: { panel: WalkPanel | null; mode: WalkMode | null; voice?: boolean }
  /** Where the feature was built, for whoever reads the results. */
  built: string
}

export const WALK_OTHER_REASON = 'Something else'
/** Characters per tablet line at the step text size, and how many lines fit. */
export const WALK_LINE = 58
export const WALK_LINES = 4

export const WALK_STEPS: readonly WalkStep[] = [
  {
    id: 'room-joined', part: 'room', title: 'Signed in and in your room',
    text: 'Sign in with Kind Robots and join your room. The room panel reads Shared room · connected. This walkthrough only opens for your owner account, and each answer saves the moment you press it.',
    ask: 'Are you in your room, signed in as you?',
    problems: ['Could not sign in', 'Signed in but no room joined', 'An answer would not save'],
    built: 'Holodeck sign-in; Kind Robots #7709',
  },
  {
    id: 'serendipity-standing', part: 'room', title: 'Serendipity stands in the hall',
    text: 'Press Go to the sisters. Serendipity stands in front of you with her name on a card above her head. She breathes, blinks and looks at you when you come near.',
    ask: 'Can you see her and read her name card?',
    problems: ['Nobody is standing there', 'A plain stand-in figure instead of her', 'Wrong place or facing away'],
    go: { label: 'Go to the sisters', spot: 'sisters' },
    built: 'Kind Robots #7706; Holodeck #230',
  },
  {
    id: 'sabrina-standing', part: 'room', title: 'Sabrina stands beside her',
    text: 'Sabrina Casanova stands to the right of Serendipity. Everyone sees both sisters. Only an account with mature content on can pick Sabrina on the talk card.',
    ask: "Is Sabrina there, on Serendipity's right?",
    problems: ['Sabrina is missing', 'Their names are swapped', 'The talk card does not offer her'],
    go: { label: 'Go to the sisters', spot: 'sisters' },
    built: 'Kind Robots #7706; Holodeck #230',
  },
  {
    id: 'dress-serendipity', part: 'room', title: 'Dress Serendipity',
    text: 'On the tablet open Looks, then My avatar, and press Who until it reads Serendipity. Press Next preset, then Save her look. The dressing mirror shows it; her figure in the hall keeps its own outfit for now.',
    ask: 'Does the mirror show the look you saved?',
    problems: ['No Who button', 'Save her look failed', 'The mirror did not change'],
    go: { label: 'Open her wardrobe', open: 'avatar-wardrobe', subject: 'serendipity' },
    built: 'Kind Robots #7706; Holodeck #230',
  },
  {
    id: 'dress-sabrina', part: 'room', title: 'Dress Sabrina',
    text: 'In My avatar press Who until it reads Sabrina. Press Next preset or change a color, then Save her look. The dressing mirror should change, and Serendipity should keep her own look.',
    ask: 'Did Sabrina change and Serendipity stay as she was?',
    problems: ['Sabrina is not offered', 'Save her look failed', 'The wrong sister changed'],
    go: { label: 'Open her wardrobe', open: 'avatar-wardrobe', subject: 'sabrina' },
    built: 'Kind Robots #7706; Holodeck #230',
  },
  {
    id: 'looks-persist', part: 'room', title: 'Saved looks survive a reload',
    text: 'Leave VR, reload the Holodeck page and come back in. In My avatar both sisters should still have the looks you saved. This walkthrough reopens at the first step you have not answered.',
    ask: 'Were both saved looks still there?',
    problems: ['Back to the default looks', 'Only one sister kept hers', 'Could not get back in'],
    go: { label: 'Go to the sisters', spot: 'sisters' },
    built: 'Kind Robots #7706 (saved looks table)',
  },
  {
    id: 'library-all', part: 'room', title: 'The Library lists every library',
    text: "Open the tablet's Library tab and open any library. Press Up until that button reads All libraries, then press it. You should get one row per library, and a tap opens it.",
    ask: 'Do you get the list and can you open a library?',
    problems: ['No All libraries button', 'The list is empty', 'A library would not open'],
    go: { label: 'Open the Library', open: 'library' },
    built: 'Holodeck #232; Kind Robots #7681',
  },
  {
    id: 'library-style', part: 'room', title: 'Style opens the Looks page',
    text: 'On the Library page press Style. It opens Looks, where you change the visual style, your equipment and the media station style. Say so if you meant another kind of style.',
    ask: 'Did Style lead to what you wanted to change?',
    problems: ['Style did nothing', 'It opened the wrong page', 'I meant a different style'],
    go: { label: 'Open the Library', open: 'library' },
    built: 'Holodeck #232',
  },
  {
    id: 'library-music', part: 'room', title: 'Play music from the Library',
    text: "In the Library open a music folder and tap a track. It should play for you alone. Now playing shows its title and a timeline, and the left controller's X pauses and Y skips.",
    ask: 'Did the track play, pause and skip?',
    problems: ['It would not start', 'No sound', 'X or Y did nothing'],
    go: { label: 'Open the Library', open: 'library' },
    built: 'Holodeck media library; Holodeck #210',
  },
  {
    id: 'library-screen', part: 'room', title: 'A film and a photo on the screen',
    text: 'In the Library tap a film, then a photo. Each opens privately on the big screen in the Media Room, through the doorway straight ahead of the hall. A photo starts a slideshow of its folder.',
    ask: 'Did the film and the photo both show?',
    problems: ['The film would not play', 'The photo did not show', 'Picture but no sound'],
    go: { label: 'Go to the screen', spot: 'media-room' },
    built: 'Holodeck media library; Holodeck #210',
  },
  {
    id: 'pc-screen', part: 'page', title: 'Bring up the PC screen',
    text: "Press Desktop at the top of the tablet, then Start desktop. Ferngrotto's screen appears on the Media Room's big screen. Point and pull the trigger to click. A on the right hand is right click.",
    ask: "Can you see and click the PC's screen?",
    problems: ['No Desktop controls', 'Start desktop did nothing', 'A picture, but clicks do nothing'],
    go: { label: 'Open Desktop', open: 'desktop' },
    built: 'Holodeck virtual PC desktop',
  },
  {
    id: 'page-follows', part: 'page', title: 'Open Serendipity on that PC',
    text: "In the PC's browser open kindrobots.org/admin/serendipity, signed in as you. A Holodeck walkthrough banner should name this step. From here the page changes panel and companion by itself.",
    ask: 'Does the banner show and name this step?',
    problems: ['No banner on the page', 'The banner names another step', 'The page did not change panel'],
    go: { label: 'Set the PC page' },
    page: { panel: 'chat', mode: 'standard' },
    built: 'Kind Robots #7712',
  },
  {
    id: 'companion-reply', part: 'page', title: 'Ask Serendipity something',
    text: 'On Companion type a question in Talk to Serendipity and press Chat. She should answer in text. She also speaks if Automatically speak completed replies is on under Connection & mic.',
    ask: 'Did she answer, in text and aloud?',
    problems: ['No answer came', 'Text but no voice', 'The wrong companion answered'],
    go: { label: 'Set the PC page' },
    page: { panel: 'chat', mode: 'standard' },
    built: 'Serendipity t-024; Kind Robots #7611',
  },
  {
    id: 'turn-timing', part: 'page', title: 'How fast she answers',
    text: 'After her reply, a line titled Turn timing (browser observations) lists Receipt, Worker, Text and Automatic speech event in milliseconds. The aim is speech starting within about 3000 ms.',
    ask: 'Did she start speaking within about 3 seconds?',
    problems: ['No timing line', 'Slower than 3 seconds', 'It says Resumed turn'],
    go: { label: 'Set the PC page' },
    page: { panel: 'chat', mode: 'standard' },
    built: 'Serendipity t-024; Kind Robots #7611',
  },
  {
    id: 'conversation-mode', part: 'page', title: 'Conversation mode',
    text: "Switch Texting on, press the mic button, then the chat-bubble button beside it. Say hey Serendipity, talk for a few turns, then say goodbye. The PC's own microphone does the listening.",
    ask: 'Did she keep listening until you said goodbye?',
    problems: ['No chat-bubble button', 'She stopped after one phrase', 'Goodbye did not end it'],
    go: { label: 'Set the PC page' },
    page: { panel: 'chat', mode: 'standard' },
    built: 'Serendipity t-025; Kind Robots #7682',
  },
  {
    id: 'serendipity-voice', part: 'page', title: 'Give Serendipity her voice',
    text: 'Voices opens on Serendipity. Choose Kokoro (in this browser) as the speech engine, pick a Kokoro voice and press Preview voice, then Save private voice profile. Ask her something and listen.',
    ask: 'Does she speak in the voice you saved?',
    problems: ['Preview voice was silent', 'The profile would not save', 'Her reply used another voice'],
    go: { label: 'Set the PC page' },
    page: { panel: 'voices', mode: 'standard', voice: true },
    built: 'Serendipity t-026 and t-028; Kind Robots #7696',
  },
  {
    id: 'sabrina-voice', part: 'page', title: "Sabrina's own voice and Cabaret",
    text: 'The page switches to Sabrina Casanova and opens her voice. Under Speaking presets and advanced settings press Cabaret, then Preview voice and save. Ask her something on Companion.',
    ask: 'Does Sabrina sound like herself, not Serendipity?',
    problems: ['Sabrina is not offered', 'No Cabaret preset', 'Same voice as Serendipity'],
    go: { label: 'Set the PC page' },
    page: { panel: 'voices', mode: 'mature', voice: true },
    built: 'Serendipity t-026 and t-028; Kind Robots #7696',
  },
  {
    id: 'lip-sync', part: 'page', title: 'Her portrait moves as she speaks',
    text: 'Back on Companion with Serendipity, ask something and watch her portrait while she talks. It should move with the sound of her voice and come to rest when she stops.',
    ask: 'Does the portrait move in time with her voice?',
    problems: ['No movement at all', 'Out of time with the voice', 'It keeps moving after she stops'],
    go: { label: 'Set the PC page' },
    page: { panel: 'chat', mode: 'standard' },
    built: 'Serendipity t-052; Kind Robots #7688',
  },
  {
    id: 'mouth-art', part: 'page', title: 'Review the drawn mouth shapes',
    text: 'Under Connection & mic open Lip-sync timing (admin) and tick Preview unreviewed mouth shapes. Check the outlined mouth box sits on her mouth and all eight shapes look like her.',
    ask: 'Are the box and the eight shapes right?',
    problems: ['Fewer than 8 shapes loaded', 'The box is in the wrong place', 'The shapes do not look like her'],
    go: { label: 'Set the PC page' },
    page: { panel: 'settings', mode: 'standard' },
    built: 'Serendipity t-053; Kind Robots #7702',
  },
  {
    id: 'media-browse', part: 'page', title: "Serendipity's Media panel",
    text: 'Media should list the same libraries as the Holodeck tablet. Choose a library, set Media type to Music / audio, then to Books / comics / documents, and press Search or Browse each time.',
    ask: 'Same libraries as the tablet, with every type?',
    problems: ['Media service not configured', 'Libraries differ from the tablet', 'A media type is missing'],
    go: { label: 'Set the PC page' },
    page: { panel: 'media', mode: 'standard' },
    built: 'Serendipity t-033; Kind Robots #7681; Holodeck #209',
  },
  {
    id: 'media-play', part: 'page', title: 'Play and read from the page',
    text: 'Tap a track, then a film, then a comic or PDF. Each opens on the stage above the panels. On Companion you can also type play music and a title. Music reads Quieter while talking when she speaks.',
    ask: 'Did music, a film and a document all open?',
    problems: ['Music or film would not play', 'The comic or PDF would not open', 'The typed command did nothing'],
    go: { label: 'Set the PC page' },
    page: { panel: 'media', mode: 'standard' },
    built: 'Serendipity t-034; Kind Robots #7698; Holodeck #210',
  },
  {
    id: 'video-create', part: 'page', title: 'Queue a short video',
    text: "On Create video type a Motion prompt and press Queue private clip. This uses Ferngrotto's GPU for a 2.5 second clip, so skip it while art is rendering. It should appear under My clips.",
    ask: 'Did the clip render and play?',
    problems: ['It would not queue', 'Queued but never finished', 'Finished but will not play'],
    go: { label: 'Set the PC page' },
    page: { panel: 'video', mode: 'standard' },
    built: 'Serendipity t-057; Kind Robots #7607',
  },
  {
    id: 'ops-github', part: 'page', title: 'Operations: GitHub',
    text: 'On Operations open the GitHub tile. Pull requests should list open pull requests with their checks, and Issues should list issues. Only look: Merge now and Queue fix act for real.',
    ask: 'Do pull requests and issues show correctly?',
    problems: ['The tile is empty or shows an error', 'Checks or reviews look wrong', 'Issues are missing'],
    go: { label: 'Set the PC page' },
    page: { panel: 'operations', mode: 'standard' },
    built: 'Serendipity t-038 to t-041; Kind Robots #7679, #7694',
  },
  {
    id: 'ops-inbox', part: 'page', title: 'Operations: inbox and Alexandria',
    text: 'The Kind Robots tile is your inbox, with Mark read. The Alexandria tile still reads Read-only health adapter not verified yet. That wording is expected until its adapter is checked.',
    ask: 'Does the inbox tile show your notices?',
    problems: ['The inbox tile is missing', 'It is empty when it should not be', 'Mark read failed'],
    go: { label: 'Set the PC page' },
    page: { panel: 'operations', mode: 'standard' },
    built: 'Serendipity t-045 and t-049; Kind Robots #7595, #7605',
  },
  {
    id: 'god-button', part: 'page', title: 'God Button: preview only',
    text: 'Open the God Button tile. Under Apply an override choose a saved preset in Start from and press Preview. Stop there: Apply override changes the site for everyone until Restore normal settings.',
    ask: 'Did Preview describe the change correctly?',
    problems: ['No controls are shown', 'Preview failed', 'The preview described it wrongly'],
    go: { label: 'Set the PC page' },
    page: { panel: 'operations', mode: 'standard' },
    built: 'Serendipity t-046 and t-047; Kind Robots #7684, #7699',
  },
]

/** Wrap one paragraph to tablet lines by character count; a long word gets its own line. */
export function wrapWalkText(text: string, width = WALK_LINE): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line) line = word
    else if (line.length + 1 + word.length <= width) line += ' ' + word
    else { lines.push(line); line = word }
  }
  if (line) lines.push(line)
  return lines
}
