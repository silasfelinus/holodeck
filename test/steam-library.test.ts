import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { SteamShelf, STEAM_LAUNCH_WAIT, findCover, gameFromManifest, gpuVerdict, lastPlayedFromConfig, libraryFolders, parseVdf, readSteamLibrary, regValue, vdfGet } from '../apps/room-service/steam.ts'
import type { SteamFiles, SteamHost } from '../apps/room-service/steam.ts'
import { parseSteamLaunch, parseSteamLaunchRequest, parseSteamLibrary, parseSteamQuitRequest, steamLastPlayed, steamName, steamShelf, steamSize } from '../packages/scene-protocol/steam.ts'
import type { SteamGame } from '../packages/scene-protocol/steam.ts'
import { GAME_KEYS_DEADZONE, STEAM_TABLET_ENTRY, gameKeyChanges, gameKeysHeld, steamPages, steamTabletActionAt } from '../apps/client/src/steamLayout.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'

const manifest = (appId: number, name: string, extra = '') =>
  `"AppState"\n{\n\t"appid"\t\t"${appId}"\n\t"name"\t\t"${name}"\n\t"StateFlags"\t\t"4"\n\t"installdir"\t\t"${name}"\n\t"SizeOnDisk"\t\t"2147483648"\n${extra}}\n`

test('Valve text files parse with comments, escapes, conditionals and mixed-case keys', () => {
  const vdf = parseVdf('// header\n"Root" { "Path" "D:\\\\Games\\\\Steam" "Name" "say \\"hi\\"" [$WIN32] "Nested" { "a" "1" } }')
  assert.equal(vdfGet(vdf, 'root', 'path'), 'D:\\Games\\Steam')
  assert.equal(vdfGet(vdf, 'ROOT', 'name'), 'say "hi"')
  assert.equal(vdfGet(vdf, 'Root', 'nested', 'A'), '1')
  for (const bad of ['"a" { "b" "c"', '"a" "b" }', '"a" { "b" }', '"unterminated', '{ "a" "b" }']) assert.throws(() => parseVdf(bad), bad)
})

test('library folders, manifests and last played come from Steam\'s own files only', () => {
  const folders = libraryFolders('C:\\Steam', parseVdf('"libraryfolders" { "0" { "path" "C:\\\\Steam" } "1" { "path" "E:\\\\SteamLibrary" } "contentstatsid" "123" "2" { "path" "relative\\\\no" } }'))
  assert.deepEqual(folders, ['C:\\Steam', 'E:\\SteamLibrary'])

  const game = gameFromManifest(parseVdf(manifest(620, 'Portal 2', '"LastPlayed" "1760000000"')), 'E:\\SteamLibrary')
  assert.deepEqual([game?.appId, game?.name, game?.sizeBytes, game?.manifestLastPlayed], [620, 'Portal 2', 2147483648, 1760000000])
  assert.ok(game?.installDir.endsWith('Portal 2'))
  // Not finished installing, Steam's own tools, and folders that try to leave the library are left out.
  assert.equal(gameFromManifest(parseVdf(manifest(10, 'Half').replace('"4"', '"2"')), 'E:\\L'), undefined)
  assert.equal(gameFromManifest(parseVdf(manifest(228980, 'Steamworks Common Redistributables')), 'E:\\L'), undefined)
  assert.equal(gameFromManifest(parseVdf(manifest(250820, 'SteamVR')), 'E:\\L'), undefined)
  assert.equal(gameFromManifest(parseVdf(manifest(11, 'x').replace('"installdir"\t\t"x"', '"installdir" "..\\\\..\\\\Windows"')), 'E:\\L'), undefined)
  assert.equal(gameFromManifest(parseVdf('"AppState" { "appid" "12" "name" "\u202e" "StateFlags" "4" "installdir" "a" }'), 'E:\\L'), undefined)

  const played = lastPlayedFromConfig(parseVdf('"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { "620" { "LastPlayed" "1770000000" } "70" { "Playtime" "5" } } } } } }'))
  assert.deepEqual([...played], [[620, 1770000000]])
})

