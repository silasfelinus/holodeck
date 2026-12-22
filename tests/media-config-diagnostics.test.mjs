import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'

test('private media startup reports safe phases without paths or key contents', async () => {
  const base = await mkdtemp(join(tmpdir(), 'holodeck-diagnostic-'))
  try {
    const configPath = join(base, 'config.json')
    const keyPath = join(base, 'id.key')
    const roomRoot = join(base, 'room')
    const root = join(base, 'media')
    await mkdir(roomRoot)
    await mkdir(root)
    const options = { configPath, keyPath, roomRoot, tlsEnabled: true, identity: {} }
    const check = phase => assert.rejects(loadMediaCatalog(options), error =>
      error.message === 'Invalid private media startup configuration [' + phase + ']')
    await check('configuration-file')
    await writeFile(configPath, '{}')
    await check('identity-key-file')
    await writeFile(keyPath, Buffer.alloc(32, 1))
    await check('configuration-schema')
    const row = { id: 'media', label: 'Media', root, enabled: true, allowedUserIds: [1],
      classification: 'reviewed-general', kinds: ['image'] }
    await writeFile(configPath, JSON.stringify({ schemaVersion: 1, roots: [{ ...row, root: join(base, 'unavailable') }] }))
    await check('root-unavailable')
    await writeFile(configPath, JSON.stringify({ schemaVersion: 1, roots: [{ ...row, root: base }] }))
    await check('privacy-boundary')
    await writeFile(configPath, JSON.stringify({ schemaVersion: 1, roots: [row] }))
    assert.ok(await loadMediaCatalog(options))
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})
