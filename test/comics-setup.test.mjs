import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { comicsFolder, parseComics, withComics } from '../tools/comics-setup.mjs'

const root = (id, path, users = [1, 7]) => ({ id, label: id, root: path, enabled: true, allowedUserIds: users, classification: 'reviewed-general', kinds: ['video'], extra: 'kept' })
const config = { schemaVersion: 1, roots: [root('models', '\\\\100.0.0.1\\pc\\kindrobots\\3d-assets', [1]), root('movies', '\\\\100.0.0.1\\pc\\movies')], maxEntries: 5 }

test('the comics folder is found beside the other libraries, for the people who have Movies', () => {
  assert.equal(comicsFolder(config), '\\\\100.0.0.1\\pc\\comics')
  assert.equal(comicsFolder({ roots: [root('music', '/srv/pc/Music/')] }), '/srv/pc/comics')
  const next = withComics(config)
  assert.deepEqual(next.roots.slice(0, 2), config.roots, 'the other libraries are not touched')
  assert.deepEqual(next.roots[2], { id: 'comics', label: 'Comics', root: '\\\\100.0.0.1\\pc\\comics', enabled: true, allowedUserIds: [1, 7], classification: 'reviewed-general', kinds: ['document'] })
  assert.equal(next.maxEntries, 5)
  assert.deepEqual(withComics(next), next, 'running it again changes nothing')
  assert.deepEqual(withComics(next, { off: true }), config)
  assert.equal(withComics(next, { folder: 'E:\\Comics' }).roots.at(-1).root, 'E:\\Comics')
})

test('it asks rather than guesses', () => {
  assert.throws(() => withComics({ roots: [root('movies', '/elsewhere/films')] }), /--folder/)
  assert.throws(() => withComics(config, { folder: '\\\\100.0.0.1\\pc\\MOVIES\\' }), /already the library/)
  assert.throws(() => withComics({ roots: [] }, { folder: '/x' }), /media-provision/)
  assert.throws(() => parseComics(['--media', 'relative']), /absolute/)
  assert.throws(() => parseComics(['--media', '/x', '--folder', 'comics']), /full path/)
})

test('the tool writes the library in, and takes it out again', async t => {
  const media = await mkdtemp(join(tmpdir(), 'holodeck-comics-setup-')), file = join(media, 'media-config.json')
  t.after(() => rm(media, { recursive: true, force: true }))
  await mkdir(join(media, 'share', 'comics'), { recursive: true })
  await writeFile(file, JSON.stringify({ schemaVersion: 1, roots: [root('movies', join(media, 'share', 'movies'))] }))
  const run = (...args) => promisify(execFile)(process.execPath, [join(import.meta.dirname, '..', 'tools', 'comics-setup.mjs'), '--media', media, ...args])
  assert.match((await run()).stdout, /Comics is a library now/)
  assert.equal(JSON.parse(await readFile(file, 'utf8')).roots[1].root, join(media, 'share', 'comics'))
  assert.match((await run()).stdout, /already a library/)
  assert.match((await run('--off')).stdout, /no longer/)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).roots.map(row => row.id), ['movies'])
})
