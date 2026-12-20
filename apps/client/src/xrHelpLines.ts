// Text for the in-VR help card, pure so it can be unit tested. The card says
// how to use the controllers and what this headset is actually running.
export type HelpStatus = {
  build: string; stale: boolean; room: string | null
  controllers: { left: boolean; right: boolean }; teleport: { left: boolean; right: boolean }
}
export function helpLines(status: HelpStatus): { text: string; tone: 'title' | 'body' | 'warn' | 'dim' }[] {
  const mark = (ok: boolean) => ok ? 'yes' : 'no'
  const lines: { text: string; tone: 'title' | 'body' | 'warn' | 'dim' }[] = [
    { text: 'HOLODECK CONTROLS', tone: 'title' },
    { text: 'Left grip: hold up the tablet · other grip near it: pass', tone: 'body' },
    { text: 'Trigger: press buttons (Library, Media, Looks > Station)', tone: 'body' },
    { text: 'Thumbstick forward: aim, then let go to teleport', tone: 'body' },
    { text: 'Thumbstick left or right: turn', tone: 'body' },
    { text: 'Left X: play or pause · Left Y: next · Right B: hold to talk', tone: 'body' },
    // Photosensitivity note (t-105); kept small so the card still fits its 600 px texture.
    { text: 'Skies move and can pulse with sound · Tablet > Looks > Sky turns them down or off', tone: 'dim' },
    { text: 'Click the left thumbstick to show or hide this card', tone: 'dim' },
    { text: (status.room ? 'Room: ' + status.room : 'Not in a room yet (local demo)') +
      ' · controllers L ' + mark(status.controllers.left) + ' R ' + mark(status.controllers.right) +
      ' · teleport L ' + mark(status.teleport.left) + ' R ' + mark(status.teleport.right), tone: 'dim' },
    { text: status.build, tone: status.stale ? 'warn' : 'dim' },
  ]
  return lines
}
