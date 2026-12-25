// Text for the in-VR help card, pure so it can be unit tested. The card says
// how to use the controllers and what this headset is actually running.
export type HelpStatus = {
  build: string; stale: boolean; room: string | null
  /** The thumbstick that walks; the other one teleports and turns. Absent or `off`: both teleport. */
  walk?: 'left' | 'right' | 'off'
  /** The controllers are down and the headset follows the hands. */
  bare?: boolean
  /** A game is on, and both sticks are the tablet. */
  game?: boolean
  /** They are in the Abyssal Symphony, where one swims and hands move the water. */
  sea?: boolean
  controllers: { left: boolean; right: boolean }; teleport: { left: boolean; right: boolean }
}
type Line = { text: string; tone: 'title' | 'body' | 'warn' | 'dim' }
export const TABLET_HINT = 'Tablet: click both sticks together'
export function helpLines(status: HelpStatus): Line[] {
  const mark = (ok: boolean) => ok ? 'yes' : 'no'
  const walk = status.walk === 'left' || status.walk === 'right' ? status.walk : null
  const stick = walk === 'left' ? 'Right stick' : walk === 'right' ? 'Left stick' : 'Thumbstick'
  const foot: Line[] = [
    { text: (status.room ? 'Room: ' + status.room : 'Not in a room yet (local demo)') +
      ' · ' + (status.bare ? 'hands' : 'controllers') + ' L ' + mark(status.controllers.left) + ' R ' + mark(status.controllers.right) +
      ' · teleport L ' + mark(status.teleport.left) + ' R ' + mark(status.teleport.right), tone: 'dim' },
    { text: status.build, tone: status.stale ? 'warn' : 'dim' },
  ]
  const hands = 'Sweep · draw a circle · push · hold your hands together, then throw them apart'
  if (status.sea) return [
    { text: 'THE ABYSSAL SYMPHONY', tone: 'title' },
    ...(status.bare
      ? [{ text: walk ? 'Pinch the air and pull, ' + walk + ' hand: swim the way you look, up and down as well' : 'Walking is off · Tablet > Settings > Fit and walking', tone: 'body' as const },
        { text: (walk ? 'The other hand' : 'Pinch the air and') + ': push out to aim, let go to teleport · pull sideways to turn', tone: 'body' as const }]
      : [{ text: walk ? (walk === 'left' ? 'Left' : 'Right') + ' stick: swim the way you look, up and down as well' : 'Walking is off · Tablet > Settings > Fit and walking', tone: 'body' as const },
        { text: 'Hold A: swim up · let go of everything: hang where you are', tone: 'body' as const },
        { text: stick + ': forward to teleport, left or right to turn', tone: 'body' as const }]),
    { text: hands, tone: 'body' },
    { text: 'Point a finger: a school of fish follows' + (status.bare ? '' : ' (grip) · Trigger on open water: call one'), tone: 'body' },
    { text: 'Press the seashell for music · a sister, and she comes down to dance', tone: 'body' },
    { text: 'Touch the coral pipes, the bell, the clam, the conch and the lantern', tone: 'body' },
    { text: status.bare ? 'Look at your palm: touch the small tablet by your wrist to open yours' : 'B or Y: the tablet · Left X: play or pause · click the left stick for this card', tone: 'dim' },
    ...foot,
  ]
  if (status.bare) return [
    { text: 'HOLODECK WITH BARE HANDS', tone: 'title' },
    { text: 'Point and pinch: press what the ray is on', tone: 'body' },
    { text: 'Look at your palm: touch the small tablet by your wrist to open yours', tone: 'body' },
    { text: walk ? 'Pinch the air and pull, ' + walk + ' hand: walk that way' : 'Walking is off · Tablet > Settings > Fit and walking', tone: 'body' },
    { text: (walk ? 'The other hand' : 'Pinch the air and') + ': push out to aim, let go to teleport · pull sideways to turn', tone: 'body' },
    { text: 'Make a fist: take hold of a comic or the tablet', tone: 'body' },
    { text: 'Swipe your thumb along your finger: turn', tone: 'body' },
    { text: 'Pick up a controller and it all changes back', tone: 'dim' },
    ...foot,
  ]
  const lines: Line[] = [
    { text: 'HOLODECK CONTROLS', tone: 'title' },
    ...(status.game
      ? [{ text: 'In a game, both sticks clicked together: open or close the tablet', tone: 'body' as const }, { text: 'B or Y held: talk · a tap opens nothing until the game is over', tone: 'body' as const }]
      : [{ text: 'B or Y: open or close the tablet in that hand · hold it: talk', tone: 'body' as const }, { text: 'In a game: click both sticks together for the tablet', tone: 'body' as const }]),
    { text: 'Tablet out: that hand\'s stick and trigger work it · the other hand points or moves you', tone: 'body' },
    { text: 'Grip: take the tablet across, turn a comic by its edge or carry it', tone: 'body' },
    { text: 'Trigger: press buttons (Library, Looks > Station, Settings > Controls)', tone: 'body' },
    { text: (walk ? (walk === 'left' ? 'Left' : 'Right') + ' stick: walk · ' : '') + stick + ' forward: aim, let go to teleport', tone: 'body' },
    { text: stick + ' left or right: turn · Tablet > Settings > Fit and walking', tone: 'body' },
    { text: 'Left X: play or pause · twice: next one', tone: 'body' },
    // Photosensitivity note (t-105); kept small so the card still fits its 640 px texture.
    { text: 'Skies move and can pulse with sound · Tablet > Looks > Sky turns them down or off', tone: 'dim' },
    { text: 'Click the left thumbstick to show or hide this card, or the Infinite Gallery\'s board in there', tone: 'dim' },
    ...foot,
  ]
  return lines
}
