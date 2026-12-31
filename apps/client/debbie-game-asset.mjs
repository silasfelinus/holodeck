import { createHash } from 'node:crypto'

const RELEASE_URL = 'https://github.com/silasfelinus/holodeck/releases/download/debbie-game-asset-v1/Debbie-Animated.glb'
const ASSET_PATH = 'assets/debbie-78411ad3.glb'
const SIZE = 7_220_084
const SHA256 = '78411ad363e9d8078f3b9f705947834d6e06748891ffc9134965c854b3f111c8'

async function downloadDebbie() {
  const response = await fetch(RELEASE_URL, { signal: AbortSignal.timeout(12_000) })
  if (!response.ok || !response.body) throw new Error('Debbie game asset is unavailable')
  const bytes = Buffer.alloc(SIZE)
  const reader = response.body.getReader()
  let offset = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (value.length + offset > SIZE) throw new Error('Debbie game asset exceeds its pinned size')
      bytes.set(value, offset)
      offset += value.length
    }
  } finally {
    if (offset !== SIZE) await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  if (offset !== SIZE || createHash('sha256').update(bytes).digest('hex') !== SHA256)
    throw new Error('Debbie game asset did not match its pinned digest')
  return bytes
}

/** @returns {import('vite').Plugin} */
export function debbieGameAsset() {
  let devAsset
  return {
    name: 'holodeck-debbie-game-asset',
    configureServer(server) {
      server.middlewares.use('/' + ASSET_PATH, async (req, res, next) => {
        if (req.method !== 'GET' || (req.url !== '/' && req.url !== '')) return next()
        try {
          devAsset ??= downloadDebbie().catch(error => { devAsset = undefined; throw error })
          const source = await devAsset
          res.setHeader('Content-Type', 'model/gltf-binary')
          res.setHeader('Content-Length', source.length)
          res.setHeader('Cache-Control', 'public, max-age=86400, immutable')
          res.end(source)
        } catch {
          res.statusCode = 503
          res.end()
        }
      })
    },
    async generateBundle() {
      try {
        const source = await downloadDebbie()
        this.emitFile({ type: 'asset', fileName: ASSET_PATH, source })
      } catch {
        this.warn('Debbie game asset unavailable or invalid; build keeps the stand-in and local file option.')
      }
    },
  }
}
