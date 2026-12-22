import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { knock, likelyAddresses, parseKapowarr, withKapowarr } from '../tools/kapowarr-setup.mjs'
import { withComics } from '../tools/comics-setup.mjs'

const comics = '\\\\100.0.0.1\\pc\\comics', KEY = 'd'.repeat(32)
const row = (id, root) => ({ id, label: id, root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: [id === 'comics' ? 'document' : 'video'] })
const config = { schemaVersion: 1, roots: [row('movies', '\\\\100.0.0.1\\pc\\movies'), row('comics', comics)] }

test('Kapowarr is looked for beside the shares and connected to the comics library alone', () => {
  assert.deepEqual(likelyAddresses(config), ['http://100.0.0.1:5656'])
  const next = withKapowarr(config, { url: 'http://100.0.0.1:5656', keyFile: '/m/kapowarr.key' })
  assert.deepEqual(next.roots[0], config.roots[0])
  assert.deepEqual(next.roots[1].arr, { service: 'kapowarr', url: 'http://100.0.0.1:5656', keyFile: '/m/kapowarr.key', base: comics })
  assert.deepEqual(withKapowarr(next), config)
  assert.deepEqual(withComics(next).roots[1].arr, next.roots[1].arr, 'setting the same folder again keeps it connected')
  assert.equal(withComics(next, { folder: 'E:\\Comics' }).roots[1].arr, undefined)
  assert.throws(() => withKapowarr({ roots: [config.roots[0]] }, {}), /comics-setup/)
  assert.throws(() => parseKapowarr(['--media', 'relative']), /--media/)
})

test('the key is only taken when Kapowarr has no password', async () => {
  const answer = (method, asked) => async (url, init) => { asked.push((init.method ?? 'GET') + ' ' + new URL(url).pathname)
    return Response.json({ error: null, result: url.endsWith('/public') ? { authentication_method: method } : { api_key: KEY } }) }
  const open = [], closed = []
  assert.deepEqual(await knock('http://x:5656', answer(0, open)), { key: KEY })
  assert.deepEqual(open, ['GET /api/public', 'POST /api/auth'])
  assert.deepEqual(await knock('http://x:5656', answer(1, closed)), {})
  assert.deepEqual(closed, ['GET /api/public'])
  assert.equal(await knock('http://x:5656', async () => new Response('<html>')), undefined)
})

test('the tool checks the list, keeps the key in its own file, and goes back', async t => {
  const media = await mkdtemp(join(tmpdir(), 'holodeck-kapowarr-setup-')), file = join(media, 'media-config.json')
  const server = createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://x')
    const result = pathname === '/api/public' ? { authentication_method: 0 } : pathname === '/api/auth' ? { api_key: KEY } : searchParams.get('api_key') !== KEY ? undefined
      : pathname === '/api/rootfolder' ? [{ folder: '/comics-1/' }] : pathname === '/api/volumes' ? [{ id: 3, title: 'Kind Tales', issues_downloaded: 1 }]
      : { id: 3, title: 'Kind Tales', year: 2020, folder: '/comics-1/Kind Tales', issues: [{ issue_number: '1', calculated_issue_number: 1, files: [{ filepath: '/comics-1/Kind Tales/1.cbz', size: 5 }, { filepath: '/comics-1/Kind Tales/1.pdf', size: 5 }] }] }
    res.statusCode = result ? 200 : 401; res.end(JSON.stringify({ error: null, result: result ?? {} }))
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(async () => { server.close(); await rm(media, { recursive: true, force: true }) })
  await writeFile(file, JSON.stringify(config))
  const run = (...args) => promisify(execFile)(process.execPath, [join(import.meta.dirname, '..', 'tools', 'kapowarr-setup.mjs'), '--media', media, ...args])
  const { stdout } = await run('--url', 'http://127.0.0.1:' + server.address().port)
  assert.match(stdout, /2 files in 1 series, 1 of them comics/)
  assert.ok(!stdout.includes(KEY), 'the key is never shown')
  assert.equal(await readFile(join(media, 'kapowarr.key'), 'utf8'), KEY)
  const saved = await readFile(file, 'utf8')
  assert.ok(!saved.includes(KEY))
  assert.equal(JSON.parse(saved).roots[1].arr.service, 'kapowarr')
  await run('--off')
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), config)
  await assert.rejects(readFile(join(media, 'kapowarr.key')))
})
