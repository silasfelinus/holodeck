/** Read-only projections of Kind Robots' two normal Studio catalog endpoints.
 * Nothing in either response is an entitlement, runtime recipe or placement token. */
export const STUDIO_GALLERIES = ['poly-haven', 'eidoverse', 'eidoverse-toolkit', 'quaternius'] as const
export type StudioGallerySource = typeof STUDIO_GALLERIES[number]
export const SOURCE_LABEL: Record<StudioGallerySource, string> = {
  'poly-haven': 'Poly Haven', eidoverse: 'Eidoverse Worlds', 'eidoverse-toolkit': 'Eidoverse Toolkit', quaternius: 'Quaternius clips',
}
export const isStudioGallerySource = (source: unknown): source is StudioGallerySource =>
  typeof source === 'string' && (STUDIO_GALLERIES as readonly string[]).includes(source)

type Model = { id: string; title: string; categories: string[]; tags: string[]; thumbnail: string | null; sourceUrl: string }
type Motion = { name: string; duration: number; frames: number; xy: string }
type MotionLibrary = { id: string; title: string; license: 'CC0-1.0'; publisher: 'Quaternius'; rigFamily: 'humanoid'; edition: 'Standard'; viewSize: number; previewJoints: string[]; edges: [number, number][]; clips: Motion[] }
export type StudioGallery = { models: Model[] } | { libraries: MotionLibrary[] }

const row = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid catalog data')
  return value as Record<string, unknown>
}
const label = (value: unknown, max: number) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/u.test(value))
    throw new Error('Invalid catalog label')
  return value
}
const idPattern = /^[A-Za-z0-9_-]{1,160}$/
const labels = (value: unknown) => {
  if (!Array.isArray(value) || value.length > 128) throw new Error('Invalid catalog labels')
  return value.map(item => label(item, 120))
}
const integer = (n: unknown, min: number, max: number) => {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min || n > max) throw new Error('Invalid catalog count')
  return n
}
const toolkitPin = '9247e87a04d47089f12c31a7a995ba2f6d08065b'
const eidoRoot = '/eidoverse/assets/models/'
function modelPaths(source: Exclude<StudioGallerySource, 'quaternius'>, id: string, data: Record<string, unknown>) {
  const sourceUrl = label(data.sourceUrl, 500)
  if (source === 'poly-haven') {
    if (sourceUrl !== 'https://polyhaven.com/a/' + id) throw new Error('Invalid model source')
    // Studio may include an official size/format query string with this image.
    const raw = data.thumbnail
    if (typeof raw !== 'string' || raw.length > 500) return { sourceUrl, thumbnail: null }
    try {
      const url = new URL(raw)
      if (url.origin === 'https://cdn.polyhaven.com' && !url.username && !url.password &&
          !url.hash && url.pathname === '/asset_img/thumbs/' + id + '.png') return { sourceUrl, thumbnail: url.href }
    } catch { /* model metadata is still useful without a thumbnail */ }
    return { sourceUrl, thumbnail: null }
  }
  const toolkit = source === 'eidoverse-toolkit'
  const project = toolkit ? 'SkyeShark/eidoverse-video' : 'anima-research/eidoverse-video'
  const prefix = 'https://github.com/' + project + '/blob/'
  const split = sourceUrl.indexOf(eidoRoot, prefix.length)
  const pin = sourceUrl.slice(prefix.length, split)
  const file = sourceUrl.slice(split + eidoRoot.length, -4)
  const parts = file.split('/')
  if (!sourceUrl.startsWith(prefix) || !/^[0-9a-f]{40}$/.test(pin) || (toolkit && pin !== toolkitPin) ||
      !sourceUrl.endsWith('.glb') || parts.length > (toolkit ? 2 : 1) || !parts.every(part => idPattern.test(part)) ||
      parts.join('--') !== id) throw new Error('Invalid pinned model source')
  const expected = 'https://raw.githubusercontent.com/' + project + '/' + pin + eidoRoot + file + '_preview.jpg'
  return { sourceUrl, thumbnail: data.thumbnail === expected ? expected : null }
}
/** Reject oversized or malformed lists rather than calling a clipped list complete. */
export function parseStudioGallery(source: StudioGallerySource, value: unknown): StudioGallery {
  const data = row(value)
  const ids = new Set<string>()
  if (source !== 'quaternius') {
    if (!Array.isArray(data.models) || data.models.length > 8192) throw new Error('Invalid model catalog')
    const models = data.models.map((raw): Model => {
      const m = row(raw), id = label(m.id, 160)
      if (!idPattern.test(id) || ids.has(id)) throw new Error('Invalid model ID')
      ids.add(id)
      return { id, title: label(m.title, 200), categories: labels(m.categories), tags: labels(m.tags), ...modelPaths(source, id, m) }
    })
    return { models }
  }
  if (!Array.isArray(data.libraries) || data.libraries.length > 2) throw new Error('Invalid animation catalog')
  return { libraries: data.libraries.map(raw => {
    const lib = row(raw), id = label(lib.id, 80)
    if (!/^quaternius-ual[12]-standard$/.test(id) || ids.has(id) ||
        lib.license !== 'CC0-1.0' || lib.publisher !== 'Quaternius' ||
        lib.rigFamily !== 'humanoid' || lib.edition !== 'Standard') throw new Error('Invalid motion provenance')
    ids.add(id)
    const viewSize = integer(lib.viewSize, 16, 256), previewJoints = labels(lib.previewJoints)
    if (previewJoints.length < 2 || previewJoints.length > 64 || !Array.isArray(lib.edges) ||
        lib.edges.length > 128 || !Array.isArray(lib.clips) || lib.clips.length > 180) throw new Error('Invalid motion library')
    const edges = lib.edges.map((edge): [number, number] => {
      if (!Array.isArray(edge) || edge.length !== 2) throw new Error('Invalid motion edge')
      return [integer(edge[0], 0, previewJoints.length - 1), integer(edge[1], 0, previewJoints.length - 1)]
    })
    const names = new Set<string>()
    return { id, title: label(lib.title, 160), license: lib.license, publisher: lib.publisher, rigFamily: lib.rigFamily, edition: lib.edition, viewSize, previewJoints, edges, clips: lib.clips.map(raw => {
      const clip = row(raw), name = label(clip.name, 160), frames = integer(clip.frames, 1, 900), duration = clip.duration
      const xy = clip.xy, bytes = frames * 2 * previewJoints.length
      if (names.has(name) || typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0 || duration > 180 ||
          typeof xy !== 'string' || xy.length !== Math.ceil(bytes / 3) * 4 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(xy) || atob(xy).length !== bytes) throw new Error('Invalid motion')
      names.add(name)
      return { name, duration, frames, xy }
    }) }
  }) }
}