test('the library reads every folder, prefers the newer last played, and finds covers in either cache layout', async () => {
  const steam = '/s', other = '/e/SteamLibrary'
  const files: Record<string, string> = {
    [join(steam, 'steamapps', 'libraryfolders.vdf')]: '"libraryfolders" { "0" { "path" "/s" } "1" { "path" "/e/SteamLibrary" } }',
    [join(steam, 'steamapps', 'appmanifest_620.acf')]: manifest(620, 'Portal 2', '"LastPlayed" "100"'),
    [join(other, 'steamapps', 'appmanifest_400.acf')]: manifest(400, 'Portal'),
    [join(other, 'steamapps', 'appmanifest_620.acf')]: manifest(620, 'Portal 2 copy'),
    [join(steam, 'userdata', '42', 'config', 'localconfig.vdf')]: '"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { "620" { "LastPlayed" "200" } } } } } }',
  }
  const pictures = new Set([join(steam, 'appcache', 'librarycache', '620_library_600x900.jpg'), join(steam, 'appcache', 'librarycache', '400', 'abcdef0123', 'library_600x900.jpg')])
  const lists: Record<string, string[]> = {
    [join(steam, 'steamapps')]: ['appmanifest_620.acf', 'libraryfolders.vdf', 'appmanifest_bad.acf'],
    [join(other, 'steamapps')]: ['appmanifest_400.acf', 'appmanifest_620.acf'],
    [join(steam, 'userdata')]: ['42', 'anonymous'],
    [join(steam, 'appcache', 'librarycache', '400')]: ['abcdef0123', '../../etc'],
  }
  const fake: SteamFiles = {
    async readText(path) { return files[path] },
    async list(path) { return lists[path] ?? [] },
    async modified(path) { return files[path] ? 1 : 0 },
    async exists(path) { return pictures.has(path) },
  }
  const { games, covers } = await readSteamLibrary(steam, fake)
  assert.deepEqual(games.map(g => [g.appId, g.name, g.lastPlayed, g.cover]).sort(), [[400, 'Portal', 0, true], [620, 'Portal 2', 200, true]])
  assert.equal(covers.get(400), [...pictures][1])
  assert.equal(await findCover(fake, steam, 999), undefined)
})

test('registry and GPU readings: the running game, and when a generation job holds the card', () => {
  const out = '\r\nHKEY_CURRENT_USER\\Software\\Valve\\Steam\r\n    RunningAppID    REG_DWORD    0x26c\r\n    SteamPath    REG_SZ    c:/program files (x86)/steam\r\n'
  assert.equal(regValue(out, 'RunningAppID'), '620')
  assert.equal(regValue(out, 'steampath'), 'c:/program files (x86)/steam')
  assert.equal(regValue(out, 'Missing'), undefined)
  assert.deepEqual(gpuVerdict('3000, 24000, 12', ''), { load: { memoryPercent: 13, utilization: 12 }, busy: false })
  assert.deepEqual(gpuVerdict('3000, 24000, 12', 'C:\\ComfyUI\\python_embeded\\python.exe, 2800'), { load: { memoryPercent: 13, utilization: 12 }, busy: true })
  assert.equal(gpuVerdict('22000, 24000, 3', '').busy, true)
  assert.deepEqual(gpuVerdict('[N/A]', ''), { load: null, busy: false })
})

