// Fetch the rigged humanoid body that Holodeck avatars wear, check it, and
// make its hair, shorts and shoes paintable.
//
//   node tools/avatar-provision.mjs            (holodeck-up runs this for you)
//
// The body is pixiv's VRoid sample "VRM1_Constraint_Twist_Sample" from the
// VRM Consortium's specification repository, pinned to one commit and one
// SHA-256. Its own VRM licence (VRM Public License 1.0) lets anyone use it as
// an avatar, commercially, and modify and redistribute it; no credit needed
// (we credit pixiv anyway). The Eidoverse cast (Aletheia, Aporia, the Claude
// bodies) is not used: those files say only their author may wear them.
//
// The file is written to apps/client/public/avatars/ (ignored by Git), so the
// next client build serves it at /avatars/holodeck-base.vrm. Nothing else is
// downloaded, and an existing file that already matches is left alone.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync, inflateSync } from 'node:zlib'

export const BASE_SOURCE = {
  name: 'VRM1_Constraint_Twist_Sample (pixiv Inc.)',
  url: 'https://raw.githubusercontent.com/vrm-c/vrm-specification/94e82dd346fa6cf0337c4421728640e5252dd38e/samples/VRM1_Constraint_Twist_Sample/vrm/VRM1_Constraint_Twist_Sample.vrm',
  sha256: '12c2b97e95e700783a6a550dc0eee2d7880aeedccef9ae67bc4c5a2f0f2631a2',
  licence: 'VRM Public License 1.0 (avatar use by everyone, commercial use, modification and redistribution allowed)',
}
/** Bumped whenever the processing below changes, so holodeck-up rebuilds an older file. */
export const BASE_REVISION = 1
const NEUTRALIZE = /(_HAIR|Bottoms_\d+_CLOTH|Shoes_\d+_CLOTH)\b/i
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

