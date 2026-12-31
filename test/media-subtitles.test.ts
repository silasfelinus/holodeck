import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, symlink, link } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { parseSubtitles, sidecarLabel, MAX_SUBTITLE_BYTES } from '../packages/media-catalog/subtitles.ts'
import { handleMediaRequest } from '../apps/room-service/media.ts'
import { activeCaption } from '../apps/client/src/subtitles.ts'

const srt = `1
00:00:01,000 --> 00:00:03,500
<i>Hello</i> {\\an8}there &amp; welcome

2
00:00:04,000 --> 00:00:05,000
<script>alert(1)</script>Second
line two
line three
line four

3
00:00:09,000 --> 00:00:08,000
backwards cue is dropped
`

test('sidecar names belong to their own video only, with readable labels', () => {
  assert.deepEqual(sidecarLabel('Movie.mkv', 'Movie.srt'), { label: 'Subtitles', language: '', forced: false, extension: '.srt' })
  assert.equal(sidecarLabel('Movie.mkv', 'movie.en.srt')?.label, 'English')
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.eng.forced.srt')?.label, 'English · Forced')
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.eng.forced.srt')?.forced, true)
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.English.SDH.vtt')?.label, 'English · SDH')
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.English.SDH.vtt')?.language, 'en')
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.es.srt')?.label, 'Spanish')
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.director.srt')?.label, 'director')
  assert.equal(sidecarLabel('Movie.mkv', 'Movie 2.srt'), undefined)
  assert.equal(sidecarLabel('Movie.mkv', 'Movie.ass'), undefined)
  assert.equal(sidecarLabel('Movie.mkv', 'Movies.srt'), undefined)
})

