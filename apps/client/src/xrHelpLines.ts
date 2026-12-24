// Text for the in-VR help card, pure so it can be unit tested. The card says
// how to use the controllers and what this headset is actually running.
export type HelpStatus = {
  build: string; stale: boolean; room: string | null
  /** The thumbstick that walks; the other one teleports and turns. Absent or `off`: both teleport. */
  walk?: 'left' | 'right' | 'off'
  /** A game is on, and both sticks are the tablet. */
  game?: boolean
  controllers: { left: boolean; right: boolean }; teleport: { left: boolean; right: boolean }
}
export const TABLET_HINT = 'Tablet: click both sticks together'
export function helpLines(status: HelpStatus): { text: string; tone: 'title' | 'body' | 'warn' | 'dim' }[] {
  const mark = (ok: boolean) => ok ? 'yes' : 'no'
  const walk = status.walk === 'left' || status.walk === 'right' ? status.walk : null
  const stick = walk === 'left' ? 'Right stick' : walk === 'right' ? 'Left stick' : 'Thumbstick'
  const lines: { text: string; tone: 'title' | 'body' | 'warn' | 'dim' }[] = [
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
    { text: (status.room ? 'Room: ' + status.room : 'Not in a room yet (local demo)') +
      ' · controllers L ' + mark(status.controllers.left) + ' R ' + mark(status.controllers.right) +
      ' · teleport L ' + mark(status.teleport.left) + ' R ' + mark(status.teleport.right), tone: 'dim' },
    { text: status.build, tone: status.stale ? 'warn' : 'dim' },
  ]
  return lines
}
