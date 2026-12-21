// Reads a video file's own 3D and 360° description (roadmap t-030), from a
// few byte ranges, so a film tagged by its camera or encoder plays in the
// right format without the viewer choosing. Understood:
// - MP4/MOV: Spherical Video V2 ('st3d' stereo mode, 'sv3d' > 'proj' > 'equi'
//   with its bounds telling 180° from 360°), and Google's older V1 XML box.
// - Matroska/WebM: Video > StereoMode and Video > Projection (equirectangular,
//   with the same bounds as 'equi').
// Cube maps, meshes and Apple's MV-HEVC spatial video are reported as
// unsupported rather than guessed. Nothing here trusts a filename.
import type { StereoLayout, StereoMode, VideoProjection } from './stereoVideo'

/** Reads up to `length` bytes at `start`; fewer (or none) past the end of the file. */
export type RangeReader = (start: number, length: number) => Promise<Uint8Array>
export type DetectedStereo = StereoMode & { source: 'mp4' | 'mp4-v1' | 'matroska' }
export type StereoProbe = { found: DetectedStereo } | { unsupported: string } | { none: true }

const MAX_MOOV = 8 * 1024 * 1024
const MKV_WINDOW = 1024 * 1024
const ascii = (bytes: Uint8Array, at: number, length = 4) => String.fromCharCode(...bytes.subarray(at, at + length))
const u32 = (bytes: Uint8Array, at: number) => ((bytes[at]! << 24) >>> 0) + (bytes[at + 1]! << 16) + (bytes[at + 2]! << 8) + bytes[at + 3]!

export async function probeStereo(read: RangeReader): Promise<StereoProbe> {
  const head = await read(0, 16)
  if (head.length >= 4 && u32(head, 0) === 0x1a45dfa3) return probeMatroska(read)
  if (head.length >= 8 && /^(ftyp|moov|wide|free|skip|mdat|pnot)$/.test(ascii(head, 4))) return probeMp4(read)
  return { none: true }
}

// ---- MP4 / MOV ------------------------------------------------------------

