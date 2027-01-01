import { stickTwice } from './stick-twice.mjs'
import { PhotoPreviewCache, localPhotoConverter } from '../../../packages/media-catalog/photo-previews.ts'
import { verifyAvatarWardrobe } from './avatar-wardrobe.mjs'
import { AvatarAccountError } from '../../../packages/kr-adapter/index.ts'
import { verifySpaceCouch } from './space-couch-preview.mjs'
import { hangTheArt } from './city-billboards.mjs'
import { messagesOnTheTablet, messagesStandIn } from './messages.mjs'
import { goByTabletInXR, goTo, layoutOfThePage, motionLight, musicEffects, openTab, pageOf, press, show, tablet, tabletAway, tap } from './page-tools.mjs'
import { workTheTabletInXR } from './tablet-hands.mjs'
import { flyByGamepad, playByGamepad } from './gamepad.mjs'
import { mediaInXR, pull as pullMediaInXR } from './media-tab.mjs'
import { playWithToys } from './toys.mjs'
import { downThePlughole, until, visitTheHouseInXR, walkTheTown } from './city-town.mjs'
import { useBareHands } from './bare-hands.mjs'
import { fightInXR, playWizBattle } from './wizbattle.mjs'
import { wearTheGloves, workAShift } from './alien-midwife.mjs'
import { spacePrincessAlone } from './space-princess.mjs'
import { alchemyLabAlone, brewByHand, brewOnThePage } from './alchemy-lab.mjs'
import { huntTogether } from './finders-keepers.mjs'
import { askAFriendOver, bringFriend, friendsInXR } from './friends.mjs'
import { crossTheTearInXR, walkTheWasteland } from './wasteland.mjs'
import { swimInXR, swimTheSanctuary } from './abyssal.mjs'
import { speedInXR, speedOnThePage } from './world-speed.mjs'
import { anEveningAtTheTheatre, theTheatreInXR } from './dream-theatre.mjs'
import { clubInXR, nightAtTheClub } from './neon.mjs'
import { gatherInXR, walkTheGlen } from './faerie.mjs'
import { beachInXR, eveningAtTheBeach } from './sunset.mjs'
import { listenTogether } from './together.mjs'
import { filmOnTheScreen } from './theatre.mjs'
import { findTheWay, findTheWayInXR } from './wayfinding.mjs'
import { packTheCouch, rideTheCouchFlat, rideTheCouchInXR } from './space-couch-room.mjs'
import { verifyTarot } from './tarot-preview.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { PrivateMediaCatalog } from '../../../packages/media-catalog/index.ts'
import { buildNexusPortLayouts } from '../../../packages/scene-protocol/nexus-port.ts'
import { HUB, HUB_SPAWN } from '../src/launchHubLayout.ts'
import { CUBE_STAGE, CUBE_WING, MEDIA_WING, cubeStagePoint, galleryPoint } from '../src/spaceLayout.ts'
import { BOARD, BOARD_BUTTONS } from '../src/galleryBoardLayout.ts'
import { STOREY } from '../../../packages/gallery-core/museum.ts'
import { DREAM_EYE } from '../../../packages/gallery-core/dreamscape.ts'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, request as httpsRequest } from 'node:https'
import { COMPANION_DEFAULTS } from '../../../packages/scene-protocol/companion-appearance.ts'
import { createRoomService } from '../../room-service/service.ts'
import { localStreamConverter } from '../../room-service/video-stream.ts'
import { ffmpegDesktopSource } from '../../room-service/desktop-stream.ts'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { WebSocket, WebSocketServer } from 'ws'
import { PlexSync } from '../../../packages/media-catalog/plex-sync.ts'
import { plexStandIn, TOKENS as PLEX_TOKENS } from './plex-stand-in.mjs'
import { guestMediaHost } from '../guest-media-host.mjs'
import { verifyArcade } from './arcade-preview.mjs'
import { audiobookshelf } from './audiobookshelf-stand-in.mjs'

