import { createHash } from 'node:crypto'
import { openSync, closeSync, fstatSync, readSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const MAX_FILE_BYTES = 64 * 1024 * 1024
export const MAX_SOURCE_BUNDLE_BYTES = 512 * 1024 * 1024
const MAX_JSON_BYTES = 4 * 1024 * 1024
const HASH_CHUNK_BYTES = 1024 * 1024

function requireThat(condition, message) {
  if (!condition) throw new Error(message)
}

function list(value, name) {
  if (value === undefined) return []
  requireThat(Array.isArray(value), 'Invalid ' + name)
  return value
}

function at(items, index, name) {
  requireThat(
    Number.isSafeInteger(index) && index >= 0 && index < items.length,
    'Invalid ' + name + ' reference',
  )
  return items[index]
}

// Benchmark inspection only. This is not a complete glTF validator and must
// never be used as the production import authorization or rendering gate.
function inspectReader(read, byteLength, limit) {
  requireThat(byteLength >= 20 && byteLength <= limit, 'GLB size outside inspection limits')
  const header = read(0, 20)
  requireThat(header.readUInt32LE(0) === 0x46546c67, 'Invalid GLB magic')
  requireThat(header.readUInt32LE(4) === 2, 'Expected GLB version 2')
  requireThat(header.readUInt32LE(8) === byteLength, 'Incorrect GLB length')
  const jsonLength = header.readUInt32LE(12)
  requireThat(jsonLength > 0 && jsonLength <= MAX_JSON_BYTES &&
    jsonLength % 4 === 0 && jsonLength <= byteLength - 20,
    'Invalid JSON chunk length')
  requireThat(header.readUInt32LE(16) === 0x4e4f534a, 'Missing JSON chunk')
  const json = read(20, jsonLength)
  const document = JSON.parse(json.toString('utf8'))
  requireThat(document?.asset?.version === '2.0', 'Expected glTF 2.0')
  const binStart = 20 + jsonLength
  requireThat(byteLength - binStart >= 8, 'Truncated or missing BIN header')
  const binHeader = read(binStart, 8)
  const binBytes = binHeader.readUInt32LE(0)
  requireThat(binHeader.readUInt32LE(4) === 0x004e4942, 'Unexpected GLB chunk')
  requireThat(binBytes % 4 === 0 && binStart + 8 + binBytes === byteLength,
    'Incorrect BIN chunk length')
  const buffers = list(document.buffers, 'buffers')
  const images = list(document.images, 'images')
  const meshes = list(document.meshes, 'meshes')
  const accessors = list(document.accessors, 'accessors')
  const views = list(document.bufferViews, 'bufferViews')
  requireThat(buffers.length === 1 && binBytes > 0, 'Expected embedded buffer')
  requireThat(buffers[0].uri === undefined && Number.isSafeInteger(buffers[0].byteLength)
    && buffers[0].byteLength > 0 && buffers[0].byteLength <= binBytes
    && binBytes - buffers[0].byteLength <= 3, 'Invalid embedded buffer')
  for (const view of views) {
    const offset = view.byteOffset ?? 0
    requireThat(view.buffer === 0 && Number.isSafeInteger(offset) && offset >= 0 &&
      Number.isSafeInteger(view.byteLength) && view.byteLength > 0 &&
      offset + view.byteLength <= buffers[0].byteLength, 'Invalid buffer view')
  }
  for (const image of images) {
    requireThat(image.uri === undefined, 'External or data URI image not allowed')
    at(views, image.bufferView, 'image bufferView')
  }

  let triangles = 0
  let primitives = 0
  for (const mesh of meshes) {
    for (const primitive of list(mesh.primitives, 'primitives')) {
      requireThat((primitive.mode ?? 4) === 4, 'Only triangle lists are measured')
      const position = at(accessors, primitive.attributes?.POSITION, 'POSITION')
      requireThat(position.type === 'VEC3' && Number.isSafeInteger(position.count)
        && position.count > 0, 'Invalid POSITION accessor')
      const count = primitive.indices === undefined ? position.count :
        at(accessors, primitive.indices, 'indices').count
      requireThat(Number.isSafeInteger(count) && count > 0 && count % 3 === 0,
        'Invalid triangle element count')
      triangles += count / 3
      requireThat(Number.isSafeInteger(triangles), 'Triangle count overflow')
      primitives++
    }
  }
  requireThat(primitives > 0, 'No triangle primitives')
  // Hash exactly the bytes read, in order, without allocating the entire BIN chunk.
  const digest = createHash('sha256').update(header).update(json).update(binHeader)
  for (let offset = binStart + 8; offset < byteLength;) {
    const count = Math.min(HASH_CHUNK_BYTES, byteLength - offset)
    digest.update(read(offset, count))
    offset += count
  }
  return {
    schemaVersion: 1,
    sha256: digest.digest('hex'),
    bytes: byteLength,
    meshDefinitions: meshes.length,
    primitiveDefinitions: primitives,
    estimatedDefinitionTriangles: triangles,
    embeddedImages: images.length,
    materials: list(document.materials, 'materials').length,
    animations: list(document.animations, 'animations').length,
    skins: list(document.skins, 'skins').length,
  }
}

export function inspectGlb(bytes) {
  requireThat(Buffer.isBuffer(bytes), 'Expected GLB bytes')
  return inspectReader((offset, count) => bytes.subarray(offset, offset + count),
    bytes.length, MAX_FILE_BYTES)
}

export function inspectFile(path, { sourceBundle = false } = {}) {
  const fd = openSync(path, 'r')
  try {
    const stat = fstatSync(fd)
    const limit = sourceBundle === true ? MAX_SOURCE_BUNDLE_BYTES : MAX_FILE_BYTES
    requireThat(stat.isFile() && stat.size <= limit && stat.size >= 20,
      'File outside inspection limits')
    const read = (offset, count) => {
      const bytes = Buffer.alloc(count)
      let filled = 0
      while (filled < count) {
        const n = readSync(fd, bytes, filled, count - filled, offset + filled)
        requireThat(n > 0, 'File truncated during inspection')
        filled += n
      }
      return bytes
    }
    const result = inspectReader(read, stat.size, limit)
    const after = fstatSync(fd)
    requireThat(after.size === stat.size && after.mtimeMs === stat.mtimeMs &&
      after.ctimeMs === stat.ctimeMs, 'File changed during inspection')
    return result
  } finally {
    closeSync(fd)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2)
    const sourceBundle = args.length === 2 && args[0] === '--source-bundle'
    requireThat(args.length === 1 || sourceBundle,
      'Usage: node tools/inspect-glb.mjs [--source-bundle] FILE.glb')
    console.log(JSON.stringify(inspectFile(args.at(-1), { sourceBundle }), null, 2))
  } catch (error) {
    console.error('Inspection rejected:', error.message)
    process.exitCode = 1
  }
}
