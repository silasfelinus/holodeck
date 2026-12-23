import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { audiobooksFolder, knock, likelyListener, parseAudiobooks, withAudiobooks, withListener } from '../tools/audiobookshelf-setup.mjs'
import { audiobookshelf } from '../apps/client/tests/audiobookshelf-stand-in.mjs'

const root = (id, path, users = [1, 7]) => ({ id, label: id, root: path, enabled: true, allowedUserIds: users, classification: 'reviewed-general', kinds: ['video'], extra: 'kept' })
const config = { schemaVersion: 1, roots: [root('models', '\\\\100.0.0.1\\pc\\kindrobots\\3d-assets', [1]), root('movies', '\\\\100.0.0.1\\pc\\movies')], maxEntries: 5 }

test('the audiobooks folder is found beside the other libraries, for the people who have Movies', () => {
  assert.equal(audiobooksFolder(config), '\\\\100.0.0.1\\pc\\audiobooks')
  const next = withAudiobooks(config)
  assert.deepEqual(next.roots.slice(0, 2), config.roots, 'the other libraries are not touched')
  assert.deepEqual(next.roots[2], { id: 'audiobooks', label: 'Audiobooks', root: '\\\\100.0.0.1\\pc\\audiobooks', enabled: true, allowedUserIds: [1, 7], classification: 'reviewed-general', kinds: ['audio'] })
  assert.equal(withAudiobooks(next), next, 'running it again changes nothing')
  assert.equal(withAudiobooks(next, { folder: 'E:\\Books' }).roots.at(-1).root, 'E:\\Books')
  assert.deepEqual(withAudiobooks(next, { off: true }), config)
  assert.throws(() => withAudiobooks({ roots: [root('movies', '/elsewhere/films')] }), /--folder/)
  assert.throws(() => withAudiobooks(config, { folder: '\\\\100.0.0.1\\pc\\MOVIES\\' }), /already the library/)
  assert.throws(() => parseAudiobooks(['--media', 'relative']), /absolute/)
  assert.throws(() => parseAudiobooks(['--media', '/x', '--url', 'http://me:pass@host']), /Invalid/)
})

test('a key belongs to one person', () => {
  assert.equal(likelyListener(withAudiobooks(config)), 1, 'the one the private libraries belong to')
  assert.equal(likelyListener(withAudiobooks({ roots: [root('movies', '/pc/movies')] })), undefined, 'otherwise it asks')
  assert.equal(likelyListener(withAudiobooks({ roots: [root('movies', '/pc/movies', [7])] })), 7)
  const one = withListener(undefined, 'http://a', 7, 'kate'), two = withListener(one, 'http://a', 1, 'silas')
  assert.deepEqual(two.listeners, [{ userId: 1, key: 'silas' }, { userId: 7, key: 'kate' }])
  assert.deepEqual(withListener(two, 'http://b', 1, 'new'), { url: 'http://b', listeners: [{ userId: 1, key: 'new' }, { userId: 7, key: 'kate' }] })
})

test('the folder becomes a library even when Audiobookshelf is not there', async t => {
  const media = await mkdtemp(join(tmpdir(), 'holodeck-audiobooks-setup-')), file = join(media, 'media-config.json')
  const server = await audiobookshelf({ books: [] })
  t.after(async () => { await server.close(); await rm(media, { recursive: true, force: true }) })
  await mkdir(join(media, 'share', 'audiobooks'), { recursive: true })
  await writeFile(file, JSON.stringify({ schemaVersion: 1, roots: [root('movies', join(media, 'share', 'movies'))] }))
  const run = (...args) => promisify(execFile)(process.execPath, [join(import.meta.dirname, '..', 'tools', 'audiobookshelf-setup.mjs'), '--media', media, ...args])
  assert.equal(await knock(server.url), true)
  server.state.up = false
  assert.equal(await knock(server.url), false)
  const { stdout } = await run('--url', server.url)
  assert.match(stdout, /Audiobooks is a library now/); assert.match(stdout, /does not answer as Audiobookshelf/)
  assert.equal(JSON.parse(await readFile(file, 'utf8')).roots[1].root, join(media, 'share', 'audiobooks'))
  assert.match((await run('--off')).stdout, /no longer/)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).roots.map(row => row.id), ['movies'])
})