test('SRT and WebVTT parse into bounded plain-text cues with no markup', () => {
  const cues = parseSubtitles(Buffer.from(srt))
  assert.deepEqual(cues, [
    { start: 1, end: 3.5, text: 'Hello there & welcome' },
    { start: 4, end: 5, text: 'alert(1)Second\nline two\nline three' },
  ])
  const vtt = parseSubtitles(Buffer.from('\uFEFFWEBVTT\n\nNOTE comment\n\nintro\n00:01.250 --> 00:02.000 align:start\n<v Narrator>Short form</v>\n\n01:00:00.000 --> 01:00:01.000\nAn hour in\n'))
  assert.deepEqual(vtt, [{ start: 1.25, end: 2, text: 'Short form' }, { start: 3600, end: 3601, text: 'An hour in' }])
  // Windows-1252 files (common for older SRTs) still read.
  assert.equal(parseSubtitles(Buffer.from([...Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nCaf'), 0xe9]))[0]!.text, 'Café')
  // UTF-16 with a byte-order mark.
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('1\r\n00:00:01,000 --> 00:00:02,000\r\nWide\r\n', 'utf16le')])
  assert.equal(parseSubtitles(utf16)[0]!.text, 'Wide')
  assert.throws(() => parseSubtitles(Buffer.alloc(MAX_SUBTITLE_BYTES + 1)))
  assert.deepEqual(parseSubtitles(Buffer.from('not a subtitle file')), [])
})

test('active caption lookup follows playback time', () => {
  const cues = [{ start: 1, end: 3, text: 'one' }, { start: 2.5, end: 4, text: 'two' }, { start: 10, end: 12, text: 'three' }]
  assert.equal(activeCaption(cues, 0.5), '')
  assert.equal(activeCaption(cues, 1), 'one')
  assert.equal(activeCaption(cues, 2.75), 'one\ntwo')
  assert.equal(activeCaption(cues, 3.5), 'two')
  assert.equal(activeCaption(cues, 6), '')
  assert.equal(activeCaption(cues, 11.9), 'three')
  assert.equal(activeCaption(cues, 12), '')
  assert.equal(activeCaption([], 1), '')
})

test('subtitle routes list and read only authorized sidecars of the video', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-subs-'))
  let server: ReturnType<typeof createServer> | undefined
  try {
    const films = join(root, 'films'), outside = join(root, 'outside')
    await mkdir(films); await mkdir(outside); await mkdir(join(films, 'Sub'))
    await writeFile(join(films, 'Movie.mkv'), 'video fixture')
    await writeFile(join(films, 'Movie.en.srt'), srt)
    await writeFile(join(films, 'Movie.eng.forced.srt'), '1\n00:00:01,000 --> 00:00:02,000\nForced\n')
    await writeFile(join(films, 'Other.srt'), srt)
    await writeFile(join(films, '.Movie.srt'), srt)
    await writeFile(join(films, 'Movie.big.srt'), Buffer.alloc(MAX_SUBTITLE_BYTES + 10, 65))
    await writeFile(join(films, 'Poster.png'), 'image fixture')
    await writeFile(join(outside, 'secret.srt'), '1\n00:00:01,000 --> 00:00:02,000\nSecret\n')
    await symlink(join(outside, 'secret.srt'), join(films, 'Movie.fr.srt'))
    await link(join(outside, 'secret.srt'), join(films, 'Movie.de.srt'))
    let active = true
    const catalog = await PrivateMediaCatalog.create({
      idKey: Buffer.alloc(32, 31),
      identity: {
        async identify(bearer) { return active && (bearer === 'allowed' || bearer === 'other') ? { id: bearer === 'allowed' ? 1 : 2, admin: false } : null },
        async authorize() { return false },
      },
      roots: [{ id: 'films', root: films, label: 'Films', enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['video', 'image'] }],
    })
    const items = (await catalog.browse('allowed', 'films')).items
    const movie = items.find(x => x.name === 'Movie.mkv')!.id
    const poster = items.find(x => x.name === 'Poster.png')!.id
    server = createServer((req, res) => { void handleMediaRequest(catalog, req, res, req.headers.authorization ?? '') })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port + '/media/libraries/films/items/'
    const get = async (path: string, auth = 'allowed') => {
      const response = await fetch(base + path, { headers: { Authorization: auth } })
      return { status: response.status, type: response.headers.get('content-type'), cache: response.headers.get('cache-control'), body: await response.json() }
    }
    const listed = await get(movie + '/subtitles')
    assert.equal(listed.status, 200)
    assert.equal(listed.cache, 'no-store')
    const labels = listed.body.tracks.map((t: { label: string }) => t.label)
    // Symlinked (French), hard-linked (German), oversized, hidden and other
    // films' files are never listed.
    assert.deepEqual(labels, ['English', 'English · Forced'])
    assert.ok(listed.body.tracks.every((t: { id: string }) => /^[0-9a-f]{64}$/.test(t.id)))
    assert.ok(!JSON.stringify(listed.body).includes('srt'), 'no file names or paths leave the service')
    const english = listed.body.tracks.find((t: { label: string }) => t.label === 'English').id
    const read = await get(movie + '/subtitles/' + english)
    assert.equal(read.status, 200)
    assert.equal(read.body.cues[0].text, 'Hello there & welcome')
    assert.equal((await get(movie + '/subtitles/' + 'f'.repeat(64))).status, 403)
    assert.equal((await get(poster + '/subtitles')).status, 403, 'photos have no subtitles')
    assert.equal((await get(movie + '/subtitles', 'other')).status, 403, 'user without library access')
    assert.equal((await get(movie + '/subtitles/' + english, 'other')).status, 403)
    assert.equal((await get(movie + '/subtitles?x=1')).status, 404)
    active = false
    assert.equal((await get(movie + '/subtitles/' + english)).status, 403, 'revoked session')
    active = true
    // A sidecar replaced by a link after listing is refused.
    await rm(join(films, 'Movie.en.srt'))
    await symlink(join(outside, 'secret.srt'), join(films, 'Movie.en.srt'))
    assert.equal((await get(movie + '/subtitles/' + english)).status, 403)
  } finally {
    await new Promise<void>(resolve => server ? server.close(() => resolve()) : resolve())
    await rm(root, { recursive: true, force: true })
  }
})

test('embedded text subtitles list and read without exposing paths', async () => {
  let ffmpeg: string | undefined
  try { ffmpeg = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).toString().trim().split(/\r?\n/)[0] } catch { return }
  const root = await mkdtemp(join(tmpdir(), 'holodeck-embedded-subs-'))
  let server: ReturnType<typeof createServer> | undefined
  try {
    const films = join(root, 'films')
    await mkdir(films)
    const srtPath = join(root, 'in.srt')
    await writeFile(srtPath, '1\n00:00:00,500 --> 00:00:02,000\nHello embedded\n')
    execFileSync(ffmpeg!, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i',
      'color=c=blue:s=64x48:d=2', '-i', srtPath, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:s', 'srt',
      '-metadata:s:s:0', 'language=eng', join(films, 'Clip.mkv')])
    const catalog = await PrivateMediaCatalog.create({
      idKey: Buffer.alloc(32, 41),
      identity: {
        async identify(bearer) { return bearer === 'allowed' ? { id: 1, admin: false } : null },
        async authorize() { return false },
      },
      roots: [{ id: 'films', root: films, label: 'Films', enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['video'] }],
    })
    const movie = (await catalog.browse('allowed', 'films')).items.find(x => x.name === 'Clip.mkv')!.id
    server = createServer((req, res) => { void handleMediaRequest(catalog, req, res, req.headers.authorization ?? '') })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port + '/media/libraries/films/items/' + movie + '/subtitles'
    const listed = await fetch(base, { headers: { Authorization: 'allowed' } })
    assert.equal(listed.status, 200)
    const body = await listed.json() as { tracks: { id: string; label: string; language: string }[] }
    assert.equal(body.tracks.length, 1)
    assert.equal(body.tracks[0]!.label, 'English')
    assert.equal(body.tracks[0]!.language, 'eng')
    assert.ok(!JSON.stringify(body).includes('Clip'), 'no file names leave the service')
    const read = await fetch(base + '/' + body.tracks[0]!.id, { headers: { Authorization: 'allowed' } })
    assert.equal(read.status, 200)
    const cues = await read.json() as { cues: { text: string }[] }
    assert.equal(cues.cues[0]!.text, 'Hello embedded')
  } finally {
    await new Promise<void>(resolve => server ? server.close(() => resolve()) : resolve())
    await rm(root, { recursive: true, force: true })
  }
})

test('native WebVTT track escapes cue text and caption lines wrap to the screen', async () => {
  const { webVtt } = await import('../apps/client/src/subtitles.ts')
  const { captionLines } = await import('../apps/client/src/cinemaLayout.ts')
  const vtt = webVtt([{ start: 61.5, end: 3725.25, text: '<b>bold</b> & --> arrow' }])
  assert.equal(vtt, 'WEBVTT\n\n00:01:01.500 --> 01:02:05.250\n&lt;b&gt;bold&lt;/b&gt; &amp; --&gt; arrow\n')
  assert.deepEqual(captionLines('one two three four five\nsix', line => line.length, 9), ['one two', 'three', 'four five', 'six'])
  assert.deepEqual(captionLines('a\nb\nc\nd\ne', line => line.length, 9), ['b', 'c', 'd', 'e'])
})
