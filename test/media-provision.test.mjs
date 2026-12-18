import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, mkdir, rm, readFile, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs, buildConfig } from '../tools/media-provision.mjs'

const run = promisify(execFile)
const tool = fileURLToPath(new URL('../tools/media-provision.mjs', import.meta.url))
const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3a3b07b0000000049454e44ae426082', 'hex')

test('arguments require an absolute output and explicit users', () => {
  assert.throws(() => parseArgs(['--users', '1']), /--out/)
  assert.throws(() => parseArgs(['--out', '/srv/media']), /--users/)
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1,x']), /--users/)
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1', '--only', 'personal']), /--only/)
  const options = parseArgs(['--out', '/srv/media', '--users', '2,1,2', '--only', 'movies,pictures'])
  assert.deepEqual(options.users, [2, 1])
  assert.deepEqual(options.only, ['movies', 'pictures'])
})

test('config lists only reachable Alexandria folders as reviewed general libraries', async () => {
  const present = new Set([join('/share', 'movies'), join('/share', 'kindrobots', 'images')])
  const { config, skipped } = await buildConfig(parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/share']), async p => present.has(p))
  assert.deepEqual(config.roots.map(r => [r.id, r.label, r.kinds[0]]), [['movies', 'Movies', 'video'], ['artwork', 'Kind Robots art', 'image']])
  assert.ok(config.roots.every(r => r.enabled && r.classification === 'reviewed-general' && r.allowedUserIds.join() === '7'))
  assert.deepEqual(skipped, ['Television', 'Music videos', 'Photos', 'Music'])
})

test('provisions config and key once, validates with the room service loader and counts items', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-media-provision-'))
  try {
    const share = join(scratch, 'share'), out = join(scratch, 'operator')
    await mkdir(join(share, 'pictures', 'Holiday'), { recursive: true })
    await mkdir(join(share, 'movies'), { recursive: true })
    await writeFile(join(share, 'pictures', 'Holiday', 'a.png'), png)
    await writeFile(join(share, 'pictures', 'b.png'), png)
    const first = await run(process.execPath, [tool, '--out', out, '--users', '1,2', '--share', share])
    assert.match(first.stdout, /Room service startup check passed for 2 libraries/)
    assert.match(first.stdout, /Photos\s+2 image/)
    assert.match(first.stdout, /Movies\s+0 video/)
    assert.match(first.stdout, /Not found, skipped: Television, Music videos, Kind Robots art, Music/)
    const key = await readFile(join(out, 'media-id.key'))
    assert.equal(key.length, 32)
    const config = JSON.parse(await readFile(join(out, 'media-config.json'), 'utf8'))
    assert.deepEqual(config.roots.map(r => r.id), ['movies', 'pictures'])
    const again = await run(process.execPath, [tool, '--out', out, '--users', '1,2', '--share', share, '--no-check'])
    assert.match(again.stdout, /kept existing key/)
    assert.deepEqual(await readFile(join(out, 'media-id.key')), key, 'key is never rotated silently')
    await assert.rejects(run(process.execPath, [tool, '--out', join(share, 'pictures', 'cfg'), '--users', '1', '--share', share]), /must not be inside Photos/)
    assert.equal((await stat(join(share, 'pictures', 'b.png'))).size, png.length)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})
