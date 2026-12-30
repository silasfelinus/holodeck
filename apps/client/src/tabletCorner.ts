// The corner of the tablet's face, over the Settings tab: who is signed in, and, on the
// page, the rest of the page's own controls (owner direction 2026-12-23: signing in is
// the first screen for somebody who is not, "otherwise it should be a small icon in the
// tablet corner, near settings"). Layout, drawing and hit test only.
export type Rect = { x: number; y: number; width: number; height: number }
/** out: nobody signed in. ready: signed in outside a room. busy: on the way in, or back. in: in a room. trouble: turned away. */
export type AccountState = 'out' | 'ready' | 'busy' | 'in' | 'trouble'
export type AccountView = { state: AccountState; line: string; room: string; canLeave: boolean; canSignOut: boolean; canRejoin?: boolean; retryLabel?: string }
export type AccountControls = {
  view(): AccountView
  /** On the page: its own sheets with the sign-in boxes and with everything else. */
  sheet(which: 'account' | 'more'): void
  leave(): void
  rejoin(): void
  signOut(): void
}
export type CornerAction = 'account' | 'more'

const SIZE = { width: 56, height: 54 }, TOP = 18
/** From the right: More on the page only, since in a headset all there is has its tab already. */
export function cornerSpots(onPage: boolean): { action: CornerAction; rect: Rect }[] {
  const actions: CornerAction[] = onPage ? ['account', 'more'] : ['account']
  return actions.map((action, i) => ({ action, rect: { x: 736 - (actions.length - i) * SIZE.width - (actions.length - 1 - i) * 8, y: TOP, ...SIZE } }))
}
const within = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
export const cornerAt = (onPage: boolean, x: number, y: number): CornerAction | null => cornerSpots(onPage).find(({ rect }) => within(rect, x, y))?.action ?? null

const DOT: Readonly<Record<AccountState, string>> = { out: '#8fa3b5', ready: '#8ad9ee', busy: '#ffd287', in: '#6dff9a', trouble: '#ff8a7a' }
export function drawCorner(c: CanvasRenderingContext2D, onPage: boolean, state: AccountState, open: CornerAction | null) {
  c.save()
  for (const { action, rect: { x, y, width, height } } of cornerSpots(onPage)) {
    const mx = x + width / 2, my = y + height / 2
    c.fillStyle = action === open ? '#23796f' : '#28566a'; c.fillRect(x, y, width, height)
    c.fillStyle = '#ffffff'
    if (action === 'more') { for (const dx of [-13, 0, 13]) { c.beginPath(); c.arc(mx + dx, my, 4.5, 0, Math.PI * 2); c.fill() } continue }
    c.beginPath(); c.arc(mx, my - 8, 8.5, 0, Math.PI * 2); c.fill()
    c.beginPath(); c.arc(mx, my + 20, 16, Math.PI, Math.PI * 2); c.closePath(); c.fill()
    c.fillStyle = DOT[state]; c.strokeStyle = '#102438'; c.lineWidth = 3
    c.beginPath(); c.arc(x + width - 11, y + 12, 7.5, 0, Math.PI * 2); c.fill(); c.stroke()
  }
  c.restore()
}

/** The account's page in a headset, where nobody can type a password: what it is, and the two ways out. */
export const ACCOUNT_LEAVE: Rect = { x: 32, y: 330, width: 344, height: 62 }
export const ACCOUNT_SIGN_OUT: Rect = { x: 392, y: 330, width: 344, height: 62 }
export function accountAt(view: AccountView, x: number, y: number): 'leave' | 'rejoin' | 'sign-out' | null {
  if (within(ACCOUNT_LEAVE, x, y)) { if (view.canRejoin) return 'rejoin'; if (view.canLeave) return 'leave' }
  if (view.canSignOut && within(ACCOUNT_SIGN_OUT, x, y)) return 'sign-out'
  return null
}
export function drawAccount(c: CanvasRenderingContext2D, view: AccountView, button: (label: string, x: number, y: number, width: number, height: number, active?: boolean, disabled?: boolean) => void) {
  c.fillStyle = '#ffffff'; c.font = 'bold 32px sans-serif'
  c.fillText(view.room || (view.state === 'out' ? 'Looking round as a guest' : 'Kind Robots'), 32, 205, 704)
  c.fillStyle = '#a6c5d8'; c.font = '25px sans-serif'
  c.fillText(view.line, 32, 248, 704)
  if (view.state === 'out' || (view.state === 'trouble' && !view.canRejoin)) c.fillText('Sign in on the page before you put the headset on.', 32, 288, 704)
  button(view.canRejoin ? (view.retryLabel ?? 'Rejoin room') : 'Leave room', ACCOUNT_LEAVE.x, ACCOUNT_LEAVE.y, ACCOUNT_LEAVE.width, ACCOUNT_LEAVE.height, false, !view.canLeave && !view.canRejoin)
  button('Sign out', ACCOUNT_SIGN_OUT.x, ACCOUNT_SIGN_OUT.y, ACCOUNT_SIGN_OUT.width, ACCOUNT_SIGN_OUT.height, false, !view.canSignOut)
}
