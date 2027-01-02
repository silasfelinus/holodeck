import { tarotReader } from './tarot-decks.ts'
import { localDepthMovie } from './depth-movie-local.ts'
import { localDepthPhoto } from './depth-photo-local.ts'
import { fileURLToPath } from 'node:url'
import { PhotoPreviewCache, localPhotoConverter } from '../../packages/media-catalog/photo-previews.ts'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { highDiveAssets } from './high-dive-assets.ts'
import { localComicArchiver } from '../../packages/media-catalog/comics.ts'
import { createRoomService } from './service.ts'
import { arcadeCabinetHost, publicArcadeCabinetHost } from './arcade-cabinet.ts'
import { wizRewardSender } from './wiz-rewards.ts'
import { kindRobotsAdapter } from '../../packages/kr-adapter/index.ts'
import { briefIdentity } from '../../packages/kr-adapter/brief-identity.ts'
import { loadMediaCatalog, plexSetting } from './media-config.ts'
import { PlexSync } from '../../packages/media-catalog/plex-sync.ts'
import { localAudioConverter } from './audio-fallback.ts'
import { localStreamConverter } from './video-stream.ts'
import { desktopQuality, ffmpegDesktopSource } from './desktop-stream.ts'
import { fixedDesktopInput, windowsDesktopInput } from './desktop-input.ts'
import { SteamShelf, windowsSteamHost } from './steam.ts'
import { VaultShelf } from './vault.ts'
import { findGameBrowser, gameBrowser } from './game-browser.ts'

const { HOLODECK_ROOT, HOLODECK_ORIGINS, HOLODECK_TLS_KEY, HOLODECK_TLS_CERT } = process.env
if (!HOLODECK_ROOT || !HOLODECK_ORIGINS) throw new Error('Configure private storage and trusted origins')
if (Boolean(HOLODECK_TLS_KEY) !== Boolean(HOLODECK_TLS_CERT)) throw new Error('Configure both TLS files')
const tls = HOLODECK_TLS_KEY && HOLODECK_TLS_CERT
  ? { key: await readFile(HOLODECK_TLS_KEY), cert: await readFile(HOLODECK_TLS_CERT) } : undefined
