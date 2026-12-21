// Steam library (roadmap t-097): the games installed in Steam on this
// Windows host, read from Steam's own local files, and launched and closed
// through Steam's own launch path.
//
// No Steam login, password, token or Web API key is ever read, stored or
// typed: Steam must already be signed in on the host by its owner. The only
// Steam files read are the library list, the per-game install manifests and,
// for "last played", the LastPlayed values of the most recently used local
// account's config; cover pictures come from Steam's local picture cache.
// A client names a game only by its app number, and only a number this
// module listed itself is ever passed to Steam.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, readdir, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MAX_STEAM_GAMES, steamName } from '../../packages/scene-protocol/steam.ts'
import type { GpuLoad, SteamGame } from '../../packages/scene-protocol/steam.ts'

// ---- Valve's text format (.vdf / .acf) ----------------------------------

export type Vdf = { [key: string]: string | Vdf }
const MAX_VDF = 32 * 1024 * 1024

/** Parse Valve KeyValues text. Keys keep their case; a later duplicate wins. */
export function parseVdf(text: string): Vdf {
  if (text.length > MAX_VDF) throw new Error('Steam file too large')
  const root: Vdf = {}
  const stack: Vdf[] = [root]
  let i = 0, key: string | null = null
  const token = (): string | null => {
    for (;;) {
      while (i < text.length && /\s/.test(text[i]!)) i++
      if (text.startsWith('//', i)) { while (i < text.length && text[i] !== '\n') i++; continue }
      break
    }
    if (i >= text.length) return null
    const c = text[i]!
    if (c === '{' || c === '}') { i++; return c }
    if (c === '"') {
      let out = ''
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === '\\' && i + 1 < text.length) {
          const n = text[++i]!
          out += n === 'n' ? '\n' : n === 't' ? '\t' : n
        } else out += text[i]
      }
      if (i >= text.length) throw new Error('Unterminated Steam string')
      i++
      return '\u0000' + out
    }
    let out = ''
    while (i < text.length && !/[\s{}"]/.test(text[i]!)) out += text[i++]
    // Conditionals like [$WIN32] after a value are ignored.
    return out.startsWith('[') && out.endsWith(']') ? token() : '\u0000' + out
  }
  for (let t = token(); t !== null; t = token()) {
    const top = stack[stack.length - 1]!
    if (t === '{') {
      if (key === null || stack.length > 32) throw new Error('Invalid Steam file')
      const child: Vdf = {}
      top[key] = child
      stack.push(child)
      key = null
    } else if (t === '}') {
      if (stack.length === 1 || key !== null) throw new Error('Invalid Steam file')
      stack.pop()
    } else if (key === null) key = t.slice(1)
    else { top[key] = t.slice(1); key = null }
  }
  if (stack.length !== 1 || key !== null) throw new Error('Invalid Steam file')
  return root
}

/** Case-insensitive child lookup: Steam writes the same key in different cases. */
export function vdfGet(node: unknown, ...path: string[]): string | Vdf | undefined {
  let current = node
  for (const part of path) {
    if (!current || typeof current !== 'object') return undefined
    const lower = part.toLowerCase()
    const hit = Object.keys(current).filter(key => key.toLowerCase() === lower).pop()
    current = hit === undefined ? undefined : (current as Vdf)[hit]
  }
  return current as string | Vdf | undefined
}
const vdfText = (node: unknown, ...path: string[]) => { const v = vdfGet(node, ...path); return typeof v === 'string' ? v : undefined }
const vdfNumber = (node: unknown, ...path: string[]) => {
  const v = vdfText(node, ...path)
  return v && /^\d{1,16}$/.test(v) ? Number(v) : 0
}

// ---- The library ---------------------------------------------------------

/** Steam's own redistributables and runtimes, never shown as games. */
// Steamworks Common Redistributables, Steam Linux Runtimes, Proton Experimental, SteamVR.
const NOT_GAMES = new Set([228980, 1070560, 1391110, 1628350, 1493710, 250820])
const STATE_INSTALLED = 4
const STATE_UPDATING = 0x400 | 0x100000

