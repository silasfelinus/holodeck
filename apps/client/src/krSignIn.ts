// Join a private room without copying credentials. "Sign in with Kind Robots"
// opens kindrobots.org/holodeck/connect in a popup; that page answers this
// window's hello with the signed-in admin's session (Kind Robots
// utils/holodeckHandoff.ts checks this exact tailnet origin first). The
// session stays in memory like a typed one: never stored, logged or put in a
// URL. The room service address and last room are not secrets and are
// remembered on this device; the room list comes from the room service.
// The direct username and password sign-in below keeps its session on the
// device instead.

export const KR_ORIGIN = 'https://kindrobots.org'
export const HELLO = 'kr-holodeck:hello'
export const SESSION = 'kr-holodeck:session'
export const DENIED = 'kr-holodeck:denied'
const ENDPOINT_KEY = 'holodeck:room-endpoint'
const ROOM_KEY = 'holodeck:room-id'
const SESSION_KEY = 'holodeck:kr-session'
const JWT = /^[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export class SignInError extends Error {
  readonly reason: 'blocked' | 'closed' | 'denied' | 'timeout'
  constructor(reason: 'blocked' | 'closed' | 'denied' | 'timeout') { super(reason); this.reason = reason }
}

export function makeNonce(): string {
  return [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(16).padStart(2, '0')).join('')
}

/** The popup's answer for this nonce: a session, a denial, or nothing. */
export function readAnswer(data: unknown, nonce: string): { token: string } | 'denied' | null {
  const row = data as Record<string, unknown> | null
  if (!row || typeof row !== 'object' || row.nonce !== nonce) return null
  if (row.type === DENIED) return 'denied'
  if (row.type !== SESSION || typeof row.token !== 'string' || row.token.length > 8192 || !JWT.test(row.token)) return null
  return { token: row.token }
}

type Popup = Pick<Window, 'postMessage' | 'close'> & { closed: boolean }
type Host = {
  open: (url: string) => Popup | null
  addEventListener: (type: 'message', listener: (event: MessageEvent) => void) => void
  removeEventListener: (type: 'message', listener: (event: MessageEvent) => void) => void
}

/** Must run from a click so the browser allows the popup. */
export function requestKindRobotsSession(options: { host?: Host; origin?: string; timeoutMs?: number; intervalMs?: number } = {}): Promise<string> {
  const origin = options.origin ?? KR_ORIGIN
  const host: Host = options.host ?? {
    open: url => window.open(url, 'kr-holodeck-sign-in', 'popup,width=480,height=640'),
    addEventListener: (type, listener) => window.addEventListener(type, listener),
    removeEventListener: (type, listener) => window.removeEventListener(type, listener),
  }
  const popup = host.open(origin + '/holodeck/connect')
  if (!popup) return Promise.reject(new SignInError('blocked'))
  const nonce = makeNonce()
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + (options.timeoutMs ?? 180_000)
    const finish = (error: SignInError | null, token = '') => {
      clearInterval(timer)
      host.removeEventListener('message', listener)
      if (error) reject(error)
      else resolve(token)
    }
    const listener = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== (popup as unknown)) return
      const answer = readAnswer(event.data, nonce)
      if (!answer) return
      if (answer === 'denied') finish(new SignInError('denied'))
      else { finish(null, answer.token); try { popup.close() } catch { /* already closing */ } }
    }
    // Hello repeats: the popup may still be loading or detouring through sign-in.
    const timer = setInterval(() => {
      if (popup.closed) return finish(new SignInError('closed'))
      if (Date.now() > deadline) { try { popup.close() } catch { /* ignore */ } return finish(new SignInError('timeout')) }
      try { popup.postMessage({ type: HELLO, nonce }, origin) } catch { /* cross-origin navigation in progress */ }
    }, options.intervalMs ?? 400)
    host.addEventListener('message', listener)
  })
}

export type RoomChoice = { roomId: string; name: string; role: 'owner' | 'editor' | 'viewer' }

export function parseRoomList(data: unknown): RoomChoice[] {
  const rooms = (data as { rooms?: unknown } | null)?.rooms
  if (!Array.isArray(rooms) || rooms.length > 100) throw new Error('Invalid room list')
  return rooms.map(row => {
    if (!row || typeof row.roomId !== 'string' || !UUID.test(row.roomId) || typeof row.name !== 'string' ||
        !['owner', 'editor', 'viewer'].includes(row.role)) throw new Error('Invalid room list')
    return { roomId: row.roomId, name: row.name.slice(0, 120), role: row.role }
  })
}