function shelf(options: { running?: number | null; busy?: boolean; installed?: number[] } = {}) {
  const calls: string[] = []
  let now = 1_000_000
  let running = options.running ?? null
  let installed = options.installed ?? [620, 400]
  const host: SteamHost = {
    async steamDir() { return '/s' },
    async runningAppId() { return running },
    async launch(_dir, appId) { calls.push('launch ' + appId) },
    async quit(dir, force) { calls.push('quit ' + dir.split(/[\\/]/).pop() + (force ? ' force' : '')); return 1 },
    async gpu() { return { load: { memoryPercent: options.busy ? 90 : 10, utilization: 50 }, busy: !!options.busy } },
  }
  const files: SteamFiles = {
    async readText(path) { const id = /appmanifest_(\d+)/.exec(path)?.[1]; return id ? manifest(Number(id), 'Game ' + id) : undefined },
    async list(path) { return path.endsWith('steamapps') ? installed.map(id => 'appmanifest_' + id + '.acf') : [] },
    async modified() { return 0 },
    async exists() { return false },
  }
  const steam = new SteamShelf(host, { files, now: () => now })
  return { steam, calls, setRunning: (id: number | null) => { running = id }, install: (ids: number[]) => { installed = ids }, advance: (ms: number) => { now += ms } }
}

test('one game at a time, only listed games, and a busy GPU refuses unless overridden', async () => {
  const s = shelf()
  assert.deepEqual(await s.steam.launch(999, false), { launched: false, reason: 'not-installed', running: null, gpu: null })
  assert.deepEqual(await s.steam.launch(620, false), { launched: true, appId: 620 })
  assert.deepEqual(await s.steam.launch(620, false), { launched: true, appId: 620 }, 'pressing Play twice starts it once')
  assert.deepEqual(await s.steam.launch(400, false), { launched: false, reason: 'game-running', running: 620, gpu: null })
  assert.deepEqual(s.calls, ['launch 620'])
  s.setRunning(620)
  assert.deepEqual(await s.steam.status(), { running: 620, launching: null })
  assert.deepEqual(await s.steam.quit(true), { quit: true, appId: 620, processes: 1 })
  assert.deepEqual(s.calls, ['launch 620', 'quit Game 620 force'])
  s.setRunning(null)
  assert.deepEqual(await s.steam.quit(false), { quit: false, appId: null, processes: 0 })

  const busy = shelf({ busy: true })
  assert.deepEqual(await busy.steam.launch(620, false), { launched: false, reason: 'gpu-busy', running: null, gpu: { memoryPercent: 90, utilization: 50 } })
  assert.deepEqual(busy.calls, [])
  assert.deepEqual(await busy.steam.launch(620, true), { launched: true, appId: 620 })
  assert.deepEqual(busy.calls, ['launch 620'])
})

test('a launch that never shows up expires, a newly installed game is found, and a disconnect forgets the launch', async () => {
  const s = shelf()
  await s.steam.launch(620, false)
  s.advance(STEAM_LAUNCH_WAIT + 1)
  assert.deepEqual(await s.steam.status(), { running: null, launching: null })
  s.install([620, 400, 70])
  assert.deepEqual(await s.steam.launch(70, false), { launched: true, appId: 70 })
  s.steam.forgetLaunch()
  assert.deepEqual(await s.steam.status(), { running: null, launching: null })
  const listed = await s.steam.library()
  assert.deepEqual(listed.games.map(g => g.appId).sort((a, b) => a - b), [70, 400, 620])
  assert.equal(JSON.stringify(listed).includes('installDir'), false)
  assert.deepEqual(parseSteamLibrary(listed), listed)
})

test('Steam messages are parsed strictly', () => {
  assert.deepEqual(parseSteamLaunchRequest({ appId: 620, override: false }), { appId: 620, override: false })
  for (const bad of [{ appId: 0, override: false }, { appId: '620', override: false }, { appId: 620 }, { appId: 620, override: false, args: '-console' }, { appId: 2 ** 31, override: true }, null])
    assert.throws(() => parseSteamLaunchRequest(bad), JSON.stringify(bad))
  assert.throws(() => parseSteamQuitRequest({ force: 'yes' }))
  assert.deepEqual(parseSteamLaunch({ launched: false, reason: 'gpu-busy', running: null, gpu: { memoryPercent: 91, utilization: 40 } }).launched, false)
  assert.throws(() => parseSteamLaunch({ launched: false, reason: 'rm -rf', running: null, gpu: null }))
  assert.throws(() => parseSteamLibrary({ games: [{ appId: 1, name: 'a', sizeBytes: 0, lastPlayed: 0, cover: false }, { appId: 1, name: 'b', sizeBytes: 0, lastPlayed: 0, cover: false }], running: null, launching: null }))
  assert.throws(() => parseSteamLibrary({ games: [{ appId: 1, name: 'a\u202e', sizeBytes: 0, lastPlayed: 0, cover: false }], running: null, launching: null }))
  assert.equal(steamName('  Half\u0007Life   2 '), 'Half Life 2')
})

