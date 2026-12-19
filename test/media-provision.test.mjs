import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, mkdir, rm, readFile, readdir, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs, buildConfig, resolveUsers, diagnose, parseArrConfig, detectArr, personalLibraries, previousArr, parseFolder, folderId, previousFolders } from '../tools/media-provision.mjs'

const run = promisify(execFile)
const tool = fileURLToPath(new URL('../tools/media-provision.mjs', import.meta.url))
const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3a3b07b0000000049454e44ae426082', 'hex')

test('arguments require an absolute output and explicit users', () => {
  assert.throws(() => parseArgs(['--users', '1']), /--out/)
  assert.throws(() => parseArgs(['--out', '/srv/media']), /--users/)
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1,bad name']), /--users/)
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1', '--only', 'personal']), /--only/)
  const options = parseArgs(['--out', '/srv/media', '--users', '2,1,2', '--only', 'movies,pictures'])
  assert.deepEqual(options.users, ['2', '1'])
  assert.deepEqual(options.only, ['movies', 'pictures'])
})

test('config lists only reachable Alexandria folders as reviewed general libraries', async () => {
  const present = new Set([join('/share', 'movies'), join('/share', 'kindrobots', 'images')])
  const { config, skipped } = await buildConfig(parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/share']), async p => present.has(p))
  assert.deepEqual(config.roots.map(r => [r.id, r.label, r.kinds[0]]), [['movies', 'Movies', 'video'], ['artwork', 'Kind Robots art', 'image']])
  assert.ok(config.roots.every(r => r.enabled && r.classification === 'reviewed-general' && r.allowedUserIds.join() === '7'))
  assert.deepEqual(skipped, ['Television', 'Music videos', 'Photos', '3D assets', 'Music'])
})

test('provisions config and key once, validates with the room service loader and counts items', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-media-provision-'))
  try {
    const share = join(scratch, 'share'), out = join(scratch, 'operator')
    await mkdir(join(share, 'pictures', 'Holiday'), { recursive: true })
    await mkdir(join(share, 'movies', 'classic', 'Sherlock Jr (1924)'), { recursive: true })
    await mkdir(join(share, 'movies', 'sensual', 'Adult Film (2001)'), { recursive: true })
    const mp4 = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(16)])
    await writeFile(join(share, 'movies', 'classic', 'Sherlock Jr (1924)', 'Sherlock Jr (1924).mp4'), mp4)
    await writeFile(join(share, 'movies', 'sensual', 'Adult Film (2001)', 'Adult Film (2001).mp4'), mp4)
    await writeFile(join(share, 'pictures', 'Holiday', 'a.png'), png)
    await writeFile(join(share, 'pictures', 'b.png'), png)
    const first = await run(process.execPath, [tool, '--out', out, '--users', '1,2', '--share', share])
    assert.match(first.stdout, /Room service startup check passed for 3 libraries/)
    assert.match(first.stdout, /Photos\s+2 image/)
    assert.match(first.stdout, /Movies\s+1 video/, 'the sensual genre is its own library, not part of Movies')
    assert.match(first.stdout, /Separate adult genre libraries: Movies · Sensual/)
    assert.match(first.stdout, /Not using radarr: no radarr config found/)
    assert.match(first.stdout, /Not found, skipped: Television, Music videos, Kind Robots art, 3D assets, Music/)
    const key = await readFile(join(out, 'media-id.key'))
    assert.equal(key.length, 32)
    const config = JSON.parse(await readFile(join(out, 'media-config.json'), 'utf8'))
    assert.deepEqual(config.roots.map(r => [r.id, r.enabled, r.classification]), [['movies', true, 'reviewed-general'], ['movies-sensual', true, 'reviewed-general'], ['pictures', true, 'reviewed-general']])
    assert.equal(config.snapshotMs, 30 * 60 * 1000)
    assert.equal(config.indexDir, join(out, 'index'))
    assert.deepEqual((await readdir(join(out, 'index'))).sort(), ['movies-sensual.index', 'movies.index', 'pictures.index'])
    const again = await run(process.execPath, [tool, '--out', out, '--users', '1,2', '--share', share, '--no-check'])
    assert.match(again.stdout, /kept existing key/)
    assert.deepEqual(await readFile(join(out, 'media-id.key')), key, 'key is never rotated silently')
    await assert.rejects(run(process.execPath, [tool, '--out', join(share, 'pictures', 'cfg'), '--users', '1', '--share', share]), /must not be inside Photos/)
    assert.equal((await stat(join(share, 'pictures', 'b.png'))).size, png.length)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('usernames resolve by exact directory match; IDs pass through', async () => {
  const request = async url => ({ ok: true, json: async () => ({ data: url.toLowerCase().includes('superkate')
    ? [{ id: 1279, username: 'superkate' }, { id: 5, username: 'superkate2' }] : [{ id: 9, username: 'someoneelse' }] }) })
  assert.deepEqual(await resolveUsers(['1', 'superkate', 'SuperKate'], 'https://kr.test', request), [1, 1279])
  await assert.rejects(resolveUsers(['nobody'], 'https://kr.test', request), /numeric ID/)
})

test('diagnose walks a folder with catalog rules and names what stops indexing', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-media-diagnose-'))
  try {
    await mkdir(join(scratch, 'Film (2001)'), { recursive: true })
    await writeFile(join(scratch, 'Film (2001)', 'Film.mp4'), 'x')
    await writeFile(join(scratch, 'Film (2001)', 'Film.nfo'), 'x')
    await writeFile(join(scratch, '.hidden.mp4'), 'x')
    let deep = scratch
    for (let i = 0; i < 4; i++) { deep = join(deep, 'd' + i); await mkdir(deep) }
    const ok = await diagnose(scratch, { log: () => {} })
    assert.equal(ok.counts.video, 1); assert.equal(ok.counts.other, 1); assert.equal(ok.counts.hidden, 1)
    assert.equal(ok.problems.length, 0)
    const tooDeep = await diagnose(scratch, { maxDepth: 2, log: () => {} })
    assert.equal(tooDeep.stopped, 'nesting limit')
    assert.match(tooDeep.problems[0], /nested deeper than 2 folders/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('Radarr and Sonarr are found from their own config.xml and their key stays in a file', async () => {
  const xml = '<Config><Port>7878</Port><UrlBase></UrlBase><EnableSsl>False</EnableSsl><ApiKey>0123456789abcdef0123456789abcdef</ApiKey></Config>'
  assert.deepEqual(parseArrConfig(xml), { key: '0123456789abcdef0123456789abcdef', port: 7878, scheme: 'http', base: '' })
  assert.equal(parseArrConfig('<Config><Port>1</Port><ApiKey>short</ApiKey></Config>'), undefined)
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-media-arr-'))
  try {
    const appdata = join(scratch, 'appdata')
    await mkdir(join(appdata, 'binhex-radarr'), { recursive: true })
    await writeFile(join(appdata, 'binhex-radarr', 'config.xml'), xml)
    const seen = []
    const request = async (url, init) => { seen.push([url, init.headers['X-Api-Key']]); return { ok: true, json: async () => ({ version: '5.1' }) } }
    const found = await detectArr('radarr', { share: '//alexandria/pc', appdata }, scratch, request)
    assert.equal(found.url, 'http://alexandria:7878')
    assert.equal(found.version, '5.1')
    assert.deepEqual(seen, [['http://alexandria:7878/api/v3/system/status', '0123456789abcdef0123456789abcdef']])
    assert.equal(await readFile(found.keyFile, 'utf8'), '0123456789abcdef0123456789abcdef')
    const missing = await detectArr('sonarr', { share: '//alexandria/pc', appdata }, scratch, request)
    assert.match(missing.reason, /no sonarr config found/)
    const { config } = await buildConfig(parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/share', '--only', 'movies']), async () => true, { radarr: found })
    assert.deepEqual(config.roots.map(r => [r.id, r.arr?.service, r.arr?.base]), [
      ['movies', 'radarr', join('/share', 'movies')], ['movies-sensual', 'radarr', join('/share', 'movies')],
      ['movies-animation-mature', 'radarr', join('/share', 'movies')], ['movies-cinemax', 'radarr', join('/share', 'movies')], ['movies-b-movie', 'radarr', join('/share', 'movies')]])
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('mature audio exists only when its listeners are named, and indexes as one of them', async () => {
  const present = async () => true
  const plain = await buildConfig(parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/srv/x/pc', '--only', 'music']), present)
  assert.deepEqual(plain.config.roots.map(r => r.id), ['music'], 'no flag, no library, even when the folder exists')
  const named = await buildConfig(parseArgs(['--out', '/srv/media', '--users', '7,8', '--share', '/srv/x/pc', '--only', 'music', '--literotica-users', '7']), present)
  const lit = named.config.roots.find(r => r.id === 'literotica')
  assert.deepEqual([lit.root, lit.allowedUserIds, lit.kinds, lit.classification], [join('/srv/x/personal', 'silas', 'literotica'), ['7'], ['audio'], 'reviewed-general'])
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-media-literotica-'))
  try {
    const share = join(scratch, 'pc'), out = join(scratch, 'operator'), stories = join(scratch, 'personal', 'silas', 'literotica', 'Series')
    await mkdir(join(share, 'pictures'), { recursive: true })
    await mkdir(stories, { recursive: true })
    await mkdir(join(scratch, 'personal', 'silas', 'video'), { recursive: true })
    await writeFile(join(share, 'pictures', 'a.png'), png)
    await writeFile(join(stories, '01 Night.mp3'), Buffer.concat([Buffer.from('ID3'), Buffer.alloc(32)]))
    await writeFile(join(scratch, 'personal', 'silas', 'video', 'never.mp4'), Buffer.alloc(32))
    const result = await run(process.execPath, [tool, '--out', out, '--users', '1', '--literotica-users', '2', '--share', share])
    assert.match(result.stdout, /Mature audio only for Kind Robots user IDs 2/)
    assert.match(result.stdout, /Mature audio\s+1 audio/)
    const config = JSON.parse(await readFile(join(out, 'media-config.json'), 'utf8'))
    assert.deepEqual(config.roots.map(r => [r.id, r.allowedUserIds]), [['pictures', [1]], ['literotica', [2]]])
    assert.ok(!JSON.stringify(config).includes(join('silas', 'video')), 'other personal folders are never configured')
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('personal libraries exist only for named users and match hand-typed folder names', async () => {
  const tree = { [join('/p', 'silas')]: ['Graphic Novels', 'graphic archive', 'video', 'literotica', 'documents'], [join('/p')]: ['silas', 'nhent'],
    [join('/p', 'silas', 'video')]: ['3D', 'vids', 'hentai', 'Mega Hentai', 'arthouse', 'iphone )0(', 'parody', 'vr'] }
  const list = async path => tree[path] ?? []
  const personal = await personalLibraries('/p', list)
  assert.deepEqual(personal.found.map(row => [row.id, row.root, row.kinds[0]]), [
    ['personal-graphic-novels', join('/p', 'silas', 'Graphic Novels'), 'image'], ['personal-graphic-archive', join('/p', 'silas', 'graphic archive'), 'image'],
    ['personal-nhent', join('/p', 'nhent'), 'image'], ['personal-3d', join('/p', 'silas', 'video', '3D'), 'video'],
    ['personal-vids', join('/p', 'silas', 'video', 'vids'), 'video'], ['personal-hentai', join('/p', 'silas', 'video', 'hentai'), 'video'],
    ['personal-mega-hentai', join('/p', 'silas', 'video', 'Mega Hentai'), 'video'], ['personal-arthouse', join('/p', 'silas', 'video', 'arthouse'), 'video'],
    ['personal-iphone', join('/p', 'silas', 'video', 'iphone )0('), 'video'], ['personal-parody', join('/p', 'silas', 'video', 'parody'), 'video']])
  assert.deepEqual([personal.missing, personal.other], [[], ['vr']])
  const args = ['--out', '/srv/media', '--users', '7,8', '--share', '/x/pc', '--personal-share', '/p', '--only', 'music']
  const without = await buildConfig(parseArgs(args), async () => true, {}, list)
  assert.deepEqual(without.config.roots.map(r => r.id), ['music'], 'nothing personal without --personal-users')
  const named = await buildConfig(parseArgs([...args, '--personal-users', '7']), async () => true, {}, list)
  const rows = named.config.roots.filter(r => r.id.startsWith('personal-'))
  assert.equal(rows.length, 10)
  assert.ok(rows.every(r => r.allowedUserIds.join() === '7' && r.enabled))
  assert.ok(!named.config.roots.some(r => r.root.endsWith('vr') || r.root.endsWith('documents') || r.root === '/p' || r.root === join('/p', 'silas')))
})

test('a rerun can reuse the Radarr/Sonarr recorded in the earlier config', () => {
  const config = { roots: [
    { id: 'pictures', kinds: ['image'] },
    { id: 'movies', arr: { service: 'radarr', url: 'http://alexandria:7878', keyFile: 'D:/holodeck-media/radarr.key', base: '//alexandria/pc/movies' } },
    { id: 'tv', arr: { service: 'sonarr', url: 'file:///etc/passwd', keyFile: 'x' } },
  ] }
  assert.deepEqual(previousArr(config, 'radarr'), { url: 'http://alexandria:7878', keyFile: 'D:/holodeck-media/radarr.key' })
  assert.equal(previousArr(config, 'sonarr'), undefined)
  assert.equal(previousArr({}, 'radarr'), undefined)
  assert.equal(previousArr(null, 'radarr'), undefined)
})

test('custom folders take "Label=path" or a bare path and play every kind', async () => {
  assert.deepEqual(parseFolder('Unreal exports=/srv/share/unreal/exports'), { label: 'Unreal exports', path: '/srv/share/unreal/exports' })
  assert.deepEqual(parseFolder('/srv/share/Holiday 2025/'), { label: 'Holiday 2025', path: '/srv/share/Holiday 2025/' })
  assert.equal(parseFolder('Scans=\\\\host\\pc\\scans').path, '\\\\host\\pc\\scans')
  assert.throws(() => parseFolder('Relative=pictures/old'), /absolute folder/)
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1', '--folder']), /incomplete/)
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1', '--private-folder', '/srv/x']), /--personal-users/)
  const taken = new Set(['folder-scans'])
  assert.equal(folderId('/a/Scans', taken), 'folder-scans-2')
  assert.equal(folderId('/a/Ünreal Exports!', taken), 'folder-nreal-exports')
  const options = parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/share', '--only', 'pictures', '--personal-users', '1',
    '--folder', 'Exports=/srv/exports', '--private-folder', 'Sketches=/srv/sketches', '--folder', '/srv/missing'])
  const present = new Set([join('/share', 'pictures'), '/srv/exports', '/srv/sketches'])
  const { config, skipped } = await buildConfig(options, async p => present.has(p), {}, async () => [])
  const rows = config.roots.map(r => [r.id, r.label, r.kinds.join(','), r.allowedUserIds.join(',')])
  assert.deepEqual(rows.slice(-2), [['folder-exports', 'Exports', 'image,video,audio,model,document', '7'], ['folder-sketches', 'Private · Sketches', 'image,video,audio,model,document', '1']])
  assert.deepEqual(rows[0], ['pictures', 'Photos', 'image,video,model', '7'], 'phone photo folders list their clips too')
  assert.ok(skipped.includes('missing (/srv/missing)'))
  await assert.rejects(buildConfig(parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/share', '--only', 'pictures', '--folder', '/share/pictures']), async p => present.has(p) || p === '/share/pictures'), /already a library/)
  assert.deepEqual(previousFolders(config).map(r => [r.id, r.label, r.private]), [['folder-exports', 'Exports', false], ['folder-sketches', 'Sketches', true]])
})

test('a rerun keeps custom folders and their IDs; --clear-folders drops them', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-media-folders-'))
  try {
    const share = join(scratch, 'share'), out = join(scratch, 'operator'), mine = join(scratch, 'Unreal exports')
    await mkdir(join(share, 'pictures'), { recursive: true })
    await mkdir(join(mine, 'Throne'), { recursive: true })
    await writeFile(join(share, 'pictures', 'a.png'), png)
    await writeFile(join(mine, 'Throne', 'preview.png'), png)
    await writeFile(join(mine, 'Throne', 'clip.mp4'), Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(16)]))
    await writeFile(join(mine, 'Throne', 'throne.glb'), Buffer.from('676c544602000000', 'hex'))
    const first = await run(process.execPath, [tool, '--out', out, '--users', '1', '--share', share, '--only', 'pictures', '--folder', 'Unreal=' + mine])
    assert.match(first.stdout, /Custom folders \(every image, video, audio and 3D format\): Unreal/)
    assert.match(first.stdout, /Unreal\s+1 image, 1 video, 0 audio, 1 model/)
    const again = await run(process.execPath, [tool, '--out', out, '--users', '1', '--share', share, '--only', 'pictures', '--no-check'])
    assert.match(again.stdout, /Keeping custom folders from the last run: Unreal/)
    const kept = JSON.parse(await readFile(join(out, 'media-config.json'), 'utf8'))
    assert.deepEqual(kept.roots.map(r => r.id), ['pictures', 'folder-unreal-exports'])
    const cleared = await run(process.execPath, [tool, '--out', out, '--users', '1', '--share', share, '--only', 'pictures', '--no-check', '--clear-folders'])
    assert.doesNotMatch(cleared.stdout, /Keeping custom folders/)
    assert.deepEqual(JSON.parse(await readFile(join(out, 'media-config.json'), 'utf8')).roots.map(r => r.id), ['pictures'])
  } finally { await rm(scratch, { recursive: true, force: true }) }
})


test('guest discovery provisioning is explicit and does not include nested mature or personal roots', async () => {
  const options = parseArgs(['--out', '/srv/media', '--users', '7', '--share', '/share',
    '--only', 'movies,music', '--guest-browse', 'movies,music'])
  const { config } = await buildConfig(options, async () => true)
  assert.deepEqual(config.roots.filter(root => root.publicBrowse).map(root => root.id), ['movies', 'music'])
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '7',
    '--guest-browse', 'personal-vids']), /--guest-browse/)
})
