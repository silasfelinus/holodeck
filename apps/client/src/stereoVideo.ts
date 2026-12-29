// 3D and immersive video formats (roadmap t-030). Pure helpers: no Babylon,
// no DOM, so the eye mapping, sizes and choices are unit tested in node.
//
// A frame holds one picture (mono) or two: side by side (left eye in the left
// half unless swapped) or top and bottom (left eye on top unless swapped). It
// is shown on the flat cinema screen or wrapped around the viewer as a 180°
// or 360° equirectangular sphere. Each eye sees only its own half.

export type StereoLayout = 'mono' | 'sbs' | 'tb'
export type VideoProjection = 'screen' | '180' | '360'
export type StereoMode = { layout: StereoLayout; projection: VideoProjection; swap: boolean }
export type Eye = 'left' | 'right'
export type EyeRect = { u0: number; v0: number; u1: number; v1: number }

export const FLAT_VIDEO: StereoMode = Object.freeze({ layout: 'mono', projection: 'screen', swap: false })

export const STEREO_PRESETS = [
  { id: 'flat', label: '2D (off)', layout: 'mono', projection: 'screen' },
  { id: 'sbs', label: '3D side by side', layout: 'sbs', projection: 'screen' },
  { id: 'tb', label: '3D top and bottom', layout: 'tb', projection: 'screen' },
  { id: '180', label: '180° 2D', layout: 'mono', projection: '180' },
  { id: '180-sbs', label: '180° 3D side by side', layout: 'sbs', projection: '180' },
  { id: '180-tb', label: '180° 3D top and bottom', layout: 'tb', projection: '180' },
  { id: '360', label: '360° 2D', layout: 'mono', projection: '360' },
  { id: '360-tb', label: '360° 3D top and bottom', layout: 'tb', projection: '360' },
  { id: '360-sbs', label: '360° 3D side by side', layout: 'sbs', projection: '360' },
] as const satisfies readonly { id: string; label: string; layout: StereoLayout; projection: VideoProjection }[]
export type StereoPresetId = (typeof STEREO_PRESETS)[number]['id']

export function presetIndex(mode: StereoMode) {
  const index = STEREO_PRESETS.findIndex(preset => preset.layout === mode.layout && preset.projection === mode.projection)
  return index < 0 ? 0 : index
}
export function presetLabel(mode: StereoMode) { return STEREO_PRESETS[presetIndex(mode)]!.label }
export function isFlatVideo(mode: StereoMode | undefined) { return !mode || (mode.layout === 'mono' && mode.projection === 'screen') }
/** Only a fixed, stationary SBS picture can be mirrored onto another room surface. */
export function canMirrorStereo(mode: StereoMode | undefined) { return mode?.projection === 'screen' && mode.layout === 'sbs' }
export function isStereo(mode: StereoMode | undefined) { return !!mode && mode.layout !== 'mono' }
export function isImmersive(mode: StereoMode | undefined) { return !!mode && mode.projection !== 'screen' }

/** The next or previous format in the tablet's list; the eye swap is kept. */
export function stepPreset(mode: StereoMode, direction: 1 | -1): StereoMode {
  const count = STEREO_PRESETS.length
  const next = STEREO_PRESETS[(presetIndex(mode) + direction + count) % count]!
  return { layout: next.layout, projection: next.projection, swap: next.layout === 'mono' ? false : mode.swap }
}
export function modeFromPreset(id: string, swap = false): StereoMode | undefined {
  const preset = STEREO_PRESETS.find(row => row.id === id)
  return preset && { layout: preset.layout, projection: preset.projection, swap: preset.layout === 'mono' ? false : swap }
}
export function presetIdOf(mode: StereoMode): StereoPresetId { return STEREO_PRESETS[presetIndex(mode)]!.id }

/**
 * The part of the video texture one eye sees, in texture coordinates with
 * v = 1 at the top of the picture (Babylon's video upload flips rows).
 */
export function eyeRect(layout: StereoLayout, eye: Eye, swap = false): EyeRect {
  const first = (eye === 'left') !== swap
  if (layout === 'sbs') return first ? { u0: 0, v0: 0, u1: 0.5, v1: 1 } : { u0: 0.5, v0: 0, u1: 1, v1: 1 }
  if (layout === 'tb') return first ? { u0: 0, v0: 0.5, u1: 1, v1: 1 } : { u0: 0, v0: 0, u1: 1, v1: 0.5 }
  return { u0: 0, v0: 0, u1: 1, v1: 1 }
}
export function remapUv(uv: ArrayLike<number>, rect: EyeRect): number[] {
  const out: number[] = new Array(uv.length)
  for (let i = 0; i < uv.length; i += 2) {
    out[i] = rect.u0 + uv[i]! * (rect.u1 - rect.u0)
    out[i + 1] = rect.v0 + uv[i + 1]! * (rect.v1 - rect.v0)
  }
  return out
}

/**
 * Shape of one eye's picture. Half side by side (1920×1080 holding two
 * squeezed 16:9 eyes) and full side by side (3840×1080) are told apart by the
 * frame's own shape, as players do: a frame at least twice as wide as a 16:9
 * picture holds full-width eyes. Top and bottom likewise by height.
 */