test('the shelf sorts and searches the same way everywhere', () => {
  const games: SteamGame[] = [
    { appId: 1, name: 'Hades', sizeBytes: 15e9, lastPlayed: 300, cover: true },
    { appId: 2, name: 'Celeste', sizeBytes: 1.2e9, lastPlayed: 900, cover: false },
    { appId: 3, name: 'Pokémon-like Café', sizeBytes: 0, lastPlayed: 0, cover: false },
  ]
  assert.deepEqual(steamShelf(games, 'recent').map(g => g.appId), [2, 1, 3])
  assert.deepEqual(steamShelf(games, 'name').map(g => g.appId), [2, 1, 3])
  assert.deepEqual(steamShelf(games, 'size').map(g => g.appId), [1, 2, 3])
  assert.deepEqual(steamShelf(games, 'name', 'cafe POKE').map(g => g.appId), [3])
  assert.deepEqual(games.map(g => g.appId), [1, 2, 3], 'the list given is never reordered')
  assert.deepEqual([steamSize(15e9), steamSize(1.2e9), steamSize(5e8), steamSize(0)], ['14 GB', '1.1 GB', '477 MB', ''])
  const now = 1_800_000_000_000
  assert.deepEqual([steamLastPlayed(0, now), steamLastPlayed(now / 1000 - 3600, now), steamLastPlayed(now / 1000 - 5 * 86400, now)], ['never played', 'played today', 'played 5 days ago'])
  assert.equal(steamPages(0), 1)
  assert.equal(steamPages(11), 3)
})

test('the tablet reaches the shelf from the Desktop page, and game keys press and release cleanly', () => {
  const mid = (r: { x: number; y: number; width: number; height: number }) => [r.x + r.width / 2, r.y + r.height / 2] as const
  assert.equal(tabletActionAt('desktop', ...mid(STEAM_TABLET_ENTRY)), 'steam')
  assert.equal(tabletActionAt('steam', 40, 200), 'steam-slot-0')
  assert.equal(tabletActionAt('steam', 50, 480), 'steam-play')
  assert.equal(tabletActionAt('steam-search', 600, 170), 'steam')
  assert.equal(tabletActionAt('steam-search', 600, 440), 'search-submit')
  assert.equal(steamTabletActionAt(5, 5), null)

  const still = { left: { x: 0, y: 0, stick: false }, right: { x: 0, y: 0, stick: false, a: false } }
  assert.deepEqual([...gameKeysHeld(still)], [])
  const walking = gameKeysHeld({ left: { x: GAME_KEYS_DEADZONE + 0.1, y: -0.9, stick: true }, right: { x: 0, y: 0.8, stick: false, a: true } })
  assert.deepEqual([...walking].sort(), ['ArrowDown', 'KeyD', 'KeyW', 'ShiftLeft', 'Space'])
  assert.deepEqual([...gameKeysHeld({ left: { x: Number.NaN, y: 0.2, stick: false }, right: { x: -0.3, y: 0, stick: true, a: false } })], ['Enter'])
  assert.deepEqual(gameKeyChanges(new Set(['KeyW', 'Space']), new Set(['KeyW', 'KeyA'])), [{ type: 'key', code: 'Space', down: false }, { type: 'key', code: 'KeyA', down: true }])
  assert.deepEqual(gameKeyChanges(walking, new Set()).every(c => c.type === 'key' && !c.down), true)
})
