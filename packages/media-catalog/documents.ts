// Books, comics and text documents in the shared private catalog. Nothing
// here renders, extracts or runs a document: indexing only proves that the
// bytes are the format the name claims and, for ZIP containers, that every
// member is a plain relative file that a later bounded reader could open
// without a path escape, link, script or decompression bomb.
import type { FileHandle } from 'node:fs/promises'

export type DocumentFormat = 'pdf' | 'epub' | 'cbz' | 'cbr' | 'text'
export type DocumentInfo = { format: DocumentFormat; pages?: number }

export const documentFormats: Record<string, DocumentFormat> = {
  '.pdf': 'pdf', '.epub': 'epub', '.cbz': 'cbz', '.cbr': 'cbr', '.txt': 'text', '.md': 'text',
}
export const MAX_TEXT_BYTES = 16 * 1024 ** 2
export const MAX_ZIP_DIRECTORY = 8 * 1024 ** 2
export const MAX_ZIP_ENTRIES = 10_000
export const MAX_ZIP_ENTRY_BYTES = 256 * 1024 ** 2
export const MAX_ZIP_TOTAL_BYTES = 4 * 1024 ** 3
const TEXT_SAMPLE = 64 * 1024
const pageImage = /\.(?:jpe?g|png|webp|gif|avif)$/i
// Active content, executables, macro documents and nested archives are never
// accepted inside a listed container.
const activeMember = /\.(?:m?js|cjs|exe|dll|so|dylib|bat|cmd|com|scr|ps1|psm1|vbs|vbe|wsf|wsh|sh|bash|jar|msi|app|lnk|hta|py|rb|pl|php|swf|docm|xlsm|pptm|zip|rar|7z|cbz|cbr|epub|tar|gz)$/i

/** A picture that is a page, not a system file or a hidden one. */
export const comicPage = (name: string) => pageImage.test(name) && !/(?:^|\/)(?:\.|__MACOSX(?:\/|$))/i.test(name)

export async function readExactly(handle: FileHandle, length: number, position: number) {
  const data = Buffer.alloc(length)
  let read = 0
  while (read < length) {
    const result = await handle.read(data, read, length - read, position + read)
    if (!result.bytesRead) return undefined
    read += result.bytesRead
  }
  return data
}

/** A safe relative member name: no root, drive, backslash, control or dot segment. */
export function safeMemberName(name: string) {
  if (!name || name.length > 1024 || /[\x00-\x1f\x7f\\]/.test(name) || name.startsWith('/') || /^[a-z]:/i.test(name)) return false
  const parts = name.replace(/\/$/, '').split('/')
  return parts.every(part => part !== '' && part !== '.' && part !== '..')
}

export type Member = { name: string; directory: boolean; method: number; compressed: number; size: number; local: number }

// Central directory only (EOCD + directory), bounded. ZIP64 and spanned
// archives are refused rather than parsed.
export async function zipMembers(handle: FileHandle, size: number): Promise<Member[] | undefined> {
  if (size < 22) return undefined
  const tailLength = Math.min(size, 0xffff + 22)
  const tail = await readExactly(handle, tailLength, size - tailLength)
  if (!tail) return undefined
  let end = -1
  for (let at = tail.length - 22; at >= 0; at--) {
    if (tail.readUInt32LE(at) === 0x06054b50 && at + 22 + tail.readUInt16LE(at + 20) === tail.length) { end = at; break }
  }
  if (end < 0) return undefined
  const disk = tail.readUInt16LE(end + 4), startDisk = tail.readUInt16LE(end + 6)
  const onDisk = tail.readUInt16LE(end + 8), count = tail.readUInt16LE(end + 10)
  const directorySize = tail.readUInt32LE(end + 12), directoryOffset = tail.readUInt32LE(end + 16)
  const endOffset = size - tailLength + end
  if (disk !== 0 || startDisk !== 0 || onDisk !== count || count === 0xffff || count > MAX_ZIP_ENTRIES ||
      directorySize === 0xffffffff || directoryOffset === 0xffffffff || directorySize > MAX_ZIP_DIRECTORY ||
      directoryOffset + directorySize > endOffset || count === 0) return undefined
  const directory = await readExactly(handle, directorySize, directoryOffset)
  if (!directory) return undefined
  const members: Member[] = []
  const names = new Set<string>()
  let at = 0, total = 0
  for (let index = 0; index < count; index++) {
    if (at + 46 > directory.length || directory.readUInt32LE(at) !== 0x02014b50) return undefined
    const host = directory[at + 5]!
    const flags = directory.readUInt16LE(at + 8), method = directory.readUInt16LE(at + 10)
    const compressed = directory.readUInt32LE(at + 20), uncompressed = directory.readUInt32LE(at + 24)
    const nameLength = directory.readUInt16LE(at + 28), extraLength = directory.readUInt16LE(at + 30)
    const commentLength = directory.readUInt16LE(at + 32), external = directory.readUInt32LE(at + 38)
    const local = directory.readUInt32LE(at + 42)
    const next = at + 46 + nameLength + extraLength + commentLength
    if (next > directory.length) return undefined
    const name = directory.toString(flags & 0x800 ? 'utf8' : 'latin1', at + 46, at + 46 + nameLength)
    const mode = (external >>> 16) & 0o170000
    // Encrypted, ZIP64, non store/deflate, unix links/devices, oversize or overlapping entries.
    if ((flags & 1) || (method !== 0 && method !== 8) || compressed === 0xffffffff || uncompressed === 0xffffffff ||
        local >= directoryOffset || (host === 3 && mode !== 0 && mode !== 0o100000 && mode !== 0o040000) ||
        !safeMemberName(name) || names.has(name.toLowerCase()) || uncompressed > MAX_ZIP_ENTRY_BYTES) return undefined
    total += uncompressed
    if (total > MAX_ZIP_TOTAL_BYTES) return undefined
    const isDirectory = name.endsWith('/') || mode === 0o040000
    if (!isDirectory && activeMember.test(name)) return undefined
    names.add(name.toLowerCase())
    members.push({ name, directory: isDirectory, method, compressed, size: uncompressed, local })
    at = next
  }
  return at === directory.length ? members : undefined
}