export function eyeAspect(width: number, height: number, layout: StereoLayout) {
  if (!(width > 0 && height > 0)) return 16 / 9
  const frame = width / height
  if (layout === 'sbs') return frame >= 2.6 ? frame / 2 : frame
  if (layout === 'tb') return frame <= 1.1 ? frame * 2 : frame
  return frame
}
/** The largest picture of that shape that fits the cinema screen's 4 × 2.25 m. */
export function screenSize(aspect: number, maxWidth = 4, maxHeight = 2.25) {
  const safe = Number.isFinite(aspect) && aspect > 0 ? Math.min(Math.max(aspect, 0.25), 8) : 16 / 9
  return safe >= maxWidth / maxHeight ? { width: maxWidth, height: maxWidth / safe } : { width: maxHeight * safe, height: maxHeight }
}

/**
 * Inside of a sphere (360°) or the front half of one (180°), centred on the
 * viewer. Longitude 0 (u = 0.5) faces +Z, Babylon's forward; east (+u) is to
 * the viewer's right (+X); v = 1 is straight up. Seen from inside, so the
 * winding faces inward and the material still draws both sides for safety.
 */
export function equirectMesh(projection: '180' | '360', radius = 30, columns = projection === '360' ? 64 : 32, rows = 32) {
  const span = projection === '360' ? Math.PI * 2 : Math.PI
  const positions: number[] = [], uvs: number[] = [], indices: number[] = []
  for (let row = 0; row <= rows; row++) {
    const v = row / rows
    const lat = (v - 0.5) * Math.PI
    for (let column = 0; column <= columns; column++) {
      const u = column / columns
      const lon = (u - 0.5) * span
      positions.push(radius * Math.sin(lon) * Math.cos(lat), radius * Math.sin(lat), radius * Math.cos(lon) * Math.cos(lat))
      uvs.push(u, v)
    }
  }
  const stride = columns + 1
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const a = row * stride + column, b = a + 1, c = a + stride, d = c + 1
    indices.push(a, c, b, b, c, d)
  }
  return { positions, uvs, indices }
}

/** Yaw (radians about +Y) of a forward direction; 0 faces +Z. */
export function yawOf(x: number, z: number) { return Number.isFinite(x) && Number.isFinite(z) && (x || z) ? Math.atan2(x, z) : 0 }

/**
 * A layout hint from words in a title such as "Half-SBS" or "3D.HOU". Only
 * the flat-screen 3D layout is ever taken from a name; 180° and 360° are never
 * guessed from a filename (roadmap t-030), they come from the file's own
 * metadata or the viewer's pick.
 */
export function layoutFromTitle(title: string): StereoLayout | undefined {
  const text = ' ' + title.toLowerCase().replace(/[._()[\]{}]+/g, ' ') + ' '
  if (/[\s-](?:half-?|h-?|full-?|f-?)?sbs\s/.test(text) || /\s3d-?sbs\s/.test(text) || /\sside-?by-?side\s/.test(text)) return 'sbs'
  // Bare "ou" or "tab" are ordinary words, so they need a half/full or 3D marker.
  if (/[\s-](?:half-?|h-?|full-?|f-?)(?:ou|tab)\s/.test(text) || /\s3d-?(?:ou|tab|tb)\s/.test(text) || /\sover-?under\s/.test(text) || /\stop-?(?:and-?)?bottom\s/.test(text)) return 'tb'
  return undefined
}

export type StereoSource = 'saved' | 'file' | 'title' | 'none'
/** What the viewer's choice is, and where it came from: their pick wins, then the file, then a title hint. */
export function chooseMode(saved: StereoMode | undefined, file: StereoMode | undefined, title: string): { mode: StereoMode; source: StereoSource } {
  if (saved) return { mode: saved, source: 'saved' }
  if (file) return { mode: file, source: 'file' }
  const hint = layoutFromTitle(title)
  if (hint) return { mode: { layout: hint, projection: 'screen', swap: false }, source: 'title' }
  return { mode: FLAT_VIDEO, source: 'none' }
}

/** Remembered picks on this device, newest last, at most `limit` items. */
export class StereoChoices {
  private rows = new Map<string, string>()
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined
  private readonly key: string
  private readonly limit: number
  constructor(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, key = 'holodeck.stereo.v1', limit = 300) {
    this.storage = storage; this.key = key; this.limit = limit
    try {
      const raw = storage?.getItem(key)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) for (const row of parsed) {
        if (Array.isArray(row) && typeof row[0] === 'string' && typeof row[1] === 'string' && row[0].length <= 200 && parseChoice(row[1]))
          this.rows.set(row[0], row[1])
      }
    } catch { /* a damaged entry starts the list over */ }
  }
  get(item: string): StereoMode | undefined { const raw = this.rows.get(item); return raw ? parseChoice(raw) : undefined }
  set(item: string, mode: StereoMode | undefined) {
    if (!item || item.length > 200) return
    this.rows.delete(item)
    if (mode) this.rows.set(item, presetIdOf(mode) + (mode.swap ? ':swap' : ''))
    while (this.rows.size > this.limit) this.rows.delete(this.rows.keys().next().value!)
    try { this.storage?.setItem(this.key, JSON.stringify([...this.rows])) } catch { /* kept until the page closes */ }
  }
}
function parseChoice(raw: string): StereoMode | undefined {
  const [id, flag] = raw.split(':')
  if (flag !== undefined && flag !== 'swap') return
  return modeFromPreset(id ?? '', flag === 'swap')
}