/** Library folders listed in steamapps/libraryfolders.vdf, the Steam folder itself first. */
export function libraryFolders(steamDir: string, vdf: Vdf | undefined): string[] {
  const same = (a: string, b: string) => a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase()
  const folders = [steamDir]
  const root = vdfGet(vdf, 'libraryfolders')
  if (root && typeof root === 'object') for (const [key, value] of Object.entries(root)) {
    if (!/^\d+$/.test(key)) continue
    const path = typeof value === 'string' ? value : vdfText(value, 'path')
    // Steam writes full Windows paths here; anything else is ignored.
    if (!path || !(win32.isAbsolute(path) || isAbsolute(path)) || /(^|[\\/])\.\.([\\/]|$)/.test(path)) continue
    if (!folders.some(f => same(f, path))) folders.push(path)
  }
  return folders.slice(0, 32)
}

export type InstalledGame = SteamGame & { installDir: string }

/** One app manifest as a game, or undefined for tools, runtimes and unfinished installs. */
export function gameFromManifest(manifest: Vdf, library: string): Omit<InstalledGame, 'lastPlayed' | 'cover'> & { manifestLastPlayed: number } | undefined {
  const state = vdfGet(manifest, 'AppState')
  const appId = vdfNumber(state, 'appid')
  if (!appId || appId > 0x7fffffff || NOT_GAMES.has(appId)) return undefined
  const flags = vdfNumber(state, 'StateFlags')
  if (!(flags & STATE_INSTALLED) || (flags & STATE_UPDATING) === STATE_UPDATING) return undefined
  const folder = vdfText(state, 'installdir')
  if (!folder || /[\\/]|^\.\.?$|:/.test(folder)) return undefined
  let name: string
  try { name = steamName(vdfText(state, 'name') ?? '') } catch { return undefined }
  if (/^(steamworks common redistributables|proton|steam linux runtime|steamvr)\b/i.test(name)) return undefined
  return { appId, name, sizeBytes: vdfNumber(state, 'SizeOnDisk'), installDir: join(library, 'steamapps', 'common', folder),
    manifestLastPlayed: vdfNumber(state, 'LastPlayed') }
}