// Prints each change of the room status line, so a dropped room connection
// shows up in the log next to whichever step fails after it.
async function watchRoomStatus(target, name) {
  // Lost graphics or a dead page otherwise only show up as an unexplained timeout.
  target.on('console', message => { if (/^\[room status\] |WebGL|CONTEXT_LOST|context lost/i.test(message.text())) console.log(name + ' ' + message.text().slice(0, 300)) })
  target.on('crash', () => console.log(name + ' page crashed'))
  await target.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const status = document.getElementById('status')
      if (!status) return
      let last = ''
      new MutationObserver(() => {
        if (status.textContent === last) return
        last = status.textContent
        console.log('[room status] ' + new Date().toISOString().slice(11, 23) + ' ' + last)
      }).observe(status, { childList: true, characterData: true, subtree: true })
    })
  })
}
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const scratch = await mkdtemp(join(tmpdir(), 'holodeck-smoke-'))
const keyPath = join(scratch, 'key.pem')
const certPath = join(scratch, 'cert.pem')
let browser
let server
let sockets
let roomService
let shelf
async function runBrowserSmoke() {
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=Holodeck ephemeral test CA',
    '-addext', 'subjectAltName=IP:127.0.0.1',
    '-addext', 'basicConstraints=critical,CA:TRUE',
    '-keyout', keyPath, '-out', certPath,
  ], { stdio: 'ignore' })
  const cert = await readFile(certPath)
  const key = await readFile(keyPath)
  // A new, isolated Chromium trust database. Never disable certificate checks.
  const nss = join(scratch, '.pki', 'nssdb')
  await mkdir(nss, { recursive: true })
  execFileSync('certutil', ['-N', '-d', 'sql:' + nss, '--empty-password'])
  execFileSync('certutil', [
    '-A', '-d', 'sql:' + nss, '-n', 'Holodeck ephemeral test CA',
    '-t', 'C,,', '-i', certPath,
  ])

  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
  }
  const guestRoot = join(scratch, 'guest-media')
  await mkdir(join(guestRoot, 'Classic'), { recursive: true })
  await mkdir(join(guestRoot, 'Art'))
  const publicPolicy = { visibility: 'public', maturity: 'general', rights: 'https://example.invalid/synthetic-edition' }
  const classics = ['first-fixture', 'second-fixture']
  for (const id of classics) execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i',
    'testsrc2=size=160x90:rate=12', '-t', '4', '-an', '-c:v', 'libvpx',
    join(guestRoot, 'Classic', id + '.webm')])
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=blue:s=64x48',
    '-frames:v', '1', '-threads', '1', join(guestRoot, 'Art', 'public-fixture.webp')])
  await writeFile(join(guestRoot, 'catalog.json'), JSON.stringify({ version: 1, entries: [
    ...classics.map(id => ({ ...publicPolicy, id, title: id, shelf: 'Classic', kind: 'video', play: 'classic', format: 'webm' })),
    { ...publicPolicy, id: 'public-fixture', title: 'Public fixture art', shelf: 'Public Art', kind: 'image', play: 'art' },
    { ...publicPolicy, id: 'listing-fixture', title: 'Listing only', shelf: 'Films', kind: 'video' },
  ] }))
  const serveGuest = guestMediaHost(guestRoot)
  server = createServer({ key, cert }, async (request, response) => {
    if (request.url.startsWith('/guest-media/')) {
      await serveGuest(request, response, () => { response.writeHead(404).end() })
      return
    }
    const pathname = new URL(request.url, 'https://127.0.0.1').pathname
    const file = resolve(dist, pathname === '/' ? 'index.html' : '.' + pathname)
    if (!file.startsWith(resolve(dist) + sep)) {
      response.writeHead(403).end()
      return
    }
    try {
      const suffix = file.slice(file.lastIndexOf('.'))
      const body = await readFile(file)
      response.writeHead(200, {
        'Content-Type': types[suffix] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/probe' || request.headers.origin !== origin) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    sockets.handleUpgrade(request, socket, head, (client) => {
      client.on('error', () => client.terminate())
      client.on('message', (message, binary) => {
        if (!binary && message.toString() === 'holodeck-probe-v1') {
          client.send('holodeck-ack-v1')
        } else {
          client.close(1008, 'Unsupported probe')
        }
      })
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'https://127.0.0.1:' + server.address().port
  const endpoint = origin.replace('https:', 'wss:') + '/probe'
  const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc'
  const roomRoot = join(scratch, 'rooms')
  let viewerSkin = '#abcdef'
  let viewerPieces
  const initialAvatar = { body: 'default', skin: '#123456', hair: '#654321', outfit: '#347b81', gloves: '#263746' }
  let ownerAvatar = { version: 1, revision: 0, appearance: initialAvatar }
  const messages = messagesStandIn()
  // Listed only while the wardrobe is being checked.
  let sister = null
  const meshFixture = (id) => ({ id, title: 'Synthetic approved model ' + id, bytes: 32, triangles: 2, sha256: 'a'.repeat(64) })
  const meshReads = []
  const identity = {
    async meshCatalog() { return [meshFixture(77), meshFixture(76)] },
    async meshCatalogPage(bearer, before) {
      assert.equal(bearer, 'mock.jwt.owner')
      meshReads.push(before)
      return before === null ? { items: [meshFixture(77), meshFixture(76)], next: 76 }
        : { items: [meshFixture(75)], next: null }
    },
    async meshChoice(_bearer, id) { return id === 75 ? meshFixture(id) : undefined },
    messages: messages.messages,
    async companionAvatars(bearer) {
      if (bearer !== 'mock.jwt.owner' || !sister) throw new AvatarAccountError('unavailable')
      return [sister]
    },
    async saveCompanionAvatar(bearer, slug, update) {
      if (bearer !== 'mock.jwt.owner' || slug !== sister?.slug) throw new AvatarAccountError('forbidden')
      if (update.baseRevision !== sister.revision) throw new AvatarAccountError('conflict')
      return sister = { ...sister, revision: sister.revision + 1, appearance: update.appearance }
    },
    async identify(bearer) {
      if (bearer === 'mock.jwt.owner') return { id: 1, admin: true }
      if (bearer === 'mock.jwt.viewer' || bearer === 'mockmock.session1.viewer01') return { id: 2, admin: false }
      return null
    },
    async authorize(bearer, ref) {
      return ref.kind !== 'asset' || (bearer === 'mock.jwt.owner' && ref.id === 'mesh-75-' + 'a'.repeat(64))
    },
    async playerName() { return 'Robin' },
    async showsMature(bearer) { return bearer === 'mock.jwt.owner' },
    async artCollections() { return [{ id: 12, label: 'Public sketches' }] },
    async avatarAccount(bearer) {
      if (bearer !== 'mock.jwt.owner') throw new AvatarAccountError('forbidden')
      return ownerAvatar
    },
    async saveAvatarAccount(bearer, update) {
      if (bearer !== 'mock.jwt.owner') throw new AvatarAccountError('forbidden')
      if (update.baseRevision !== ownerAvatar.revision) throw new AvatarAccountError('conflict')
      return ownerAvatar = { version: 1, revision: ownerAvatar.revision + 1, appearance: update.appearance ?? initialAvatar }
    },
    async playerAppearance(bearer) {
      if (bearer === 'mock.jwt.owner') return ownerAvatar.appearance
      return { body: 'default', skin: viewerSkin,
        hair: '#654321', outfit: '#347b81', gloves: '#263746', ...(viewerPieces ? { pieces: viewerPieces } : {}) }
    },
  }
  const mediaRoot = join(scratch, 'media')
  await mkdir(mediaRoot)
  // Original synthetic silent PCM WAV, not a real library file.
  // Leave enough playback time to make the path through sampled 3D controls
  // observable even when a software-rendered frame takes longer on CI.
  const samples = 48000
  const wave = Buffer.alloc(44 + samples * 2)
  wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4)
  wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28)
  wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34)
  wave.write('data', 36); wave.writeUInt32LE(samples * 2, 40)
  await writeFile(join(mediaRoot, 'silence.wav'), wave)
  await writeFile(join(mediaRoot, 'zz-second-track.wav'), wave)
  const matureRoot = join(scratch, 'mature-audio')
  await mkdir(matureRoot)
  await writeFile(join(matureRoot, 'private-story-fixture.wav'), wave)
  // Generate a small moving video locally in CI; no downloaded/licensed media.
  const videoRoot = join(scratch, 'video')
  await mkdir(videoRoot)
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i',
    'testsrc2=size=160x90:rate=12', '-t', '20', '-an', '-c:v', 'libvpx',
    '-b:v', '150k', join(videoRoot, 'motion.webm')])
  // A film no browser decodes (MPEG-4 Part 2 video, MP2 audio in MKV): it must
  // play through the room service's local conversion. Named to sort last.
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '40', '-c:v', 'mpeg4', '-q:v', '8', '-g', '24',
    '-c:a', 'mp2', '-f', 'matroska', join(videoRoot, 'zz-legacy.mkv')])
  // Sidecar subtitles beside the clip; only its plain-text cue may reach the screen.
  await writeFile(join(videoRoot, 'motion.en.srt'), '1\n00:00:00,000 --> 00:00:30,000\n<b>Hello</b> Holodeck\n')
  const photoRoot = join(scratch, 'photos')
  await mkdir(photoRoot)
  for (const color of ['red', 'blue']) execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c='+color+':s=64x48', '-frames:v', '1', '-threads', '1', join(photoRoot, color+'.png')])
  // A comic of two tall pages, a red one and a blue one, as a stored ZIP.
  const comicRoot = join(scratch, 'comics')
  await mkdir(comicRoot)
  const comicParts = [], comicIndex = []
  for (const [number, color] of ['red', 'blue'].entries()) {
    const file = join(scratch, color + '-page.png'), name = Buffer.from('page ' + (number + 1) + '.png')
    execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=' + color + ':s=400x600', '-frames:v', '1', '-threads', '1', file])
    const data = await readFile(file), local = Buffer.alloc(30), central = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(Buffer.concat(comicParts).length, 42)
    comicParts.push(local, name, data); comicIndex.push(central, name)
  }
  const comicEnd = Buffer.alloc(22)
  comicEnd.writeUInt32LE(0x06054b50, 0); comicEnd.writeUInt16LE(2, 8); comicEnd.writeUInt16LE(2, 10)
  comicEnd.writeUInt32LE(Buffer.concat(comicIndex).length, 12); comicEnd.writeUInt32LE(Buffer.concat(comicParts).length, 16)
  await writeFile(join(comicRoot, 'Kind Tales 001 (2020).cbz'), Buffer.concat([...comicParts, ...comicIndex, comicEnd]))
  // An audiobook of two files of a minute each, listed by a stand-in for Audiobookshelf where the viewer has an account.
  const bookRoot = join(scratch, 'audiobooks', 'Ann Author', 'The Long Walk')
  await mkdir(bookRoot, { recursive: true })
  const reading = Buffer.alloc(44 + 8000 * 2 * 60)
  wave.copy(reading, 0, 0, 44); reading.writeUInt32LE(reading.length - 8, 4); reading.writeUInt32LE(reading.length - 44, 40)
  for (const name of ['01.wav', '02.wav']) await writeFile(join(bookRoot, name), reading)
  const bookCover = join(scratch, 'book-cover.jpg')
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=green:s=300x300', '-frames:v', '1', '-threads', '1', bookCover])
  shelf = await audiobookshelf({ books: [{ path: 'Ann Author/The Long Walk', title: 'The Long Walk', author: 'Ann Author', narrator: 'Nel Voice', cover: await readFile(bookCover),
    files: ['01.wav', '02.wav'].map(name => ({ name, size: reading.length, duration: 60 })), chapters: [{ title: 'Out', start: 0, end: 90 }, { title: 'Home', start: 90, end: 120 }] }] })
  const listener = shelf.user('viewer')
  const testPocketClip = process.argv.includes('--portable-clip')
  const portableTest = process.argv.includes('--portable-player') || testPocketClip
  if (testPocketClip) await writeFile(join(videoRoot, 'Zulu Pocket Clip.webm'), await readFile(join(videoRoot, 'motion.webm')))
  const matureVideo = join(scratch, 'private-video')
  if (portableTest) {
    await mkdir(matureVideo)
    await writeFile(join(matureVideo, 'private-mature-film.webm'), await readFile(join(videoRoot, 'motion.webm')))
  }
  const media = await PrivateMediaCatalog.create({ identity, adultOwnerUserId: 1, idKey: Buffer.alloc(32, 13), audiobookshelf: { url: shelf.url, listeners: [{ userId: 2, key: listener.key }] },
    roots: [{ id: 'music', root: mediaRoot, label: 'Music', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['audio'] },
    { id: 'literotica', root: matureRoot, label: 'Mature audio', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['audio'] },
    { id: 'video', root: videoRoot, label: 'Video', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['video'] },
    ...(portableTest ? [{ id: 'personal-portable', root: matureVideo, label: 'Private mature film', enabled: true,
      allowedUserIds: [1, 2], classification: 'reviewed-general', kinds: ['video'] }] : []),
    { id: 'photos', root: photoRoot, label: 'Photos', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['image'] },
    { id: 'comics', root: comicRoot, label: 'Comics', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['document'] },
    { id: 'audiobooks', root: join(scratch, 'audiobooks'), label: 'Audiobooks', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['audio'] }] })
  const clip = (await media.browse('mock.jwt.owner', 'video')).items[0].id
  const track = (await media.browse('mock.jwt.owner', 'music')).items[0].id
  // A pretend Plex that only the headset's person linked.
  const housePlex = plexStandIn({ films: [{ key: 11, title: 'motion', file: '/data/video/motion.webm', watch: 'a'.repeat(24), genres: ['Comedy'], duration: 20 }],
    collections: [{ key: 30, title: 'Good Robots', members: [11] }], wishes: [{ watch: 'b'.repeat(24), title: 'Not Out Yet', year: 2027 }], picture: await readFile(join(photoRoot, 'red.png')) })
  const plex = new PlexSync(media, { ...housePlex.source, accounts: [{ user: 2, ...PLEX_TOKENS }] }, { fetch: housePlex.request })
  // Virtual PC desktop: a synthetic moving picture (VP8, which every Chromium
  // decodes) and an input stand-in that records what would reach the PC.
  const desktopInput = []
  const desktopHost = () => ({
    source: ffmpegDesktopSource(execFileSync('which', ['ffmpeg']).toString().trim(), { mode: 'test-vp8', quality: { fps: 15, height: 360, kbps: 600 }, log() {} }),
    input: { async layout() { return { virtual: { x: 0, y: 0, width: 640, height: 360 }, monitors: [{ x: 0, y: 0, width: 640, height: 360, primary: true }] } },
      ready: () => true, move: (x, y) => desktopInput.push(['move', x, y]), button: (b, d) => desktopInput.push(['button', b, d]),
      wheel: (dx, dy) => desktopInput.push(['wheel', dx, dy]), key: (vk, e, d) => desktopInput.push(['key', vk, d]),
      text: t => desktopInput.push(['text', t]), releaseAll() {}, close() {} },
  })
  const photoPreviews = await PhotoPreviewCache.create(scratch, localPhotoConverter(execFileSync('which', ['ffmpeg']).toString().trim()))
  const startRoomService = async (port = 0) => {
    roomService = createRoomService({ root: roomRoot, origins: [origin], desktop: desktopHost(), desktopOrigins: [origin],
      identity, tls: { key, cert }, heartbeatMs: 1000, avatarRefreshMs: 1000, media, plex, photoPreviews, cubeWorldRoomIds: [ROOM],
      videoStreamer: localStreamConverter(execFileSync('which', ['ffmpeg']).toString().trim()) })
    return await roomService.listen(port)
  }
  const roomAddress = await startRoomService()
  const roomOrigin = 'https://127.0.0.1:' + roomAddress.port
  const post = (path, body, bearer = 'mock.jwt.owner') => new Promise((resolve, reject) => {
    const req = httpsRequest(roomOrigin + path, {
      method: 'POST', ca: cert, headers: { Origin: origin,
        Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
    }, res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        try {
          assert.ok(res.statusCode >= 200 && res.statusCode < 300, 'Room API status ' + res.statusCode)
          resolve(JSON.parse(Buffer.concat(chunks).toString()))
        } catch (error) { reject(error) }
      })
    })
    req.on('error', reject)
    req.end(JSON.stringify(body))
  })
  const scene = {
    spawn: { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] },
    environment: { background: '#355566', ambient: 0.8 },
    lights: [{ id: 'lamp', position: [0, 3, 1], color: '#ffffff', intensity: 1 }],
    objects: [{ id: 'npc', kind: 'character', asset: null, characterId: 1,
      transform: { position: [0, 0.8, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
      collision: true, interaction: 'move' }],
  }
  const created = await post('/rooms', { schemaVersion: 1, roomId: ROOM, locationId: 42,
    name: 'Shared threshold', access: { ownerId: 1, editors: [], viewers: [2] }, scene })
  assert.equal(created.snapshot.revision, 1)
  const savedLayout = buildNexusPortLayouts(ROOM)[0].manifestation
  await post('/rooms/' + ROOM + '/manifestation-publish', { baseRoomRevision: 1, manifestation: savedLayout })
  const joinRoom = async (page, bearer = 'mock.jwt.viewer', revision = 1) => {
    await show(page, '#account-panel')
    await page.evaluate(() => { document.querySelector('#join-other').open = true })
    await page.locator('#room-endpoint').fill(roomOrigin)
    await page.locator('#room-id').fill(ROOM)
    await page.locator('#session-token').fill(bearer)
    await page.getByRole('button', { name: 'Join room', exact: true }).click()
    await page.waitForFunction(rev => document.querySelector('#world')?.dataset.roomRevision === String(rev), revision)
    assert.equal(await page.locator('#session-token').inputValue(), '')
    assert.equal(await page.locator('#room-title').textContent(), 'Shared threshold')
    assert.equal(await page.locator('#world').getAttribute('data-room-objects'), '1')
    assert.equal(await page.locator('#world').getAttribute('data-character-previews'), '1')
    if (bearer === 'mock.jwt.owner') await page.locator('#art-sorter:not([hidden])').waitFor({ state: 'attached' })
    else assert.equal(await page.locator('#art-sorter').evaluate(button => button.hidden), true)
    assert.equal(await page.locator('#connection').isVisible(), false, 'the sign-in screen makes way once somebody is in')
    await show(page, '#account-panel', false)
  }

  browser = await chromium.launch({
    env: { ...process.env, HOME: scratch },
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  if (process.argv.includes('--shared-listening')) {
    assert.ok(process.env.HOLODECK_IWER_BUNDLE, 'Missing test-only IWER bundle')
    const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
    await listenTogether(browser, { key, cert, origin, scratch, bundle, shots: process.env.HOLODECK_SCREENSHOT_DIR })
    return
  }
  // The laboratory by itself, in a few minutes: on the page, and in an emulated Quest 2.
  if (process.argv.includes('--alchemy-lab')) {
    assert.ok(process.env.HOLODECK_IWER_BUNDLE, 'Missing test-only IWER bundle')
    await alchemyLabAlone(browser, { origin, bundle: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8'), shots: process.env.HOLODECK_SCREENSHOT_DIR })
    return
  }
  // And the captain's bridge by itself.
  if (process.argv.includes('--space-princess')) {
    assert.ok(process.env.HOLODECK_IWER_BUNDLE, 'Missing test-only IWER bundle')
    await spacePrincessAlone(browser, { origin, bundle: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8'), shots: process.env.HOLODECK_SCREENSHOT_DIR })
    return
  }
  if (portableTest) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await context.route('**/*', route => [origin, roomOrigin].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
    if (process.env.HOLODECK_IWER_BUNDLE) {
      const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
      await context.addInitScript({ content: bundle + `
        ;(() => {
          const device = new IWER.XRDevice(IWER.metaQuest2)
          device.stereoEnabled = true
          device.installRuntime({ forceInstall: true })
          window.__holodeckTestDevice = device
          const request = navigator.xr.requestSession.bind(navigator.xr)
          navigator.xr.requestSession = async (...args) => {
            const session = await request(...args)
            if (args[0] === 'immersive-vr') window.__holodeckTestSession = session
            return session
          }
        })()
      ` })
    }
    const guest = await context.newPage()
    await guest.goto(origin + '/?start=hall', { waitUntil: 'load' })
    await tap(guest, '#guest-media-open')
    await guest.locator('#guest-media').getByRole('button', { name: 'Classic Shuffle' }).click()
    await guest.waitForFunction(() => document.querySelector('#guest-media-film')?.currentTime > .05)
    assert.equal(await guest.locator('#media-browser-open').isVisible(), false)
    assert.equal(await guest.locator('#world').getAttribute('data-portable-player'), null)
    assert.equal(await guest.locator('#world').getAttribute('data-pocket-clip'), null)
    assert.equal(await guest.evaluate(() => JSON.parse(document.querySelector('#world').dataset.tabletMedia ?? '{}').keys?.portable), undefined)
    await guest.close()
    console.log('PASS signed-out Classic Shuffle does not provide a private catalog or Pocket screen')
    const page = await context.newPage()
    await page.goto(origin + '/?start=hall', { waitUntil: 'load' })
    await page.waitForFunction(() => !!document.querySelector('#room-endpoint')?.value)
    await joinRoom(page, 'mock.jwt.owner')
    await tablet(page, true)
    await tap(page, '#media-browser-open')
    await page.locator('.media-browser__tab', { hasText: 'Video' }).click()
    await page.locator('#media-browser-grid .media-tile--video').first().click()
    const video = page.locator('#shared-media-video')
    await page.waitForFunction(() => document.querySelector('#shared-media-video')?.videoWidth > 0)
    await video.evaluate(video => { video.pause(); video.currentTime = .5 })
    if (await page.locator('#media-browser-close').isVisible()) await page.locator('#media-browser-close').click()
    await press(page, await openTab(page, 'library-player'))
    await page.waitForFunction(() => !!JSON.parse(document.querySelector('#world').dataset.tabletMedia ?? '{}').keys?.portable)
    const place = await page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.tabletMedia ?? '{}').keys?.portable)
    assert.ok(place, 'authorized media exposes the Pocket screen action')
    const [x, y, width, height] = place
    const before = await video.evaluate(video => ({ source: video.src, time: video.currentTime, muted: video.muted, amount: document.querySelectorAll('video').length }))
    await press(page, { x, y, width, height })
    await page.waitForFunction(() => document.querySelector('#world').dataset.portablePlayer === 'mirror')
    assert.deepEqual(await video.evaluate(video => ({ source: video.src, time: video.currentTime, muted: video.muted, amount: document.querySelectorAll('video').length })), before,
      'a mirror did not change the main media session, decoder count or audio')
    await press(page, { x, y, width, height })
    await page.waitForFunction(() => !document.querySelector('#world').dataset.portablePlayer)
    console.log('PASS real tablet pocket mirror uses the existing media, then stows cleanly')
    const pocketKey = async (id) => {
      await page.waitForFunction(key => !!JSON.parse(document.querySelector('#world').dataset.tabletMedia ?? '{}').keys?.[key], id)
      const [x, y, width, height] = await page.evaluate(key => JSON.parse(document.querySelector('#world').dataset.tabletMedia).keys[key], id)
      await press(page, { x, y, width, height })
    }
    if (testPocketClip) {
      await page.evaluate(() => {
        const create = document.createElement.bind(document)
        document.createElement = (tag, ...args) => {
          const element = create(tag, ...args)
          if (tag === 'video') (window.__pocketFixtureVideos ??= []).push(element)
          return element
        }
      })
      await pocketKey('pocket-choose')
      await page.waitForFunction(() => document.querySelector('#world').dataset.pocketClip === 'choose')
      await tap(page, '#media-browser-open')
      await page.locator('.media-browser__tab', { hasText: 'Video' }).click()
      await page.locator('#media-browser-grid .media-tile--video', { hasText: /Pocket Clip/i }).click()
      if (await page.locator('#media-browser-close').isVisible()) await page.locator('#media-browser-close').click()
      await page.waitForFunction(() => document.querySelector('#world').dataset.pocketClip === 'playing' &&
        document.querySelector('#world').dataset.portablePlayer === 'mirror')
      const clip = await page.evaluate(() => window.__pocketFixtureVideos.map(video => ({ mute: video.muted, src: video.src })).filter(row => row.src.includes('/media/playback/')))
      assert.equal(clip.length, 1, 'exactly one independent supplemental decoder')
      assert.equal(clip[0].mute, true)
      assert.notEqual(clip[0].src, before.source)
      assert.deepEqual(await video.evaluate(video => ({ source: video.src, time: video.currentTime, muted: video.muted, amount: document.querySelectorAll('video').length })), before,
        'Pocket playback does not use or change the primary video')
      await pocketKey('pocket-toggle')
      await page.waitForFunction(() => document.querySelector('#world').dataset.pocketClip === 'paused')
      await pocketKey('pocket-toggle')
      await page.waitForFunction(() => document.querySelector('#world').dataset.pocketClip === 'playing')
      const revoked = page.waitForResponse(response => response.url() === clip[0].src + '/revoke' && response.ok())
      await pocketKey('pocket-stop')
      await revoked
      await page.waitForFunction(() => !document.querySelector('#world').dataset.pocketClip && !document.querySelector('#world').dataset.portablePlayer)
      console.log('PASS chosen Pocket clip starts muted, pauses, resumes, and revokes without changing main playback')
    }
    if (process.env.HOLODECK_IWER_BUNDLE) {
      await page.waitForFunction(() => !document.querySelector('#enter')?.disabled)
      await page.locator('#enter').click()
      await page.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Exit VR')
      await page.evaluate(() => {
        const device = window.__holodeckTestDevice, { x, y, z } = device.position
        device.quaternion.set(0, 0, 0, 1)
        device.controllers.left.position.set(x - .15, y - .35, z - .35)
        device.controllers.right.position.set(x + .35, y - .30, z - .20)
      })
      assert.equal(await stickTwice(page), 'left')
      if (await pageOf(page) !== 'library-player') await pullMediaInXR(page, 'right', 'tab')
      await pullMediaInXR(page, 'right', 'portable')
      await page.waitForFunction(() => document.querySelector('#world').dataset.portablePlayer === 'mirror')
      await page.evaluate(async () => {
        const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, { x, y, z } = device.position
        const hand = device.controllers.right
        hand.position.set(x + .30, y - .21, z - .74); hand.quaternion.set(0, 0, 0, 1)
        for (let i = 0; i < 4; i++) await new Promise(resolve => session.requestAnimationFrame(resolve))
        hand.updateButtonValue('squeeze', 1)
      })
      await page.waitForFunction(() => document.querySelector('#world').dataset.portablePlayer === 'held')
      await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('squeeze', 0))
      await page.waitForFunction(() => !document.querySelector('#world').dataset.portablePlayer)
      await page.evaluate(() => window.__holodeckTestSession.end())
      console.log('PASS emulated free controller takes and releases the pocket mirror')
    }
    await tap(page, '#media-browser-open')
    const mature = page.locator('#media-mature-toggle')
    const matureCategory = page.getByRole('button', { name: 'Mature', exact: true })
    const privateFilm = page.locator('#media-browser-grid .media-tile--folder', { hasText: 'Private mature film' })
    assert.equal(await matureCategory.count(), 0)
    await mature.click()
    await matureCategory.click()
    await privateFilm.click()
    await page.locator('#media-browser-grid .media-tile--video').first().click()
    await page.waitForFunction(() => document.querySelector('#shared-media-video')?.videoWidth > 0)
    if (await page.locator('#media-browser-close').isVisible()) await page.locator('#media-browser-close').click()
    await tablet(page, true)
    await press(page, await openTab(page, 'library-player'))
    await page.waitForFunction(() => !!JSON.parse(document.querySelector('#world').dataset.tabletMedia ?? '{}').keys?.portable)
    const maturePlace = await page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.tabletMedia).keys.portable)
    await press(page, { x: maturePlace[0], y: maturePlace[1], width: maturePlace[2], height: maturePlace[3] })
    await page.waitForFunction(() => document.querySelector('#world').dataset.portablePlayer === 'mirror')
    await tap(page, '#media-browser-open')
    await mature.click()
    await page.waitForFunction(() => !document.querySelector('#world').dataset.portablePlayer &&
      !JSON.parse(document.querySelector('#world').dataset.tabletMedia ?? '{}').keys?.portable)
    if (testPocketClip) {
      await mature.click()
      await page.locator('#media-browser-close').click()
      await pocketKey('pocket-choose')
      await tap(page, '#media-browser-open')
      await page.locator('.media-browser__tab', { hasText: 'Private mature film' }).click()
      // One eligible video library in Mature while picking a Pocket clip.
      await page.locator('#media-browser-grid .media-tile--video').first().click()
      await page.waitForFunction(() => document.querySelector('#world').dataset.pocketClip === 'playing')
      const href = await page.evaluate(() => window.__pocketFixtureVideos.at(-1).src)
      const revokeMature = page.waitForResponse(response => response.url() === href + '/revoke' && response.ok())
      if (!await mature.isVisible()) await tap(page, '#media-browser-open')
      await mature.click()
      await revokeMature
      await page.waitForFunction(() => !document.querySelector('#world').dataset.pocketClip && !document.querySelector('#world').dataset.portablePlayer)
      console.log('PASS disabling Mature immediately stows and revokes the supplemental clip')
    }
    await page.close()
    const viewer = await context.newPage()
    await viewer.goto(origin + '/?start=hall', { waitUntil: 'load' })
    await viewer.waitForFunction(() => !!document.querySelector('#room-endpoint')?.value)
    await joinRoom(viewer, 'mock.jwt.viewer')
    await tap(viewer, '#media-browser-open')
    await viewer.locator('.media-browser__tab', { hasText: 'Video' }).waitFor()
    const viewerMature = viewer.locator('#media-mature-toggle')
    assert.equal(await viewerMature.isVisible(), false)
    assert.equal(await viewer.getByRole('button', { name: 'Mature', exact: true }).count(), 0)
    console.log('PASS Mature Pocket screen follows the current owner toggle; viewer cannot select the private film')
    return
  }
  if (process.argv.includes('--asset-gallery')) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()
    await page.goto(origin + '/?start=hall', { waitUntil: 'load' })
    // Let the app initialize its default endpoint before the fixture replaces it.
    await page.waitForFunction(() => !!document.querySelector('#room-endpoint')?.value)
    await joinRoom(page, 'mock.jwt.owner')
    await tablet(page, true)
    await press(page, await openTab(page, 'items'))
    const assets = { x: 530, y: 476 }
    // Authorization/first page can finish just after the room snapshot.
    for (let i = 0; i < 10 && await pageOf(page) !== 'assets'; i++) {
      await press(page, assets)
      await page.waitForTimeout(150)
    }
    assert.equal(await pageOf(page), 'assets')
    assert.equal(meshReads.includes(76), false, 'later pages must not preload')
    const next = { x: 710, y: 316 }
    for (let i = 0; i < 10 && !meshReads.includes(76); i++) {
      await press(page, next)
      await page.waitForTimeout(150)
    }
    assert.equal(meshReads.includes(76), true, 'the real tablet reaches page 2')
    await press(page, { x: 482, y: 318 })
    await press(page, { x: 330, y: 390 })
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '2')
    console.log('PASS tablet Assets places the selected model from page 2')
    return
  }
  // The bar takes less of a window than the page round it did: this one has a picture of the size that these checks have always walked, and aimed, in.
  const context = await browser.newContext({ viewport: { width: 1280, height: 630 } })
  await tabletAway(context)
  // Use the same signed-out entry point a phone or desktop viewer sees.
  const guest = await context.newPage()
  await guest.setViewportSize({ width: 390, height: 844 })
  await guest.goto(origin + '/?start=hall', { waitUntil: 'load' })
  await tap(guest, '#guest-media-open')
  const guestDialog = guest.locator('#guest-media')
  const listing = guestDialog.locator('li', { hasText: 'Listing only' })
  await listing.waitFor()
  assert.equal(await listing.getByRole('button').count(), 0)
  assert.match(await listing.textContent(), /Browse only/)
  assert.equal(await guest.locator('#media-browser-open').isVisible(), false)
  await guestDialog.getByRole('button', { name: 'View art' }).click()
  await guest.waitForFunction(() => document.querySelector('#guest-media-art')?.naturalWidth > 0)
  await guestDialog.getByRole('button', { name: 'Classic Shuffle' }).click()
  const activeFilm = guest.locator('#guest-media-film')
  await guest.waitForFunction(() => document.querySelector('#guest-media-film')?.currentTime > .05)
  const firstFilm = await activeFilm.getAttribute('src')
  await guestDialog.getByRole('button', { name: 'Classic Shuffle' }).click()
  await guest.waitForFunction(first => document.querySelector('#guest-media-film')?.getAttribute('src') !== first &&
    document.querySelector('#guest-media-film')?.currentTime > .05, firstFilm)
  await guestDialog.getByRole('button', { name: 'Stop' }).click()
  await activeFilm.waitFor({ state: 'hidden' })
  // Everybody else starts in the city; the rest of this script begins in the hall that was the start before it.
  await guest.goto(origin, { waitUntil: 'load' })
  await guest.waitForFunction(() => document.querySelector('#world')?.dataset.superfamous === 'built', undefined, { timeout: 60000 })
  await guest.locator('#room-opening').waitFor({ state: 'hidden' })
  assert.equal(await guest.locator('#world').getAttribute('data-zone'), 'superfamous')
  console.log('PASS the Holodeck starts in the city, standing after ' + Math.round(await guest.evaluate(() => performance.now()) / 100) / 10 + ' s')
  await guest.close()
  console.log('PASS signed-out guest catalog, browse-only title, public art and Classic Shuffle')
  // The instruments page with a pretend drum kit plugged in: a hit shows there and reaches the same account's headset.
  const gearContext = await browser.newContext()
  const gear = await gearContext.newPage()
  const gearErrors = []
  gear.on('pageerror', error => gearErrors.push(error.message))
  await gear.addInitScript(service => {
    localStorage.setItem('holodeck:room-endpoint', service)
    localStorage.setItem('holodeck:kr-session', 'mockmock.session1.viewer01')
    window.__kit = { name: 'TD-17', manufacturer: 'Roland', state: 'connected', onmidimessage: null }
    navigator.requestMIDIAccess = async () => ({ inputs: new Map([['kit', window.__kit]]), onstatechange: null })
  }, roomOrigin)
  await gear.goto(origin + '/gear.html', { waitUntil: 'load' })
  if (await gear.locator('#ask').isVisible()) await gear.locator('#ask').click()
  await gear.locator('#plugged.good').waitFor()
  await gear.locator('#sign.good').waitFor()
  const headset = new WebSocket(roomOrigin.replace('https:', 'wss:') + '/band/live', { origin, ca: cert }), struck = []
  headset.on('message', raw => struck.push(JSON.parse(raw.toString())))
  await once(headset, 'open')
  headset.send(JSON.stringify({ type: 'join', role: 'stage', bearer: 'mock.jwt.viewer' }))
  await gear.locator('#stage.good').waitFor()
  await gear.evaluate(() => window.__kit.onmidimessage({ data: new Uint8Array([0x99, 38, 100]), timeStamp: performance.now() }))
  assert.equal(await gear.locator('#kit span').count(), 1)
  for (let i = 0; i < 100 && !struck.some(m => m.type === 'gear'); i++) await gear.waitForTimeout(20)
  assert.equal(struck.find(m => m.type === 'gear')?.events[0].note, 38)
  assert.equal(struck.find(m => m.type === 'has')?.has.drums, true)
  // Its ear for the ukulele opens on the browser's pretend microphone.
  await gear.locator('#uke-ask').click()
  await gear.locator('#uke.good').waitFor()
  for (let i = 0; i < 100 && !struck.some(m => m.has?.uke); i++) await gear.waitForTimeout(20)
  assert.ok(struck.some(m => m.has?.uke))
  assert.deepEqual(gearErrors, [])
  headset.close()
  await gearContext.close()
  console.log('PASS the instruments page hears a pretend kit and passes its hit to the account\'s headset')
  // Isolated authoring renderer, not a shared room or an XR acceptance claim.
  // Exercise the native lock in an unarmed desktop room, not while a
  // preceding game or tool holds the shared canvas input.
  // Playwright's separate headless shell can leave native pointer lock without
  // a grant or error event. Exercise this native feature in full Chromium.
  const mouseBrowser = await chromium.launch({
    channel: 'chromium',
    env: { ...process.env, HOME: scratch },
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  try {
    const mouseLook = await mouseBrowser.newPage({ viewport: { width: 1250, height: 850 } })
    await mouseLook.goto(origin + '/?start=hall')
    await mouseLook.bringToFront()
    const canvas = mouseLook.locator('#world')
    await mouseLook.waitForFunction(() => {
      const world = document.querySelector('#world')
      return document.hasFocus() && world?.dataset.zone === 'hub' && world.dataset.renderedFrames === '10'
    })
    const box = await canvas.boundingBox()
    const cx = box.x + box.width * .5, cy = box.y + box.height * .5
    assert.ok(await mouseLook.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'world', [cx, cy]))
    await canvas.evaluate(world => {
      const native = world.requestPointerLock.bind(world)
      const probe = window.__lookLockProbe = { attempts: 0, before: false, outcome: '' }
      const deny = () => { if (probe.attempts && !probe.outcome) probe.outcome = 'denied' }
      document.addEventListener('pointerlockerror', deny)
      document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement === world) probe.outcome = 'granted'
      })
      world.requestPointerLock = (...args) => {
        probe.before = document.pointerLockElement !== null
        probe.attempts++
        try { const result = native(...args); result?.catch(deny); return result } catch (error) { deny(); throw error }
      }
    })
    const yaw = Number(await canvas.getAttribute('data-camera-yaw'))
    await mouseLook.mouse.move(cx, cy)
    await mouseLook.mouse.down()
    let outcome
    try {
      assert.equal(await mouseLook.evaluate(() => window.__lookLockProbe.attempts), 0, 'a press alone does not request lock')
      await mouseLook.mouse.move(cx + 35, cy, { steps: 4 })
      await until(mouseLook, 'a native pointer-lock request after the drag threshold', () => window.__lookLockProbe.attempts === 1)
      await until(mouseLook, 'the browser grants or refuses the pending pointer lock', () => !!window.__lookLockProbe.outcome)
      const probe = await mouseLook.evaluate(() => ({ ...window.__lookLockProbe, locked: document.pointerLockElement?.id }))
      assert.equal(probe.attempts, 1, 'the real drag requests native pointer lock once')
      assert.equal(probe.before, false)
      outcome = probe.outcome
      assert.equal(probe.locked, outcome === 'granted' ? 'world' : undefined)
      await mouseLook.waitForFunction(before => {
        const a = Number(document.querySelector('#world').dataset.cameraYaw) - before
        return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > .002
      }, yaw)
    } finally { await mouseLook.mouse.up() }
    await mouseLook.waitForFunction(() => document.pointerLockElement === null)
    console.log('PASS desktop drag turns; native lock ' + (outcome === 'granted' ? 'locks and releases' : 'was refused by the browser, unlocked drag remains usable'))
  } finally { await mouseBrowser.close() }
  await verifyArcade(context, origin)
  const preview = await context.newPage()
  const previewErrors = []
  preview.on('pageerror', error => previewErrors.push(error.message))
  await preview.goto(origin + '/?preview=nexus', { waitUntil: 'load' })
  const hub = preview.locator('#hub-world')
  await preview.waitForFunction(() => Number(document.querySelector('#hub-world')?.dataset.hubFrames) >= 3)
  assert.equal(await hub.getAttribute('data-hub-style'), 'storybook-cottage')
  assert.equal(await hub.getAttribute('data-hub-anchors'), '8')
  const cottageImage = await hub.screenshot()
  for (const id of ['kind-robots-nexus', 'cyberpunk-operations', 'storybook-cottage']) {
    await preview.locator('#hub-style').selectOption(id)
    await preview.waitForFunction(style => {
      const d = document.querySelector('#hub-world')?.dataset
      return d?.hubStyle === style && Number(d.hubFrames) >= 3
    }, id)
    assert.equal(await hub.getAttribute('data-hub-anchors'), '8')
    assert.ok(Number(await hub.getAttribute('data-hub-tiles')) > 0)
    if (id !== 'storybook-cottage') assert.notDeepEqual(await hub.screenshot(), cottageImage)
  }
  await preview.locator('#hub-station').selectOption('seated-screen')
  assert.equal(await hub.getAttribute('data-hub-station'), 'seated-screen')
  await preview.locator('#hub-overview').click()
  assert.equal(await hub.getAttribute('data-hub-station'), 'overview')
  assert.equal(await preview.locator('#join-room').count(), 0)
  assert.deepEqual(previewErrors, [])
  await preview.close()
  await verifyTarot(context, origin)
  await verifySpaceCouch(context, origin)
  sister = { slug: 'serendipity', name: 'Serendipity', editable: true, version: 1, revision: 0, appearance: COMPANION_DEFAULTS.serendipity }
  await verifyAvatarWardrobe(browser, origin, joinRoom, () => ownerAvatar, () => sister)
  sister = null
  ownerAvatar = { version: 1, revision: 0, appearance: initialAvatar }
  const page = await context.newPage()
  // A room's Blender-built set is fetched when someone comes near it: here none can be, and its plain room stands instead.
  await page.route('https://raw.githubusercontent.com/**', route => route.abort())
  await watchRoomStatus(page, 'desktop')
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let releaseRenderer
  const rendererGate = new Promise(resolve => { releaseRenderer = resolve })
  await page.route('**/assets/main-*.js', async route => {
    await rendererGate
    await route.continue()
  })
  try {
    const rendererRequested = page.waitForRequest('**/assets/main-*.js')
    await Promise.all([page.goto(origin + '/?start=hall', { waitUntil: 'domcontentloaded' }), rendererRequested])
    await page.locator('#room-opening').waitFor({ state: 'visible' })
    assert.match(await page.locator('#room-opening-status').innerText(), /Opening the 3D room/)
    assert.equal(await page.locator('#world').getAttribute('data-rendered-frames'), null)
    assert.equal(await page.locator('#wardrobe-open').isDisabled(), true)
  } finally { releaseRenderer() }
  await page.locator('#room-opening').waitFor({ state: 'hidden' })
  assert.ok(Number(await page.locator('#world').getAttribute('data-rendered-frames')) >= 1)
  assert.equal(await page.locator('#wardrobe-open').isEnabled(), true)
  console.log('PASS launch doorway paints before renderer and clears after first frame')
  const nativeAudio = await page.evaluate(async ({ roomOrigin, track }) => {
    const response = await fetch(roomOrigin + '/media/libraries/music/items/' + track + '/playback', {
      method: 'POST', credentials: 'include', headers: { Authorization: 'Bearer mock.jwt.owner' },
    })
    if (response.status !== 201) throw Error('Playback session unavailable')
    const session = await response.json()
    const audio = document.createElement('audio')
    audio.crossOrigin = 'use-credentials'
    audio.preload = 'auto'
    document.body.append(audio)
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Media metadata timed out')), 10000)
        audio.onloadedmetadata = () => { clearTimeout(timer); resolve() }
        audio.onerror = () => { clearTimeout(timer); reject(Error('Native media failed')) }
        audio.src = roomOrigin + session.path
      })
      const duration = audio.duration
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Media seek timed out')), 10000)
        audio.onseeked = () => { clearTimeout(timer); resolve() }
        audio.currentTime = 1
      })
      const seek = audio.currentTime
      return { duration, seek }
    } finally {
      audio.removeAttribute('src'); audio.load(); audio.remove()
      await fetch(roomOrigin + session.path + '/revoke', { method: 'POST', credentials: 'include',
        headers: { Authorization: 'Bearer mock.jwt.owner' } })
    }
  }, { roomOrigin, track })
  assert.equal(nativeAudio.duration, 6)
  assert.equal(nativeAudio.seek, 1)
  assert.equal(await page.evaluate(() => window.isSecureContext), true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10')
  assert.match(await page.locator('#status').textContent(), /Local scene/)
  await page.waitForFunction(() => /desktop is available|desktop remains available/.test(document.querySelector('#xr-status')?.textContent ?? ''))
  assert.equal(await page.locator('#enter').isDisabled(), true)
  // Living sky (t-105): the shader compiles in this browser and the one-press off restores the flat colour.
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.skyReady === 'true' &&
    document.querySelector('#world')?.dataset.sky === 'day', undefined, { timeout: 20000 })
  await page.locator('#sky-enabled').evaluate(button => button.click())
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.sky === 'off')
  await page.locator('#sky-enabled').evaluate(button => button.click())
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.sky === 'day')
  // The Resonance Engine hears the music player in a real browser, both ears of it, and names the note of a synthetic A.
  await page.locator('#music-audio').evaluate(audio => {
    const rate = 22050, count = rate * 4, view = new DataView(new ArrayBuffer(44 + count * 2))
    const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
    text(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true)
    view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true)
    view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, count * 2, true)
    for (let i = 0; i < count; i++) view.setInt16(44 + i * 2, 9000 * (Math.sin(2 * Math.PI * 440 * i / rate) + 0.4 * Math.sin(2 * Math.PI * 880 * i / rate)), true)
    window.testTone = { url: URL.createObjectURL(new Blob([view], { type: 'audio/wav' })), volume: audio.volume, muted: audio.muted }
    audio.src = window.testTone.url; audio.loop = true; audio.muted = false; audio.volume = 0.5
    return audio.play()
  })
  try {
    await page.waitForFunction(() => { const world = document.querySelector('#world'); return world?.dataset.skyListening === 'music' && world.dataset.skyNote === 'A' }, undefined, { timeout: 30000 })
  } catch (error) {
    console.error('Resonance diagnostic', await page.evaluate(() => { const { skyListening, skyNote, skyReactive } = document.querySelector('#world').dataset, audio = document.querySelector('#music-audio')
      return { skyListening, skyNote, skyReactive, time: audio.currentTime, paused: audio.paused, capture: typeof audio.captureStream, status: document.querySelector('#sky-status')?.textContent } }))
    throw error
  }
  await page.locator('#music-audio').evaluate(audio => {
    audio.pause(); audio.loop = false; audio.removeAttribute('src'); audio.load(); audio.volume = window.testTone.volume; audio.muted = window.testTone.muted
    URL.revokeObjectURL(window.testTone.url); delete window.testTone
  })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.skyListening === 'none')
  const canvas = page.locator('#world')
  const shots = process.env.HOLODECK_SCREENSHOT_DIR
  await layoutOfThePage(page, shots)
  await tablet(page, true); await musicEffects(page, button => speedOnThePage(page, button)); await tablet(page, false); await motionLight(page)
  await playWithToys(page)
  // Stowing the tablet changes the CSS viewport without a window resize.
  // Picking must use a render buffer with the same aspect as the canvas.
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#world')
    return canvas.clientHeight > 0 &&
      Math.abs(canvas.width * canvas.clientHeight - canvas.height * canvas.clientWidth) <=
        2 * Math.max(canvas.clientWidth, canvas.clientHeight)
  })
  // Click the actual in-world dressing mirror from the arrival pose. The
  // Babylon UniversalCamera default vertical field of view is 0.8 radians.
  const bounds = await canvas.boundingBox()
  const focal = bounds.height / (2 * Math.tan(.4))
  await canvas.click({ position: { x: bounds.width / 2 - 2.21 / 4.9 * focal, y: bounds.height / 2 + .2 / 4.9 * focal } })
  await page.locator('#wardrobe-dialog').waitFor({ state: 'visible' })
  await page.locator('#wardrobe-close').click()
  await show(page, '#flat-settings')
  const initial = await canvas.screenshot()
  assert.ok(initial.length > 1000, 'Rendered canvas must not be empty')
  await page.locator('#tool-look').selectOption('monochrome')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.visualLook === 'monochrome')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const graded = await canvas.screenshot()
  assert.notDeepEqual(graded, initial, 'Local visual style should change rendered pixels')
  await page.locator('#tool-look').selectOption('original')
  assert.equal(await canvas.getAttribute('data-visual-look'), 'original')
  await show(page, '#flat-settings', false)
  await canvas.click()
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(z => Number(document.querySelector('#world')?.dataset.cameraZ) > z, HUB_SPAWN.position[2] + 0.3)
  } finally {
    await page.keyboard.up('w')
  }
  const moved = await canvas.screenshot()
  assert.notDeepEqual(moved, initial, 'Movement should change the rendered scene')
  await tap(page, '#reset')
  await page.waitForFunction(z => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) - z) < 0.08, HUB_SPAWN.position[2])
  assert.equal(await canvas.getAttribute('data-zone'), 'hub')
  await playByGamepad(page)
  // The Media Room's, Cube World's, the Band Stage's and Slime City's doorways stand open, so the hall has four membranes fewer than it has rooms.
  assert.equal(await canvas.getAttribute('data-hub-portals'), '8')
  // The Band Stage stands open behind the spawn: walking backwards through the doorway enters it.
  assert.equal(await canvas.getAttribute('data-band-stage'), 'ready')
  await page.keyboard.down('s')
  try {
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'band-stage', undefined, { timeout: 10000 })
  } finally {
    await page.keyboard.up('s')
  }
  await tap(page, '#reset')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub')
  // Superfamous (t-053): from the dock to its middle, one fireball, up on the jetpack, into Rush Hour and out of it, and back.
  assert.equal(await canvas.getAttribute('data-superfamous'), 'ready', 'the city is not built before the first visit')
  await goTo(page, 'city')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.superfamous === 'built', undefined, { timeout: 60000 })
  assert.equal(await canvas.getAttribute('data-zone'), 'superfamous')
  assert.equal(await canvas.getAttribute('data-superfamous-found'), '0')
  // From the ground and straight up the avenue: higher up is a ring of signs, and a click on one of those goes there.
  const view = await canvas.boundingBox()
  await canvas.click({ position: { x: view.width / 2, y: view.height / 2 + 30 } })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.superfamousCasts === '1', undefined, { timeout: 10000 })
  await canvas.focus()
  await page.keyboard.down('Space')
  try {
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.superfamousAt?.split(',')[1]) > 3, undefined, { timeout: 30000 })
  } finally { await page.keyboard.up('Space') }
  if (shots) await page.screenshot({ path: join(shots, 'holodeck-superfamous.png') })
  await page.keyboard.press('r')
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.superfamousMetres) > 3, undefined, { timeout: 30000 })
  if (shots) await page.screenshot({ path: join(shots, 'holodeck-superfamous-rush.png') })
  await page.keyboard.press('p')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.superfamousRush === 'over', undefined, { timeout: 10000 })
  await flyByGamepad(page)
  await packTheCouch(page)
  await walkTheTown(page, shots)
  await playWizBattle(page, shots)
  await walkTheWasteland(page, shots)
  await swimTheSanctuary(page, shots)
  await anEveningAtTheTheatre(page, shots)
  await nightAtTheClub(page, shots)
  await walkTheGlen(page, shots)
  await eveningAtTheBeach(page, shots)
  await goTo(page, 'constellation-garden')
  await page.waitForFunction(() => { const {zone, effectWorld, studioLayers} = document.querySelector('#world').dataset; return zone === 'constellation-garden' && effectWorld === zone && studioLayers === '3' })
  if (shots) await page.screenshot({ path: shots + '/holodeck-constellation-garden.png' })
  await goTo(page, 'hall')
  await page.waitForFunction(() => { const {zone, studioLayers} = document.querySelector('#world').dataset; return zone === 'hub' && studioLayers === '0' })
  await findTheWay(page, shots)
  // Finders Keepers: a field of its own, a memo up and its first room filled, and back to where one stood.
  await goTo(page, 'finders-keepers')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.huntPage === 'memo', undefined, { timeout: 30000 })
  assert.equal(await canvas.getAttribute('data-hunt-found'), '0/1')
  if (shots) await page.screenshot({ path: join(shots, 'holodeck-finders-keepers.png') })
  await page.locator('#go-back').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'superfamous', undefined, { timeout: 10000 })
  await downThePlughole(page, shots)
  await goTo(page, 'hall')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub', undefined, { timeout: 10000 })
  await workAShift(page, shots)
  await brewOnThePage(page, shots)
  await tap(page, '#reset')
  // The Infinite Gallery (t-032): its own destination, built on the first visit, with the
  // default 36-screen Wall of Wonders and a lectern board that a click works.
  assert.equal(await canvas.getAttribute('data-infinite-gallery'), 'ready')
  assert.equal(await canvas.getAttribute('data-gallery-screens'), null, 'no screens are built before the first visit')
  // The way in is inside the hall (owner direction 2026-12-21): walk from the spawn, round the core, into the gallery's gate.
  // Short taps up to each corner, one frame to begin with, so a slow runner's long frames cannot carry the walk
  // past it; where one frame hardly moves, the taps lengthen until they do.
  const frames = count => page.evaluate(count => new Promise(resolve => { const tick = () => count-- ? requestAnimationFrame(tick) : resolve(); tick() }), count)
  const settle = async axis => { for (let last = NaN, now; last !== (now = await canvas.getAttribute('data-camera-' + axis));) { last = now; await frames(3) } }
  const walkTo = async (axis, target, more, less) => {
    const at = async () => Number(await canvas.getAttribute('data-camera-' + axis))
    let hold = 1
    // Whoever has just let a key go is still gliding: stand still before judging where that is.
    await settle(axis)
    for (let tap = 0; tap < 40; tap++) {
      const from = await at()
      if (Math.abs(from - target) < 0.5) return
      const key = from < target ? more : less
      await page.keyboard.down(key)
      await frames(hold)
      await page.keyboard.up(key)
      await settle(axis)
      const moved = Math.abs(await at() - from)
      hold = moved < 0.2 ? Math.min(12, hold * 2) : moved > 0.6 ? 1 : hold
    }
    assert.fail('Could not walk to ' + axis + ' ' + target + ', at ' + await at())
  }
  await canvas.focus()
  await rideTheCouchFlat(page)
  // Past the dressing mirror on the left, across in front of the core, then straight in. The mirror's frame is solid
  // up to 5.29 m from the spawn for someone 0.32 m round, and the core's pillar from 5.68, so aim between the two.
  await walkTo('z', HUB_SPAWN.position[2] + 5.48, 'w', 's')
  await walkTo('x', HUB.center[0] - 2.7, 'd', 'a')
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'infinite-gallery', undefined, { timeout: 15000 })
  } finally { await page.keyboard.up('w') }
  assert.equal(await canvas.getAttribute('data-hub-destination'), 'infinite-gallery')
  // Leaving steps back out of the gate; the dock's shortcut then arrives at rest, with the lectern board in view.
  await page.locator('#go-back').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub', undefined, { timeout: 10000 })
  await frames(3)
  assert.ok(Number(await canvas.getAttribute('data-camera-z')) > HUB.center[2] + 3, 'back in front of the gate, not at the spawn')
  // Slime City (t-052), west of the hall: its curtain opens for whoever comes near. None of the room's
  // files can be fetched here, so the plain room stands, with the game's table in it.
  assert.equal(JSON.parse(await canvas.getAttribute('data-slime-city')).open, 0)
  await tap(page, '#reset')
  await page.waitForFunction(z => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) - z) < 0.08, HUB_SPAWN.position[2])
  await canvas.focus()
  // Clear of the planter beside the start, then of the dressing mirror. The long stretches are walked without letting go.
  const stride = async (axis, sign, until, key) => {
    await canvas.focus()
    // A key that goes down while focus is still moving is let go again by the page.
    await frames(3)
    await page.keyboard.down(key)
    try { await page.waitForFunction(([axis, sign, until]) => Number(document.querySelector('#world').getAttribute('data-camera-' + axis)) * sign > until * sign, [axis, sign, until], { timeout: 15000 }) } finally { await page.keyboard.up(key) }
  }
  await stride('z', 1, HUB_SPAWN.position[2] + 1.6, 'w')
  await stride('x', -1, HUB.center[0] - 3.6, 'a')
  await walkTo('x', HUB.center[0] - 4.4, 'd', 'a')
  await stride('z', 1, HUB.center[2] - 1.4, 'w')
  await walkTo('z', HUB.center[2], 'w', 's')
  await page.keyboard.down('a')
  try {
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'slime-city', undefined, { timeout: 15000 })
  } finally { await page.keyboard.up('a') }
  await page.waitForFunction(() => { const room = JSON.parse(document.querySelector('#world').dataset.slimeCity); return room.set === 'plain' && room.inside && room.open === 1 }, undefined, { timeout: 15000 })
  console.log('PASS Slime City opens from the hall and stands without its files')
  await goTo(page, 'infinite-gallery')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'infinite-gallery', undefined, { timeout: 10000 })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryPlaced === '36', undefined, { timeout: 10000 })
  assert.equal(await canvas.getAttribute('data-gallery-screens'), '36')
  assert.equal(await canvas.getAttribute('data-gallery-placed'), '36')
  assert.equal(await canvas.getAttribute('data-gallery-unplaced'), '0')
  assert.equal(await page.locator('#go-back').textContent(), '← Leave the gallery')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.notDeepEqual(await canvas.screenshot(), initial, 'the gallery renders its own scene')
  // The gallery's board comes and goes with the tablet, which stands at the gallery's own page here. In a window this
  // wide and low the picture beside the tablet still has the shape that shows the board.
  assert.equal(await canvas.getAttribute('data-gallery-board-at'), 'away')
  await page.setViewportSize({ width: 1900, height: 560 })
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryBoard === 'drawn' && !!document.querySelector('#world')?.dataset.galleryNextPoint, undefined, { timeout: 10000 })
  assert.notEqual(await canvas.getAttribute('data-gallery-board-at'), 'away')
  assert.equal(await canvas.getAttribute('data-xr-tablet-page'), 'gallery-tablet')
  // The drawing viewport can change when the tablet is restored. Let the
  // renderer publish the board's screen-space target for that new viewport.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const [nextX, nextY] = (await canvas.getAttribute('data-gallery-next-point')).split(',').map(Number)
  await canvas.click({ position: { x: nextX, y: nextY } })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryLastAction === 'next', undefined, { timeout: 5000 })
  // Clicking a screen turns the tablet to that screen, with its frame lit, as pointing at it does in a headset.
  const [firstX, firstY] = (await canvas.getAttribute('data-gallery-screen-point')).split(',').map(Number)
  await canvas.click({ position: { x: firstX, y: firstY } })
  await page.waitForFunction(() => { const { galleryOutlined, galleryTabletScreen } = document.querySelector('#world').dataset; return galleryOutlined === 'giant-0' && galleryTabletScreen === 'giant-0' }, undefined, { timeout: 10000 })
  await press(page, { x: 32, y: 18, width: 130, height: 54 })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryTabletPage === 'home', undefined, { timeout: 10000 })
  await tablet(page, false)
  await page.setViewportSize({ width: 1280, height: 630 })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))))
  // A hundred screens from the desktop panel, then a few.
  // With the tablet away, clicking a screen opens the panel on that screen; it takes a program of its own and gives it back.
  const [screenX, screenY] = (await canvas.getAttribute('data-gallery-screen-point')).split(',').map(Number)
  await canvas.click({ position: { x: screenX, y: screenY } })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryOutlined === 'giant-0', undefined, { timeout: 10000 })
  assert.equal(await page.locator('#gallery-screen').inputValue(), 'giant-0')
  await page.locator('#gallery-screen-own').click()
  assert.match(await page.locator('#gallery-screen-status').textContent(), /^Its own program/)
  assert.match(await page.evaluate(() => localStorage.getItem('holodeck:gallery-config')), /"only-giant-0"/)
  await page.locator('#gallery-screen-follow').click()
  assert.match(await page.locator('#gallery-screen-status').textContent(), /^Follows Giant screens/)
  assert.match(await page.locator('#gallery-pick-wall').textContent(), /Join a private room/, 'nobody has joined yet, so there are no folders to choose')
  for (const [tier, count] of [['midsize', '4'], ['small', '32'], ['auxiliary', '63']]) await page.locator('#gallery-count-' + tier).fill(count)
  await page.locator('#gallery-apply-fleet').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryPlaced === '100', undefined, { timeout: 10000 }).catch(async error => {
    console.log('gallery panel:', await page.locator('#gallery-status').textContent(), await page.evaluate(() => ['giant', 'midsize', 'small', 'auxiliary'].map(t => document.querySelector('#gallery-count-' + t)?.value).join('/')), 'placed', await canvas.getAttribute('data-gallery-placed'))
    throw error
  })
  assert.equal(await canvas.getAttribute('data-gallery-unplaced'), '0')
  // A small fleet for the rest: the unit suite covers the Dreamscape at every size, and software rendering pays for each screen.
  for (const [tier, count] of [['midsize', '3'], ['small', '6'], ['auxiliary', '4']]) await page.locator('#gallery-count-' + tier).fill(count)
  await page.locator('#gallery-apply-fleet').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryPlaced === '14', undefined, { timeout: 10000 })
  // The Floating Dreamscape: no floor, a painted environment, a change of arrangement, and a click on a light to move.
  // Every arrangement and environment is covered by the unit suite; one of each here keeps the smoke short.
  const gallery = name => canvas.getAttribute('data-gallery-' + name)
  const galleryBecomes = (name, value) => page.waitForFunction(([name, value]) => document.querySelector('#world')?.dataset[name] === value, [name, value], { timeout: 30000 })
  // Every floor can be hidden (owner direction 2026-12-21), and the Dreamscape starts without one.
  assert.equal(await gallery('floor'), 'on')
  await page.locator('#gallery-floor').uncheck()
  assert.equal(await gallery('floor'), 'off')
  await page.locator('#gallery-floor').check()
  await page.locator('#gallery-layout').selectOption('floating-dreamscape')
  await galleryBecomes('galleryLayout', 'floating-dreamscape')
  assert.equal(await gallery('environment'), 'cosmic-void')
  assert.equal(await gallery('floor'), 'off')
  assert.equal(await gallery('placed'), '14')
  await galleryBecomes('galleryPanorama', 'ready')
  await page.locator('#gallery-arrangement').selectOption('spiral')
  await galleryBecomes('galleryArrangement', 'spiral')
  assert.equal(await gallery('unplaced'), '0')
  // The Infinite Museum: the whole fleet hangs in the first hall and the room behind the nearest door. Next room opens
  // another place with its own pictures up, the next floor is a storey higher, and the keys walk its floors.
  await page.locator('#gallery-layout').selectOption('infinite-museum')
  await galleryBecomes('galleryPlace', 'h0,0')
  assert.equal(await gallery('floor'), 'on')
  await galleryBecomes('galleryPlaced', '14')
  await page.locator('#gallery-next-floor').click()
  await galleryBecomes('galleryStorey', '2')
  await page.locator('#gallery-next-room').click()
  await page.waitForFunction(() => { const d = document.querySelector('#world').dataset; return d.galleryPlace !== 'h0,0' && d.galleryStorey === '2' && d.galleryVisited === '2' }, undefined, { timeout: 30000 })
  const strollFrom = await gallery('feet')
  await canvas.focus()
  await page.keyboard.down('s')
  await page.waitForFunction(from => { const [x, y, z] = document.querySelector('#world').dataset.galleryFeet.split(',').map(Number), [fx, fy, fz] = from.split(',').map(Number); return Math.hypot(x - fx, z - fz) > 0.3 && Math.abs(y - fy) < 0.01 }, strollFrom, { timeout: 15000 }).finally(() => page.keyboard.up('s'))
  await page.locator('#gallery-layout').selectOption('floating-dreamscape')
  await galleryBecomes('galleryArrangement', 'spiral')
  // Its own heading closes a panel; the picture grows, and publishes where things are in it anew.
  await page.locator('#gallery-panel > summary').click()
  await tablet(page, false)
  const [lightX, lightY] = (await gallery('perch-point')).split(',').map(Number)
  await canvas.click({ position: { x: lightX, y: lightY } })
  await galleryBecomes('galleryPerch', 'right')
  // The spot's name changes at once, the published camera position on the next frame.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  // Held keys only lean inside the ring: flight is off until it is chosen.
  const leanFrom = Number(await canvas.getAttribute('data-camera-z'))
  await canvas.focus()
  await page.keyboard.down('w')
  await page.evaluate(() => new Promise(resolve => { let frames = 8; const tick = () => --frames ? requestAnimationFrame(tick) : resolve(); requestAnimationFrame(tick) }))
  await page.keyboard.up('w')
  assert.ok(Math.abs(Number(await canvas.getAttribute('data-camera-z')) - leanFrom) < 1.8, 'standing still stays in the ring of light')
  await page.locator('#go-back').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub', undefined, { timeout: 10000 })
  assert.equal(await canvas.getAttribute('data-gallery-inside'), 'false')
  console.log('PASS desktop WebGL scene, camera motion/reset and unavailable-XR fallback')

  // Both first connection and reconnect exercise real browser TLS/WebSocket.
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await page.evaluate((url) => new Promise((resolve, reject) => {
      const ws = new window.WebSocket(url)
      const timer = setTimeout(() => { ws.close(); reject(new Error('Probe timeout')) }, 5000)
      ws.onopen = () => ws.send('holodeck-probe-v1')
      ws.onmessage = (event) => { clearTimeout(timer); ws.close(); resolve(event.data) }
      ws.onerror = () => { clearTimeout(timer); reject(new Error('Probe failed')) }
    }), endpoint)
    assert.equal(reply, 'holodeck-ack-v1')
  }
  const rejected = await new Promise((resolve, reject) => {
    const ws = new WebSocket(endpoint, { ca: cert, origin: 'https://invalid.example' })
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('Origin rejection timed out')) }, 5000)
    ws.on('unexpected-response', (_request, response) => {
      clearTimeout(timer)
      response.resume()
      ws.terminate()
      resolve(response.statusCode)
    })
    ws.on('open', () => { clearTimeout(timer); ws.terminate(); reject(new Error('Foreign origin accepted')) })
    ws.on('error', () => {})
  })
  assert.equal(rejected, 403)
  assert.deepEqual(errors, [])
  console.log('PASS trusted HTTPS/WSS round trip, reconnect and foreign-origin rejection')
  await page.locator('#cube-enter').evaluate(button => button.click())
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.destination === 'cube-world')
  assert.equal(await page.locator('#cube-panel').isVisible(), true)
  await page.locator('#cube-stance').selectOption('seated')
  await page.locator('#cube-height').selectOption('low')
  await page.locator('#cube-reduced').check()
  assert.equal(await page.locator('#cube-panel').getAttribute('data-effects'), 'reduced')
  assert.equal(await page.locator('#cube-mode option:disabled').count(), 1)
  await page.locator('#cube-toggle').click()
  assert.equal(await page.locator('#cube-panel').getAttribute('data-phase'), 'running')
  assert.equal(await page.locator('#cube-height').isDisabled(), true)
  await page.locator('#world').focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Space')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-shots'), '1')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-phase'), 'paused')
  await page.locator('#cube-restart').click()
  assert.equal(await page.locator('#cube-panel').getAttribute('data-phase'), 'ready')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-shots'), '0')
  await page.locator('#cube-mode').selectOption('carnage')
  await page.locator('#cube-difficulty').selectOption('relaxed')
  await page.locator('#cube-toggle').click()
  await page.waitForFunction(() => Number(document.querySelector('#cube-panel')?.dataset.enemies) > 0)
  assert.equal(await page.locator('#cube-panel').getAttribute('data-wave'), '1')
  assert.equal(await page.locator('#cube-movement').isDisabled(), true)
  assert.equal(await page.locator('#cube-panel').getAttribute('data-movement'), 'off')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-fragments'), '0')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-bolts'), '0')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-intercepts'), '0')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-boss-hp'), null)
  await page.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.blasters === '0')
  await page.locator('#world').focus()
  await page.keyboard.press('Space')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-shots'), '1')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-phase'), 'paused')
  await page.locator('#cube-mode').selectOption('sprint')
  assert.equal(await page.locator('#cube-server-check').isDisabled(), true)
  await page.locator('#cube-duration').selectOption('30')
  assert.match(await page.locator('#cube-result').textContent(), /30s/)
  await page.locator('#cube-toggle').click()
  assert.equal(await page.locator('#cube-duration').isDisabled(), true)
  await page.locator('#world').focus()
  await page.keyboard.press('Space')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-shots'), '1')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-phase'), 'paused')
  await page.locator('#cube-restart').click()
  assert.equal(await page.locator('#cube-panel').getAttribute('data-sprint-score'), '0')
  await page.locator('#cube-mode').selectOption('practice')
  await page.locator('#cube-enter').evaluate(button => button.click())
  assert.equal(await page.locator('#cube-panel').isVisible(), false)
  assert.equal(await page.locator('#world').getAttribute('data-destination'), 'launch-hub')
  await joinRoom(page, 'mock.jwt.owner')
  await askAFriendOver(page, browser, origin, roomOrigin, shots)
  await show(page, '#flat-settings')
  await page.locator('#tool-art-refresh').click()
  await page.locator('#tool-art-choice option[value="12"]').waitFor({ state: 'attached' })
  await page.locator('#tool-art-choice').selectOption('12')
  assert.match(await page.locator('#tool-art-status').textContent(), /Public sketches/)
  await page.locator('#tool-art-collections summary').click()
  await page.waitForFunction(() => document.querySelector('#tool-art-choice')?.options.length === 1)
  assert.equal(await page.locator('#tool-art-choice').inputValue(), '')
  await show(page, '#flat-settings', false)
  await show(page, '#manifestation-panel')
  await page.locator('#manifestation-refresh').click()
  await page.locator('#manifestation-choice option[value="storybook-cottage"]').waitFor({ state: 'attached' })
  await page.locator('#manifestation-choice').selectOption('storybook-cottage')
  await page.locator('#manifestation-inspect').click()
  await page.waitForFunction(() => document.querySelector('#manifestation-map')?.dataset.manifestation === 'storybook-cottage')
  const previewInstance = await page.locator('#manifestation-map').getAttribute('data-instance')
  assert.match(previewInstance, /^[0-9a-f]{32}$/)
  await page.locator('#manifestation-3d').click()
  await page.waitForFunction(() => Number(document.querySelector('#manifestation-world')?.dataset.previewFrames) >= 3)
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-layout'), savedLayout.id)
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-anchors'), '8')
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-obstacles'), String(savedLayout.obstacles.length))
  await page.locator('#manifestation-arrival').selectOption('workstation')
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-station'), 'workstation')
  await page.locator('#manifestation-arrival').selectOption('spawn')
  await page.locator('#manifestation-walk').click()
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-mode'),'walk')
  const walkStart = await page.locator('#manifestation-world').getAttribute('data-preview-walk-position')
  await page.locator('#manifestation-movement [data-preview-move="forward"]').click()
  assert.notEqual(await page.locator('#manifestation-world').getAttribute('data-preview-walk-position'), walkStart)
  await page.locator('#manifestation-arrival').selectOption('workstation')
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-mode'),'walk')
  await page.locator('#manifestation-overview').click()
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-mode'),'orbit')
  assert.equal(await page.locator('#manifestation-map').getAttribute('data-arrival'), 'workstation')
  assert.equal(await page.locator('#world').getAttribute('data-room-revision'), '1')
  await show(page, '#manifestation-panel', false)
  await page.waitForFunction(() => !document.querySelector('#manifestation-map')?.dataset.manifestation)
  assert.equal(await page.locator('#manifestation-map').isHidden(), true)
  assert.equal(await page.locator('#manifestation-map').getAttribute('data-instance'), null)
  assert.equal(await page.locator('#manifestation-world').isHidden(), true)
  assert.equal(await page.locator('#manifestation-world').getAttribute('data-preview-layout'), null)
  await show(page, '#manifestation-panel')
  await page.locator('#manifestation-inspect').click()
  await page.waitForFunction(() => !!document.querySelector('#manifestation-map')?.dataset.instance)
  assert.notEqual(await page.locator('#manifestation-map').getAttribute('data-instance'), previewInstance)
  await show(page, '#manifestation-panel', false)
  await page.waitForFunction(() => !document.querySelector('#manifestation-map')?.dataset.instance)
  console.log('PASS authenticated saved manifestation discovery, isolated preview socket and fresh instance on reopen')
  await page.waitForFunction(() => !document.querySelector('#cube-enter')?.disabled)
  await page.locator('#cube-enter').evaluate(button => button.click())
  assert.equal(await page.locator('#cube-panel').isVisible(), true)
  assert.equal(await page.locator('#world').getAttribute('data-room-revision'), '1')
  await page.locator('#cube-mode').selectOption('sprint')
  await page.locator('#cube-server-check').check()
  await page.locator('#cube-toggle').click()
  await page.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.sprintReceipt === 'active')
  await page.locator('#world').focus()
  await page.keyboard.press('Space')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-shots'), '1')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#cube-panel').getAttribute('data-sprint-receipt'), 'local')
  // Complete a real 30-second challenge through the private HTTPS service.
  await page.locator('#cube-restart').click()
  await page.locator('#cube-duration').selectOption('30')
  await page.locator('#cube-server-check').check()
  await page.locator('#cube-ranked-check').check()
  await page.locator('#cube-toggle').click()
  await page.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.sprintReceipt === 'active')
  await page.locator('#world').focus()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('#cube-server-status')?.textContent?.includes('Server replay matched:'), undefined, {timeout: 90000})
  assert.match(await page.locator('#cube-server-status').textContent(), /Private best: .*Ranked in this room/)
  await page.locator('#cube-rank-list').click()
  await page.waitForFunction(() => document.querySelector('#cube-rank-status')?.textContent?.includes('You'))
  await page.locator('#cube-rank-withdraw').click()
  await page.waitForFunction(() => document.querySelector('#cube-rank-status')?.textContent?.includes('Entry withdrawn.'))
  assert.match(await page.locator('#cube-rank-status').textContent(), /No opted-in runs/)
  await page.locator('#cube-mode').selectOption('practice')
  await page.locator('#cube-enter').evaluate(button => button.click())
  assert.equal(await page.locator('#cube-panel').isVisible(), false)
  assert.equal(await page.locator('#room-title').textContent(), 'Shared threshold')
  assert.equal(await page.locator('#world').getAttribute('data-destination'), 'shared-room')
  await show(page, '#flat-music')
  await page.locator('#music-grouping').selectOption('artist')
  await page.waitForFunction(() => document.querySelector('#music-folder option')?.textContent === 'All artists' && !document.querySelector('#music-grouping').disabled)
  assert.equal(await page.locator('#music-folder-open').isDisabled(), true)
  assert.equal(await page.locator('#music-folder-up').isDisabled(), true)
  await page.locator('#music-grouping').selectOption('album')
  await page.waitForFunction(() => document.querySelector('#music-folder option')?.textContent === 'All albums' && !document.querySelector('#music-grouping').disabled)
  await page.locator('#music-grouping').selectOption('folder')
  await page.getByRole('button', { name: 'Queue silence', exact: true }).click()
  assert.equal(await page.locator('#music-audio').getAttribute('src'), null)
  assert.equal(await page.locator('#music-queue li').count(), 1)
  await page.waitForFunction(() => !document.querySelector('#music-preferences-save')?.disabled)
  await page.locator('.music-more > summary').click()
  await page.locator('#music-volume').fill('0.3')
  await page.locator('#music-mute').click()
  await page.locator('#music-crossfade').selectOption('8')
  await page.locator('#music-even').uncheck()
  await page.locator('#music-shuffle').check()
  await page.locator('#music-repeat').selectOption('queue')
  await page.locator('#music-preferences-save').click()
  await page.waitForFunction(() => document.querySelector('#music-preferences-status')?.textContent === 'Account settings saved')
  await page.locator('#music-volume').fill('0.8')
  await page.locator('#music-crossfade').selectOption('0')
  await page.locator('#music-even').check()
  await page.locator('#music-shuffle').uncheck()
  await page.locator('#music-repeat').selectOption('off')
  await page.locator('#music-preferences-load').click()
  await page.waitForFunction(() => document.querySelector('#music-preferences-status')?.textContent === 'Account settings loaded')
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#music-volume').value, document.querySelector('#music-mute').getAttribute('aria-pressed'), document.querySelector('#music-crossfade').value, document.querySelector('#music-even').checked]), ['0.3', 'true', '8', false])
  assert.equal(await page.locator('#music-shuffle').isChecked(), true)
  assert.equal(await page.locator('#music-repeat').inputValue(), 'queue')
  await page.locator('#music-mute').click()
  await page.locator('#music-crossfade').selectOption('0')
  await page.locator('#music-shuffle').uncheck()
  await page.locator('#music-repeat').selectOption('off')
  await page.locator('#music-playlist-name').fill('Quiet mix')
  await page.locator('#music-playlist-save').click()
  await page.waitForFunction(() => document.querySelector('#music-playlist-status')?.textContent === 'Saved Quiet mix')
  await page.locator('#music-clear').click()
  await page.locator('#music-playlist-load').click()
  await page.waitForFunction(() => document.querySelector('#music-queue li button')?.textContent === 'Music: silence')
  assert.equal(await page.locator('#music-audio').getAttribute('src'), null)
  await page.locator('#music-play').click()
  await page.waitForFunction(() => document.querySelector('#music-audio')?.readyState >= 1)
  assert.equal(await page.locator('#music-title').textContent(), 'silence')
  await page.locator('#music-clear').click()
  assert.equal(await page.locator('#music-audio').getAttribute('src'), null)
  await show(page, '#flat-music', false)
  await show(page, '#move-panel')
  await page.locator('[data-move="forward"]').hover()
  await page.mouse.down()
  try {
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.cameraZ) > -3.8)
  } finally { await page.mouse.up() }
  await show(page, '#move-panel', false)
  const resetCountBefore = Number(await canvas.getAttribute('data-reset-count') ?? 0)
  await tap(page, '#reset')
  try {
    await page.waitForFunction(before => Number(document.querySelector('#world')?.dataset.resetCount ?? 0) > before, resetCountBefore)
    await page.waitForFunction(() => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) + 4) < 0.08)
  } catch (error) {
    console.error('Shared spawn reset diagnostic', await page.locator('#world').evaluate(node => ({ ...node.dataset })), await page.locator('#status').textContent(), errors)
    throw error
  }
  // One continuous space: the joined room stands inside the Media Room wing
  // and the hall is still there beside it.
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'media-room')
  assert.equal(await canvas.getAttribute('data-hub-portals'), '8')
  console.log('PASS shared touch movement and authored spawn reset')

  // The emulator is injected into an isolated test page before the app loads.
  // It is never included in dist or installed on the production host.
  assert.ok(process.env.HOLODECK_IWER_BUNDLE, 'Missing test-only IWER bundle')
  const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
  const xrContext = await browser.newContext({ viewport: { width: 1280, height: 630 } })
  await tabletAway(xrContext)
  await xrContext.route('**/*', route => {
    if ([origin, roomOrigin].includes(new URL(route.request().url()).origin)) return route.continue()
    return route.abort()
  })
  await xrContext.addInitScript({ content: bundle + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest2)
      device.stereoEnabled = true
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      window.__holodeckMicLabels = []
      const fillText = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (String(text).startsWith('Mic muted ·')) window.__holodeckMicLabels.push(String(text))
        return fillText.call(this, text, ...args)
      }
      const requestSession = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await requestSession(...args)
        if (args[0] === 'immersive-vr') window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const xrPage = await xrContext.newPage()
  // Presses a controller button for one headset frame, however slow frames are here, and lets the page answer.
  const xrTap = (hand, button) => xrPage.evaluate(async ([hand, button]) => {
    const controller = window.__holodeckTestDevice.controllers[hand], session = window.__holodeckTestSession
    const frame = () => new Promise(resolve => session.requestAnimationFrame(resolve))
    controller.updateButtonValue(button, 1)
    await frame()
    controller.updateButtonValue(button, 0)
    for (let i = 0; i < 3; i++) await frame()
    const { xrTool, xrTabletHolder } = document.querySelector('#world').dataset
    return xrTool === 'tablet' ? xrTabletHolder : xrTool
  }, [hand, button])
  await watchRoomStatus(xrPage, 'quest')
  const xrErrors = []
  xrPage.on('pageerror', error => xrErrors.push(error.message))
  const xrConsoleErrors = []
  xrPage.on('console', message => { if (message.type() === 'error') xrConsoleErrors.push(message.text().slice(0, 300)) })
  await xrPage.goto(origin + '/?start=hall', { waitUntil: 'load' })
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10')
  assert.deepEqual(await xrPage.evaluate(async () => ({
    installed: navigator.xr instanceof IWER.XRSystem,
    supported: await navigator.xr.isSessionSupported('immersive-vr'),
  })), { installed: true, supported: true }, 'Test page must use the Quest emulator')
  await xrPage.locator('#cube-enter').evaluate(button => button.click())
  await xrPage.locator('#cube-reach').selectOption('compact')
  await xrPage.waitForFunction(() => !document.querySelector('#cube-vr')?.disabled)
  await xrPage.locator('#cube-vr').click()
  await xrPage.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.xr === 'active' &&
    !!document.querySelector('#cube-panel')?.dataset.target)
  await xrPage.evaluate(async () => {
    const controller = window.__holodeckTestDevice.controllers.right, session = window.__holodeckTestSession
    // A button is only pressed once a frame has seen it up.
    for (const value of [0, 1, 0]) {
      controller.updateButtonValue('a-button', value)
      for (let i = 0; i < 2; i++) await new Promise(resolve => session.requestAnimationFrame(resolve))
    }
  })
  await xrPage.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.phase === 'running')
  await xrPage.evaluate(async () => {
    const device = window.__holodeckTestDevice
    const controller = device.controllers.right
    const panel = document.querySelector('#cube-panel').dataset
    const [hx, hy, hz] = panel.head.split(',').map(Number)
    const [tx, ty, tz] = panel.target.split(',').map(Number)
    controller.position.set(device.position.x + tx - hx, device.position.y + ty - hy,
      device.position.z - tz + hz + 1.2)
    controller.quaternion.set(0, 0, 0, 1)
    await new Promise(resolve => setTimeout(resolve, 250))
    controller.updateButtonValue('trigger', 1)
    await new Promise(resolve => setTimeout(resolve, 250))
    controller.updateButtonValue('trigger', 0)
  })
  await xrPage.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.hits === '1')
  await xrPage.evaluate(() => window.__holodeckTestSession.end())
  await xrPage.waitForFunction(() => !document.querySelector('#cube-panel')?.dataset.xr &&
    document.querySelector('#cube-panel')?.dataset.phase === 'paused')
  await xrPage.locator('#cube-enter').evaluate(button => button.click())
  assert.equal(await xrPage.locator('#cube-panel').isVisible(), false)
  console.log('PASS Quest emulator stationary Cube World A button start, native trigger hit and system exit')
  await xrPage.locator('#cube-enter').evaluate(button => button.click())
  await xrPage.locator('#cube-mode').selectOption('carnage')
  await xrPage.locator('#cube-hand').selectOption('right')
  await xrPage.waitForFunction(() => !document.querySelector('#cube-vr')?.disabled)
  await xrPage.locator('#cube-vr').click()
  await xrPage.waitForFunction(() => document.querySelector('#cube-panel')?.dataset.xr === 'active' &&
    document.querySelector('#cube-panel')?.dataset.blasters === '1')
  await xrPage.evaluate(() => window.__holodeckTestSession.end())
  await xrPage.waitForFunction(() => !document.querySelector('#cube-panel')?.dataset.xr &&
    document.querySelector('#cube-panel')?.dataset.blasters === '0')
  await xrPage.locator('#cube-mode').selectOption('practice')
  await xrPage.locator('#cube-hand').selectOption('both')
  await xrPage.locator('#cube-enter').evaluate(button => button.click())
  await xrPage.locator('#cube-panel').waitFor({ state: 'hidden' })
  console.log('PASS Quest emulator selected-hand energy emitter and system exit cleanup')
  await joinRoom(xrPage)
  for (const client of [page, xrPage]) {
    await client.waitForFunction(() => document.querySelector('#world')?.dataset.remotePlayers === '1')
  }
  for (const client of [page, xrPage]) await client.waitForFunction(() => document.querySelector('#world')?.dataset.styledPlayers === '1')
  viewerPieces = { top: 'tailcoat', bottom: 'skirt', footwear: 'boots', headwear: 'top-hat' }
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.remoteHats === '1')
  viewerPieces = { ...viewerPieces, headwear: 'none' }
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.remoteHats === '0')
  const beforeStyle = Number(await page.locator('#world').getAttribute('data-avatar-style-updates'))
  viewerSkin = '#fedcba'
  await page.waitForFunction(before => Number(document.querySelector('#world')?.dataset.avatarStyleUpdates) > before, beforeStyle)
  assert.equal(await page.locator('#world').getAttribute('data-styled-players'), '1')
  viewerSkin = 'invalid'
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.styledPlayers === '0' &&
    document.querySelector('#world')?.dataset.remotePlayers === '1')
  viewerSkin = '#abcdef'
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.styledPlayers === '1')
  console.log('PASS live account avatar refresh, generic fallback and recovery without reconnect')
  console.log('PASS desktop and Quest clients see each other and shared costume rigs in the same room')
  await show(page, '#flat-shared-media')
  await show(xrPage, '#flat-shared-media')
  await page.locator('#shared-media-item').selectOption(track)
  await page.locator('#shared-media-create').click()
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-join')?.disabled)
  assert.equal(await xrPage.locator('#shared-media-video').getAttribute('src'), null)
  await xrPage.locator('#shared-media-join').click()
  for (const client of [page, xrPage]) {
    await client.waitForFunction(() => document.querySelector('#shared-media-video')?.readyState >= 1)
    assert.equal(await client.locator('#shared-media-video').evaluate(node => node.paused), true)
  }
  // Independent listener mix must not affect another client or personal music.
  assert.equal(await page.locator('#shared-media-video').evaluate(video => video.muted), true)
  const personalVolume = await page.locator('#music-audio').evaluate(audio => audio.volume)
  await page.locator('#shared-media-volume').fill('0.2')
  await page.locator('#shared-media-mute').uncheck()
  await page.waitForFunction(() => document.querySelector('#shared-media-video')?.volume === 0.2)
  assert.equal(await xrPage.locator('#shared-media-video').evaluate(video => video.volume), 0.5)
  assert.equal(await xrPage.locator('#shared-media-video').evaluate(video => video.muted), true)
  assert.equal(await page.locator('#music-audio').evaluate(audio => audio.volume), personalVolume)
  await page.locator('#shared-media-mute').check()
  await page.locator('#shared-media-spatial').check()
  await page.waitForFunction(() => document.querySelector('#shared-media-spatial-status')?.textContent === 'Spatial speaker · near room entrance')
  assert.equal(await xrPage.locator('#shared-media-spatial').isChecked(), false)
  assert.equal(await page.locator('#shared-media-video').evaluate(video => video.muted), true)
  await page.locator('#shared-media-spatial').uncheck()
  await page.waitForFunction(() => document.querySelector('#shared-media-spatial-status')?.textContent === 'Stereo room mix')
  assert.equal(await xrPage.locator('#shared-media-play').isDisabled(), true)
  assert.equal(await xrPage.locator('#shared-media-targets-refresh').isDisabled(), true)
  await page.locator('#shared-media-targets-refresh').click()
  await page.waitForFunction(() => document.querySelector('#shared-media-target option')?.textContent === 'No eligible members')
  assert.equal(await page.locator('#shared-media-transfer').isDisabled(), true)
  await page.locator('#shared-media-position').fill('1')
  await page.locator('#shared-media-seek').click()
  for (const client of [page, xrPage]) await client.waitForFunction(() => Math.abs(document.querySelector('#shared-media-video')?.currentTime - 1) < 0.15)
  const sharedUrl = await xrPage.locator('#shared-media-video').getAttribute('src')
  await page.locator('#shared-media-leave').click()
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-video')?.hasAttribute('src'))
  assert.equal(await xrPage.evaluate(async url => (await fetch(url, { credentials: 'include', cache: 'no-store', headers: { Range: 'bytes=0-0' } })).status, sharedUrl), 403)
  console.log('PASS shared media opt-in, host seek and session cleanup')

  await page.locator('#shared-media-library').selectOption('video')
  await page.locator('#shared-media-kind').selectOption('video')
  await page.waitForFunction(id => [...document.querySelector('#shared-media-item').options]
    .some(option => option.value === id), clip)
  await page.locator('#shared-media-item').selectOption(clip)
  await page.locator('#shared-media-create').click()
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-join')?.disabled)
  assert.equal(await xrPage.locator('#shared-media-video').getAttribute('src'), null)
  await xrPage.locator('#shared-media-join').click()
  for (const client of [page, xrPage]) {
    await client.waitForFunction(() => {
      const video = document.querySelector('#shared-media-video')
      return video?.readyState >= 2 && video.videoWidth === 160 && video.videoHeight === 90
    })
  }
  assert.equal(await page.locator('#shared-media-cinema').isChecked(), false)
  await page.locator('#shared-media-cinema').check()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true')
  // The styled media station stands around the screen; switching it is local.
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.mediaStation === 'kind-robots-nexus' &&
    Number(document.querySelector('#world')?.dataset.mediaStationParts) >= 3)
  await show(page, '#flat-settings')
  await page.locator('#tool-station').selectOption('cyberpunk-operations')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.mediaStation === 'cyberpunk-operations' &&
    Number(document.querySelector('#world')?.dataset.mediaStationParts) >= 3)
  await page.locator('#tool-station').selectOption('plain')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.mediaStationParts === '0')
  await page.locator('#tool-station').selectOption('kind-robots-nexus')
  assert.equal(await page.evaluate(() => localStorage.getItem('holodeck.media-station')), 'kind-robots-nexus')
  assert.equal(await xrPage.locator('#shared-media-cinema').isChecked(), false)
  await show(page, '#flat-shared-media')
  await page.locator('#shared-media-cinema-fit').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaFit === 'cover')
  await page.locator('#shared-media-cinema-zoom').click()
  await page.locator('#shared-media-play').click()
  await Promise.all([page, xrPage].map(client => client.waitForFunction(() => {
    const video = document.querySelector('#shared-media-video')
    return video && !video.paused && video.currentTime >= 3 &&
      video.getVideoPlaybackQuality().totalVideoFrames >= 12
  })))
  const times = await Promise.all([page, xrPage].map(client =>
    client.locator('#shared-media-video').evaluate(video => video.currentTime)))
  assert.ok(Math.abs(times[0] - times[1]) < 1, 'Sustained video drift below one second')
  await page.locator('#shared-media-pause').click()
  await Promise.all([page, xrPage].map(client => client.waitForFunction(() =>
    document.querySelector('#shared-media-video')?.paused === true)))
  await page.locator('#shared-media-position').fill('8')
  await page.locator('#shared-media-seek').click()
  await Promise.all([page, xrPage].map(client => client.waitForFunction(() =>
    Math.abs(document.querySelector('#shared-media-video')?.currentTime - 8) < 0.2)))
  const videoUrl = await xrPage.locator('#shared-media-video').getAttribute('src')
  await page.locator('#shared-media-leave').click()
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false')
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-video')?.hasAttribute('src'))
  assert.equal(await xrPage.evaluate(async url => (await fetch(url, {
    credentials: 'include', cache: 'no-store', headers: { Range: 'bytes=0-0' }
  })).status, videoUrl), 403)
  await xrPage.locator('#shared-media-library').selectOption('video')
  await xrPage.locator('#shared-media-kind').selectOption('video')
  await xrPage.waitForFunction(id => [...document.querySelector('#shared-media-item').options].some(option => option.value === id), clip)
  await xrPage.locator('#shared-media-item').selectOption(clip)
  assert.equal(await xrPage.locator('#shared-media-create').isDisabled(), true)
  await xrPage.locator('#shared-media-private-view').click()
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.readyState >= 2)
  assert.equal(await xrPage.locator('#shared-media-video').evaluate(video => video.paused), true)
  assert.equal(await page.locator('#shared-media-join').isDisabled(), true)
  assert.equal(await page.locator('#shared-media-video').getAttribute('src'), null)
  await xrPage.locator('#shared-media-cinema').check()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true')
  await xrPage.locator('#shared-media-play').click()
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.currentTime > 0.2)
  await xrPage.locator('#shared-media-pause').click()
  const privateUrl = await xrPage.locator('#shared-media-video').getAttribute('src')
  await xrPage.locator('#shared-media-leave').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false')
  await xrPage.waitForFunction(async url => (await fetch(url, { credentials: 'include', cache: 'no-store', headers: { Range: 'bytes=0-0' } })).status === 403, privateUrl)
  await xrPage.locator('#shared-media-library').selectOption('photos')
  await xrPage.locator('#shared-media-kind').selectOption('image')
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-item')?.options.length === 3)
  await xrPage.locator('#shared-media-item').selectOption({index:1})
  await xrPage.locator('#shared-media-private-view').click()
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-slide-next')?.disabled)
  const firstPhoto = await xrPage.locator('#shared-media-image').getAttribute('src')
  await xrPage.locator('#shared-media-cinema').check()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true')
  await xrPage.locator('#shared-media-slide-next').click()
  await xrPage.waitForFunction(url => document.querySelector('#shared-media-image')?.getAttribute('src') !== url &&
    !document.querySelector('#shared-media-slide-next')?.disabled, firstPhoto)
  assert.equal(await xrPage.evaluate(async url => (await fetch(url, {credentials:'include',cache:'no-store',headers:{Range:'bytes=0-0'}})).status,firstPhoto),403)
  assert.equal(await page.locator('#shared-media-join').isDisabled(),true)
  const secondPhoto = await xrPage.locator('#shared-media-image').getAttribute('src')
  await xrPage.locator('#shared-media-slide-auto').click()
  await xrPage.waitForFunction(url => document.querySelector('#shared-media-image')?.getAttribute('src') !== url &&
    !document.querySelector('#shared-media-slide-next')?.disabled,secondPhoto,{timeout:25000})
  await xrPage.locator('#shared-media-slide-auto').click()
  await xrPage.locator('#shared-media-leave').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false')
  // Shared slideshow: the host steps photos, the joined guest follows, and the
  // guest's grant for the previous photo ends with the step.
  await page.locator('#shared-media-library').selectOption('photos')
  await page.locator('#shared-media-kind').selectOption('image')
  await page.waitForFunction(() => document.querySelector('#shared-media-item')?.options.length === 3)
  await page.locator('#shared-media-item').selectOption({ index: 1 })
  await page.locator('#shared-media-create').click()
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-join')?.disabled)
  await xrPage.locator('#shared-media-join').click()
  const photoShown = url => { const img = document.querySelector('#shared-media-image'); const src = img?.getAttribute('src')
    return !!src && src !== url && !img.hidden && img.complete && img.naturalWidth > 0 }
  await xrPage.waitForFunction(photoShown, null)
  await page.waitForFunction(() => !document.querySelector('#shared-media-slide-next')?.disabled)
  assert.equal(await xrPage.locator('#shared-media-slide-next').isDisabled(), true)
  const guestFirst = await xrPage.locator('#shared-media-image').getAttribute('src')
  await page.locator('#shared-media-slide-next').click()
  await xrPage.waitForFunction(photoShown, guestFirst)
  assert.equal(await xrPage.evaluate(async url => (await fetch(url, { credentials: 'include', cache: 'no-store', headers: { Range: 'bytes=0-0' } })).status, guestFirst), 403)
  await page.waitForFunction(() => /^Shared photo 2 \/ 2/.test(document.querySelector('#shared-media-slide-status')?.textContent ?? '') &&
    !document.querySelector('#shared-media-slide-next')?.disabled)
  await page.locator('#shared-media-leave').click()
  await xrPage.waitForFunction(() => !document.querySelector('#shared-media-image')?.hasAttribute('src'))
  console.log('PASS shared photo slideshow follows the host and ends the previous grant')
  for (const client of [page, xrPage]) await show(client, '#flat-shared-media', false)
  console.log('PASS two-client decoded video, private photo slideshow and grant isolation')

  // Holodeck Media browser: visual library, poster tiles, photo thumbnails,
  // one-click play onto the in-room screen, slideshow and Recent.
  await xrPage.waitForFunction(() => !document.querySelector('#media-browser-open')?.disabled)
  await tap(xrPage, '#media-browser-open')
  await xrPage.waitForFunction(() => [...document.querySelectorAll('.media-browser__tab')].map(t => t.textContent).join('|') === 'Library|Plex|Favorites|Recent|Comics|Audiobooks|Music|Photos|Video')
  // It opens on the categories, each one a large picture tile; mature is off, so nothing mentions it.
  assert.deepEqual(await xrPage.locator('.media-tile--category .media-tile__title').allTextContents(), ['Comics', 'Audiobooks', 'Music', 'Photos', 'Video'])
  await xrPage.locator('.media-browser__tab', { hasText: 'Video' }).click()
  await xrPage.waitForFunction(() => document.querySelector('.media-tile--video .media-tile__title')?.textContent === 'motion')
  const mediaStar = xrPage.getByRole('button', { name: 'Add motion to favorites', exact: true })
  await mediaStar.click()
  await xrPage.getByRole('button', { name: 'Remove motion from favorites', exact: true }).waitFor()
  await xrPage.getByRole('button', { name: 'Favorites', exact: true }).first().click()
  await xrPage.locator('#media-browser-grid .media-tile--video', { hasText: 'motion' }).waitFor()
  await xrPage.locator('#media-browser-grid .media-tile--folder', { hasText: 'Videos' }).click()
  await xrPage.locator('#media-browser-grid .media-tile--folder', { hasText: 'All favorites' }).click()
  await xrPage.getByRole('button', { name: 'Remove motion from favorites', exact: true }).click()
  await xrPage.getByText('No visible favorites yet', { exact: false }).first().waitFor()
  await xrPage.locator('.media-browser__tab', { hasText: 'Video' }).click()
  await post('/media/favorites', { libraryId: 'video', itemId: clip, favorite: true }, 'mock.jwt.viewer')
  await xrPage.getByRole('button', { name: 'Favorites', exact: true }).first().click()
  await xrPage.locator('#media-browser-grid .media-tile--video', { hasText: 'motion' }).waitFor()
  await xrPage.getByRole('button', { name: 'Remove motion from favorites', exact: true }).click()
  await xrPage.locator('.media-browser__tab', { hasText: 'Video' }).click()
  console.log('PASS signed-in Favorites adds, filters, opens All, removes and refreshes account favorites')
  // Plex: onto the Watchlist from a tile, off it from the shelf, a genre and a
  // collection that hold the film, and a film seen to the end counted once.
  await xrPage.getByRole('button', { name: 'Add motion to your Plex Watchlist', exact: true }).click()
  await xrPage.getByRole('button', { name: 'Remove motion from your Plex Watchlist', exact: true }).waitFor()
  assert.deepEqual(housePlex.state.wishes.map(row => row.title), ['motion', 'Not Out Yet'])
  const gridTitles = names => xrPage.waitForFunction(names => [...document.querySelectorAll('#media-browser-grid .media-tile__title')].map(t => t.textContent).join('|') === names, names).catch(async error => {
    // Say what was there instead: a timeout alone tells the next reader nothing.
    console.error('Waiting for the tiles ' + names + ', the browser shows ' + await xrPage.locator('#media-browser-grid').innerText() + '; its Watchlist holds ' + JSON.stringify(housePlex.state.wishes.map(row => row.title)) + '; last asked ' + JSON.stringify(housePlex.state.calls.slice(-12)))
    throw error
  })
  await xrPage.locator('.media-browser__tab', { hasText: 'Plex' }).click()
  await gridTitles('Watchlist|Collections|Genres')
  if (shots) await xrPage.screenshot({ path: join(shots, 'holodeck-media-plex.png') })
  await xrPage.locator('#media-browser-grid .media-tile--folder', { hasText: 'Watchlist' }).click()
  await gridTitles('motion|Not Out Yet')
  await xrPage.waitForFunction(() => { const img = [...document.querySelectorAll('#media-browser-grid .media-tile__thumb')].at(-1); return img?.complete && img.naturalWidth > 0 })
  await xrPage.getByRole('button', { name: 'Remove motion from your Plex Watchlist', exact: true }).click()
  await gridTitles('Not Out Yet')
  for (const [shelf, group] of [['Genres', 'Comedy'], ['Collections', 'Good Robots']]) {
    await xrPage.locator('.media-browser__tab', { hasText: 'Plex' }).click()
    await xrPage.locator('#media-browser-grid .media-tile--folder', { hasText: shelf }).click()
    await xrPage.locator('#media-browser-grid .media-tile--folder', { hasText: group }).click()
    await xrPage.locator('#media-browser-grid .media-tile--video', { hasText: 'motion' }).waitFor()
  }
  await xrPage.locator('#media-browser-grid .media-tile--video').first().click()
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.currentTime > 0.3)
  await xrPage.locator('#shared-media-video').evaluate(video => { video.currentTime = video.duration - .5 })
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.ended)
  await xrPage.locator('#media-browser-stop').click()
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('#media-browser-grid .media-tile--video .media-tile__watched').waitFor()
  assert.equal(housePlex.state.views.get('11'), 1)
  assert.equal(housePlex.state.reports.at(-1).state, 'stopped')
  await xrPage.locator('.media-browser__tab', { hasText: 'Video' }).click()
  await xrPage.waitForFunction(() => document.querySelector('.media-tile--video .media-tile__title')?.textContent === 'motion')
  console.log('PASS Plex Watchlist, genres, collections and a watched mark from one viewer\'s own account')
  if (shots) await xrPage.screenshot({ path: join(shots, 'holodeck-media-films.png') })
  await xrPage.locator('.media-tile--video').first().click()
  await xrPage.waitForFunction(() => document.querySelector('#media-browser')?.hidden === true &&
    document.querySelector('#world')?.dataset.cinemaVisible === 'true' &&
    document.querySelector('#shared-media-video')?.currentTime > 0.3)
  assert.equal(await xrPage.locator('#media-browser-now-title').textContent(), 'motion')
  assert.equal(await xrPage.locator('#shared-media-video').evaluate(video => video.muted), false)
  // The desktop player commits a precise seek without resuming a paused clip.
  await xrPage.locator('#media-browser-toggle').click()
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.paused)
  await xrPage.locator('#media-browser-scrub').press('End')
  await xrPage.waitForFunction(() => {
    const v = document.querySelector('#shared-media-video')
    return v?.paused && v.currentTime > 19.8
  })
  await xrPage.locator('#media-browser-scrub').press('Home')
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.currentTime < 0.2)
  await xrPage.locator('#media-browser-toggle').click()
  await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.currentTime > 0.3)
  // An immersive film can return this viewer to the room without leaving
  // their room session, stopping playback, or overwriting its 3D preference.
  await show(xrPage, '#flat-shared-media')
  await xrPage.locator('#shared-media-stereo').selectOption('360')
  await show(xrPage, '#flat-shared-media', false)
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaImmersive === 'true')
  const beforeReturn = await xrPage.locator('#world').getAttribute('data-room-revision')
  await xrPage.locator('#holodeck-return').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false')
  assert.equal(await xrPage.locator('#world').getAttribute('data-room-revision'), beforeReturn)
  assert.ok(await xrPage.locator('#holodeck-return').isHidden())
  assert.equal(await xrPage.locator('#shared-media-video').evaluate(video => video.paused), false)
  assert.equal(await xrPage.locator('#shared-media-stereo').inputValue(), '360')
  // Reusing the video element for a different-sized stream can fire resize
  // after the stereo texture is gone. No listener may touch its disposed engine.
  const resizeErrors = await xrPage.locator('#shared-media-video').evaluate(video => {
    const errors = []
    const onError = event => errors.push(event.message)
    window.addEventListener('error', onError)
    try { video.dispatchEvent(new Event('resize')) }
    finally { window.removeEventListener('error', onError) }
    return errors
  })
  assert.deepEqual(resizeErrors, [], 'a released 3D view must not listen for video resize')

  await show(xrPage, '#flat-shared-media')
  await xrPage.locator('#shared-media-stereo').selectOption('auto')
  await xrPage.locator('#shared-media-cinema').setChecked(true)
  await show(xrPage, '#flat-shared-media', false)
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true')
  // Subtitles: off by default, one press shows the sidecar track on the
  // in-room screen and as an escaped native track, a second press turns it off.
  await xrPage.waitForFunction(() => document.querySelector('#media-browser-captions')?.hidden === false)
  assert.equal(await xrPage.locator('#media-browser-captions').textContent(), 'CC: Off')
  assert.equal(await xrPage.locator('#world').getAttribute('data-cinema-caption'), 'false')
  await xrPage.locator('#media-browser-captions').click()
  await xrPage.waitForFunction(() => document.querySelector('#media-browser-captions')?.textContent === 'CC: English' &&
    document.querySelector('#world')?.dataset.cinemaCaption === 'true' &&
    [...document.querySelector('#shared-media-video').textTracks].some(t => t.mode === 'showing' && t.cues?.length === 1))
  assert.equal(await xrPage.locator('#shared-media-video').evaluate(video => [...video.textTracks].find(t => t.mode === 'showing').cues[0].text), 'Hello Holodeck')
  if (shots) { await xrPage.waitForTimeout(1500); await xrPage.screenshot({ path: join(shots, 'holodeck-media-cinema.png') }) }
  await xrPage.locator('#media-browser-captions').click()
  await xrPage.waitForFunction(() => document.querySelector('#media-browser-captions')?.textContent === 'CC: Off' &&
    document.querySelector('#world')?.dataset.cinemaCaption === 'false' && document.querySelector('#shared-media-video track') === null)
  console.log('PASS sidecar subtitles on the in-room screen and native track')
  await filmOnTheScreen(xrPage, shots)
  const browserVideoUrl = await xrPage.locator('#shared-media-video').getAttribute('src')
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false' &&
    document.querySelector('#media-browser-now')?.hidden === true)
  await xrPage.waitForFunction(async url => (await fetch(url, { credentials: 'include', cache: 'no-store', headers: { Range: 'bytes=0-0' } })).status === 403, browserVideoUrl)
  // Answer with one photo of two and hold the rest: the gallery is laid out at
  // its full length at once, with a placeholder where the second photo goes.
  let releasePhotoPage
  const photoPageGate = new Promise(resolve => { releasePhotoPage = resolve })
  const photoListing = '**/media/libraries/photos/gallery?*'
  await xrPage.route(photoListing, async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('offset') === '0') url.searchParams.set('limit', '1')
    else await photoPageGate
    // Keep this request in Chromium, which trusts the test fixture's TLS pin.
    await route.continue({ url: url.toString() })
  })
  try {
    await tap(xrPage, '#media-browser-open')
    await xrPage.locator('.media-browser__tab', { hasText: 'Photos' }).click()
    await xrPage.waitForFunction(() => document.querySelectorAll('.media-tile--photo').length === 1 && document.querySelectorAll('.media-gallery .media-tile.is-loading').length === 1)
  } finally { releasePhotoPage() }
  await xrPage.waitForFunction(() => {
    const thumbs = [...document.querySelectorAll('.media-tile--photo .media-tile__thumb')]
    return thumbs.length === 2 && thumbs.every(img => img.complete && img.naturalWidth > 0)
  })
  await xrPage.unroute(photoListing)
  if (shots) await xrPage.screenshot({ path: join(shots, 'holodeck-media-photos.png') })
  // The image's first pixels must come from the granted derivative endpoint.
  const firstSlide = await xrPage.locator('.media-tile--photo .media-tile__title').first().textContent()
  assert.ok(['blue', 'red'].includes(firstSlide), 'the first slide is a photo fixture')
  const neighborWarmed = xrPage.waitForResponse(response => response.url().endsWith('/preview-warm') && response.request().method() === 'POST')
  await xrPage.locator('.media-tile--photo').first().click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true' &&
    /^Photo 1 of 2 · slideshow every 10s$/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? ''))
  await xrPage.waitForFunction(() => { const img = document.querySelector('#shared-media-image'); return img?.complete && img.naturalWidth > 0 && img.src.endsWith('/preview') })
  const warmResponse = await neighborWarmed
  assert.equal(warmResponse.status(), 200)
  assert.match(warmResponse.headers()['content-type'], /application\/json/)
  await xrPage.locator('#media-browser-next').click()
  await xrPage.waitForFunction(() => /^Photo 2 of 2/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? '') &&
    document.querySelector('#shared-media-image')?.complete)
  await xrPage.locator('#media-browser-toggle').click()
  await xrPage.waitForFunction(() => /paused$/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? ''))
  // The in-room screen must show the photo's own colour, not a blank panel.
  const shownColor = await xrPage.locator('#media-browser-now-title').textContent()
  const screenPng = (await xrPage.locator('#world').screenshot()).toString('base64')
  const centre = await xrPage.evaluate(async png => {
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0)
    // Sample a band across the upper middle of the stage where the screen hangs.
    const counts = { red: 0, blue: 0, white: 0 }
    for (let x = Math.floor(img.width * 0.3); x < img.width * 0.7; x += 4) for (let y = Math.floor(img.height * 0.12); y < img.height * 0.45; y += 4) {
      const [r, g, b] = ctx.getImageData(x, y, 1, 1).data
      if (r > 180 && g < 80 && b < 80) counts.red++
      else if (b > 180 && r < 80 && g < 80) counts.blue++
      else if (r > 230 && g > 230 && b > 230) counts.white++
    }
    return counts
  }, screenPng)
  assert.ok(centre[shownColor] > 50 && centre[shownColor] > centre.white, 'In-room screen shows the ' + shownColor + ' photo: ' + JSON.stringify(centre))
  if (shots) await xrPage.screenshot({ path: join(shots, 'holodeck-media-slideshow.png') })
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false')
  // Music plays privately with the browser left open and the screen off. It opens on its shelves; Folders is the library as it is on the disk.
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('.media-browser__tab', { hasText: 'Music' }).click()
  for (const shelf of ['Albums', 'Artists', 'Shuffle everything', 'Playlists', 'Folders']) await xrPage.locator('#media-browser-grid .media-tile', { hasText: shelf }).waitFor()
  await xrPage.locator('#media-browser-grid .media-tile', { hasText: 'Folders' }).click()
  await xrPage.waitForFunction(() => document.querySelector('.media-track .media-track__title')?.textContent === 'silence')
  await xrPage.locator('.media-track').first().click()
  await xrPage.waitForFunction(() => [...document.querySelectorAll('#flat-music audio')].some(audio => audio.currentTime > 0.2) &&
    document.querySelector('#media-browser')?.hidden === false && document.querySelector('#world')?.dataset.cinemaVisible === 'false')
  assert.equal(await xrPage.locator('#media-browser-now-title').textContent(), 'silence')
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#media-browser-now')?.hidden === true)
  await xrPage.locator('.media-browser__tab', { hasText: 'Recent' }).click()
  // Theatre autoplay opens a second film. A slideshow still has one history
  // entry, for its starting photo rather than every slide it advances to.
  const recentFixtures = [firstSlide, 'motion', 'silence', 'zz-legacy'].sort()
  await xrPage.waitForFunction(wanted => {
    const titles = [...document.querySelectorAll('#media-browser-grid .media-tile__title')].map(row => row.textContent).sort()
    return titles.length === wanted.length && titles.every((title, index) => title === wanted[index])
  }, recentFixtures)
  await xrPage.locator('#media-browser-close').click()
  assert.equal(await page.locator('#shared-media-join').isDisabled(), true)
  console.log('PASS Holodeck Media browser plays films, photo slideshows and music privately, with Recent')
  // The poster wall is the same library as an object in the room, used by pointing at it.
  const wall = () => xrPage.locator('#world').evaluate(canvas => JSON.parse(canvas.dataset.posterWall ?? 'null'))
  const wallClick = async spot => {
    const [x, y] = (await wall())[spot].split(',').map(Number)
    assert.ok(Number.isFinite(x) && Number.isFinite(y), 'Poster wall ' + spot + ' is in view: ' + JSON.stringify(await wall()))
    await xrPage.locator('#world').click({ position: { x, y } })
  }
  await xrPage.waitForFunction(wanted => {
    const w = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null'), tiles = w?.tiles.slice().sort()
    return w?.library === 'Recent' && !w.docked && tiles.length === wanted.length && tiles.every((title, index) => title === wanted[index])
  }, recentFixtures)
  if (shots) { await xrPage.waitForTimeout(600); await xrPage.screenshot({ path: join(shots, 'poster-wall-recent.png') }) }
  // Back to the front page, one large picture per category, and into Photos.
  await wallClick('up')
  await xrPage.waitForFunction(() => { const w = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null'); return w?.library === 'Library' && w.tiles.includes('Photos') })
  if (shots) { await xrPage.waitForTimeout(600); await xrPage.screenshot({ path: join(shots, 'poster-wall-library.png') }) }
  const front = await wall()
  const [photosX, photosY] = front.spots[front.tiles.indexOf('Photos')].split(',').map(Number)
  assert.ok(Number.isFinite(photosX) && Number.isFinite(photosY), 'The Photos category is in view: ' + JSON.stringify(front))
  await xrPage.locator('#world').click({ position: { x: photosX, y: photosY } })
  await xrPage.waitForFunction(() => { const w = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null'); return w?.library === 'Photos' && w.tiles.length === 2 && w.art === 2 })
  if (shots) { await xrPage.waitForTimeout(600); await xrPage.screenshot({ path: join(shots, 'poster-wall-photos.png') }) }
  await wallClick('tile0')
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true' &&
    /^Photo 1 of 2/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? '') &&
    JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null')?.docked === true)
  if (shots) { await xrPage.waitForTimeout(600); await xrPage.screenshot({ path: join(shots, 'poster-wall-docked.png') }) }
  // Docked beside the screen the wall can be out of a desktop view, so stop from the page.
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'false' &&
    JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null')?.docked === false)
  console.log('PASS poster wall in the room browses libraries with posters, plays a photo, docks beside the screen and returns')
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('.media-browser__tab', { hasText: 'Recent' }).click()
  const recentTiles = xrPage.locator('#media-browser-grid .media-recent')
  await recentTiles.first().waitFor()
  const recentBefore = await recentTiles.count()
  assert.ok(recentBefore >= 2, 'Recent has at least two played entries')
  const dropped = await recentTiles.first().locator('.media-tile__title').textContent()
  await recentTiles.first().hover()
  await recentTiles.first().getByRole('button', { name: 'Remove ' + dropped + ' from Recent' }).click()
  await xrPage.waitForFunction(count => document.querySelectorAll('#media-browser-grid .media-recent').length === count, recentBefore - 1)
  assert.ok(!(await xrPage.locator('#media-browser-grid .media-tile__title').allTextContents()).includes(dropped))
  // A comic: its cover on the shelf, then one large page in front of the reader, turned by clicking its right half.
  await xrPage.locator('.media-browser__tab', { hasText: 'Comics' }).click()
  await xrPage.waitForFunction(() => document.querySelector('.media-tile--comic .media-tile__title')?.textContent === 'Kind Tales #1')
  await xrPage.waitForFunction(() => { const img = document.querySelector('.media-tile--comic img'); return !img || (img.complete && img.naturalWidth > 0) })
  await xrPage.locator('.media-tile--comic').click()
  const comicPage = text => xrPage.waitForFunction(text => document.querySelector('#world')?.dataset.comicPage === text && document.querySelector('#media-browser')?.hidden, text)
  await comicPage('1/2')
  assert.equal(await xrPage.locator('#world').getAttribute('data-cinema-visible'), 'false', 'a comic leaves the wide screen alone')
  assert.equal(await xrPage.locator('#media-browser-now-detail').textContent(), 'Page 1 of 2')
  assert.equal(await xrPage.locator('#media-browser-prev').isDisabled(), true)
  if (shots) { await xrPage.waitForTimeout(400); await xrPage.screenshot({ path: join(shots, 'comic-page.png') }) }
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.comicReady === 'after')
  // Reading now: the series is on it, comes off it, and goes back.
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('.media-browser__tab', { hasText: 'Reading' }).click()
  const readingTile = xrPage.locator('.media-recent', { hasText: 'Kind Tales #1' })
  await readingTile.waitFor()
  assert.match(await readingTile.textContent(), /Page 1 of 2/)
  await readingTile.hover()
  await xrPage.getByRole('button', { name: 'Take Kind Tales off Reading now' }).click()
  await readingTile.waitFor({ state: 'detached' })
  await xrPage.locator('.media-tile', { hasText: 'Taken off' }).click()
  await xrPage.locator('.media-tile', { hasText: 'Put back' }).click()
  await readingTile.waitFor()
  await readingTile.locator('.media-tile').click()
  await comicPage('1/2')
  console.log('PASS a series comes off Reading now, goes back, and opens where it was left')
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.comicReady === 'after')
  const stage = await xrPage.locator('#world').boundingBox()
  await xrPage.locator('#world').click({ position: { x: stage.width / 2 + 40, y: stage.height / 2 } })
  await comicPage('2/2')
  const comicTurns = page => page.locator('#world').getAttribute('data-comic-turns')
  assert.equal(await comicTurns(xrPage), '1', 'a click sends the page over')
  assert.equal(await xrPage.locator('#media-browser-next').isDisabled(), true, 'the last page of the last issue')
  await xrPage.locator('#media-browser-prev').click()
  await comicPage('1/2')
  assert.equal(await comicTurns(xrPage), '2', 'so does a button, and going back')
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.comicPage === undefined)
  console.log('PASS a comic opens from its cover, stands in front of the reader and turns page by page')
  // Its last page was reached, so it is marked as read, by the room service and not this browser alone.
  await tap(xrPage, '#media-browser-open')
  // Its series has no other issue, so it is off Reading now; the shelf shows the mark.
  await xrPage.locator('.media-browser__tab', { hasText: 'Comics' }).click()
  await xrPage.locator('.media-tile--comic .media-tile__read').waitFor()
  // The mark shows as soon as the page is turned; the room service writes it down a moment later.
  let comicPlaces, keepsRead = false
  for (const until = Date.now() + 10_000; !keepsRead && Date.now() < until; await xrPage.waitForTimeout(100)) {
    comicPlaces = await Promise.all(['1', '2'].map(async id => JSON.parse(await readFile(join(roomRoot, '.comic-places', id + '.json'), 'utf8').catch(() => 'null'))))
    keepsRead = comicPlaces.some(file => Object.values(file?.places ?? {}).some(place => place.read))
  }
  assert.ok(keepsRead, 'the room service keeps it: ' + JSON.stringify(comicPlaces))
  await xrPage.locator('#media-browser-close').click()
  console.log('PASS a comic that was read to its end is marked, and its place is kept on the room service')
  console.log('PASS one item leaves Recent and the rest stay')
  // An audiobook: one tile for the book, and one place in it, shared with Audiobookshelf both ways.
  const book = shelf.state.books[0], placed = () => listener.progress.get(book.id)
  const audio = () => xrPage.locator('#shared-media-video').evaluate(player => ({ at: player.currentTime, length: player.duration, paused: player.paused, rate: player.playbackRate }))
  const nowDetail = () => xrPage.locator('#media-browser-now-detail').textContent()
  const heard = (test, what) => xrPage.waitForFunction(test, undefined, { timeout: 20000 })
    .catch(async () => assert.fail(what + ': ' + JSON.stringify([await audio(), await nowDetail(), await xrPage.locator('#media-browser-status').textContent().catch(() => ''), placed(), shelf.state.calls.slice(-5)])))
  const sent = async (test, what) => { for (let i = 0; i < 100; i++) { if (placed() && test(placed())) return; await xrPage.waitForTimeout(100) } assert.fail(what + ': ' + JSON.stringify([placed(), await audio(), shelf.state.calls.slice(-5)])) }
  // The phone was 65 seconds in, five into the second file.
  shelf.state.listen(listener, book, { currentTime: 65, progress: 65 / 120 })
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('.media-browser__tab', { hasText: 'Audiobooks' }).click()
  await heard(() => document.querySelectorAll('#media-browser-grid .media-tile--book').length === 1 && /left$/.test(document.querySelector('.media-tile--book .media-tile__detail')?.textContent ?? ''), 'No book under way on the shelf')
  assert.equal(await xrPage.locator('.media-tile--book .media-tile__title').textContent(), 'The Long Walk')
  await heard(() => { const img = document.querySelector('.media-tile--book img'); return img?.complete && img.naturalWidth > 0 }, 'No cover on the book')
  if (shots) await xrPage.screenshot({ path: join(shots, 'audiobooks.png') })
  await xrPage.locator('.media-tile--book').click()
  await heard(() => { const player = document.querySelector('#shared-media-video'); return !player.paused && player.currentTime >= 5 && player.currentTime < 25 }, 'The book did not go on from the phone’s place')
  await heard(() => / \/ 2:00 · Out$/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? ''), 'No chapter in the strip')
  await xrPage.locator('#media-browser-speed').click()
  assert.equal((await audio()).rate, 1.25)
  assert.equal(await xrPage.locator('#media-browser-speed').textContent(), '1.25×')
  // Back 30 seconds is in the first file; pausing sends the place to Audiobookshelf.
  await xrPage.locator('#media-browser-prev').click()
  await heard(() => { const player = document.querySelector('#shared-media-video'); return !player.paused && player.currentTime >= 35 && /^0:[3-5]\d \//.test(document.querySelector('#media-browser-now-detail').textContent) }, 'It did not go back 30 seconds')
  assert.equal((await audio()).rate, 1.25, 'the speed goes on into the other file')
  await xrPage.locator('#media-browser-toggle').click()
  await sent(row => row.currentTime >= 35 && row.currentTime < 60, 'Pausing did not reach Audiobookshelf')
  // The chapters are a list; choosing one goes there.
  await xrPage.locator('#media-browser-chapters').click()
  await heard(() => [...document.querySelectorAll('.media-track__title')].map(row => row.textContent).join('|') === 'Out|Home', 'No list of chapters')
  await xrPage.locator('.media-track', { hasText: 'Home' }).click()
  await heard(() => / · Home$/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? '') && document.querySelector('#shared-media-video').currentTime >= 30, 'The chapter did not open')
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#media-browser-now')?.hidden === true)
  await sent(row => row.currentTime >= 90 && row.currentTime < 120, 'Stopping did not reach Audiobookshelf')
  await xrPage.locator('.media-browser__tab', { hasText: 'Recent' }).click()
  await xrPage.locator('#media-browser-grid .media-tile__title', { hasText: 'The Long Walk' }).waitFor()
  // Finished on the phone: it leaves Recent.
  shelf.state.listen(listener, book, { currentTime: 120, progress: 1 })
  await xrPage.locator('.media-browser__tab', { hasText: 'Comics' }).click()
  await xrPage.locator('.media-browser__tab', { hasText: 'Recent' }).click()
  await heard(() => ![...document.querySelectorAll('#media-browser-grid .media-tile__title')].some(row => row.textContent === 'The Long Walk'), 'A finished book stays in Recent')
  await xrPage.locator('.media-browser__tab', { hasText: 'Comics' }).click()
  await xrPage.locator('#media-browser-close').click()
  console.log('PASS an audiobook goes on from the place in Audiobookshelf, skips across its files, opens a chapter and sends its place back')

  // Virtual PC desktop: the admin starts it, sees decoded pictures on the screen
  // and drives the pointer and keyboard; the viewer sees it only while it is shared.
  const desk = client => client.locator('#world').evaluate(canvas => ({ state: JSON.parse(canvas.dataset.desktopState ?? 'null'), picture: JSON.parse(canvas.dataset.desktop ?? 'null') }))
  await page.waitForFunction(() => { const s = JSON.parse(document.querySelector('#world')?.dataset.desktopState ?? 'null'); return s?.available && s.canHost && !s.running })
  await xrPage.waitForFunction(() => { const s = JSON.parse(document.querySelector('#world')?.dataset.desktopState ?? 'null'); return s?.available && !s.canHost })
  assert.equal(await xrPage.locator('#desktop-panel').evaluate(panel => panel.hidden), true, 'a viewer sees no desktop controls while nothing is shared')
  assert.equal((await desk(page)).picture, null, 'nothing is shown before the admin starts it')
  const openPanels = await page.evaluate(() => [...document.querySelectorAll('#sheets > details')].filter(panel => panel.open).map(panel => { panel.open = false; return panel.id }))
  await tap(page, '#reset')
  await page.locator('#desktop-toggle').evaluate(button => button.click())
  await page.waitForFunction(() => { const d = JSON.parse(document.querySelector('#world')?.dataset.desktop ?? 'null'); return d?.pictures >= 3 && d.width === 640 && d.height === 360 && d.control && d.centre })
  assert.equal((await desk(xrPage)).picture, null, 'private until shown to the room')
  if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: join(shots, 'desktop.png') }) }
  const [deskX, deskY] = (await desk(page)).picture.centre.split(',').map(Number)
  desktopInput.length = 0
  await page.locator('#world').click({ position: { x: deskX, y: deskY } })
  await page.waitForFunction(() => JSON.parse(document.querySelector('#world')?.dataset.desktop ?? 'null')?.focused === true)
  await page.keyboard.press('KeyA')
  await page.waitForTimeout(300)
  const clicks = desktopInput.filter(row => row[0] === 'button')
  assert.deepEqual(clicks, [['button', 0, true], ['button', 0, false]], 'one left click reached the PC: ' + JSON.stringify(desktopInput))
  const landed = desktopInput.filter(row => row[0] === 'move').at(-1)
  assert.ok(landed && Math.abs(landed[1] - 32768) < 3000 && Math.abs(landed[2] - 32768) < 3000, 'the click landed mid-screen: ' + JSON.stringify(landed))
  assert.deepEqual(desktopInput.filter(row => row[0] === 'key'), [['key', 65, true], ['key', 65, false]])
  await page.locator('#desktop-share').evaluate(button => button.click())
  await xrPage.waitForFunction(() => { const d = JSON.parse(document.querySelector('#world')?.dataset.desktop ?? 'null'); return d?.pictures >= 2 && d.width === 640 && d.control === false })
  assert.equal(await xrPage.locator('#desktop-panel').evaluate(panel => panel.hidden), false)
  assert.equal(await xrPage.locator('#desktop-toggle').evaluate(button => button.hidden), true, 'a viewer gets no start, stop or share buttons')
  await page.locator('#desktop-toggle').evaluate(button => button.click())
  for (const client of [page, xrPage]) await client.waitForFunction(() => !document.querySelector('#world')?.dataset.desktop &&
    JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null')?.docked === false)
  assert.deepEqual((await desk(page)).state, { available: true, canHost: true, running: false, sharing: false, control: false })
  await page.evaluate(names => { for (const panel of document.querySelectorAll('#sheets > details')) if (names.includes(panel.id)) panel.open = true }, openPanels)
  console.log('PASS virtual PC desktop: admin starts it, pictures decode onto the screen, click and keys reach the PC, viewer sees it only while shared')
  await messagesOnTheTablet(page, xrPage, messages)
  // The jukebox stands to the left of the entrance: turn to it, open music on
  // the wall from its display, play a track from the wall, stop it at the jukebox.
  const resetJukeView = async () => {
    const before = Number(await xrPage.locator('#world').getAttribute('data-reset-count') ?? 0)
    await tap(xrPage, '#reset')
    await xrPage.waitForFunction(before => Number(document.querySelector('#world').dataset.resetCount) > before, before)
  }
  const jukePoint = async spot => {
    // Start from the authored pose each time. The reset is queued on the render
    // loop; do not turn before the frame that consumes it.
    await resetJukeView()
    // The turning is on a page of the tablet, which stays away here: beside it the picture is too narrow for all of the jukebox.
    // Sample projections after the button's actual click. A changed pixel
    // is not proof of yaw when a resize also shifts the old projection.
    await xrPage.evaluate(spot => {
      const canvas = document.querySelector('#world')
      const probe = window.__jukeProbe
      const projection = () => JSON.parse(canvas.dataset.jukebox ?? 'null')?.points?.[spot] || ''
      probe.before = projection()
      probe.recent = []
      const begin = () => {
        probe.observer = new MutationObserver(() => {
          probe.recent.push(projection())
          if (probe.recent.length > 8) probe.recent.shift()
        })
        probe.observer.observe(canvas, { attributes: true, attributeFilter: ['data-jukebox'] })
      }
      const turn = document.querySelector('[data-turn="-1"]')
      turn.addEventListener('click', begin, { capture: true, once: true })
      probe.listeners.push([turn, 'click', begin])
    }, spot)
    await tap(xrPage, '[data-turn="-1"]')
    await xrPage.waitForFunction(() => {
      const { recent } = window.__jukeProbe
      const current = recent.at(-1)
      return recent.length >= 2 && !!current && current === recent.at(-2)
    })
  }
  const jukeClick = async (spot, action, verify) => {
    const responses = []
    const noteResponse = response => {
      const route = new URL(response.url()).pathname
      if (route.includes('/media/') && /\/(items|stream|playback|private|revoke)$/.test(route))
        responses.push({ route: route.split('/').at(-1), status: response.status() })
    }
    // A request that was given up or never answered has no response to note.
    const noteFailure = request => {
      const route = new URL(request.url()).pathname
      if (route.includes('/media/')) responses.push({ route: route.split('/').at(-1), failed: request.failure()?.errorText })
    }
    xrPage.on('requestfailed', noteFailure)
    xrPage.on('response', noteResponse)
    await xrPage.evaluate(() => {
      const probe = window.__jukeProbe = { events: [], listeners: [] }
      const media = document.querySelector('#music-audio')
      const on = (target, event, cb) => {
        target?.addEventListener(event, cb, true)
        if (target) probe.listeners.push([target, event, cb])
      }
      const note = entry => { if (probe.events.length < 32) probe.events.push(entry) }
      for (const type of ['play', 'playing', 'pause', 'ended', 'error', 'loadedmetadata'])
        on(media, type, () => note([type, media.currentTime, media.error?.code ?? null]))
      for (const type of ['pointerdown', 'pointerup', 'click'])
        on(document, type, e => note([type, e.clientX, e.clientY, e.target?.tagName, e.target?.id]))
    })
    try {
      await jukePoint(spot)
      await xrPage.locator('#world').scrollIntoViewIfNeeded()
      const target = await xrPage.evaluate(spot => {
        const canvas = document.querySelector('#world')
        const c = canvas.getBoundingClientRect()
        const [x, y] = JSON.parse(canvas.dataset.jukebox).points[spot].split(',').map(Number)
        const clientX = c.left + x, clientY = c.top + y
        const hit = document.elementFromPoint(clientX, clientY)
        const point = { clientX, clientY, x, y, tag: hit?.tagName, id: hit?.id, onCanvas: hit === canvas }
        window.__jukeProbe.point = point
        return point
      }, spot)
      assert.equal(target.onCanvas, true, 'Projected cabinet action must hit the room canvas')
      if (shots && spot === 'library') await xrPage.screenshot({ path: join(shots, 'jukebox.png') })
      await xrPage.mouse.click(target.clientX, target.clientY)
      await verify()
      await resetJukeView()
    } catch (cause) {
      const state = await xrPage.evaluate(() => {
        const canvas = document.querySelector('#world')
        const juke = JSON.parse(canvas?.dataset.jukebox ?? 'null')
        const wall = JSON.parse(canvas?.dataset.posterWall ?? 'null')
        const media = [...document.querySelectorAll('#flat-music audio')].find(audio => audio.src) ?? document.querySelector('#music-audio')
        const { before, recent, point, events } = window.__jukeProbe
        return {
          before, recent, point, events, juke, wall: wall && { docked: wall.docked, library: wall.library },
          browserStatus: document.querySelector('#media-browser-status')?.textContent,
          playbackStatus: document.querySelector('#music-status')?.textContent,
          media: media && { time: media.currentTime, duration: media.duration, paused: media.paused,
            ready: media.readyState, network: media.networkState, error: media.error?.code ?? null },
        }
      })
      throw new Error('In-world Jukebox ' + action + ' failed: ' + JSON.stringify({ ...state, responses }), { cause })
    } finally {
      xrPage.off('response', noteResponse)
      xrPage.off('requestfailed', noteFailure)
      await xrPage.evaluate(() => {
        const { observer, listeners } = window.__jukeProbe
        observer?.disconnect()
        for (const [target, event, cb] of listeners) target.removeEventListener(event, cb, true)
        delete window.__jukeProbe
      })
    }
  }
  const jukeboxStopped = () => xrPage.waitForFunction(() =>
    JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null')?.playing === false &&
    document.querySelector('#media-browser-now')?.hidden === true &&
    [...document.querySelectorAll('#flat-music audio')].every(audio => audio.paused))
  await xrPage.waitForFunction(() => { const j = JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null'); return j?.available && j.music && !j.playing })
  // Its own shelves turn on its own face, and leave the library where it was.
  const jukePage = name => () => xrPage.waitForFunction(name => JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null')?.page === name, name)
  await jukeClick('album', 'Albums', jukePage('album'))
  await jukeClick('back', 'Back', jukePage('now'))
  await jukeClick('library', 'Library', () => xrPage.waitForFunction(() => {
    const wall = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null')
    return wall?.library === 'Music' && wall.tiles[0] === 'Albums'
  }))
  // From the shelves to the folders; the wall is a view of the same library.
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('#media-browser-grid .media-tile', { hasText: 'Folders' }).click()
  await xrPage.waitForFunction(() => document.querySelector('.media-track .media-track__title')?.textContent === 'silence')
  await xrPage.locator('#media-browser-close').click()
  // Browse can move the poster wall, and the reset has just turned the camera.
  // A stale projected tile can hit the floor (Tap to go) instead of the wall.
  const musicTile = await xrPage.evaluate(() => new Promise((resolve, reject) => {
    const canvas = document.querySelector('#world')
    let last, stable = 0
    const observer = new MutationObserver(() => {
      const wall = JSON.parse(canvas.dataset.posterWall ?? 'null')
      const point = wall?.library === 'Music' && wall.tiles[0] === 'silence' ? wall.tile0 : ''
      stable = point && point === last ? stable + 1 : 0
      last = point
      if (stable < 2) return
      clearTimeout(timeout)
      observer.disconnect()
      resolve(point)
    })
    const timeout = setTimeout(() => {
      observer.disconnect()
      reject(new Error('The first Music tile never settled in the room view'))
    }, 10000)
    observer.observe(canvas, { attributes: true, attributeFilter: ['data-poster-wall'] })
  }))
  const [musicX, musicY] = musicTile.split(',').map(Number)
  await xrPage.locator('#world').click({ position: { x: musicX, y: musicY } })
  try {
    // Polled on a timer, not on animation frames: the fixture track is two seconds long.
    await xrPage.waitForFunction(() => { const j = JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null')
      return j?.playing && j.running && j.title === 'silence' && [...document.querySelectorAll('#flat-music audio')].some(audio => audio.currentTime > 0.2) }, undefined, { polling: 50 })
  } catch (error) {
    console.error('Jukebox play diagnostic', await xrPage.evaluate(() => ({ jukebox: document.querySelector('#world')?.dataset.jukebox,
      wall: document.querySelector('#world')?.dataset.posterWall, zone: document.querySelector('#world')?.dataset.zone,
      fps: document.querySelector('#fps')?.textContent, status: document.querySelector('#media-browser-status')?.textContent,
      audio: [...document.querySelectorAll('#flat-music audio')].map(audio => [audio.currentTime, audio.paused, audio.getAttribute('src')]) })))
    throw error
  }
  assert.equal(await xrPage.locator('#world').getAttribute('data-cinema-visible'), 'false')
  await jukeClick('stop', 'Stop selected song', jukeboxStopped)
  await xrPage.waitForFunction(() => JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null')?.shuffle === true)
  await jukeClick('shuffle-all', 'Shuffle everything', () => xrPage.waitForFunction(() => {
    const j = JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null')
    return j?.playing && j.running && j.detail.includes('Shuffle') &&
      [...document.querySelectorAll('#flat-music audio')].some(audio => audio.currentTime > 0.1)
  }))
  await jukeClick('stop', 'Stop shuffled songs', jukeboxStopped)
  await tap(xrPage, '#media-browser-open')
  assert.equal(await xrPage.locator('.media-browser__tab', { hasText: 'Mature audio' }).count(), 0)
  assert.equal(await xrPage.locator('#media-browser-shuffle-source').isVisible(), false)
  await xrPage.locator('#media-browser-close').click()
  // Choosing what the gallery plays starts with every category that fits a slideshow: pictures, and neither films, comics nor music.
  await show(page, '#gallery-panel')
  const folderWall = () => page.evaluate(() => [document.querySelector('#gallery-pick-path').textContent, document.querySelector('#gallery-pick-wall').innerText, [...document.querySelectorAll('#gallery-pick-wall .media-tile__title')].map(title => title.textContent).join()])
  await page.waitForFunction(() => [...document.querySelectorAll('#gallery-pick-wall .media-tile__title')].map(title => title.textContent).join() === 'Photos', undefined, { timeout: 15000 })
    .catch(async () => assert.fail('The gallery offers only the photos for a slideshow, not ' + JSON.stringify(await folderWall())))
  await show(page, '#gallery-panel', false)
  await tap(page, '#media-browser-open')
  const mature = page.locator('#media-mature-toggle')
  const pinDialog = page.locator('#media-pin-dialog')
  const matureTab = page.locator('.media-browser__tab', { hasText: 'Mature audio' })
  const enterPin = async (digits) => {
    for (const digit of digits) await pinDialog.locator('[data-pin-key="' + digit + '"]').click()
    await pinDialog.locator('[data-pin-key="submit"]').click()
  }
  await mature.waitFor()
  assert.equal(await mature.getAttribute('aria-pressed'), 'false')
  assert.equal(await matureTab.count(), 0)
  await mature.click()
  await matureTab.waitFor()
  await mature.click()
  await page.locator('#media-mature-pin').click()
  await enterPin('4172')
  await enterPin('4172')
  await pinDialog.waitFor({ state: 'hidden' })
  await mature.click()
  await pinDialog.waitFor()
  assert.equal(await matureTab.count(), 0)
  await enterPin('4172')
  await matureTab.waitFor()
  await matureTab.click()
  const matureStar = page.getByRole('button', { name: /Add private.story.fixture to favorites/i })
  await matureStar.click()
  await page.getByRole('button', { name: /Remove private.story.fixture from favorites/i }).waitFor()
  await page.getByRole('button', { name: 'Favorites', exact: true }).first().click()
  await page.locator('#media-browser-grid .media-tile--audio', { hasText: /private.story.fixture/i }).waitFor()
  await mature.click()
  await page.locator('#media-browser-grid .media-tile--audio', { hasText: /private.story.fixture/i }).waitFor({ state: 'detached' })
  await mature.click()
  await pinDialog.waitFor()
  assert.equal(await page.locator('#media-browser-grid .media-tile--audio', { hasText: /private.story.fixture/i }).count(), 0)
  await enterPin('4172')
  await page.locator('#media-browser-grid .media-tile--audio', { hasText: /private.story.fixture/i }).waitFor()
  await matureTab.click()
  const shuffleButton = page.locator('#media-browser-shuffle')
  const sourceButton = page.locator('#media-browser-shuffle-source')
  const autoButton = page.locator('#media-browser-shuffle-continue')
  assert.equal(await sourceButton.getAttribute('aria-pressed'), 'false')
  const playingTrack = (other = '') => page.waitForFunction(other => {
    const title = document.querySelector('#media-browser-now-title')?.textContent
    // One track may still be fading out under the new one, and the new one has no length until it has loaded.
    const playing = [...document.querySelectorAll('#flat-music audio')].filter(audio => !audio.paused)
    return title && title !== other && playing.length === 1 && Number.isFinite(playing[0].duration) && playing[0].currentTime > .05 ? title : false
  }, other, { polling: 50 }).then(handle => handle.jsonValue())
  const finishTrack = () => page.evaluate(() => { for (const audio of document.querySelectorAll('#flat-music audio')) if (!audio.paused && Number.isFinite(audio.duration)) audio.currentTime = audio.duration - .12 })
  await shuffleButton.click()
  const firstShuffle = await playingTrack()
  assert.match(firstShuffle, /silence|second.track/i)
  await shuffleButton.click()
  const secondShuffle = await playingTrack(firstShuffle)
  assert.match(secondShuffle, /silence|second.track/i)
  await finishTrack()
  await playingTrack(secondShuffle)
  await autoButton.click()
  assert.equal(await autoButton.getAttribute('aria-pressed'), 'false')
  // The fixtures are two seconds long: what plays once auto-next is off is the one that has to stay.
  const thirdShuffle = await page.locator('#media-browser-now-title').textContent()
  await finishTrack()
  await page.waitForFunction(() => document.querySelector('#media-browser-toggle')?.textContent === 'Play' && [...document.querySelectorAll('#flat-music audio')].every(audio => audio.paused))
  assert.equal(await page.locator('#media-browser-now-title').textContent(), thirdShuffle)
  await sourceButton.click()
  await shuffleButton.click()
  assert.match(await playingTrack(thirdShuffle), /private.story.fixture/i)
  await mature.click()
  await page.locator('#media-browser-now').waitFor({ state: 'hidden' })
  assert.equal(await matureTab.count(), 0)
  assert.equal(await pinDialog.isVisible(), false)
  await mature.click()
  await pinDialog.waitFor()
  await pinDialog.locator('[data-pin-key="cancel"]').click()
  await page.locator('#media-browser-close').click()
  console.log('PASS index shuffle changes tracks, advances by default, can stop auto-next, and uses explicitly selected mature audio')
  console.log('PASS jukebox turns its own shelves, opens music on the wall, shows the playing track and stops it')
  // A film the browser cannot decode plays converted, and seeking restarts the
  // stream at the film position.
  await tap(xrPage, '#media-browser-open')
  await xrPage.locator('.media-browser__tab', { hasText: 'Video' }).click()
  await xrPage.waitForFunction(() => [...document.querySelectorAll('.media-tile--video .media-tile__title')].some(t => /legacy/.test(t.textContent)))
  const streamLog = []
  const onResponse = response => { if (response.url().includes('/stream?')) streamLog.push(response.status() + ' ' + response.url().replace(/^.*\/media/, '') + ' ' + JSON.stringify(response.headers())) }
  const onFailed = request => { if (request.url().includes('/stream?')) streamLog.push('failed ' + request.failure()?.errorText) }
  xrPage.on('response', onResponse); xrPage.on('requestfailed', onFailed)
  await xrPage.locator('.media-tile--video', { hasText: 'legacy' }).click()
  const mediaState = () => xrPage.evaluate(log => {
    const video = document.querySelector('#shared-media-video')
    return JSON.stringify({ status: document.querySelector('#shared-media-status')?.textContent,
      browser: document.querySelector('#media-browser-status')?.textContent,
      detail: document.querySelector('#media-browser-now-detail')?.textContent,
      cinema: document.querySelector('#world')?.dataset.cinemaVisible, src: video?.getAttribute('src'),
      canPlay: video?.canPlayType('video/x-matroska'), ready: video?.readyState, network: video?.networkState,
      error: video?.error?.code, message: video?.error?.message, time: video?.currentTime, width: video?.videoWidth,
      log })
  }, streamLog)
  try {
    await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cinemaVisible === 'true' &&
      document.querySelector('#shared-media-video')?.currentTime > 0.5 &&
      / · converted$/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? ''), null, { timeout: 45000 })
  } catch (error) { throw new Error('Converted film did not start: ' + await mediaState(), { cause: error }) }
  xrPage.off('response', onResponse); xrPage.off('requestfailed', onFailed)
  assert.match(await xrPage.locator('#media-browser-now-detail').textContent(), /^0:\d\d \/ 0:40/)
  await xrPage.locator('#media-browser-next').click()
  await xrPage.waitForFunction(() => /^0:(1[5-9]|2\d)/.test(document.querySelector('#media-browser-now-detail')?.textContent ?? '') &&
    document.querySelector('#shared-media-video')?.currentTime > 0.3, null, { timeout: 45000 })
  const convertedUrl = await xrPage.locator('#shared-media-video').getAttribute('src')
  assert.match(convertedUrl, /\/stream\?t=1\d/)
  await xrPage.locator('#media-browser-stop').click()
  await xrPage.waitForFunction(() => document.querySelector('#media-browser-now')?.hidden === true)
  await xrPage.waitForFunction(async url => (await fetch(url, { credentials: 'include', cache: 'no-store' })).status === 403, convertedUrl)
  console.log('PASS unplayable MKV converted on the room service, with seeking and revocation')
  for (const client of [page, xrPage]) await show(client, '#flat-chat')
  // Synthetic device ID; use the existing fake microphone for actual media.
  await page.evaluate(() => {
    const devices = navigator.mediaDevices
    const capture = devices.getUserMedia.bind(devices)
    let calls = 0
    let lastAudio
    let lastTrack
    devices.enumerateDevices = async () => [
      { kind: 'audioinput', deviceId: 'test-mic', label: 'Test microphone', groupId: '', toJSON() {} },
      { kind: 'videoinput', deviceId: 'test-camera', label: 'Test camera', groupId: '', toJSON() {} },
      { kind: 'audiooutput', deviceId: 'test-speaker', label: 'Test speaker', groupId: '', toJSON() {} },
    ]
    devices.getUserMedia = async constraints => {
      calls++
      lastAudio = constraints.audio
      const stream = await capture({ audio: true, video: false })
      lastTrack = stream.getAudioTracks()[0]
      return stream
    }
    const outputs = []
    Object.defineProperty(HTMLMediaElement.prototype, 'setSinkId', {
      configurable: true, value: async function (id) {
        outputs.push({ id, muted: this.muted })
      },
    })
    window.voiceDeviceProbe = {
      outputs: () => outputs,
      calls: () => calls, audio: () => lastAudio,
      disconnect: () => lastTrack?.dispatchEvent(new Event('ended')),
    }
  })
  await page.locator('#voice-refresh-devices').click()
  await page.locator('#voice-microphone option[value="test-mic"]').waitFor({ state: 'attached' })
  assert.equal(await page.locator('#voice-microphone option[value="test-camera"]').count(), 0)
  assert.equal(await page.evaluate(() => window.voiceDeviceProbe.calls()), 0)
  assert.equal(await page.locator('#voice-microphone').inputValue(), '')
  await page.locator('#voice-microphone').selectOption('test-mic')
  await page.locator('#voice-speaker').selectOption('test-speaker')
  await xrPage.evaluate(() => {
    navigator.mediaDevices.enumerateDevices = async () => [
      { kind: 'audiooutput', deviceId: 'missing-speaker', label: 'Unavailable test speaker', groupId: '', toJSON() {} },
    ]
    Object.defineProperty(HTMLMediaElement.prototype, 'setSinkId', {
      configurable: true, value: async function () { throw Error('synthetic device failure') },
    })
  })
  await xrPage.locator('#voice-refresh-devices').click()
  await xrPage.locator('#voice-speaker option[value="missing-speaker"]').waitFor({ state: 'attached' })
  await xrPage.locator('#voice-speaker').selectOption('missing-speaker')
  assert.equal(await page.locator('#voice-panel').getAttribute('data-joined'), 'false')
  for (const client of [page, xrPage]) {
    assert.equal(await client.locator('#voice-panel').getAttribute('data-joined'), 'false')
    await client.locator('#voice-join').click()
    await client.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.joined === 'true')
  }
  for (const client of [page, xrPage]) {
    await client.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.connected === '1')
    assert.equal(await client.locator('#voice-panel').getAttribute('data-talking'), 'false')
    assert.equal(await client.locator('#voice-microphone').isDisabled(), true)
    assert.equal(await client.locator('#voice-speaker').isDisabled(), true)
  }
  assert.deepEqual(await page.evaluate(() => window.voiceDeviceProbe.audio()), { deviceId: { exact: 'test-mic' } })
  assert.equal(await page.evaluate(() => window.voiceDeviceProbe.calls()), 1)
  const peerControls = page.getByRole('group', { name: 'Individual voice peers' })
  const peerAudio = peerControls.locator('audio')
  await page.waitForFunction(() => window.voiceDeviceProbe.outputs().length > 0)
  assert.deepEqual(await page.evaluate(() => window.voiceDeviceProbe.outputs()[0]), { id: 'test-speaker', muted: true })
  await page.waitForFunction(() => document.querySelector('#voice-panel audio')?.muted === false)
  assert.equal(await page.locator('#voice-proximity').isChecked(), false)
  assert.equal(await peerAudio.evaluate(audio => audio.volume), 1)
  // Keep the actual room socket and peer identity; alter only the remote
  // client's outgoing pose in this synthetic two-browser test.
  await xrPage.evaluate(() => {
    const send = WebSocket.prototype.send
    window.voiceFar = false
    WebSocket.prototype.send = function (data) {
      if (window.voiceFar && typeof data === 'string') {
        const message = JSON.parse(data)
        if (message.type === 'pose') {
          message.pose.head.position = [100, 2, 100]
          data = JSON.stringify(message)
        }
      }
      return send.call(this, data)
    }
  })
  await page.locator('#voice-proximity').check()
  await xrPage.evaluate(() => { window.voiceFar = true })
  await page.waitForFunction(() => document.querySelector('#voice-panel audio')?.volume === 0)
  assert.equal(await peerAudio.evaluate(audio => audio.muted), false)
  await page.locator('#voice-proximity').uncheck()
  assert.equal(await peerAudio.evaluate(audio => audio.volume), 1)
  await xrPage.evaluate(() => { window.voiceFar = false })
  await xrPage.waitForFunction(() => document.querySelector('#voice-output-status')?.textContent.includes('Audio remains muted'))
  const failedAudio = xrPage.getByRole('group', { name: 'Individual voice peers' }).locator('audio')
  assert.equal(await failedAudio.evaluate(audio => audio.muted), true)
  await xrPage.locator('#voice-mute').click()
  await xrPage.locator('#voice-mute').click()
  assert.equal(await failedAudio.evaluate(audio => audio.muted), true)
  await peerControls.getByRole('button', { name: 'Mute voice peer 1', exact: true }).click()
  assert.equal(await peerAudio.evaluate(audio => audio.muted), true)
  await page.locator('#voice-mute').click()
  await page.locator('#voice-mute').click()
  assert.equal(await peerAudio.evaluate(audio => audio.muted), true)
  await page.locator('#voice-mute').click()
  await peerControls.getByRole('button', { name: 'Unmute voice peer 1', exact: true }).click()
  assert.equal(await peerAudio.evaluate(audio => audio.muted), true)
  await page.locator('#voice-mute').click()
  assert.equal(await peerAudio.evaluate(audio => audio.muted), false)
  await page.locator('#voice-talk').focus()
  await page.keyboard.down('Space')
  assert.equal(await page.locator('#voice-panel').getAttribute('data-talking'), 'true')
  await page.keyboard.up('Space')
  assert.equal(await page.locator('#voice-panel').getAttribute('data-talking'), 'false')
  await xrPage.locator('#enter').click()
  await xrPage.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Exit VR')
  await xrPage.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5)
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrMic === 'muted')
  assert.equal(await xrPage.evaluate(() => window.__holodeckMicLabels.length), 0,
    'A stowed tablet draws no mute popup')
  // Voice is joined, so two clicks of a stick never open the microphone, and a hold is the microphone and never the tablet.
  assert.equal(await stickTwice(xrPage), 'left')
  await xrPage.waitForFunction(() => window.__holodeckMicLabels.includes('Mic muted · Hold B or Y to talk'))
  assert.equal(await xrPage.locator('#voice-panel').getAttribute('data-talking'), 'false', 'two clicks do not talk')
  for (const [hand, button] of [['left', 'y-button'], ['right', 'b-button']]) {
    await xrPage.evaluate(([hand, button]) => window.__holodeckTestDevice.controllers[hand].updateButtonValue(button, 1), [hand, button])
    await xrPage.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.talking === 'true')
    await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrMic === 'live')
    await xrPage.evaluate(([hand, button]) => window.__holodeckTestDevice.controllers[hand].updateButtonValue(button, 0), [hand, button])
    await xrPage.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.talking === 'false')
    await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrMic === 'muted')
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-tablet-holder'), 'left', 'a hold leaves the tablet where it is')
  }
  await xrPage.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('b-button', 1))
  await xrPage.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.talking === 'true')
  await xrPage.evaluate(() => window.__holodeckTestSession.end())
  await xrPage.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Enter VR')
  assert.equal(await xrPage.locator('#voice-panel').getAttribute('data-talking'), 'false')
  assert.equal(await xrPage.locator('#world').getAttribute('data-xr-mic'), 'hidden')
  await xrPage.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('b-button', 0))
  await xrPage.locator('#voice-join').click()
  await page.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.connected === '0')
  assert.equal(await peerControls.getByRole('button').count(), 0)
  assert.equal(await peerAudio.count(), 0)
  await page.evaluate(() => window.voiceDeviceProbe.disconnect())
  await page.waitForFunction(() => document.querySelector('#voice-panel')?.dataset.joined === 'false')
  assert.match(await page.locator('#voice-status').textContent(), /Microphone disconnected/,
    'Room: ' + await page.locator('#status').textContent() + ' · page errors: ' + JSON.stringify(errors) + ' · VR page errors: ' + JSON.stringify(xrErrors))
  assert.equal(await page.locator('#voice-microphone').isEnabled(), true)
  await page.locator('#voice-refresh-devices').click()
  assert.equal(await page.locator('#voice-panel').getAttribute('data-joined'), 'false')
  console.log('PASS explicit LAN WebRTC fake-microphone consent, peer connection, microphone controls, push-to-talk and leave')
  await xrPage.locator('#chat-text').fill('<b>hello from viewer</b>')
  await xrPage.locator('#chat-send').click()
  await xrPage.waitForFunction(() => document.querySelector('#chat-status')?.textContent === 'Delivered to room')
  await page.waitForFunction(() => document.querySelector('#chat-log')?.textContent?.includes('<b>hello from viewer</b>'))
  assert.equal(await page.locator('#chat-log b').count(), 0)
  assert.match(await page.locator('#chat-log').textContent(), /^Robin: /)
  await page.getByRole('button', { name: 'Mute Robin' }).click()
  assert.equal(await page.locator('#chat-log li').count(), 0)
  await page.locator('#chat-muted').selectOption('2')
  await page.locator('#chat-unmute').click()
  await page.locator('#chat-text').fill('Welcome to the threshold')
  await page.locator('#chat-send').click()
  await xrPage.waitForFunction(() => document.querySelector('#chat-log')?.textContent?.includes('Welcome to the threshold'))
  for (const client of [page, xrPage]) await show(client, '#flat-chat', false)
  console.log('PASS private human chat, authenticated sender, literal text, local mute and receipt')
  assert.equal(await xrPage.locator('#world').getAttribute('data-tool-object-count'), '1')
  for (const client of [page, xrPage]) await show(client, '#flat-arrange')
  await xrPage.locator('#move-object').selectOption('npc')
  assert.equal(await xrPage.locator('#world').getAttribute('data-tool-selected-object'), 'npc')
  await xrPage.locator('#follow-character').click()
  await xrPage.waitForFunction(() => document.querySelector('#move-status')?.textContent === 'Move denied')
  assert.equal(await xrPage.locator('#stop-character-walk').isDisabled(), true)
  await xrPage.locator('#character-walk').check()
  await xrPage.getByRole('button', { name: 'Move object east' }).click()
  await xrPage.waitForFunction(() => document.querySelector('#move-status')?.textContent === 'Move denied')
  assert.match(await xrPage.locator('#status').textContent(), /connected/)
  await page.locator('#move-object').selectOption('npc')
  await page.locator('#character-walk').check()
  await page.getByRole('button', { name: 'Move object east' }).click()
  await page.waitForFunction(() => document.querySelector('#move-status')?.textContent === 'Move confirmed')
  for (const client of [page, xrPage]) {
    await client.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '2')
  }
  assert.equal(await page.locator('#character-walk').isChecked(), false)
  assert.equal(await page.locator('#character-walk').isDisabled(), true)
  assert.equal(await page.locator('#follow-character').isDisabled(), true)
  for (const client of [page, xrPage]) await show(client, '#flat-arrange', false)
  console.log('PASS viewer cannot follow or walk characters; authorized owner step updates both clients and clears walk mode')
  // Keep the desktop owner connected; reconnect the emulated headset as an
  // authorized owner before exercising real WebXR input.
  await tap(xrPage, '#leave-room')
  await joinRoom(xrPage, 'mock.jwt.owner', 2)
  assert.equal(await xrPage.locator('#chat-log li').count(), 0)
  const triggerAt = async (x, z) => {
    await xrPage.evaluate(async ({ x, z }) => {
      const device = window.__holodeckTestDevice
      const controller = device.controllers.right
      const session = window.__holodeckTestSession
      const world = document.querySelector('#world').dataset
      const frames = count => new Promise((resolve, reject) => {
        let pending
        const deadline = setTimeout(() => {
          session.cancelAnimationFrame(pending)
          reject(new Error('Quest emulator did not render the controller input'))
        }, 8000)
        const tick = () => {
          if (--count > 0) pending = session.requestAnimationFrame(tick)
          else { clearTimeout(deadline); resolve() }
        }
        pending = session.requestAnimationFrame(tick)
      })
      // Convert the desired Babylon LH floor coordinates into the emulator's
      // RH tracking origin relative to the current headset translation.
      controller.position.set(
        device.position.x + x - Number(world.xrPoseX),
        device.position.y + 2.5 - Number(world.xrPoseY),
        device.position.z - z + Number(world.xrPoseZ),
      )
      controller.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)
      // IWER samples gamepad and pointer poses on XR frames. Fixed wall-clock
      // sleeps can both elapse between frames on a loaded software renderer.
      await frames(2)
      controller.updateButtonValue('trigger', 1)
      try { await frames(2) }
      finally { controller.updateButtonValue('trigger', 0) }
      await frames(2)
    }, { x, z })
  }
  assert.equal(await xrPage.locator('#world').getAttribute('data-tool-haptics'), 'false')
  await show(xrPage, '#flat-settings')
  await xrPage.locator('#tool-haptics').click()
  assert.equal(await xrPage.locator('#tool-haptics').getAttribute('aria-pressed'), 'true')
  await xrPage.locator('#tool-haptics').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-tool-haptics'), 'false')
  await xrPage.locator('#tool-size').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-tablet-size'), 'large')
  await xrPage.locator('#tool-size').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-tablet-size'), 'regular')
  // Test actual flat pointer input before the immersive emulator covers the DOM.
  await xrPage.locator('#tool-grip-placement').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-grip-placement'), 'near')
  await xrPage.locator('#tool-grip-placement').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-grip-placement'), 'raised')
  await xrPage.locator('#tool-grip-placement').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-grip-placement'), 'standard')
  await xrPage.locator('#tool-snap').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-snap-angle'), '45')
  await xrPage.locator('#tool-snap').click()
  await xrPage.locator('#tool-snap').click()
  assert.equal(await xrPage.locator('#world').getAttribute('data-snap-angle'), '30')
  await xrPage.locator('#tool-equipment').selectOption('storybook-cottage')
  assert.equal(await xrPage.locator('#world').getAttribute('data-equipment-style'), 'storybook-cottage')
  assert.equal(await page.locator('#world').getAttribute('data-equipment-style'), 'kind-robots-nexus')
  assert.equal(await xrPage.locator('#tool-clipboard, #tool-choice, #walkthrough-panel').count(), 0)
  await tablet(xrPage, false)
  const xrEnter = xrPage.locator('#enter')
  console.log('PASS isolated Quest 2 emulator installed')
  await xrPage.waitForFunction(() => !document.querySelector('#enter')?.disabled)
  for (let cycle = 0; cycle < 2; cycle++) {
    await xrEnter.click()
    await xrPage.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Exit VR')
    await xrPage.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5)
    await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrHands === '2')
    // The help card appears on entry and the page knows which commit it runs.
    await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrHelp === 'shown')
    assert.match(await xrPage.locator('#world').getAttribute('data-build') ?? '', /^([0-9a-f]{7,40}|unknown)$/)
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-equipment-gloves'), '#79563e/#6c9a68')
    await tablet(xrPage, true)
    await xrPage.locator('#tool-equipment').selectOption('cyberpunk-operations')
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-equipment-gloves'), '#21273e/#70caff')
    await xrPage.locator('#tool-equipment').selectOption('storybook-cottage')
    await tablet(xrPage, false)
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-tool'), 'none')
    await xrPage.evaluate(async () => {
      const controller = window.__holodeckTestDevice.controllers.left
      // Edge-on grip under a tilted wrist; the display needs to remain readable.
      controller.quaternion.set(0, Math.SQRT1_2, 0, Math.SQRT1_2)
    })
    // A squeeze, either upper face button, and one click of a stick do not open the tablet.
    assert.equal(await xrTap('left', 'squeeze'), 'none', 'a grip does not open the tablet')
    assert.equal(await xrTap('left', 'y-button'), 'none')
    assert.equal(await xrTap('left', 'thumbstick'), 'none')
    assert.equal(await xrTap('right', 'thumbstick'), 'none', 'one click of each is not two of one')
    assert.equal(await xrTap('right', 'b-button'), 'none')
    assert.equal(await stickTwice(xrPage), 'left')
    await xrPage.waitForFunction(tool => document.querySelector('#world')?.dataset.xrTool === tool, 'tablet')
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-tablet-page'), 'powers', 'the tablet opens on the superpowers')
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-equipment-shell'), '#79563e')
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-grip-offset'), '0,0.115,0.13')
    // The emulator's immersive canvas intercepts real DOM pointer events.
    // Invoke the same local control to verify its effect on the held mesh.
    await xrPage.locator('#tool-grip-placement').evaluate(button => button.click())
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-grip-offset'), '0,0.115,0.09')
    assert.equal(await page.locator('#world').getAttribute('data-grip-placement'), 'standard')
    await xrPage.locator('#tool-grip-placement').evaluate(button => button.click())
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-grip-offset'), '0,0.155,0.13')
    await xrPage.locator('#tool-grip-placement').evaluate(button => button.click())
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-grip-offset'), '0,0.115,0.13')
    if (cycle === 0) {
      assert.equal(await xrTap('left', 'squeeze'), 'left', 'a grip does not put it away')
      assert.equal(await xrTap('right', 'b-button'), 'left', 'B does not move it')
      assert.equal(await stickTwice(xrPage), 'none', 'two more put it away')
      assert.equal(await stickTwice(xrPage, 'right'), 'right', 'the right stick has it in the right hand')
      assert.equal(await stickTwice(xrPage), 'left', 'and the left one takes it over')
      assert.equal(await stickTwice(xrPage), 'none')
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrTool === 'none')
    }
    if (cycle === 1) {
      // Rotate the holding wrist to edge-on. The panel is still viewer-facing.
      // A grip well away from the panel does not take it; a near grip does.
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrTabletFacing === 'viewer')
      const pass = async near => xrPage.evaluate(async near => {
        const { left, right } = window.__holodeckTestDevice.controllers
        left.quaternion.set(0, 0, 0, 1)
        right.position.set(left.position.x + (near ? 0.04 : 1), left.position.y + 0.115, left.position.z - 0.13)
        await new Promise(resolve => setTimeout(resolve, 200))
        right.updateButtonValue('squeeze', 1)
        await new Promise(resolve => setTimeout(resolve, 100))
        right.updateButtonValue('squeeze', 0)
      }, near)
      await pass(false)
      assert.equal(await xrPage.locator('#world').getAttribute('data-xr-tablet-holder'), 'left')
      await pass(true)
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrTabletHolder === 'right')
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrTabletFacing === 'viewer')
      assert.equal(await stickTwice(xrPage, 'right'), 'none')
      console.log('PASS two clicks of a stick open the tablet in that hand, take it over and put it away, and a grip passes it across')
    }
    assert.equal(await xrPage.locator('#reset').isDisabled(), true)
    try {
      await page.waitForFunction(() => document.querySelector('#world')?.dataset.remotePlayers === '1')
    } catch (error) {
      const state = client => client.evaluate(() => {
        const d = document.querySelector('#world')?.dataset ?? {}
        return { remote: d.remotePlayers, revision: d.roomRevision, zone: d.zone, xr: [d.xrPoseX, d.xrPoseY, d.xrPoseZ], tool: d.xrTool,
          holder: d.xrTabletHolder, status: document.querySelector('#status')?.textContent, enter: document.querySelector('#enter')?.textContent }
      })
      console.error('Presence diagnostic', cycle, { page: await state(page), xr: await state(xrPage), xrErrors })
      throw error
    }
    const x = Number(await xrPage.locator('#world').getAttribute('data-xr-pose-x'))
    assert.ok(Number.isFinite(x))
    await xrPage.evaluate(() => { window.__holodeckTestDevice.position.x += 0.35 })
    await xrPage.waitForFunction(before => {
      const current = Number(document.querySelector('#world')?.dataset.xrPoseX)
      return Number.isFinite(current) && Math.abs(current - before) > 0.2
    }, x)
    if (cycle === 0) {
      await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.remoteHands) >= 1)
      await triggerAt(1, 0)
      await xrPage.waitForFunction(() => document.querySelector('#move-object')?.value === 'npc')
      await triggerAt(3, -1)
      try {
        await xrPage.waitForFunction(() => document.querySelector('#move-status')?.textContent === 'Move confirmed')
      } catch (error) {
        console.error('Quest placement diagnostic', await xrPage.evaluate(() => ({
          status: document.querySelector('#move-status')?.textContent,
          selected: document.querySelector('#move-object')?.value,
          revision: document.querySelector('#world')?.dataset.roomRevision,
          tool: document.querySelector('#world')?.dataset.xrTool,
        })))
        throw error
      }
      for (const client of [page, xrPage]) {
        await client.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '3')
      }
      console.log('PASS real emulated trigger selects and places an object; desktop receives revision')
      await triggerAt(3, -1)
      await xrPage.waitForFunction(() => document.querySelector('#move-object')?.value === 'npc')
      await xrPage.locator('#character-walk').evaluate(button => button.click())
      await triggerAt(4.75, -1)
      try {
        await xrPage.waitForFunction(() => document.querySelector('#move-status')?.textContent === 'Walk destination reached')
      } catch (error) {
        const d = await xrPage.evaluate(() => {
          const w = document.querySelector('#world')?.dataset ?? {}
          return { status: document.querySelector('#move-status')?.textContent, object: document.querySelector('#move-object')?.value,
            revision: w.roomRevision, zone: w.zone, xr: [w.xrPoseX, w.xrPoseY, w.xrPoseZ] }
        })
        console.error('Walk diagnostic', d, { xrErrors })
        throw error
      }
      for (const client of [page, xrPage]) {
        await client.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '5')
      }
      assert.equal(await xrPage.locator('#stop-character-walk').isDisabled(), true)
      console.log('PASS emulated floor destination walks two authorized steps and stops')
      const { ticket } = await post('/rooms/' + ROOM + '/ticket', {})
      const owner = new WebSocket(roomOrigin.replace('https:', 'wss:') + '/socket', { origin, ca: cert })
      try {
        await once(owner, 'open')
        const initial = once(owner, 'message')
        owner.send(JSON.stringify({ type: 'join', ticket }))
        const [raw] = await initial
        const current = JSON.parse(raw.toString()).snapshot
        assert.equal(current.revision, 5)
        assert.deepEqual(current.scene.objects[0].transform.position, [4.75, 0.8, 1])
        // The eastward walk ends facing its destination.
        assert.ok(Math.abs(current.scene.objects[0].transform.rotation[1] + Math.SQRT1_2) < 1e-9)
        const committed = new Promise((resolve, reject) => {
          const timer = setTimeout(() => { owner.off('message', receive); reject(Error('Scene revision timed out')) }, 10000)
          function receive(raw) {
            const frame = JSON.parse(raw.toString())
            if (frame.type !== 'revision' || frame.snapshot?.revision !== 6) return
            clearTimeout(timer); owner.off('message', receive); resolve([raw])
          }
          owner.on('message', receive)
        })
        owner.send(JSON.stringify({ type: 'commit', edit: {
          baseRevision: 5, name: 'Shared revision six', access: current.access,
          scene: { ...scene, environment: { ...scene.environment, background: '#224466' }, objects: [] },
        } }))
        const [changed] = await committed
        assert.equal(JSON.parse(changed.toString()).snapshot.revision, 6)
        for (const client of [page, xrPage]) {
          await client.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '6')
          assert.equal(await client.locator('#world').getAttribute('data-room-objects'), '0')
          assert.equal(await client.locator('#world').getAttribute('data-character-previews'), '0')
          assert.equal(await client.locator('#world').getAttribute('data-tool-object-count'), '0')
          assert.equal(await client.locator('#world').getAttribute('data-tool-selected-object'), '')
        }
        console.log('PASS desktop and immersive Quest clients render the same authoritative revision')
      } finally { owner.terminate() }
    }
    if (cycle === 1) {
      // One continuous space: step out of the Media Room into the hub and back.
      // The room stays connected, the headset session stays open, and only the
      // visitor's own steps move them.
      const world = xrPage.locator('#world')
      assert.equal(await world.getAttribute('data-zone'), 'media-room')
      const revision = await world.getAttribute('data-room-revision')
      // The emulator's tracking space is right-handed: +z there is south here.
      const south = Number(await world.getAttribute('data-xr-pose-z')) - (MEDIA_WING.minZ - 2)
      assert.ok(south > 0)
      await xrPage.evaluate(distance => { window.__holodeckTestDevice.position.z += distance }, south)
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub')
      assert.equal(await xrPage.locator('#enter').textContent(), 'Exit VR')
      assert.equal(await world.getAttribute('data-room-revision'), revision)
      assert.match(await xrPage.locator('#status').textContent(), /connected/)
      await xrPage.evaluate(distance => { window.__holodeckTestDevice.position.z -= distance }, south)
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'media-room')
      console.log('PASS emulated Quest walks from the Media Room into the hub and back without leaving VR or the room')
      // Cube World is the room east of the hall: stand on its pad, point at the
      // scoreboard and pull the trigger to start, then walk out and it pauses.
      const home = await xrPage.evaluate(() => { const p = window.__holodeckTestDevice.position; return { x: p.x, y: p.y, z: p.z } })
      const pose = async () => ({ x: Number(await world.getAttribute('data-xr-pose-x')), y: Number(await world.getAttribute('data-xr-pose-y')), z: Number(await world.getAttribute('data-xr-pose-z')) })
      let head = await pose()
      await xrPage.evaluate(({ dx, dz }) => { window.__holodeckTestDevice.position.x += dx; window.__holodeckTestDevice.position.z -= dz },
        { dx: CUBE_STAGE.pad[0] - head.x, dz: CUBE_STAGE.pad[2] - head.z })
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'cube-world')
      assert.equal(await world.getAttribute('data-cube-room'), 'ready')
      head = await pose()
      const board = cubeStagePoint([0, 2.75, 9.25])
      const facing = await xrPage.evaluate(() => { const q = window.__holodeckTestDevice.quaternion; return [q.x, q.y, q.z, q.w] })
      await xrPage.evaluate(async ({ head, height }) => {
        const device = window.__holodeckTestDevice
        const controller = device.controllers.right
        // Look at the scoreboard, as a person would: a pointer hit exactly level
        // with the eyes and 90 degrees to the side projects to no screen point.
        device.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2)
        // At the head, 2.75 m up, pointing east (+x in both the emulator and the scene).
        controller.position.set(device.position.x, device.position.y + height - head.y, device.position.z)
        controller.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2)
        await new Promise(resolve => setTimeout(resolve, 250))
        controller.updateButtonValue('trigger', 1)
        await new Promise(resolve => setTimeout(resolve, 250))
        controller.updateButtonValue('trigger', 0)
      }, { head, height: board[1] })
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cubeRoom === 'running')
      // Step back west through the doorway into the hall, measured from where the head is now.
      head = await pose()
      await xrPage.evaluate(dx => { window.__holodeckTestDevice.position.x += dx }, (CUBE_WING.minX - 1.5) - head.x)
      try {
        await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub', undefined, { timeout: 10000 })
        await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.cubeRoom === 'paused', undefined, { timeout: 10000 })
      } catch (error) {
        console.error('Cube World walk-out diagnostic', { head, after: await pose(), target: CUBE_WING.minX - 1.5,
          zone: await world.getAttribute('data-zone'), cube: await world.getAttribute('data-cube-room'),
          device: await xrPage.evaluate(() => { const p = window.__holodeckTestDevice.position; return [p.x, p.y, p.z] }),
          destination: await world.getAttribute('data-destination'), frames: await world.getAttribute('data-xr-frames'),
          shots: await world.getAttribute('data-cube-room-shots'), enter: await xrPage.locator('#enter').textContent(), xrErrors,
          console: xrConsoleErrors.slice(-8) })
        throw error
      }
      assert.equal(await xrPage.locator('#enter').textContent(), 'Exit VR')
      assert.equal(await world.getAttribute('data-room-revision'), revision)
      await xrPage.evaluate(({ home: { x, y, z }, facing }) => {
        window.__holodeckTestDevice.position.set(x, y, z)
        window.__holodeckTestDevice.quaternion.set(...facing)
      }, { home, facing })
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'media-room')
      console.log('PASS emulated Quest starts Cube World practice in its room, and walking out pauses it')
    }
    // Last, because sitting down turns the emulator's tracking space to face the TV.
    if (cycle === 1) { await mediaInXR(xrPage, shots); await visitTheHouseInXR(xrPage); await crossTheTearInXR(xrPage); await swimInXR(xrPage); await gatherInXR(xrPage); await beachInXR(xrPage); await clubInXR(xrPage); await theTheatreInXR(xrPage); await findTheWayInXR(xrPage); await rideTheCouchInXR(xrPage); await fightInXR(xrPage, page, link => bringFriend(browser, roomOrigin, link, 'Sam')); await huntTogether(xrPage, page, shots); await goByTabletInXR(xrPage); await workTheTabletInXR(xrPage); await friendsInXR(xrPage) }
    // Exercise both app-driven exit and system-driven session termination.
    if (cycle === 0) await xrEnter.evaluate(button => button.click())
    else await xrPage.evaluate(() => window.__holodeckTestSession.end())
    await xrPage.waitForFunction(() =>
      document.querySelector('#enter')?.textContent === 'Enter VR' &&
      !document.querySelector('#enter')?.disabled &&
      !document.querySelector('#reset')?.disabled,
    )
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-hands'), '0')
    assert.equal(await xrPage.locator('#world').getAttribute('data-xr-tool'), 'none')
    await tap(xrPage, '#reset')
    await xrPage.waitForFunction(() => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) + 4) < 0.08)
  }
  assert.deepEqual(xrErrors, [])
  console.log('PASS emulated Quest 2 immersive render, tracked pose, exit/re-entry and desktop recovery')
  await page.waitForFunction(() => !document.querySelector('#cube-enter')?.disabled)
  await page.locator('#cube-enter').evaluate(button => button.click())
  await page.locator('#cube-toggle').click()
  assert.equal(await page.locator('#cube-panel').getAttribute('data-phase'), 'running')
  await roomService.close()
  roomService = undefined
  await page.waitForFunction(() => !document.querySelector('#world')?.dataset.roomRevision)
  await page.locator('#cube-panel').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#cube-enter').isDisabled(), true)
  assert.equal(await page.locator('#world').getAttribute('data-tool-object-count'), '0')
  await startRoomService(roomAddress.port)
  for (const client of [page, xrPage]) {
    await client.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '6')
  }
  console.log('PASS shared room disconnect clears private scene and restart reconnect restores latest revision')

  // Quest 3 (owner note 2026-12-18): a second emulated headset with Touch Plus
  // controllers joins the same room alongside the Quest 2 client.
  const quest3Context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await tabletAway(quest3Context)
  await quest3Context.route('**/*', route => {
    if ([origin, roomOrigin].includes(new URL(route.request().url()).origin)) return route.continue()
    return route.abort()
  })
  await quest3Context.addInitScript({ content: bundle + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest3)
      device.stereoEnabled = true
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      const requestSession = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await requestSession(...args)
        if (args[0] === 'immersive-vr') window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const quest3Page = await quest3Context.newPage()
  const quest3Errors = []
  quest3Page.on('pageerror', error => quest3Errors.push(error.message))
  await quest3Page.goto(origin + '/?start=hall', { waitUntil: 'load' })
  // The third page of the run: on a slow runner its scene is still being built long after 'load', and a click cannot land until it is.
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.infiniteGallery === 'ready', undefined, { timeout: 90000 })
  await show(quest3Page, '#account-panel')
  await quest3Page.locator('#join-other > summary').click()
  await quest3Page.locator('#room-endpoint').fill(roomOrigin)
  await quest3Page.locator('#room-id').fill(ROOM)
  await quest3Page.locator('#session-token').fill('mock.jwt.viewer')
  await quest3Page.getByRole('button', { name: 'Join room', exact: true }).click()
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === '6')
  await show(quest3Page, '#account-panel', false)
  assert.equal(await quest3Page.locator('#session-token').inputValue(), '')
  await quest3Page.waitForFunction(() => !document.querySelector('#enter')?.disabled)
  await quest3Page.locator('#enter').click()
  await quest3Page.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Exit VR')
  await quest3Page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5)
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.xrHands === '2')
  assert.deepEqual(await quest3Page.evaluate(() =>
    Array.from(window.__holodeckTestSession.inputSources, source => source.profiles[0]).sort()),
  ['meta-quest-touch-plus', 'meta-quest-touch-plus'])
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.remotePlayers) >= 2)
  // Thumbstick walking (owner note 2026-12-20): the gloves take the default
  // fit, the left stick walks where the head faces and the right hand keeps
  // teleport; changing the walking stick moves teleport to the other hand.
  const quest3World = quest3Page.locator('#world')
  assert.equal(await quest3World.getAttribute('data-xr-hand-fit'), '90,90,0')
  assert.equal(await quest3World.getAttribute('data-xr-fit-tablet'), '0,0,0')
  assert.equal(await quest3World.getAttribute('data-xr-walk'), 'left/normal')
  assert.equal(await quest3World.getAttribute('data-xr-teleport-hand'), 'right')
  const walked = async (hand, push = -1) => {
    const at = async () => [Number(await quest3World.getAttribute('data-xr-pose-x')), Number(await quest3World.getAttribute('data-xr-pose-z'))]
    const from = await at()
    await quest3Page.evaluate(({ hand, push }) => window.__holodeckTestDevice.controllers[hand].updateAxes('thumbstick', 0, push), { hand, push })
    try {
      await quest3Page.waitForFunction(([x, z]) => {
        const d = document.querySelector('#world')?.dataset
        return Math.hypot(Number(d?.xrPoseX) - x, Number(d?.xrPoseZ) - z) > 0.3
      }, from, { timeout: 10000 })
      return true
    } catch { return false } finally {
      await quest3Page.evaluate(hand => window.__holodeckTestDevice.controllers[hand].updateAxes('thumbstick', 0, 0), hand)
    }
  }
  if (!await walked('left')) {
    console.error('Stick walk diagnostic', await quest3Page.evaluate(() => ({ ...document.querySelector('#world').dataset,
      pads: Array.from(window.__holodeckTestSession.inputSources, source => [source.handedness, source.gamepad?.mapping, Array.from(source.gamepad?.axes ?? [])]) })), quest3Errors)
    assert.fail('The left thumbstick did not walk')
  }
  const quest3Point = async target => {
    await quest3Page.evaluate(async target => {
      const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, d = document.querySelector('#world').dataset
      const right = device.controllers.right
      const frames = count => new Promise(resolve => { const tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) })
      // Held out in front of the right shoulder. Exactly at the head, Babylon projects the hand to infinity and its pointer event throws.
      const hand = [0.15, -0.25, 0.3]
      // Babylon's left-handed scene to the emulator's right-handed space.
      right.position.set(device.position.x + hand[0], device.position.y + hand[1], device.position.z - hand[2])
      const x = target[0] - Number(d.xrPoseX) - hand[0], y = target[1] - Number(d.xrPoseY) - hand[1], z = target[2] - Number(d.xrPoseZ) - hand[2]
      const yaw = Math.atan2(-x, z), pitch = Math.atan2(y, Math.hypot(x, z))
      right.quaternion.set(Math.cos(yaw / 2) * Math.sin(pitch / 2), Math.sin(yaw / 2) * Math.cos(pitch / 2), -Math.sin(yaw / 2) * Math.sin(pitch / 2), Math.cos(yaw / 2) * Math.cos(pitch / 2))
      await frames(3)
      right.updateButtonValue('trigger', 1); await frames(3)
      right.updateButtonValue('trigger', 0); await frames(3)
    }, target)
  }
  // The jukebox in the headset (resonance-worlds t-005): the trigger opens its albums from where one stands, and a fingertip closes them again.
  const quest3Juke = () => quest3World.evaluate(canvas => JSON.parse(canvas.dataset.jukebox ?? 'null'))
  const quest3JukePage = (name, how) => quest3Page.waitForFunction(name => JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null')?.page === name, name, { timeout: 20000 })
    .catch(async () => assert.fail('The jukebox did not answer ' + how + ': ' + JSON.stringify(await quest3Juke())))
  await quest3Page.waitForFunction(() => { const j = JSON.parse(document.querySelector('#world')?.dataset.jukebox ?? 'null'); return j?.available && j.music && j.places?.album }, undefined, { timeout: 20000 })
    .catch(async () => assert.fail('No jukebox in the headset: ' + JSON.stringify(await quest3Juke())))
  await quest3Point((await quest3Juke()).places.album)
  await quest3JukePage('album', 'the trigger')
  await quest3Page.evaluate(async () => {
    const session = window.__holodeckTestSession, { position, controllers: { right } } = window.__holodeckTestDevice, d = document.querySelector('#world').dataset, juke = () => JSON.parse(d.jukebox)
    const frames = count => new Promise(resolve => { const tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) })
    const { places: { back }, front } = juke(), before = [position.x, position.y, position.z]
    // Half a metre before it, the hand already near; Babylon's scene is the emulator's with z turned round.
    position.x += back[0] + front[0] * 0.6 - Number(d.xrPoseX); position.z += Number(d.xrPoseZ) - (back[2] + front[2] * 0.6)
    right.position.x += position.x - before[0]; right.position.z += position.z - before[2]
    await frames(4)
    for (const off of [0.06, -0.006, 0.06]) {
      const { tip } = juke()
      if (!tip) throw new Error('No fingertip near the jukebox: ' + d.jukebox)
      const [x, y, z] = [0, 1, 2].map(i => back[i] + front[i] * off - tip[i])
      right.position.set(right.position.x + x, right.position.y + y, right.position.z - z)
      // What the jukebox says of itself is a fifth of a second old at most.
      await frames(3); await new Promise(resolve => setTimeout(resolve, 250)); await frames(2)
    }
    position.set(...before)
    await frames(2)
  })
  await quest3JukePage('now', 'a fingertip')
  console.log('PASS the jukebox in the headset answers the trigger and a fingertip')
  // The library wall in the headset: stand in front of it, point at the first category and pull the trigger. It opens once, and only on the release.
  const quest3Wall = () => quest3World.evaluate(canvas => JSON.parse(canvas.dataset.posterWall ?? 'null'))
  await quest3Page.waitForFunction(() => { const w = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null'); return w?.library === 'Library' && w.tiles.length > 1 && w.first }, undefined, { timeout: 20000 })
    .catch(async () => assert.fail('No library wall in the headset: ' + JSON.stringify(await quest3Wall())))
  const category = await quest3Wall()
  await quest3Page.evaluate(([x, , z, facingX, facingZ]) => {
    const d = document.querySelector('#world').dataset, { position } = window.__holodeckTestDevice
    position.x += x + facingX * 2.6 - Number(d.xrPoseX); position.z += Number(d.xrPoseZ) - (z + facingZ * 2.6)
  }, category.first)
  await quest3Page.waitForFunction(([x, , z]) => { const d = document.querySelector('#world').dataset; return Math.hypot(Number(d.xrPoseX) - x, Number(d.xrPoseZ) - z) < 3 }, category.first)
  await quest3Point(category.first.slice(0, 3))
  await quest3Page.waitForFunction(() => { const w = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null'); return w && w.library !== 'Library' && w.up !== undefined }, undefined, { timeout: 15000 })
    .catch(async () => assert.fail('The wall did not answer the trigger from ' + await quest3World.evaluate(canvas => [canvas.dataset.xrPoseX, canvas.dataset.xrPoseY, canvas.dataset.xrPoseZ].join()) + ': ' + JSON.stringify(await quest3Wall())))
  console.log('PASS library wall in the headset opens a category from the trigger')
  // Comics is the first category here: open its comic from the wall and turn its page with the trigger.
  const quest3Comic = () => quest3World.evaluate(canvas => [canvas.dataset.comicPage, canvas.dataset.comicNext, canvas.dataset.posterWall].join(' '))
  await quest3Page.waitForFunction(() => { const w = JSON.parse(document.querySelector('#world')?.dataset.posterWall ?? 'null'); return w?.library === 'Comics' && w.tiles[0] === 'Kind Tales #1' && w.first }, undefined, { timeout: 20000 })
    .catch(async () => assert.fail('No comic on the wall: ' + await quest3Comic()))
  await quest3Point((await quest3Wall()).first.slice(0, 3))
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.comicPage === '1/2', undefined, { timeout: 20000 })
    .catch(async () => assert.fail('The comic did not open in the headset: ' + await quest3Comic()))
  await quest3Point((await quest3World.getAttribute('data-comic-next')).split(',').map(Number))
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.comicPage === '2/2', undefined, { timeout: 20000 })
    .catch(async () => assert.fail('The page did not turn in the headset: ' + await quest3Comic()))
  assert.equal(await comicTurns(quest3Page), '1', 'the trigger sends the page over')
  console.log('PASS a comic opens and turns its page from the trigger in the headset')
  // By hand: grip the page's edge and pull it across, or its middle and carry it. `from` and `to` are in page halves, right and up.
  const quest3Grab = async (hand, from, to) => {
    const spot = name => quest3World.evaluate((canvas, name) => canvas.dataset[name].split(',').map(Number), name)
    const middle = await spot('comicAt'), quarter = await spot('comicNext')
    const point = ([right, up]) => middle.map((n, i) => n + (quarter[i] - n) * 2 * right + (i === 1 ? up : 0))
    return quest3Page.evaluate(async ([hand, from, to]) => {
      const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, d = document.querySelector('#world').dataset
      const controller = device.controllers[hand]
      const frames = count => new Promise(resolve => { const tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) })
      const at = [hand === 'right' ? 0.15 : -0.15, -0.25, 0.3]
      controller.position.set(device.position.x + at[0], device.position.y + at[1], device.position.z - at[2])
      const aim = target => {
        const x = target[0] - Number(d.xrPoseX) - at[0], y = target[1] - Number(d.xrPoseY) - at[1], z = target[2] - Number(d.xrPoseZ) - at[2]
        const yaw = Math.atan2(-x, z), pitch = Math.atan2(y, Math.hypot(x, z))
        controller.quaternion.set(Math.cos(yaw / 2) * Math.sin(pitch / 2), Math.sin(yaw / 2) * Math.cos(pitch / 2), -Math.sin(yaw / 2) * Math.sin(pitch / 2), Math.cos(yaw / 2) * Math.cos(pitch / 2))
      }
      // Few frames: software rendering takes seconds over each one.
      aim(from); await frames(2)
      controller.updateButtonValue('squeeze', 1); await frames(2)
      const held = d.comicHold
      aim(to); await frames(3)
      controller.updateButtonValue('squeeze', 0); await frames(3)
      return [held, d.comicHold, d.xrTool, d.comicPage].join()
    }, [hand, point(from), point(to)])
  }
  const toolBefore = await quest3World.getAttribute('data-xr-tool')
  const comicStood = await quest3World.getAttribute('data-comic-at')
  assert.equal(await quest3Grab('right', [0, 0], [0.8, 0.1]), 'carry,,' + toolBefore + ',2/2', 'carrying turns nothing')
  const comicStands = await quest3World.getAttribute('data-comic-at')
  assert.ok(Math.hypot(...comicStood.split(',').map((n, i) => n - comicStands.split(',')[i])) > 0.2, 'the comic went with the hand: ' + comicStood + ' to ' + comicStands)
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.comicReady === 'before', undefined, { timeout: 60000 })
  assert.equal(await quest3Grab('left', [-0.9, 0.1], [0.3, 0.1]), 'previous,,' + toolBefore + ',1/2', 'the left hand takes the page, not the tablet, and the one before is there at once')
  assert.equal(await comicTurns(quest3Page), '1', 'a page a hand has turned does not go over again')
  assert.equal(await quest3World.getAttribute('data-comic-at'), comicStands, 'the next page opens where the comic was put')
  console.log('PASS a hand carries a comic by its middle and turns its page by the edge')
  // The Floating Dreamscape in the headset: standing still by default, other heights by the rings of light, flight only when chosen.
  const quest3Pose = async () => ['x', 'y', 'z'].map(axis => quest3World.getAttribute('data-xr-pose-' + axis)).reduce(async (all, value) => [...await all, Number(await value)], Promise.resolve([]))
  const quest3Click = id => quest3Page.locator(id).evaluate(button => button.click())
  const eyes = (await quest3Pose())[1]
  const quest3Height = async height => quest3Page.waitForFunction(y => Math.abs(Number(document.querySelector('#world')?.dataset.xrPoseY) - y) < 0.05, height, { timeout: 10000 })
    .catch(async () => assert.fail('Headset at ' + await quest3Pose() + ', expected a height of ' + height))
  await quest3Page.locator('#gallery-layout').evaluate(select => { select.value = 'floating-dreamscape'; select.dispatchEvent(new Event('change')) })
  // A small fleet: software rendering draws every screen for both eyes, and the unit suite covers the full ones.
  await quest3Page.evaluate(() => {
    for (const [tier, count] of [['midsize', '1'], ['small', '1'], ['auxiliary', '1']]) document.querySelector('#gallery-count-' + tier).value = count
    document.querySelector('#gallery-apply-fleet').click()
  })
  // The way in is the gate in the hub hall (owner direction 2026-12-21): step up to it and the gallery opens, still in VR.
  await quest3Page.evaluate(([gateX, gateZ]) => {
    const d = document.querySelector('#world').dataset, { position } = window.__holodeckTestDevice
    position.x += gateX - Number(d.xrPoseX); position.z += Number(d.xrPoseZ) - gateZ
  }, [HUB.center[0] + Math.sin(-Math.PI / 8) * 6.5, HUB.center[2] + Math.cos(Math.PI / 8) * 6.5])
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryPlaced === '4' && document.querySelector('#world')?.dataset.zone === 'infinite-gallery', undefined, { timeout: 20000 })
    .catch(async () => assert.fail('The gate did not open in the headset at ' + await quest3Pose() + ', placed ' + await quest3World.getAttribute('data-gallery-placed')))
  assert.equal(await quest3World.getAttribute('data-hub-destination'), 'infinite-gallery')
  assert.equal(await quest3Page.locator('#enter').textContent(), 'Exit VR')
  await quest3Height(eyes)
  const still = await quest3Pose()
  await quest3Page.evaluate(async () => {
    const left = window.__holodeckTestDevice.controllers.left
    left.updateAxes('thumbstick', 0, -1)
    await new Promise(resolve => { let frames = 12; const tick = () => --frames ? window.__holodeckTestSession.requestAnimationFrame(tick) : resolve(); window.__holodeckTestSession.requestAnimationFrame(tick) })
    left.updateAxes('thumbstick', 0, 0)
  })
  assert.deepEqual(await quest3Pose(), still, 'with flight off the stick leaves the visitor where they are')
  // Point at a screen and pull the trigger: the tablet comes up on that screen's controls. The board answers one press once.
  const quest3Becomes = (name, value) => quest3Page.waitForFunction(([name, value]) => document.querySelector('#world')?.dataset[name] === value, [name, value], { timeout: 15000 })
    .catch(async () => assert.fail('Headset gallery: ' + name + ' is not ' + value + ', page errors ' + JSON.stringify(quest3Errors) + ', ' + JSON.stringify(await quest3Page.evaluate(() => ({ ...document.querySelector('#world').dataset })))))
  await quest3Point(galleryPoint([0, DREAM_EYE + 0.5, 7]))
  await quest3Becomes('galleryTabletScreen', 'giant-0')
  assert.equal(await quest3World.getAttribute('data-gallery-tablet-page'), 'screen')
  await quest3Becomes('xrTool', 'tablet')
  await quest3Becomes('galleryOutlined', 'giant-0')
  // The board hides like the help card: a click of the left thumbstick puts it away, another brings it up in front of the visitor.
  // It may already have put itself away on a slow runner, so click until it has been seen to go and to come.
  const boards = []
  while (boards.length < 4 && !(boards.includes('away') && boards.at(-1) !== 'away')) boards.push(await quest3Page.evaluate(async () => {
    const left = window.__holodeckTestDevice.controllers.left, session = window.__holodeckTestSession
    const frames = count => new Promise(resolve => { const tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) })
    left.updateButtonValue('thumbstick', 1); await frames(3)
    left.updateButtonValue('thumbstick', 0)
    // One click is known for one when no second has come.
    await new Promise(resolve => setTimeout(resolve, 600)); await frames(4)
    return document.querySelector('#world').dataset.galleryBoardAt
  }))
  assert.ok(boards.includes('away') && boards.at(-1) !== 'away', 'the left thumbstick hides the board and brings it back: ' + boards.join(' | '))
  const [boardX, boardY, boardZ, boardTilt, boardYaw] = boards.at(-1).split(',').map(Number)
  const flightButton = BOARD_BUTTONS['floating-dreamscape'].find(b => b.action === 'flight')
  const across = ((flightButton.x + flightButton.width / 2) / BOARD.width - 0.5) * BOARD.metres[0], along = (0.5 - (flightButton.y + flightButton.height / 2) / BOARD.height) * BOARD.metres[1]
  const back = along * Math.sin(boardTilt)
  const onFlight = [boardX + across * Math.cos(boardYaw) + back * Math.sin(boardYaw), boardY + along * Math.cos(boardTilt), boardZ - across * Math.sin(boardYaw) + back * Math.cos(boardYaw)]
  await quest3Point(onFlight)
  await quest3Becomes('galleryMovement', 'fly')
  await quest3Point(onFlight)
  await quest3Becomes('galleryMovement', 'still')
  await quest3Click('#gallery-spot'); await quest3Click('#gallery-spot')
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.galleryPerch === 'high', undefined, { timeout: 10000 })
  await quest3Height(eyes + 1.4)
  await quest3Click('#gallery-flight')
  // The controls came up in the left hand: its stick works them, and the free hand's flies until they are put away.
  assert.equal(await quest3World.getAttribute('data-xr-tablet-holder'), 'left')
  assert.equal(await walked('right'), true, 'with flight on and the tablet out the free hand flies')
  await stickTwice(quest3Page)
  await quest3Becomes('xrTool', 'none')
  assert.equal(await walked('left'), true, 'with flight on the stick flies')
  // The Wall of Wonders in space has no floor to see, and is still walked on.
  await quest3Page.locator('#gallery-layout').evaluate(select => { select.value = 'wall-of-wonders'; select.dispatchEvent(new Event('change')) })
  await quest3Becomes('galleryMovement', 'walk')
  assert.equal(await quest3World.getAttribute('data-gallery-floor'), 'off')
  await quest3Height(eyes)
  assert.equal(await walked('left'), true, 'a hidden floor still carries a walking visitor')
  // The Infinite Museum: up a floor and through a door without walking, then the stick walks that floor at the same height.
  await quest3Page.locator('#gallery-layout').evaluate(select => { select.value = 'infinite-museum'; select.dispatchEvent(new Event('change')) })
  await quest3Becomes('galleryPlace', 'h0,0')
  await quest3Click('#gallery-next-floor')
  await quest3Height(eyes + STOREY)
  await quest3Click('#gallery-next-room')
  await quest3Becomes('galleryVisited', '2')
  assert.equal(await walked('left'), true, 'the stick walks the museum')
  await quest3Height(eyes + STOREY)
  // The speed test: from one press it makes its own media, measures (or gives up on) a wall, stops with one press, puts the
  // visitor's own museum back and leaves the result with their account. How fast this runner is says nothing, so no number is checked.
  const ownWall = await quest3Page.evaluate(() => { document.querySelector('#gallery-panel').open = true; return localStorage.getItem('holodeck:gallery-config') })
  await quest3Page.waitForFunction(() => !document.querySelector('#gallery-speed-start').disabled, undefined, { timeout: 10000 })
  await quest3Click('#gallery-speed-start')
  await quest3Page.waitForFunction(() => JSON.parse(localStorage.getItem('holodeck:gallery-speed-tests') ?? '[]')[0]?.steps.length, undefined, { timeout: 90000 })
    .catch(async () => assert.fail('The speed test measured nothing: ' + await quest3Page.locator('#gallery-speed-status').textContent() + ', page errors ' + JSON.stringify(quest3Errors)))
  if (await quest3World.getAttribute('data-gallery-speed') === 'running') await quest3Click('#gallery-speed-start')
  await quest3Becomes('gallerySpeed', 'idle')
  await quest3Becomes('galleryLayout', 'infinite-museum')
  await quest3Height(eyes)
  assert.equal(await quest3Page.evaluate(() => localStorage.getItem('holodeck:gallery-config')), ownWall, 'the test never touches the visitor\'s own wall')
  let kept
  for (let i = 0; i < 20 && !kept?.results?.length; i++) {
    kept = await quest3Page.evaluate(async url => (await fetch(url, { headers: { Authorization: 'Bearer mock.jwt.viewer' }, credentials: 'omit' })).json(), roomOrigin + '/media/gallery-speed-tests')
    if (!kept.results?.length) await quest3Page.waitForTimeout(500)
  }
  assert.equal(kept.results?.[0]?.steps[0].id, 'screens-16', 'the room service has the result: ' + JSON.stringify(kept).slice(0, 200))
  assert.equal(kept.results[0].immersive, true)
  await quest3Page.evaluate(() => { document.querySelector('#gallery-panel').open = false })
  console.log('PASS the gallery speed test runs in the headset from one press, stops with one, restores the visitor\'s wall and keeps its result')
  await quest3Click('#go-back')
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub', undefined, { timeout: 10000 })
  await quest3Height(eyes)
  await speedInXR(quest3Page, quest3Click, roomOrigin, 'mock.jwt.viewer')
  await quest3Height(eyes)
  // The ward is left by its gate, turned to the core. The list of places turns them back to the front of the hall, which is how the walking starts.
  await wearTheGloves(quest3Page, quest3Click)
  await brewByHand(quest3Page, quest3Click, shots)
  await goTo(quest3Page, 'hall')
  await quest3Height(eyes)
  // A headset that tells no boundary is asked for its floor before the first hunt, and set down in the middle of it.
  await goTo(quest3Page, 'finders-keepers')
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.huntPage === 'floor', undefined, { timeout: 30000 })
  await quest3Click('#go-back')
  await quest3Page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub', undefined, { timeout: 10000 })
  await quest3Height(eyes)
  console.log('PASS emulated Quest 3 enters by the hub gate, opens the controls of a screen by pointing at it, stands, moves between heights and flies in the Floating Dreamscape, walks a hidden floor and the upper floor of the Infinite Museum, and lands back on the hub floor')
  await quest3Page.locator('#tool-walk').evaluate(button => button.click())
  assert.equal(await quest3World.getAttribute('data-xr-walk'), 'right/normal')
  assert.equal(await quest3World.getAttribute('data-xr-teleport-hand'), 'left')
  assert.equal(await walked('right', 1), true, 'the right thumbstick walks, here backwards, once it is chosen')
  await quest3Page.locator('#tool-walk').evaluate(button => button.click())
  assert.equal(await quest3World.getAttribute('data-xr-walk'), 'off/normal')
  assert.equal(await quest3World.getAttribute('data-xr-teleport-hand'), 'both')
  assert.equal(await quest3Page.locator('#tool-walk-speed').isDisabled(), true)
  console.log('PASS emulated Quest 3 walks with the chosen thumbstick and hands teleport to the other controller')
  // The controllers put down: bare hands walk, close, and open and put away the tablet with nothing in them.
  await quest3Page.locator('#tool-walk').evaluate(button => button.click())
  assert.equal(await quest3World.getAttribute('data-xr-walk'), 'left/normal')
  await useBareHands(quest3Page)
  await quest3Page.evaluate(() => window.__holodeckTestSession.end())
  await quest3Page.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Enter VR')
  assert.equal(await quest3Page.locator('#world').getAttribute('data-xr-hands'), '0')
  // The carry fixture intentionally leaves the comic open; the art fixture
  // needs an idle media renderer because reading pauses nearby billboards.
  await quest3Page.locator('#media-browser-stop').evaluate(button => button.click())
  await quest3Page.waitForFunction(() => !document.querySelector('#world')?.dataset.comicPage)
  await hangTheArt(quest3Page, shots)
  assert.deepEqual(quest3Errors, [])
  await quest3Context.close()
  console.log('PASS emulated Quest 3 joins beside Quest 2, renders immersive with Touch Plus hands and exits cleanly')
  assert.deepEqual(errors, [])
  assert.deepEqual(xrErrors, [])
  await context.close()
  await xrContext.close()
  await listenTogether(browser, { key, cert, origin, scratch, bundle, shots })
}
try {
  await runBrowserSmoke()
} finally {
  await browser?.close()
  await roomService?.close()
  await shelf?.close()
  if (sockets) {
    for (const socket of sockets.clients) socket.terminate()
    await new Promise(resolve => sockets.close(resolve))
  }
  if (server) await new Promise(resolve => server.close(resolve))
  await rm(scratch, { recursive: true, force: true })
}