async function epubSignature(handle: FileHandle, size: number) {
  // The first local entry is an uncompressed "mimetype" holding the EPUB type.
  const header = await readExactly(handle, Math.min(size, 30 + 8 + 64 + 20), 0)
  if (!header || header.length < 58 || header.readUInt32LE(0) !== 0x04034b50 || header.readUInt16LE(8) !== 0) return false
  const nameLength = header.readUInt16LE(26), extraLength = header.readUInt16LE(28)
  if (nameLength !== 8 || header.toString('latin1', 30, 38) !== 'mimetype' || extraLength > 64) return false
  const start = 30 + nameLength + extraLength
  return header.toString('latin1', start, start + 20) === 'application/epub+zip'
}

/** A comic is often saved under the other one's extension; its first bytes say which it is. */
export async function comicFormat(handle: FileHandle, size: number): Promise<'cbz' | 'cbr'> {
  return (await readExactly(handle, Math.min(size, 4), 0))?.toString('latin1') === 'Rar!' ? 'cbr' : 'cbz'
}

/**
 * Inspect an already opened, already verified regular file. Returns the
 * document's format (and a comic's page count) or undefined when the bytes
 * do not prove the claimed format or the container is unsafe.
 */
export async function inspectDocument(handle: FileHandle, size: number, extension: string): Promise<DocumentInfo | undefined> {
  let format = documentFormats[extension.toLowerCase()]
  if (!format || !Number.isSafeInteger(size) || size <= 0) return undefined
  if (format === 'cbz' || format === 'cbr') format = await comicFormat(handle, size)
  if (format === 'pdf') {
    const head = await readExactly(handle, Math.min(size, 1024), 0)
    return head && /^(?:\xef\xbb\xbf)?\s*%PDF-\d\.\d/.test(head.toString('latin1')) ? { format } : undefined
  }
  if (format === 'cbr') {
    const head = await readExactly(handle, Math.min(size, 8), 0)
    if (!head) return undefined
    const rar4 = head.subarray(0, 7).toString('hex') === '526172211a0700'
    const rar5 = head.toString('hex') === '526172211a070100'
    return rar4 || rar5 ? { format } : undefined
  }
  if (format === 'text') {
    if (size > MAX_TEXT_BYTES) return undefined
    const sample = await readExactly(handle, Math.min(size, TEXT_SAMPLE), 0)
    if (!sample || sample.includes(0)) return undefined
    try { new TextDecoder('utf-8', { fatal: true }).decode(sample, { stream: size > sample.length }) }
    catch { return undefined }
    return { format }
  }
  const members = await zipMembers(handle, size)
  if (!members) return undefined
  if (format === 'epub') {
    if (!members.length || members[0]!.name !== 'mimetype' ||
        !members.some(member => member.name === 'META-INF/container.xml') || !await epubSignature(handle, size)) return undefined
    return { format }
  }
  const pages = members.filter(member => !member.directory && comicPage(member.name)).length
  return pages > 0 ? { format, pages } : undefined
}