/** LastPlayed per app from a local account's localconfig.vdf. */
export function lastPlayedFromConfig(config: Vdf): Map<number, number> {
  const out = new Map<number, number>()
  const apps = vdfGet(config, 'UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps') ?? vdfGet(config, 'UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'Apps')
  if (apps && typeof apps === 'object') for (const [key, value] of Object.entries(apps)) {
    const played = vdfNumber(value, 'LastPlayed')
    if (/^\d+$/.test(key) && played) out.set(Number(key), played)
  }
  return out
}

export type SteamFiles = {
  readText(path: string): Promise<string | undefined>
  list(path: string): Promise<string[]>
  /** Modified time in milliseconds, or 0 when missing. */
  modified(path: string): Promise<number>
  exists(path: string): Promise<boolean>
}
export const diskFiles: SteamFiles = {
  async readText(path) {
    try { const info = await stat(path); if (!info.isFile() || info.size > MAX_VDF) return undefined; return await readFile(path, 'utf8') } catch { return undefined }
  },
  async list(path) { try { return await readdir(path) } catch { return [] } },
  async modified(path) { try { return (await stat(path)).mtimeMs } catch { return 0 } },
  async exists(path) { try { return (await stat(path)).isFile() } catch { return false } },
}

const COVER_NAMES = ['library_600x900.jpg', 'library_600x900_2x.jpg', 'header.jpg', 'library_header.jpg']
/** Steam's cached cover for a game: the older flat names, the newer per-app folder, or one level below it. */
export async function findCover(files: SteamFiles, steamDir: string, appId: number): Promise<string | undefined> {
  const cache = join(steamDir, 'appcache', 'librarycache')
  for (const name of COVER_NAMES) { const flat = join(cache, appId + '_' + name); if (await files.exists(flat)) return flat }
  const folder = join(cache, String(appId))
  for (const name of COVER_NAMES) { const path = join(folder, name); if (await files.exists(path)) return path }
  for (const sub of (await files.list(folder)).slice(0, 16)) {
    if (!/^[0-9a-f]{8,64}$/i.test(sub)) continue
    for (const name of COVER_NAMES) { const path = join(folder, sub, name); if (await files.exists(path)) return path }
  }
  return undefined
}

/** Every installed game in every Steam library folder on this machine. */
export async function readSteamLibrary(steamDir: string, files: SteamFiles = diskFiles): Promise<{ games: InstalledGame[]; covers: Map<number, string> }> {
  const listText = await files.readText(join(steamDir, 'steamapps', 'libraryfolders.vdf'))
  let listVdf: Vdf | undefined
  try { listVdf = listText ? parseVdf(listText) : undefined } catch { listVdf = undefined }
  const found = new Map<number, ReturnType<typeof gameFromManifest> & {}>()
  for (const library of libraryFolders(steamDir, listVdf)) {
    const apps = join(library, 'steamapps')
    for (const file of await files.list(apps)) {
      if (!/^appmanifest_\d+\.acf$/i.test(file) || found.size >= MAX_STEAM_GAMES) continue
      const text = await files.readText(join(apps, file))
      if (!text) continue
      let game
      try { game = gameFromManifest(parseVdf(text), library) } catch { continue }
      if (game && !found.has(game.appId)) found.set(game.appId, game)
    }
  }
  // "Last played" from the account that used this PC most recently, when the manifest has none.
  let played = new Map<number, number>()
  const users = join(steamDir, 'userdata')
  let newest = 0, config: string | undefined
  for (const id of (await files.list(users)).filter(id => /^\d{1,12}$/.test(id)).slice(0, 16)) {
    const path = join(users, id, 'config', 'localconfig.vdf')
    const at = await files.modified(path)
    if (at > newest) { newest = at; config = path }
  }
  if (config) {
    const text = await files.readText(config)
    try { if (text) played = lastPlayedFromConfig(parseVdf(text)) } catch { played = new Map() }
  }
  const covers = new Map<number, string>()
  const games: InstalledGame[] = []
  for (const game of found.values()) {
    const cover = await findCover(files, steamDir, game.appId)
    if (cover) covers.set(game.appId, cover)
    const { manifestLastPlayed, ...rest } = game
    games.push({ ...rest, lastPlayed: Math.max(manifestLastPlayed, played.get(game.appId) ?? 0), cover: !!cover })
  }
  return { games, covers }
}

// ---- Launch, running game, quit --------------------------------------------

export type SteamHost = {
  /** Steam's install folder, or undefined when Steam is not installed. */
  steamDir(): Promise<string | undefined>
  /** The app Steam says is running now, or null. */
  runningAppId(): Promise<number | null>
  /** Ask Steam to start a game. */
  launch(steamDir: string, appId: number): Promise<void>
  /** Close the game's windows (and, with force, its processes). Number of processes it found. */
  quit(installDir: string, force: boolean): Promise<number>
  /** GPU memory and load, and whether a generation job looks like it holds the GPU. */
  gpu(): Promise<{ load: GpuLoad | null; busy: boolean }>
}

type Run = (file: string, args: string[], options?: { env?: NodeJS.ProcessEnv; timeoutMs?: number }) => Promise<{ code: number | null; out: string }>
const runProgram: Run = (file, args, options = {}) => new Promise(done => {
  let out = ''
  const child = spawn(file, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], env: options.env ?? process.env })
  const timer = setTimeout(() => child.kill('SIGKILL'), options.timeoutMs ?? 10_000)
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (text: string) => { if (out.length < 65536) out += text })
  child.on('error', () => { clearTimeout(timer); done({ code: null, out: '' }) })
  child.on('close', code => { clearTimeout(timer); done({ code, out }) })
})

/** A REG_SZ or REG_DWORD value out of `reg query` output. */
export function regValue(output: string, name: string): string | undefined {
  for (const line of output.split(/\r?\n/)) {
    const m = /^\s+(\S+)\s+(REG_SZ|REG_EXPAND_SZ|REG_DWORD)\s+(.*)$/.exec(line)
    if (m && m[1]!.toLowerCase() === name.toLowerCase()) return m[2] === 'REG_DWORD' ? String(parseInt(m[3]!.trim(), 16)) : m[3]!.trim()
  }
  return undefined
}

