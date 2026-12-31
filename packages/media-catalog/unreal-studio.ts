const hex = /^[0-9a-f]{64}$/
export const UNREAL_STUDIO_LIBRARY = 'unreal-vault'
export const UNREAL_STUDIO_MAX_MODEL = 32 * 1024 ** 2

/** Match a library copy to its source digest, not the digest of its optimized bytes. */
export function unrealStudioSource(manifest: unknown, relativePath: string, bytes: number) {
  if (!manifest || typeof manifest !== 'object' || !Number.isSafeInteger(bytes) ||
      bytes < 32 || bytes > UNREAL_STUDIO_MAX_MODEL) return undefined
  const value = manifest as { schemaVersion?: unknown; kind?: unknown; entries?: Record<string, unknown> }
  if (value.schemaVersion !== 1 || value.kind !== 'unreal-library' || !value.entries ||
      typeof value.entries !== 'object' || Array.isArray(value.entries)) return undefined
  let match: { sourceSha256: string; runtimeSha256: string } | undefined
  for (const [id, raw] of Object.entries(value.entries)) {
    if (!raw || typeof raw !== 'object') continue
    const row = raw as Record<string, unknown>
    if (typeof row.pack !== 'string' || typeof row.file !== 'string' ||
        [row.pack, row.file].some(part => !part || part === '.' || part === '..' || part.includes('/') || part.includes(String.fromCharCode(92))) ||
        row.pack + '/' + row.file !== relativePath) continue
    if (match || !hex.test(id) || row.from !== 'runtime-v1' || row.bytes !== bytes ||
        typeof row.sha256 !== 'string' || !hex.test(row.sha256)) return undefined
    match = { sourceSha256: id, runtimeSha256: row.sha256 }
  }
  return match
}