const identity = kindRobotsAdapter(process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org')
const mediaIdentity = briefIdentity(identity)
// CBR comics are RAR files. Windows' own tar.exe reads them; elsewhere name a
// bsdtar with HOLODECK_COMIC_ARCHIVER. Without one, only CBZ comics are shown.
const archiver = process.env.HOLODECK_COMIC_ARCHIVER ||
  (process.platform === 'win32' ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : '')
const media = await loadMediaCatalog({ configPath: process.env.HOLODECK_MEDIA_CONFIG,
  comicArchiver: archiver && existsSync(archiver) ? localComicArchiver(archiver) : undefined,
  keyPath: process.env.HOLODECK_MEDIA_ID_KEY_FILE, roomRoot: HOLODECK_ROOT,
  tlsEnabled: Boolean(tls), identity: mediaIdentity })
// Plex, for the accounts that linked their own (tools/plex-setup.mjs).
const plexSource = media ? await plexSetting(process.env.HOLODECK_MEDIA_CONFIG) : undefined
const plex = media && plexSource ? new PlexSync(media, plexSource) : undefined
// Viewers of an admin's first room: the accounts granted Movies or Photos.
async function defaultRoomViewers(path: string | undefined): Promise<number[]> {
  if (!path) return []
  try {
    const config = JSON.parse(await readFile(path, 'utf8'))
    return [...new Set((Array.isArray(config?.roots) ? config.roots : []).flatMap((row: any) =>
      (row?.id === 'movies' || row?.id === 'pictures') && Array.isArray(row.allowedUserIds) ? row.allowedUserIds : [])
      .filter((id: unknown): id is number => Number.isSafeInteger(id) && (id as number) > 0))]
  } catch { return [] }
}
// Virtual PC desktop (t-096): off unless the operator switches it on
// (tools/holodeck-up.mjs --desktop on). Captures this Windows machine.
function desktopHost() {
  if (process.env.HOLODECK_DESKTOP !== '1') return undefined
  const binary = process.env.HOLODECK_DESKTOP_FFMPEG
  const mode = process.env.HOLODECK_DESKTOP_CAPTURE || 'auto'
  const synthetic = mode === 'test' || mode === 'test-vp8'
  if (!binary) throw new Error('The virtual desktop needs HOLODECK_DESKTOP_FFMPEG')
  if (!synthetic && (!tls || process.platform !== 'win32')) throw new Error('The virtual desktop needs TLS and a Windows host')
  return { source: ffmpegDesktopSource(binary, { mode, quality: desktopQuality(process.env) }),
    input: synthetic ? fixedDesktopInput() : windowsDesktopInput() }
}
// Steam library (t-097): off unless switched on (holodeck-up --steam on), and
// only together with the desktop, which is how the games reach the room.
const desktop = desktopHost()
function steamShelf() {
  if (process.env.HOLODECK_STEAM !== '1') return undefined
  if (!desktop || process.platform !== 'win32') throw new Error('The Steam library needs the virtual desktop on a Windows host')
  const dir = process.env.HOLODECK_STEAM_DIR
  if (dir && !/^[A-Za-z]:\\/.test(dir)) throw new Error('HOLODECK_STEAM_DIR must be a full Windows path')
  return new SteamShelf(windowsSteamHost({ steamDir: dir || undefined }))
}
// Unreal vault list on the tablet: off unless the operator names the vault
// workspace (holodeck-up --vault D:\holodeck-work), where the asset-intake
// inventory, the converter's state and its request queue live.
function vaultShelf() {
  const workspace = process.env.HOLODECK_VAULT_WORKSPACE
  if (!workspace) return undefined
  if (!/^([A-Za-z]:\\|\/)/.test(workspace)) throw new Error('HOLODECK_VAULT_WORKSPACE must be a full path')
  return new VaultShelf(workspace)
}
// Kind Robots games on Holodeck's tables and screens (t-045): on wherever
// Chrome or Edge is installed. Nothing starts until someone sits down to play.
// HOLODECK_GAMES=0 switches it off; HOLODECK_GAME_BROWSER names another browser.
function gameHost() {
  if (process.env.HOLODECK_GAMES === '0') return undefined
  const binary = findGameBrowser()
  if (!binary) { console.log('Kind Robots games: no Chrome or Edge found, so the game tables stay off'); return undefined }
  return gameBrowser({ origin: process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org', binary })
}
// Use a configured local executable or the host's existing FFmpeg, never a
// remote conversion service. The catalog validates the private cache root.
const photoPreviews = media?.photoCacheDirectory
  ? await PhotoPreviewCache.create(media.photoCacheDirectory, localPhotoConverter(
      process.env.HOLODECK_IMAGE_FFMPEG || process.env.HOLODECK_VIDEO_FFMPEG ||
      process.env.HOLODECK_DESKTOP_FFMPEG || 'ffmpeg')).catch(() => {
        console.warn('Photo preview cache unavailable'); return undefined
      })
  : undefined
function wizRewardHost() {
  const token = process.env.WIZBATTLE_REWARD_TOKEN
  if (!token) return undefined
  try { return wizRewardSender(process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org', token) }
  catch { console.warn('WizBattle rewards disabled: invalid service configuration'); return undefined }
}
function depthPhotoHost() {
  if (!media || process.env.HOLODECK_LIVE_DEPTH_PHOTO !== '1') return undefined
  const python = process.env.HOLODECK_LIVE_DEPTH_PYTHON
  const conductorLease = process.env.HOLODECK_CONDUCTOR_GPU_LEASE_MODULE
  const lease = process.env.KR_GPU_LEASE_FILE
  const quarantine = process.env.KR_GPU_QUARANTINE_FILE
  const converter = python && conductorLease && lease && quarantine
    ? localDepthPhoto({ python, conductorLease, lease, quarantine,
        script: fileURLToPath(new URL('../../tools/live-depth-photo.py', import.meta.url)) })
    : undefined
  if (!converter) console.warn('Live 3D photos disabled: invalid shared GPU configuration')
  return converter
}
function depthMovieHost() {
  if (!media || !tls || process.env.HOLODECK_LIVE_DEPTH_MOVIE !== '1') return undefined
  const ffmpeg = process.env.HOLODECK_VIDEO_FFMPEG
  const python = process.env.HOLODECK_LIVE_DEPTH_PYTHON
  const conductorLease = process.env.HOLODECK_CONDUCTOR_GPU_LEASE_MODULE
  const lease = process.env.KR_GPU_LEASE_FILE
  const quarantine = process.env.KR_GPU_QUARANTINE_FILE
  const converter = ffmpeg && python && conductorLease && lease && quarantine
    ? localDepthMovie({ ffmpeg, python, conductorLease, lease, quarantine,
        script: fileURLToPath(new URL('../../tools/live-depth-movie.py', import.meta.url)) })
    : undefined
  if (!converter) console.warn('Live 3D movies disabled: invalid local converter configuration')
  return converter
}
const service = createRoomService({
  tarotReader: tarotReader(process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org'),
  highDiveAssets: highDiveAssets(process.env.HOLODECK_MEDIA_CONFIG ? join(dirname(process.env.HOLODECK_MEDIA_CONFIG), 'high-dive-rehearsal-v1') : undefined),
  depthMovieConverter: depthMovieHost(),
  depthPhotoConverter: depthPhotoHost(),
  wizRewards: wizRewardHost(),
  root: HOLODECK_ROOT,
  cabinet: arcadeCabinetHost(HOLODECK_ROOT, process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org'),
  publicCabinet: publicArcadeCabinetHost(HOLODECK_ROOT, process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org'),
  origins: HOLODECK_ORIGINS.split(',').map(x => x.trim()),
  // Kind Robots pages that may read private media here (Serendipity's Media tab).
  mediaOrigins: (process.env.HOLODECK_MEDIA_ORIGINS ?? '').split(',').map(x => x.trim()).filter(Boolean),
  identity, mediaIdentity, tls, media, photoPreviews, plex,
  audioConverter: media && process.env.HOLODECK_AUDIO_FFMPEG ? localAudioConverter(process.env.HOLODECK_AUDIO_FFMPEG) : undefined,
  // Opt-in: an absolute FFmpeg path turns on full-length conversion for films
  // the headset cannot play directly (MKV, HEVC, AC3/DTS).
  videoStreamer: media && process.env.HOLODECK_VIDEO_FFMPEG ? localStreamConverter(process.env.HOLODECK_VIDEO_FFMPEG) : undefined,
  defaultRoomViewers: await defaultRoomViewers(process.env.HOLODECK_MEDIA_CONFIG),
  desktop,
  steam: steamShelf(),
  vault: vaultShelf(),
  games: gameHost(),
  desktopOrigins: (process.env.HOLODECK_DESKTOP_ORIGINS ?? '').split(',').map(x => x.trim()).filter(Boolean),
  cubeWorldRoomIds: (process.env.HOLODECK_CUBE_WORLD_ROOMS ?? '').split(',').map(x => x.trim()).filter(Boolean),
})
await service.listen(Number(process.env.HOLODECK_PORT || 8787), process.env.HOLODECK_HOST || '127.0.0.1')
console.log('Holodeck room service listening')
// Build media indexes in the background so the first browse is quick.
if (media) void media.prewarm()
if (plex) void plex.prewarm()
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => { await service.close(); process.exit(0) })
}