async function probeMp4(read: RangeReader): Promise<StereoProbe> {
  let offset = 0
  for (let boxes = 0; boxes < 64; boxes++) {
    const header = await read(offset, 16)
    if (header.length < 8) break
    let size = u32(header, 0)
    const type = ascii(header, 4)
    let body = 8
    if (size === 1) {
      if (header.length < 16) break
      size = u32(header, 8) * 2 ** 32 + u32(header, 12)
      body = 16
    } else if (size === 0) size = Infinity
    if (size < body) break
    if (type === 'moov') {
      if (size - body > MAX_MOOV) return { unsupported: 'Movie header too large to read' }
      const moov = await readAll(read, offset + body, size - body)
      return scanMoov(moov)
    }
    if (!Number.isFinite(size)) break
    offset += size
  }
  return { none: true }
}
async function readAll(read: RangeReader, start: number, length: number) {
  const out = new Uint8Array(length)
  let got = 0
  while (got < length) {
    const chunk = await read(start + got, Math.min(length - got, 4 * 1024 * 1024))
    if (!chunk.length) break
    out.set(chunk.subarray(0, length - got), got)
    got += chunk.length
  }
  return out.subarray(0, got)
}
/** The first video track's description inside 'moov'. Boxes are found by type and checked by their own size. */
export function scanMoov(moov: Uint8Array): StereoProbe {
  const box = (type: string, from = 0, to = moov.length) => {
    for (let i = Math.max(from + 4, 4); i + 4 <= to; i++) {
      if (moov[i] !== type.charCodeAt(0) || ascii(moov, i) !== type) continue
      const size = u32(moov, i - 4)
      if (size >= 8 && i - 4 + size <= to) return { start: i - 4, body: i + 4, end: i - 4 + size }
    }
  }
  if (box('vexu')) return { unsupported: 'Apple spatial video (MV-HEVC) needs conversion to side by side' }
  let layout: StereoLayout = 'mono'
  const st3d = box('st3d')
  if (st3d && st3d.end - st3d.body >= 5) {
    const mode = moov[st3d.body + 4]
    if (mode === 1) layout = 'tb'
    else if (mode === 2) layout = 'sbs'
    else if (mode !== 0) return { unsupported: 'Custom stereo layout' }
  }
  let projection: VideoProjection = 'screen'
  const sv3d = box('sv3d')
  if (sv3d) {
    const proj = box('proj', sv3d.body, sv3d.end)
    if (proj && (box('cbmp', proj.body, proj.end) || box('mshp', proj.body, proj.end))) return { unsupported: 'Cube map or mesh 360° video' }
    const equi = proj && box('equi', proj.body, proj.end)
    projection = equi ? equirectSpan(moov.subarray(equi.body, equi.end)) : '360'
  }
  if (st3d || sv3d) return { found: { layout, projection, swap: false, source: 'mp4' } }
  const v1 = googleV1(moov)
  return v1 ?? { none: true }
}
/** 'equi' body: version/flags then top, bottom, left, right crop as 0.32 fixed point. */
function equirectSpan(body: Uint8Array): VideoProjection {
  if (body.length < 20) return '360'
  const left = u32(body, 12) / 2 ** 32, right = u32(body, 16) / 2 ** 32
  return left + right >= 0.4 ? '180' : '360'
}
const V1_UUID = [0xff, 0xcc, 0x82, 0x63, 0xf8, 0x55, 0x4a, 0x93, 0x88, 0x14, 0x58, 0x7a, 0x02, 0x52, 0x1f, 0xdd]
function googleV1(moov: Uint8Array): StereoProbe | undefined {
  outer: for (let i = 0; i + 16 <= moov.length; i++) {
    for (let j = 0; j < 16; j++) if (moov[i + j] !== V1_UUID[j]) continue outer
    const xml = new TextDecoder().decode(moov.subarray(i + 16, Math.min(moov.length, i + 16 + 8192)))
    const tag = (name: string) => new RegExp('<GSpherical:' + name + '>\\s*([^<]{0,64})<').exec(xml)?.[1]?.trim()
    if (tag('Spherical')?.toLowerCase() !== 'true') return
    const mode = tag('StereoMode')?.toLowerCase()
    const layout: StereoLayout = mode === 'top-bottom' ? 'tb' : mode === 'left-right' ? 'sbs' : 'mono'
    const cropped = Number(tag('CroppedAreaImageWidthPixels')), full = Number(tag('FullPanoWidthPixels'))
    const projection: VideoProjection = cropped > 0 && full > 0 && cropped / full <= 0.6 ? '180' : '360'
    return { found: { layout, projection, swap: false, source: 'mp4-v1' } }
  }
}

// ---- Matroska / WebM ------------------------------------------------------

type Element = { id: number; size: number; data: number; end: number }
function vint(bytes: Uint8Array, at: number, keepMarker: boolean): { value: number; length: number } | undefined {
  const first = bytes[at]
  if (first === undefined || first === 0) return
  let length = 1
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++
  if (length > 8 || at + length > bytes.length) return
  let value = keepMarker ? first : first & (0xff >> length)
  let unknown = value === (0xff >> length)
  for (let i = 1; i < length; i++) { value = value * 256 + bytes[at + i]!; if (bytes[at + i] !== 0xff) unknown = false }
  return { value: !keepMarker && unknown ? -1 : value, length }
}
function element(bytes: Uint8Array, at: number): Element | undefined {
  const id = vint(bytes, at, true)
  if (!id || id.length > 4) return
  const size = vint(bytes, at + id.length, false)
  if (!size) return
  const data = at + id.length + size.length
  return { id: id.value, size: size.value, data, end: size.value < 0 ? Infinity : data + size.value }
}
function children(bytes: Uint8Array, from: number, to: number) {
  const out: Element[] = []
  for (let at = from; at < Math.min(to, bytes.length) && out.length < 512;) {
    const child = element(bytes, at)
    if (!child || !Number.isFinite(child.end)) break
    out.push(child)
    at = child.end
  }
  return out
}
const uint = (bytes: Uint8Array, el: Element) => {
  let value = 0
  for (let i = el.data; i < Math.min(el.end, bytes.length, el.data + 6); i++) value = value * 256 + bytes[i]!
  return value
}

