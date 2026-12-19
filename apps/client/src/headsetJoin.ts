// Joining a room from the headset without typing a session token: a device
// that has already joined shows a six-digit code, and the headset trades it
// once for that token through the same trusted room service. The endpoint and
// room ID are remembered in this browser (never the token).
const KEY = 'holodeck.join'
const ROOM_ID = /^[0-9a-f-]{36}$/

/** The private deployment serves the room service on the page's own host, port 8787. */
export function defaultRoomEndpoint(location: { protocol: string; hostname: string }) {
  if (location.protocol !== 'https:' || !/^[a-z0-9.-]+$/i.test(location.hostname) ||
      ['localhost', '127.0.0.1'].includes(location.hostname)) return ''
  return 'https://' + location.hostname + ':8787'
}

export function rememberedJoin(storage: Pick<Storage, 'getItem'> | undefined): { endpoint: string; room: string } {
  try {
    const row = JSON.parse(storage?.getItem(KEY) ?? 'null')
    const endpoint = typeof row?.endpoint === 'string' && /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(row.endpoint) ? row.endpoint : ''
    const room = typeof row?.room === 'string' && ROOM_ID.test(row.room) ? row.room : ''
    return { endpoint, room }
  } catch { return { endpoint: '', room: '' } }
}

export function rememberJoin(storage: Pick<Storage, 'setItem'> | undefined, endpoint: string, room: string) {
  try {
    const origin = new URL(endpoint).origin
    if (origin.startsWith('https://') && ROOM_ID.test(room)) storage?.setItem(KEY, JSON.stringify({ endpoint: origin, room }))
  } catch {}
}

export function normalizeCode(text: string) {
  const digits = text.replace(/\s+/g, '')
  return /^[0-9]{6}$/.test(digits) ? digits : undefined
}

export type Redeemed = { error: string } | { origin: string; roomId: string; bearer: string }
export async function redeemHeadsetCode(endpoint: string, text: string, fetcher: typeof fetch = fetch): Promise<Redeemed> {
  const code = normalizeCode(text)
  if (!code) return { error: 'Type the six digits shown on your other device.' }
  let origin: string
  try { origin = new URL(endpoint).origin } catch { return { error: 'Check the trusted room service address.' } }
  try {
    const res = await fetcher(origin + '/headset-code', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }), credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000) })
    if (res.status === 429) return { error: 'Too many wrong codes. Ask for a new code on your other device.' }
    if (!res.ok) return { error: 'That code did not work. Codes last two minutes and work once.' }
    const body = await res.json()
    if (typeof body?.roomId !== 'string' || !ROOM_ID.test(body.roomId) || typeof body.bearer !== 'string' || !body.bearer || body.bearer.length > 8192)
      return { error: 'The room service sent an unexpected answer.' }
    return { origin, roomId: body.roomId as string, bearer: body.bearer as string }
  } catch { return { error: 'Could not reach the room service.' } }
}

/** "123456" → "123 456", easier to read across a room. */
export function displayCode(code: string) { return code.slice(0, 3) + ' ' + code.slice(3) }
