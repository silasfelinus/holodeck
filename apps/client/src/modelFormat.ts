// Pure helpers for private 3D playback, kept free of Babylon so they can be unit tested.
export const MODEL_EXTENSIONS = ['.glb', '.gltf', '.obj', '.stl', '.fbx'] as const
export const MAX_MODEL_BYTES = 256 * 1024 * 1024
const CHUNK = 4 * 1024 * 1024
// Assets are authored in meters. Anything from a hand-held prop to a room
// shell keeps its real size; outliers (millimetre CAD, tiny unit cubes) are
// fitted so they can still be seen.
const REAL_SCALE_MIN = 0.2
const REAL_SCALE_MAX = 14
const FIT_SIZE = 1.6

export type ModelAccess = { origin: string; bearer: string }
export type ModelSource = { library: string; item: string; name: string; bytes: number }

export function modelExtension(name: string) {
  const dot = name.lastIndexOf('.')
  const ext = dot < 0 ? '' : name.slice(dot).toLowerCase()
  return (MODEL_EXTENSIONS as readonly string[]).includes(ext) ? ext : undefined
}

/** Real size when the model is plausibly in meters, otherwise fitted to about 1.6 m. */
export function modelScale(size: { x: number; y: number; z: number }) {
  const largest = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(largest) || largest <= 0) return undefined
  return largest >= REAL_SCALE_MIN && largest <= REAL_SCALE_MAX ? 1 : FIT_SIZE / largest
}

/** The animation an animal starts with: at rest if it can be, otherwise the first. */
export function startingClip(names: readonly string[]) {
  const idle = names.findIndex(name => /idle/i.test(name))
  return idle < 0 ? 0 : idle
}
/** This exact reserved clip is opt-in and never part of ordinary cycling. */
export function modelMoveChoices(names: readonly string[], privateView: boolean) {
  const regular = names.flatMap((name, index) => name === 'FamilyDance' ? [] : [index])
  const dances = names.flatMap((name, index) => name === 'FamilyDance' ? [index] : [])
  return { regular, dance: privateView && dances.length === 1 ? dances[0] : undefined,
    initial: regular[startingClip(regular.map(index => names[index]!))] }
}

/** "ANIM_Unicorn_Walk_Fwd" -> "Unicorn Walk Fwd", for a button. */
export function clipLabel(name: string) {
  return name.replace(/^(?:anim|as|a)_/i, '').replace(/[_\s]+/g, ' ').trim().slice(0, 40) || 'Animation'
}

export async function readModelBytes(access: ModelAccess, source: ModelSource, fetcher: typeof fetch = fetch, signal?: AbortSignal) {
  if (!Number.isSafeInteger(source.bytes) || source.bytes <= 0 || source.bytes > MAX_MODEL_BYTES) return undefined
  const bytes = new Uint8Array(source.bytes)
  for (let start = 0; start < source.bytes; start += CHUNK) {
    const end = Math.min(source.bytes, start + CHUNK) - 1
    const res = await fetcher(access.origin + '/media/libraries/' + source.library + '/items/' + source.item + '/content', {
      headers: { Authorization: 'Bearer ' + access.bearer, Range: 'bytes=' + start + '-' + end },
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000) })
    if (res.status !== 206 && !(res.status === 200 && start === 0)) return undefined
    if (!(res.headers.get('Content-Type') ?? '').startsWith('model/')) return undefined
    const part = new Uint8Array(await res.arrayBuffer())
    if (start + part.length > source.bytes || (res.status === 200 && part.length !== source.bytes)) return undefined
    bytes.set(part, start)
    if (res.status === 200) return bytes
    if (part.length !== end - start + 1) return undefined
  }
  return bytes
}