async function probeMatroska(read: RangeReader): Promise<StereoProbe> {
  const bytes = await read(0, MKV_WINDOW)
  const header = element(bytes, 0)
  if (!header || header.id !== 0x1a45dfa3) return { none: true }
  const segment = element(bytes, header.end)
  if (!segment || segment.id !== 0x18538067) return { none: true }
  for (let at = segment.data; at < bytes.length;) {
    const child = element(bytes, at)
    if (!child) break
    if (child.id === 0x1f43b675) break // Cluster: tracks always come first in practice
    if (child.id === 0x1654ae6b) {
      if (child.end <= bytes.length) return matroskaTracks(bytes, child)
      if (child.size > 4 * 1024 * 1024) return { none: true }
      const tracks = await read(child.data, child.size)
      return matroskaTracks(tracks, { ...child, data: 0, end: tracks.length })
    }
    if (!Number.isFinite(child.end)) break
    at = child.end
  }
  return { none: true }
}
export function matroskaTracks(bytes: Uint8Array, tracks: Element): StereoProbe {
  for (const entry of children(bytes, tracks.data, tracks.end)) {
    if (entry.id !== 0xae) continue
    const fields = children(bytes, entry.data, entry.end)
    const type = fields.find(field => field.id === 0x83)
    if (type && uint(bytes, type) !== 1) continue
    const video = fields.find(field => field.id === 0xe0)
    if (!video) continue
    const parts = children(bytes, video.data, video.end)
    let layout: StereoLayout = 'mono', swap = false, tagged = false
    const stereo = parts.find(part => part.id === 0x53b8)
    if (stereo) {
      tagged = true
      const mode = uint(bytes, stereo)
      if (mode === 1 || mode === 11) { layout = 'sbs'; swap = mode === 11 }
      else if (mode === 3 || mode === 2) { layout = 'tb'; swap = mode === 2 }
      else if (mode !== 0) return { unsupported: mode === 10 || mode === 12 ? 'Anaglyph (coloured glasses) 3D' : 'Interleaved or packed 3D layout' }
    }
    let projection: VideoProjection = 'screen'
    const proj = parts.find(part => part.id === 0x7670)
    if (proj) {
      const settings = children(bytes, proj.data, proj.end)
      const kind = settings.find(part => part.id === 0x7671)
      const value = kind ? uint(bytes, kind) : 0
      if (value === 2 || value === 3) return { unsupported: 'Cube map or mesh 360° video' }
      if (value === 1) {
        tagged = true
        const priv = settings.find(part => part.id === 0x7672)
        projection = priv ? equirectSpan(bytes.subarray(priv.data, Math.min(priv.end, bytes.length))) : '360'
      }
    }
    return tagged ? { found: { layout, projection, swap, source: 'matroska' } } : { none: true }
  }
  return { none: true }
}

/** A reader over HTTP Range requests, for an authorized media URL. */
export function httpRangeReader(url: string, init: RequestInit = {}): RangeReader {
  return async (start, length) => {
    if (length <= 0) return new Uint8Array()
    const response = await fetch(url, { ...init, cache: 'no-store', redirect: 'error',
      headers: { ...(init.headers as Record<string, string> | undefined), Range: 'bytes=' + start + '-' + (start + length - 1) },
      signal: AbortSignal.timeout(15000) })
    if (response.status === 416) return new Uint8Array()
    // A whole-file answer would download the film: stop reading instead.
    if (response.status !== 206) { void response.body?.cancel().catch(() => {}); throw new Error('Range read refused') }
    const bytes = new Uint8Array(await response.arrayBuffer())
    return bytes.subarray(0, length)
  }
}
