// Deliberately conservative header sniffing, not a codec/decode guarantee.
export class MediaAccessError extends Error {
  constructor() { super('Media unavailable') }
}
export class MediaRangeError extends Error {
  readonly size: number
  readonly status: 413 | 416
  constructor(size: number, status: 413 | 416 = 416) {
    super('Invalid or unsupported media range')
    this.size = size
    this.status = status
  }
}
export const MAX_MEDIA_CHUNK = 4 * 1024 * 1024
export function parseMediaRange(header: string | undefined, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0) throw new MediaAccessError()
  if (header === undefined) {
    if (size > MAX_MEDIA_CHUNK) throw new MediaRangeError(size, 413)
    return { start: 0, end: size - 1, partial: false }
  }
  // One range only; no multipart responses or unsafe integer offsets.
  const m = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(header)
  if (!m || (!m[1] && !m[2])) throw new MediaRangeError(size)
  const left = m[1] ? Number(m[1]) : undefined
  const right = m[2] ? Number(m[2]) : undefined
  if ((left !== undefined && !Number.isSafeInteger(left)) ||
      (right !== undefined && !Number.isSafeInteger(right))) throw new MediaRangeError(size)
  if (left === undefined) {
    if (!right || Math.min(right, size) > MAX_MEDIA_CHUNK) throw new MediaRangeError(size)
    return { start: Math.max(0, size - right), end: size - 1, partial: true }
  }
  if (left >= size || (right !== undefined && right < left)) throw new MediaRangeError(size)
  return { start: left, end: Math.min(right ?? size - 1, size - 1, left + MAX_MEDIA_CHUNK - 1), partial: true }
}

function utf8Text(b: Buffer) {
  if (!b.length || b.includes(0)) return false
  try { new TextDecoder('utf-8', { fatal: true }).decode(b, { stream: true }); return true }
  catch { return false }
}

// Audiobook makers write whichever general MP4 brand their tool defaults to.
const AUDIO_BRANDS = ['M4B ', 'M4A ', 'isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'dash']
export function mediaMime(ext: string, b: Buffer): string | undefined {
  const ascii = (start: number, end: number) => b.toString('ascii', start, end)
  const prefix = (hex: string) => b.subarray(0, hex.length / 2).toString('hex') === hex
  const riff = ascii(0, 4) === 'RIFF'
  const iso = b.length >= 12 && ascii(4, 8) === 'ftyp'
  const brand = ascii(8, 12)
  const ebml = prefix('1a45dfa3')
  // Text model formats: printable text that does not open like markup.
  const text = b.length > 0 && !/[^\t\n\r\x20-\x7e]/.test(ascii(0, b.length)) && !/^\s*</.test(ascii(0, b.length))
  switch (ext) {
    case '.png': return prefix('89504e470d0a1a0a') ? 'image/png' : undefined
    case '.jpg': case '.jpeg': return prefix('ffd8ff') ? 'image/jpeg' : undefined
    case '.gif': return ['GIF87a', 'GIF89a'].includes(ascii(0, 6)) ? 'image/gif' : undefined
    case '.webp': return riff && ascii(8, 12) === 'WEBP' ? 'image/webp' : undefined
    case '.avif': return iso && ['avif', 'avis'].includes(brand) ? 'image/avif' : undefined
    case '.heic': case '.heif': return iso && ['heic', 'heix', 'heif', 'mif1', 'msf1', 'miaf', 'MiHE', 'MiHB'].includes(brand) ? 'image/heic' : undefined
    case '.wav': return riff && ascii(8, 12) === 'WAVE' ? 'audio/wav' : undefined
    case '.flac': return ascii(0, 4) === 'fLaC' ? 'audio/flac' : undefined
    case '.ogg': case '.opus': return ascii(0, 4) === 'OggS' ? 'audio/ogg' : undefined
    case '.mp3': return ascii(0, 3) === 'ID3' || (b.length >= 2 && b[0] === 255 && (b[1]! & 0xe0) === 0xe0) ? 'audio/mpeg' : undefined
    case '.aac': return b.length >= 2 && b[0] === 255 && (b[1]! & 0xf6) === 0xf0 ? 'audio/aac' : undefined
    case '.m4a': return iso && AUDIO_BRANDS.includes(brand) ? 'audio/mp4' : undefined
    case '.m4b': return iso && AUDIO_BRANDS.includes(brand) ? 'audio/mp4' : undefined
    case '.mp4': return iso && ['isom', 'iso2', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V '].includes(brand) ? 'video/mp4' : undefined
    case '.mov': return iso && brand === 'qt  ' ? 'video/quicktime' : undefined
    case '.webm': return ebml && b.includes(Buffer.from('webm')) ? 'video/webm' : undefined
    case '.mkv': return ebml && b.includes(Buffer.from('matroska')) ? 'video/x-matroska' : undefined
    case '.glb': return ascii(0, 4) === 'glTF' && b.length >= 8 && b.readUInt32LE(4) === 2 ? 'model/gltf-binary' : undefined
    case '.gltf': return text && /^\s*\{/.test(ascii(0, b.length)) ? 'model/gltf+json' : undefined
    case '.obj': return text ? 'model/obj' : undefined
    // Binary STL has a free-form 80-byte header; reject only markup-like text.
    case '.fbx': return ascii(0, 18) === 'Kaydara FBX Binary' || /^\s*; FBX/.test(ascii(0, b.length)) ? 'model/x-fbx' : undefined
    case '.stl': return b.length >= 5 && !/^\s*</.test(ascii(0, b.length)) ? 'model/stl' : undefined
    // Documents (indexed only after documents.ts proved the whole container).
    // Delivered as bytes for the reader to render; never playback grants.
    case '.pdf': return /^(?:\xef\xbb\xbf)?\s*%PDF-\d\.\d/.test(b.toString('latin1')) ? 'application/pdf' : undefined
    case '.epub': return prefix('504b0304') && ascii(30, 38) === 'mimetype' ? 'application/epub+zip' : undefined
    // Either extension is found on either kind of archive.
    case '.cbz': case '.cbr': return prefix('504b0304') ? 'application/vnd.comicbook+zip' : prefix('526172211a07') ? 'application/vnd.comicbook-rar' : undefined
    case '.txt': case '.md': return utf8Text(b) ? (ext === '.md' ? 'text/markdown; charset=utf-8' : 'text/plain; charset=utf-8') : undefined
    default: return undefined
  }
}
