import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'

test('optional startup catalog requires TLS and separate approved config and ID key', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-media-config-'))
  try {
    const roomRoot = join(root, 'rooms')
    const mediaRoot = join(root, 'music')
    await mkdir(roomRoot); await mkdir(mediaRoot)
    await writeFile(join(mediaRoot, 'track.mp3'), 'ID3fixture')
    const configPath = join(root, 'config.json')
    const keyPath = join(root, 'id-key')
    const identity = {
      async identify(bearer: string) {
        return bearer === 'admin' ? { id: 1, admin: true } :
          bearer === 'family' ? { id: 2, admin: false } : null
      },
      async authorize() { return false },
    }
    const options = { roomRoot, tlsEnabled: true, identity }
    assert.equal(await loadMediaCatalog(options), undefined)
    const rootConfig = { id: 'music', label: 'Music', root: mediaRoot, enabled: true,
      allowedUserIds: [1], classification: 'reviewed-general', kinds: ['audio'] }
    const save = (roots: unknown[], extra = {}) => writeFile(configPath, JSON.stringify({
      schemaVersion: 1, roots, ...extra,
    }))
    await save([rootConfig])
    await writeFile(keyPath, Buffer.alloc(32, 17))
    const full = { ...options, configPath, keyPath }
    await assert.rejects(loadMediaCatalog({ ...full, tlsEnabled: false }), /Invalid private media startup/)
    await assert.rejects(loadMediaCatalog({ ...options, configPath }), /Invalid private media startup/)
    const catalog = (await loadMediaCatalog(full))!
    assert.equal((await catalog.browse('admin', 'music')).items[0]!.name, 'track.mp3')
    assert.deepEqual(await catalog.libraries('family'), [])
    const restarted = (await loadMediaCatalog(full))!
    assert.equal((await restarted.browse('admin', 'music')).items[0]!.id,
      (await catalog.browse('admin', 'music')).items[0]!.id)
    await save([{ ...rootConfig, classification: 'restricted' }])
    assert.deepEqual(await (await loadMediaCatalog(full))!.libraries('admin'), [])
    await save([{ ...rootConfig, root }])
    await assert.rejects(loadMediaCatalog(full), /Invalid private media startup/)
    await save([{ ...rootConfig, root: roomRoot }])
    await assert.rejects(loadMediaCatalog(full), /Invalid private media startup/)
    await save([{ ...rootConfig, arbitrary: true }])
    await assert.rejects(loadMediaCatalog(full), /Invalid private media startup/)
    await save([rootConfig], { arbitrary: true })
    await assert.rejects(loadMediaCatalog(full), /Invalid private media startup/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