/** nvidia-smi output as load and a busy verdict. Busy: a known generation program on the GPU, or most of its memory in use. */
export function gpuVerdict(summary: string, compute: string, memoryLimit = 85): { load: GpuLoad | null; busy: boolean } {
  const first = summary.split(/\r?\n/).map(line => line.split(',').map(cell => Number(cell.trim()))).find(row => row.length >= 3 && row.every(Number.isFinite))
  const load = first && first[1]! > 0
    ? { memoryPercent: Math.min(100, Math.max(0, Math.round(first[0]! * 100 / first[1]!))), utilization: Math.min(100, Math.max(0, Math.round(first[2]!))) }
    : null
  const generating = compute.split(/\r?\n/).some(line => /(python|comfy|ollama|unrealeditor|blender|stable|invoke|llama|koboldcpp|lmstudio)/i.test(line.split(',')[0] ?? ''))
  return { load, busy: generating || (!!load && load.memoryPercent >= memoryLimit) }
}

const QUIT_SCRIPT = fileURLToPath(new URL('./steam-quit.ps1', import.meta.url))

/** The real host: Windows registry, Steam's own executable and the bundled quit helper. */
export function windowsSteamHost(options: { steamDir?: string; nvidiaSmi?: string; run?: Run } = {}): SteamHost {
  const run = options.run ?? runProgram
  const root = process.env.SystemRoot || 'C:\\Windows'
  const reg = join(root, 'System32', 'reg.exe')
  const powershell = join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const smi = options.nvidiaSmi ?? join(root, 'System32', 'nvidia-smi.exe')
  let cachedDir: string | undefined
  return {
    async steamDir() {
      if (options.steamDir) return existsSync(join(options.steamDir, 'steam.exe')) ? options.steamDir : undefined
      if (cachedDir) return cachedDir
      const found = await run(reg, ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'])
      const fromReg = regValue(found.out, 'SteamPath')?.replace(/\//g, '\\')
      for (const dir of [fromReg, 'C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']) {
        if (dir && isAbsolute(dir) && existsSync(join(dir, 'steam.exe'))) return (cachedDir = resolve(dir))
      }
      return undefined
    },
    async runningAppId() {
      const found = await run(reg, ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'RunningAppID'])
      const value = Number(regValue(found.out, 'RunningAppID') ?? 0)
      return Number.isSafeInteger(value) && value > 0 ? value : null
    },
    async launch(steamDir, appId) {
      if (!Number.isSafeInteger(appId) || appId <= 0) throw new Error('Invalid app')
      // Steam's own launch path. A running Steam takes the request and this process exits.
      const child = spawn(join(steamDir, 'steam.exe'), ['-applaunch', String(appId)], { shell: false, detached: true, stdio: 'ignore', windowsHide: false })
      await new Promise<void>((done, fail) => { child.once('spawn', () => done()); child.once('error', fail) })
      child.unref()
    },
    async quit(installDir, force) {
      // The folder goes in the environment, never on a command line.
      const result = await run(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', QUIT_SCRIPT],
        { env: { ...process.env, HOLODECK_STEAM_GAME_DIR: installDir, HOLODECK_STEAM_FORCE: force ? '1' : '0' }, timeoutMs: 20_000 })
      const count = Number(result.out.trim().split(/\r?\n/).pop())
      return Number.isSafeInteger(count) && count >= 0 ? count : 0
    },
    async gpu() {
      const summary = await run(smi, ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'], { timeoutMs: 5000 })
      if (summary.code !== 0) return { load: null, busy: false }
      const compute = await run(smi, ['--query-compute-apps=process_name,used_memory', '--format=csv,noheader,nounits'], { timeoutMs: 5000 })
      return gpuVerdict(summary.out, compute.code === 0 ? compute.out : '')
    },
  }
}

// ---- The shelf the room service serves ------------------------------------

export type SteamOutcome =
  | { launched: true; appId: number }
  | { launched: false; reason: 'gpu-busy' | 'game-running' | 'not-installed'; running: number | null; gpu: GpuLoad | null }

/** How long a launch may take before Steam reports the game running. */
export const STEAM_LAUNCH_WAIT = 90_000
const LIBRARY_TTL = 30_000

/**
 * The library, the game in play and the rules: one game at a time, refused
 * while a generation job holds the GPU unless overridden. Who may call this
 * (a Kind Robots admin holding the desktop) is the room service's check.
 */
export class SteamShelf {
  private readonly host: SteamHost
  private readonly files: SteamFiles
  private readonly now: () => number
  private cache?: { at: number; dir: string; games: InstalledGame[]; covers: Map<number, string> }
  private loading?: Promise<NonNullable<SteamShelf['cache']>>
  private launching?: { appId: number; at: number }
  private busy = false

  constructor(host: SteamHost, options: { files?: SteamFiles; now?: () => number } = {}) {
    this.host = host
    this.files = options.files ?? diskFiles
    this.now = options.now ?? Date.now
  }

  /** Whether Steam is installed here at all. */
  async available() { return !!(await this.host.steamDir()) }

  private async load(fresh = false) {
    if (!fresh && this.cache && this.now() - this.cache.at < LIBRARY_TTL) return this.cache
    return this.loading ??= (async () => {
      try {
        const dir = await this.host.steamDir()
        if (!dir) throw new Error('Steam is not installed on this PC')
        const { games, covers } = await readSteamLibrary(dir, this.files)
        return (this.cache = { at: this.now(), dir, games, covers })
      } finally { this.loading = undefined }
    })()
  }

  /** The game in play, and one asked for that has not appeared yet. */
  async status() {
    const running = await this.host.runningAppId()
    if (this.launching && (running === this.launching.appId || this.now() - this.launching.at > STEAM_LAUNCH_WAIT)) this.launching = undefined
    return { running, launching: this.launching?.appId ?? null }
  }

  async library(fresh = false) {
    const [{ games }, status] = await Promise.all([this.load(fresh), this.status()])
    return { games: games.map(({ installDir: _dir, ...game }) => game), ...status }
  }

  /** Path of Steam's cached cover for a listed game, if it has one. */
  async cover(appId: number) {
    const cache = await this.load()
    const path = cache.covers.get(appId)
    return path && !relative(join(cache.dir, 'appcache', 'librarycache'), path).startsWith('..') ? path : undefined
  }

  async launch(appId: number, override: boolean): Promise<SteamOutcome> {
    if (this.busy) return { launched: false, reason: 'game-running', running: null, gpu: null }
    this.busy = true
    try {
      const cache = await this.load()
      if (!cache.games.some(game => game.appId === appId)) {
        // A game installed since the last read is picked up once.
        const fresh = await this.load(true)
        if (!fresh.games.some(game => game.appId === appId)) return { launched: false, reason: 'not-installed', running: null, gpu: null }
      }
      const { running, launching } = await this.status()
      if (running === appId || launching === appId) return { launched: true, appId }
      if (running !== null || launching !== null) return { launched: false, reason: 'game-running', running: running ?? launching, gpu: null }
      const gpu = await this.host.gpu()
      if (gpu.busy && !override) return { launched: false, reason: 'gpu-busy', running: null, gpu: gpu.load }
      await this.host.launch(this.cache!.dir, appId)
      this.launching = { appId, at: this.now() }
      return { launched: true, appId }
    } finally { this.busy = false }
  }

  /** Close the game in play (or the one starting). Nothing else is ever closed. */
  async quit(force: boolean) {
    const { running, launching } = await this.status()
    const appId = running ?? launching
    this.launching = undefined
    if (appId === null) return { quit: false, appId: null, processes: 0 }
    const game = (await this.load()).games.find(g => g.appId === appId)
    if (!game) return { quit: false, appId, processes: 0 }
    const processes = await this.host.quit(game.installDir, force)
    return { quit: processes > 0, appId, processes }
  }

  /** The desktop session ended: forget a launch still in flight. The game itself keeps running. */
  forgetLaunch() { this.launching = undefined }
}
