import { GAMES, isGameId } from '../../../packages/scene-protocol/games.ts'
import { KR_ORIGIN } from './krSignIn.ts'

const TOOLS = new Set(['mandarin', 'hybridizer', 'art-studio', 'video-studio'])
export function isFlatGame(game: unknown, immersive = false): game is keyof typeof GAMES {
  return !immersive && isGameId(game) && !TOOLS.has(game) && GAMES[game].path.startsWith('/play/')
}
/** Use the actual browser game, not another render path or a client-provided URL. */
export function flatGameTarget(game: unknown, immersive = false): URL | null {
  if (!isFlatGame(game, immersive)) return null
  const path = GAMES[game].path
  const url = new URL(path, KR_ORIGIN)
  url.searchParams.set('from', 'holodeck')
  return url
}

/** The local studio uses this Holodeck install, including self-hosted subpaths. */
export function breakALegTarget(hub: string, course?: 'cat-room-playground') {
  const source = new URL(hub), demo = new URL('./plumber.html', source)
  if (source.searchParams.get('start') === 'cat-room' || course === 'cat-room-playground') demo.searchParams.set('start', 'cat-room')
  if (course === 'cat-room-playground') demo.searchParams.set('course', course)
  return demo
}

export function breakALegReturn(studio: string) {
  const source = new URL(studio), hub = new URL('./', source)
  hub.searchParams.set('resume', 'game')
  if (source.searchParams.get('start') === 'cat-room') hub.searchParams.set('start', 'cat-room')
  return hub
}

type Pointer = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>
export const flatGameTap = (start: Pointer, end: Pointer) =>
  start.pointerId === end.pointerId && Math.hypot(start.clientX - end.clientX, start.clientY - end.clientY) < 10

export type MapReturn = { at: [number, number, number]; look: [number, number, number] }
type ReturnHost = Pick<Window, 'history' | 'location' | 'sessionStorage'>
const KEY = 'holodeck-flat-game-return'
const TTL = 12 * 60 * 60 * 1000
function point(value: unknown): value is MapReturn['at'] {
  return Array.isArray(value) && value.length === 3 && value.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 10000)
}
export function mapReturnFrom(raw: string | null, now = Date.now()): MapReturn | null {
  if (!raw || raw.length > 400) return null
  try {
    const note = JSON.parse(raw) as { atMs?: unknown; at?: unknown; look?: unknown }
    if (typeof note.atMs !== 'number' || !Number.isFinite(note.atMs) || note.atMs > now + 1000 || note.atMs < now - TTL ||
      !point(note.at) || !point(note.look)) return null
    const { at, look } = note
    if (Math.hypot(at[0] - look[0], at[1] - look[1], at[2] - look[2]) < .01) return null
    return { at, look }
  } catch { return null }
}
/** A memo for this tab only. Neither the pose nor any account information is sent to Kind Robots. */
export function rememberFlatGameReturn(pose: MapReturn, host: ReturnHost = window) {
  try {
    host.sessionStorage.setItem(KEY, JSON.stringify({ ...pose, atMs: Date.now() }))
    host.history.replaceState({ ...host.history.state, [KEY]: true }, '')
  } catch { /* ordinary Back and the city still work without storage */ }
}
/** Recognize an actual return, not a fresh room link or plain visit. */
export function takeFlatGameReturn(host: ReturnHost = window): MapReturn | null {
  const address = new URL(host.location.href)
  const explicit = address.searchParams.get('resume') === 'game'
  if (host.history.state?.[KEY] !== true && !explicit) return null
  let pose: MapReturn | null = null
  try {
    pose = mapReturnFrom(host.sessionStorage.getItem(KEY))
    host.sessionStorage.removeItem(KEY)
  } catch { /* browser storage is optional */ }
  try {
    const state = { ...host.history.state }
    delete state[KEY]
    if (explicit) address.searchParams.delete('resume')
    host.history.replaceState(state, '', address.href)
  } catch { /* a blocked history write must not stop the map */ }
  return pose
}
