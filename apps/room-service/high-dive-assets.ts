import { createHash } from 'node:crypto'
import { lstat, open, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { HIGH_DIVE_ASSETS, type HighDiveAsset } from '../../packages/hidden-worlds/high-dive-assets.ts'

export function highDiveAssets(directory?: string) {
  const base = directory ? resolve(directory) : undefined
  return async (id: HighDiveAsset) => {
    const asset = HIGH_DIVE_ASSETS[id]
    if (!base || await realpath(base) !== base) throw Error('Unavailable')
    const path = join(base, asset.name)
    const info = await lstat(path)
    if (!info.isFile() || info.isSymbolicLink() || info.size !== asset.size || await realpath(path) !== path)
      throw Error('Unavailable')
    const handle = await open(path)
    try {
      const stat = await handle.stat()
      if (stat.ino !== info.ino || stat.dev !== info.dev || stat.size !== info.size) throw Error('Unavailable')
      const bytes = Buffer.alloc(asset.size)
      let offset = 0
      while (offset < bytes.length) {
        const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset)
        if (!bytesRead) throw Error('Unavailable')
        offset += bytesRead
      }
      if (createHash('sha256').update(bytes).digest('hex') !== asset.sha) throw Error('Unavailable')
      return { bytes, contentType: asset.type }
    } finally { await handle.close() }
  }
}