export async function listRooms(endpoint: string, bearer: string, fetcher: typeof fetch = fetch): Promise<RoomChoice[]> {
  const response = await fetcher(new URL('/rooms/list', endpoint).toString(), {
    method: 'POST', body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error('Room list refused (' + response.status + ')')
  return parseRoomList(await response.json())
}

/** An admin's own room, made on first sign-in. Null when this account may not create one. */
export async function ensureRoom(endpoint: string, bearer: string, fetcher: typeof fetch = fetch): Promise<RoomChoice | null> {
  const response = await fetcher(new URL('/rooms/ensure', endpoint).toString(), {
    method: 'POST', body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20_000),
  })
  if (response.status === 403) return null
  if (!response.ok) throw new Error('Room creation refused (' + response.status + ')')
  const [room] = parseRoomList({ rooms: [(await response.json())?.room] })
  return room ?? null
}

/** The account's rooms; an admin with none gets one made for them. */
export async function roomsForSignIn(endpoint: string, bearer: string, fetcher: typeof fetch = fetch): Promise<RoomChoice[]> {
  const rooms = await listRooms(endpoint, bearer, fetcher)
  if (rooms.length) return rooms
  const made = await ensureRoom(endpoint, bearer, fetcher)
  return made ? [made] : []
}

/** Remembered room, else the only room, else the caller asks. */
export function pickRoom(rooms: readonly RoomChoice[], remembered: string | null): RoomChoice | null {
  return rooms.find(room => room.roomId === remembered) ?? (rooms.length === 1 ? rooms[0]! : null)
}

type Store = Pick<Storage, 'getItem' | 'setItem'>
function read(store: Store | undefined, key: string) { try { return store?.getItem(key) ?? null } catch { return null } }

/**
 * Room service address. Under a public name (reverse proxy) the page itself
 * forwards to the room service, so it is this page's own origin. Otherwise:
 * remembered, else the deployment's, else this host on 8787 over HTTPS.
 */
export function defaultEndpoint(store: Store | undefined, configured: string, page: { protocol: string; hostname: string; origin?: string },
  sameOriginHosts: readonly string[] = []): string {
  if (page.protocol === 'https:' && page.origin && sameOriginHosts.includes(page.hostname.toLowerCase())) return page.origin
  const remembered = read(store, ENDPOINT_KEY)
  for (const value of [remembered, configured]) {
    if (!value) continue
    try { const url = new URL(value); if (url.origin === value && (url.protocol === 'https:' || url.hostname === '127.0.0.1' || url.hostname === 'localhost')) return value } catch { /* ignore */ }
  }
  return page.protocol === 'https:' ? 'https://' + page.hostname + ':8787' : ''
}

export function rememberedRoom(store: Store | undefined): string | null {
  const value = read(store, ROOM_KEY)
  return value && UUID.test(value) ? value : null
}

export function rememberJoin(store: Store | undefined, endpoint: string, roomId: string) {
  try { store?.setItem(ENDPOINT_KEY, endpoint); if (UUID.test(roomId)) store?.setItem(ROOM_KEY, roomId) } catch { /* no storage */ }
}

// Direct sign-in: the page posts the username and password to its own
// /kr-login route, which the Holodeck server forwards to Kind Robots'
// /api/auth/login with cookies stripped. Only the session it returns is kept,
// on this device, so later visits sign in and rejoin by themselves. The
// password is never stored. Access is whatever the account has: admins and
// family accounts get the rooms and media shared with them.
export class LoginError extends Error {
  readonly reason: 'credentials' | 'busy' | 'unavailable'
  constructor(reason: LoginError['reason']) { super(reason); this.reason = reason }
}

export async function loginWithPassword(username: string, password: string, fetcher: typeof fetch = fetch): Promise<string> {
  const name = username.trim()
  if (!name || !password || name.length > 200 || password.length > 1024) throw new LoginError('credentials')
  let response: Response
  try {
    response = await fetcher('/kr-login', {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ username: name, password }), signal: AbortSignal.timeout(20_000),
    })
  } catch { throw new LoginError('unavailable') }
  if (response.status === 401 || response.status === 403) throw new LoginError('credentials')
  if (response.status === 429) throw new LoginError('busy')
  const body = await response.json().catch(() => null) as { success?: unknown; data?: { token?: unknown } } | null
  const token = body?.success === true ? body.data?.token : undefined
  if (!response.ok || typeof token !== 'string' || token.length > 8192 || !JWT.test(token)) throw new LoginError('unavailable')
  return token
}

export function rememberSession(store: Store | undefined, token: string) {
  if (!JWT.test(token) || token.length > 8192) return
  try { store?.setItem(SESSION_KEY, token) } catch { /* no storage: signed in for this visit only */ }
}

export function rememberedSession(store: Store | undefined): string | null {
  const value = read(store, SESSION_KEY)
  return value && value.length <= 8192 && JWT.test(value) ? value : null
}

export function forgetSession(store: (Store & Partial<Pick<Storage, 'removeItem'>>) | undefined) {
  try { store?.removeItem ? store.removeItem(SESSION_KEY) : store?.setItem(SESSION_KEY, '') } catch { /* nothing kept */ }
}

/** True when the room service refused this session (expired or not allowed), not a network fault. */
export function sessionRefused(error: unknown): boolean {
  return error instanceof Error && /\((401|403)\)$/.test(error.message)
}

// Google sign-in: Google only returns to kindrobots.org, and its pages cut a
// popup's link to its opener, so this window goes to Kind Robots and comes
// back with the session in the fragment (#kr-session=…&state=…). The state is
// a fresh nonce kept in this tab only; a fragment without the matching state
// is ignored.
const STATE_KEY = 'holodeck:kr-return-state'
type TabStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function googleSignInUrl(tab: TabStore | undefined, pageOrigin: string, origin = KR_ORIGIN): string {
  const state = makeNonce()
  try { tab?.setItem(STATE_KEY, state) } catch { /* no tab storage: the return is ignored */ }
  return origin + '/holodeck/connect?' + new URLSearchParams({ return: pageOrigin, state, via: 'google' }).toString()
}

/** The session a Kind Robots redirect brought back, if its state is ours. Consumes the state. */
export function readReturnedSession(hash: string, tab: TabStore | undefined): string | null {
  if (!hash.startsWith('#') || !hash.includes('kr-session=')) return null
  const params = new URLSearchParams(hash.slice(1))
  let expected: string | null = null
  try { expected = tab?.getItem(STATE_KEY) ?? null; tab?.removeItem(STATE_KEY) } catch { /* nothing kept */ }
  const token = params.get('kr-session') ?? ''
  if (!expected || params.get('state') !== expected || token.length > 8192 || !JWT.test(token)) return null
  return token
}
