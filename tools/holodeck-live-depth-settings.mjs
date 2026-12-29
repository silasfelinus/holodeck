import { constants } from 'node:fs'
import { open, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, sep } from 'node:path'

const MAX_SETTINGS_BYTES = 8192
const KEYS = new Set(['photos', 'movies', 'python', 'ffmpeg', 'leaseModule', 'leaseFile', 'quarantineFile'])
const OFF = { HOLODECK_LIVE_DEPTH_PHOTO: '0', HOLODECK_LIVE_DEPTH_MOVIE: '0' }

function absolute(value) {
  return typeof value === 'string' && value.length <= 4096 && !/[\x00-\x1f]/.test(value) &&
    isAbsolute(value) && (sep !== '\\' || /^(?:[A-Za-z]:[/\\]|[/\\]{2}[^/\\])/.test(value))
}

async function readSettings(path) {
  const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0))
  try {
    if (!(await file.stat()).isFile()) throw new Error('not a file')
    const bytes = Buffer.alloc(MAX_SETTINGS_BYTES + 1)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, null)
      if (bytesRead === 0) break
      offset += bytesRead
    }
    if (offset === bytes.length) throw new Error('too large')
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset)))
  } finally {
    await file.close()
  }
}

export async function loadLiveDepthSettings(pointer = 'off') {
  if (pointer === 'off') return { pointer, env: { ...OFF } }
  try {
    if (!absolute(pointer)) throw new Error('invalid pointer')
    const settings = await readSettings(pointer)
    if (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
      Object.keys(settings).some(key => !KEYS.has(key)) ||
      typeof settings.photos !== 'boolean' || typeof settings.movies !== 'boolean') throw new Error('invalid settings')
    for (const key of ['python', 'ffmpeg', 'leaseModule', 'leaseFile', 'quarantineFile']) {
      if (settings[key] !== undefined && !absolute(settings[key])) throw new Error('invalid path')
    }
    if (!settings.photos && !settings.movies) return { pointer, env: { ...OFF } }
    const { photos, movies, python, ffmpeg, leaseModule, leaseFile, quarantineFile } = settings
    if (![python, leaseModule, leaseFile, quarantineFile, ...(movies ? [ffmpeg] : [])].every(absolute) ||
      basename(leaseModule) !== 'gpu_lease.py' || leaseFile === quarantineFile) throw new Error('invalid lease')
    const inputs = [python, leaseModule, leaseFile, ...(movies ? [ffmpeg] : [])]
    if (!(await Promise.all(inputs.map(async path => (await stat(path)).isFile()))).every(Boolean) ||
      !(await stat(dirname(quarantineFile))).isDirectory()) throw new Error('missing file')
    return { pointer, env: {
      HOLODECK_LIVE_DEPTH_PHOTO: photos ? '1' : '0',
      HOLODECK_LIVE_DEPTH_MOVIE: movies ? '1' : '0',
      HOLODECK_LIVE_DEPTH_PYTHON: python,
      HOLODECK_CONDUCTOR_GPU_LEASE_MODULE: leaseModule,
      KR_GPU_LEASE_FILE: leaseFile,
      KR_GPU_QUARANTINE_FILE: quarantineFile,
      ...(movies ? { HOLODECK_VIDEO_FFMPEG: ffmpeg } : {}),
    } }
  } catch {
    throw new Error('Invalid Live 3D settings; check the private JSON schema and required host paths (see docs/live-depth-photo-host.md)')
  }
}
