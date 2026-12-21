// Steam library (roadmap t-097): what the room service tells a signed-in
// admin about the games installed on the host, and the few things a client
// may ask for. Pure, so both sides validate the same way. A client only ever
// names a game by its Steam app number, and only one the host itself listed:
// no path, program name, launch option or account detail crosses this file.

export const MAX_STEAM_GAMES = 2000
export const MAX_STEAM_APP_ID = 0x7fffffff
export const MAX_STEAM_NAME = 120

export type SteamGame = {
  appId: number
  name: string
  /** Installed size in bytes, 0 when Steam does not say. */
  sizeBytes: number
  /** Unix seconds, 0 when Steam does not say. */
  lastPlayed: number
  /** The host has Steam's own cover picture for it. */
  cover: boolean
}
export type SteamStatus = {
  /** The game Steam says is running on the host now. */
  running: number | null
  /** A game this service asked Steam to start that has not shown up yet. */
  launching: number | null
}
export type SteamLibrary = SteamStatus & { games: SteamGame[] }
export type GpuLoad = { memoryPercent: number; utilization: number }
export type SteamRefusal = 'gpu-busy' | 'game-running' | 'no-desktop' | 'not-installed'
export type SteamLaunchResult =
  | { launched: true; appId: number }
  | { launched: false; reason: SteamRefusal; running: number | null; gpu: GpuLoad | null }
export type SteamQuitResult = { quit: boolean; appId: number | null; processes: number }

const invalid = (): never => { throw new Error('Invalid Steam message') }
function fields(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length ||
      keys.some(key => !Object.hasOwn(value, key))) invalid()
  return value as Record<string, unknown>
}
const whole = (value: unknown, max: number): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > max) invalid()
  return value as number
}

/** A Steam app number as a client may send it. */
export function steamAppId(value: unknown): number {
  const id = whole(value, MAX_STEAM_APP_ID)
  return id > 0 ? id : invalid()
}
const appOrNone = (value: unknown): number | null => value === null ? null : steamAppId(value)

/** A game's name for a screen: one line, no control or direction-override characters. */
export function steamName(value: unknown): string {
  if (typeof value !== 'string') return invalid()
  const name = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_STEAM_NAME)
  return name || invalid()
}

export function parseSteamStatus(value: unknown): SteamStatus {
  const s = fields(value, ['running', 'launching'])
  return { running: appOrNone(s.running), launching: appOrNone(s.launching) }
}

export function parseSteamLibrary(value: unknown): SteamLibrary {
  const l = fields(value, ['games', 'running', 'launching'])
  if (!Array.isArray(l.games) || l.games.length > MAX_STEAM_GAMES) invalid()
  const seen = new Set<number>()
  const games = (l.games as unknown[]).map(row => {
    const g = fields(row, ['appId', 'name', 'sizeBytes', 'lastPlayed', 'cover'])
    const appId = steamAppId(g.appId)
    if (seen.has(appId) || typeof g.cover !== 'boolean' || typeof g.name !== 'string' || g.name !== steamName(g.name)) invalid()
    seen.add(appId)
    return { appId, name: g.name as string, sizeBytes: whole(g.sizeBytes, Number.MAX_SAFE_INTEGER), lastPlayed: whole(g.lastPlayed, 0xffffffff), cover: g.cover as boolean }
  })
  return { games, running: appOrNone(l.running), launching: appOrNone(l.launching) }
}

const REFUSALS: readonly SteamRefusal[] = ['gpu-busy', 'game-running', 'no-desktop', 'not-installed']
function gpuLoad(value: unknown): GpuLoad | null {
  if (value === null) return null
  const g = fields(value, ['memoryPercent', 'utilization'])
  return { memoryPercent: whole(g.memoryPercent, 100), utilization: whole(g.utilization, 100) }
}
export function parseSteamLaunch(value: unknown): SteamLaunchResult {
  if ((value as { launched?: unknown } | null)?.launched === true) {
    const r = fields(value, ['launched', 'appId'])
    return { launched: true, appId: steamAppId(r.appId) }
  }
  const r = fields(value, ['launched', 'reason', 'running', 'gpu'])
  if (r.launched !== false || !REFUSALS.includes(r.reason as SteamRefusal)) invalid()
  return { launched: false, reason: r.reason as SteamRefusal, running: appOrNone(r.running), gpu: gpuLoad(r.gpu) }
}
export function parseSteamQuit(value: unknown): SteamQuitResult {
  const r = fields(value, ['quit', 'appId', 'processes'])
  if (typeof r.quit !== 'boolean') invalid()
  return { quit: r.quit as boolean, appId: appOrNone(r.appId), processes: whole(r.processes, 4096) }
}

// What a client sends. Each is the whole request body.
export function parseSteamLaunchRequest(value: unknown): { appId: number; override: boolean } {
  const r = fields(value, ['appId', 'override'])
  if (typeof r.override !== 'boolean') invalid()
  return { appId: steamAppId(r.appId), override: r.override as boolean }
}
export function parseSteamQuitRequest(value: unknown): { force: boolean } {
  const r = fields(value, ['force'])
  if (typeof r.force !== 'boolean') invalid()
  return { force: r.force as boolean }
}
export function parseSteamCoverRequest(value: unknown): { appId: number } {
  return { appId: steamAppId(fields(value, ['appId']).appId) }
}

// The shelf: the same order and search on the tablet and the flat page.
export type SteamSort = 'recent' | 'name' | 'size'
export const STEAM_SORTS: readonly SteamSort[] = ['recent', 'name', 'size']
const fold = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Games matching every word typed, in the chosen order. Never changes the list given. */
export function steamShelf(games: readonly SteamGame[], sort: SteamSort, query = ''): SteamGame[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const byName = (a: SteamGame, b: SteamGame) => fold(a.name).localeCompare(fold(b.name), 'en') || a.appId - b.appId
  const shown = words.length ? games.filter(game => { const name = fold(game.name); return words.every(word => name.includes(word)) }) : [...games]
  return shown.sort(sort === 'name' ? byName
    : sort === 'size' ? (a, b) => b.sizeBytes - a.sizeBytes || byName(a, b)
      : (a, b) => b.lastPlayed - a.lastPlayed || byName(a, b))
}

/** "12.4 GB", "850 MB"; empty when Steam gave no size. */
export function steamSize(bytes: number): string {
  if (!(bytes > 0)) return ''
  const gb = bytes / 1024 ** 3
  return gb >= 10 ? Math.round(gb) + ' GB' : gb >= 1 ? gb.toFixed(1) + ' GB' : Math.max(1, Math.round(bytes / 1024 ** 2)) + ' MB'
}

/** "today", "3 days ago", "Mar 2026"; "never played" when Steam gave no time. */
export function steamLastPlayed(lastPlayed: number, now: number): string {
  if (!(lastPlayed > 0)) return 'never played'
  const days = Math.floor((now / 1000 - lastPlayed) / 86400)
  if (days < 1) return 'played today'
  if (days < 2) return 'played yesterday'
  if (days < 60) return 'played ' + days + ' days ago'
  const date = new Date(lastPlayed * 1000)
  return 'played ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getUTCMonth()] + ' ' + date.getUTCFullYear()
}