// --- minimal PNG (8-bit RGB/RGBA, not interlaced) ---
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
export function decodePng(bytes) {
  const buf = Buffer.from(bytes)
  if (buf.readUInt32BE(0) !== 0x89504e47) throw Error('Not a PNG')
  let width = 0, height = 0, type = 0, offset = 8
  const idat = []
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset), kind = buf.toString('latin1', offset + 4, offset + 8)
    const data = buf.subarray(offset + 8, offset + 8 + length)
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9]
      if (data[8] !== 8 || (type !== 2 && type !== 6) || data[12] !== 0) throw Error('Unsupported PNG format')
    } else if (kind === 'IDAT') idat.push(data)
    else if (kind === 'IEND') break
    offset += 12 + length
  }
  const channels = type === 6 ? 4 : 3, stride = width * channels
  const raw = inflateSync(Buffer.concat(idat)), rgba = new Uint8Array(width * height * 4)
  let prev = new Uint8Array(stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = new Uint8Array(stride)
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0, b = prev[x], c = x >= channels ? prev[x - channels] : 0
      const predictor = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1
        : (() => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c })()
      if (filter > 4) throw Error('Bad PNG filter')
      row[x] = (line[x] + predictor) & 255
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      rgba[o] = row[x * channels]; rgba[o + 1] = row[x * channels + 1]; rgba[o + 2] = row[x * channels + 2]
      rgba[o + 3] = channels === 4 ? row[x * channels + 3] : 255
    }
    prev = row
  }
  return { width, height, rgba }
}
export function encodePng({ width, height, rgba }) {
  const chunk = (kind, data) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(kind, 4, 'latin1')
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
    return Buffer.concat([head, data, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6
  const raw = Buffer.alloc(height * (width * 4 + 1))
  for (let y = 0; y < height; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
/** Grey with the same shading, averaging about 0.82, so a tint multiplied over it reads as the tint itself. */
export function neutralize(image) {
  const { rgba } = image, out = new Uint8Array(rgba.length)
  let total = 0, count = 0
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] > 8) { total += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]; count++ }
  const mean = count ? total / count : 128
  for (let i = 0; i < rgba.length; i += 4) {
    const lum = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
    // Keep the strand and fold shading, gently flattened around the mean.
    const value = Math.max(0, Math.min(255, Math.round(255 * (0.82 + 0.55 * (lum - mean) / 255))))
    out[i] = out[i + 1] = out[i + 2] = value; out[i + 3] = rgba[i + 3]
  }
  return { ...image, rgba: out }
}

// --- GLB rewrite ---
function splitGlb(bytes) {
  const view = Buffer.from(bytes)
  if (view.readUInt32LE(0) !== 0x46546c67 || view.readUInt32LE(4) !== 2) throw Error('Not a GLB file')
  const jsonLength = view.readUInt32LE(12)
  const json = JSON.parse(view.toString('utf8', 20, 20 + jsonLength))
  const binStart = 20 + jsonLength, binLength = view.readUInt32LE(binStart)
  if (view.readUInt32LE(binStart + 4) !== 0x004e4942) throw Error('GLB has no binary chunk')
  return { json, bin: view.subarray(binStart + 8, binStart + 8 + binLength) }
}
function joinGlb(json, bin) {
  const pad = (b, fill) => b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - b.length % 4, fill)]) : b
  const text = pad(Buffer.from(JSON.stringify(json), 'utf8'), 0x20), data = pad(bin, 0)
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + text.length + 8 + data.length, 8)
  const chunk = (length, kind) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(kind, 4); return b }
  return Buffer.concat([head, chunk(text.length, 0x4e4f534a), text, chunk(data.length, 0x004e4942), data])
}
/** Neutralize the paintable textures and switch off the hair's orange glow. Returns new GLB bytes. */
export function prepareBase(bytes) {
  const { json, bin } = splitGlb(bytes)
  const replace = new Map()
  for (const material of json.materials ?? []) {
    if (!NEUTRALIZE.test(material.name ?? '')) continue
    const texture = material.pbrMetallicRoughness?.baseColorTexture?.index
    const image = texture === undefined ? undefined : json.textures[texture]?.source
    if (image !== undefined && !replace.has(json.images[image].bufferView)) {
      const view = json.images[image].bufferView, bv = json.bufferViews[view]
      const start = bv.byteOffset ?? 0
      replace.set(view, encodePng(neutralize(decodePng(bin.subarray(start, start + bv.byteLength)))))
      json.images[image].mimeType = 'image/png'
    }
    if (/_HAIR\b/i.test(material.name)) { material.emissiveFactor = [0, 0, 0]; delete material.emissiveTexture }
  }
  const parts = []
  let offset = 0
  const order = json.bufferViews.map((bv, i) => [bv.byteOffset ?? 0, i]).sort((a, b) => a[0] - b[0])
  for (const [, i] of order) {
    const bv = json.bufferViews[i], start = bv.byteOffset ?? 0
    const data = replace.get(i) ?? bin.subarray(start, start + bv.byteLength)
    const padding = (4 - offset % 4) % 4
    if (padding) { parts.push(Buffer.alloc(padding)); offset += padding }
    bv.byteOffset = offset; bv.byteLength = data.length
    parts.push(data); offset += data.length
  }
  json.buffers[0].byteLength = offset
  json.asset = { ...json.asset, extras: { holodeck: { base: BASE_SOURCE.name, sourceSha256: BASE_SOURCE.sha256, revision: BASE_REVISION } } }
  return joinGlb(json, Buffer.concat(parts))
}

export async function provisionAvatarBase(repo, { fetch: get = fetch, log = console.log } = {}) {
  const dir = join(repo, 'apps', 'client', 'public', 'avatars'), target = join(dir, 'holodeck-base.vrm'), stamp = join(dir, 'holodeck-base.json')
  const current = await readFile(stamp, 'utf8').then(JSON.parse, () => null)
  const existing = await readFile(target).catch(() => null)
  if (current?.revision === BASE_REVISION && current.sourceSha256 === BASE_SOURCE.sha256 && existing && sha256(existing) === current.sha256) {
    log('Avatar body already in place.')
    return target
  }
  log('Downloading the avatar body (about 11 MB, ' + BASE_SOURCE.name + ')…')
  const response = await get(BASE_SOURCE.url, { redirect: 'error', signal: AbortSignal.timeout(120000) })
  if (!response.ok) throw Error('Avatar body download failed: HTTP ' + response.status)
  const source = Buffer.from(await response.arrayBuffer())
  if (sha256(source) !== BASE_SOURCE.sha256) throw Error('Avatar body download did not match its pinned SHA-256; nothing was written')
  const prepared = prepareBase(source)
  await mkdir(dir, { recursive: true })
  await writeFile(target + '.tmp', prepared)
  await rename(target + '.tmp', target)
  await writeFile(stamp, JSON.stringify({ revision: BASE_REVISION, sourceSha256: BASE_SOURCE.sha256, sha256: sha256(prepared), source: BASE_SOURCE }, null, 2) + '\n')
  log('Avatar body ready: ' + target)
  return target
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  provisionAvatarBase(join(dirname(fileURLToPath(import.meta.url)), '..')).catch(error => { console.error(error.message); process.exit(1) })
}
