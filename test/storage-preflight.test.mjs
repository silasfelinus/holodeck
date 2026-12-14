import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { storagePreflight } from '../tools/storage-preflight.mjs'

test('storage probe verifies no-replace publication and cleans only its own files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-preflight-test-'))
  try {
    await writeFile(join(root, 'existing.json'), 'untouched')
    const result = await storagePreflight(root)
    assert.equal(result.compatible, true)
    assert.equal(result.cleanup, 'complete')
    assert.equal(result.checks.exclusiveLinkPublication, true)
    assert.deepEqual(await readdir(root), ['existing.json'])
    assert.equal(await readFile(join(root, 'existing.json'), 'utf8'), 'untouched')
    const absent = await storagePreflight(join(root, 'absent'))
    assert.equal(absent.compatible, false)
    assert.equal(absent.cleanup, 'not-created')
    assert.deepEqual(await readdir(root), ['existing.json'])
  } finally { await rm(root, { recursive: true, force: true }) }
})
