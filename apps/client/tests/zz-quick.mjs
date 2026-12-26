import { PhotoPreviewCache, localPhotoConverter } from '../../../packages/media-catalog/photo-previews.ts'
import { verifyAvatarWardrobe } from './avatar-wardrobe.mjs'
import { AvatarAccountError } from '../../../packages/kr-adapter/index.ts'
import { verifySpaceCouch } from './space-couch-preview.mjs'
import { hangTheArt } from './city-billboards.mjs'
import { messagesOnTheTablet, messagesStandIn } from './messages.mjs'
import { goByTabletInXR, goTo, layoutOfThePage, musicEffects, press, show, tablet, tabletAway } from './page-tools.mjs'
import { workTheTabletInXR } from './tablet-hands.mjs'
import { flyByGamepad, playByGamepad } from './gamepad.mjs'
import { playWithToys } from './toys.mjs'
import { downThePlughole, visitTheHouseInXR, walkTheTown } from './city-town.mjs'
import { useBareHands } from './bare-hands.mjs'
import { fightInXR, playWizBattle } from './wizbattle.mjs'
import { wearTheGloves, workAShift } from './alien-midwife.mjs'
import { huntTogether } from './finders-keepers.mjs'
import { askAFriendOver, bringFriend, friendsInXR } from './friends.mjs'
import { crossTheTearInXR, walkTheWasteland } from './wasteland.mjs'
import { swimInXR, swimTheSanctuary } from './abyssal.mjs'
import { filmOnTheScreen } from './theatre.mjs'
import { clubInXR, nightAtTheClub } from './neon.mjs'
import { gatherInXR } from './faerie.mjs'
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
try {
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
  const identity = {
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
    async authorize(_bearer, ref) { return ref.kind !== 'asset' },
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
  const media = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 13), audiobookshelf: { url: shelf.url, listeners: [{ userId: 2, key: listener.key }] },
    roots: [{ id: 'music', root: mediaRoot, label: 'Music', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['audio'] },
    { id: 'literotica', root: matureRoot, label: 'Mature audio', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['audio'] },
    { id: 'video', root: videoRoot, label: 'Video', enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['video'] },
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
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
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
      const device = new IWER.XRDevice(IWER.metaQuest3)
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
  const shots = process.env.HOLODECK_SCREENSHOT_DIR
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10')
  try {
  const which = 'xr'
  await xrPage.waitForTimeout(500); 
  {
    await joinRoom(xrPage)
    if (which === 'film' || which === 'next') {
      await xrPage.waitForFunction(() => !document.querySelector('#media-browser-open')?.disabled)
      await xrPage.locator('#media-browser-open').click()
      await xrPage.locator('.media-browser__tab', { hasText: 'Video' }).click()
      await xrPage.waitForFunction(() => document.querySelector('.media-tile--video .media-tile__title')?.textContent === 'motion')
      await xrPage.locator('.media-tile--video').first().click()
      await xrPage.waitForFunction(() => document.querySelector('#shared-media-video')?.currentTime > 0.3)
      console.log('at', await xrPage.evaluate(() => JSON.stringify({ zone: document.querySelector('#world').dataset.zone, x: document.querySelector('#world').dataset.cameraX, z: document.querySelector('#world').dataset.cameraZ })))
      const state = () => xrPage.evaluate(() => { const v = document.querySelector('#shared-media-video'); return JSON.stringify({ title: document.querySelector('#media-browser-now-title').textContent, src: v.src.slice(-40), paused: v.paused, t: v.currentTime, ready: v.readyState, net: v.networkState, err: v.error?.message, status: document.querySelector('#shared-media-status')?.textContent, zone: document.querySelector('#world').dataset.zone, th: document.querySelector('#world').dataset.theatre }) })
      if (which === 'next') {
        await xrPage.evaluate(() => { const v = document.querySelector('#shared-media-video'), was = v.play.bind(v); v.play = () => { const p = was(); p.catch(e => console.log('PLAY REFUSED ' + e.name + ' ' + e.message)); return p } })
        xrPage.on('console', m => { if (/REFUSED/.test(m.text())) console.log(m.text()) })
        await xrPage.locator('#shared-media-video').evaluate(v => { v.loop = true }); await xrPage.locator('[data-go="abyssal"]').evaluate(b => b.click()); await xrPage.waitForFunction(() => document.querySelector('#world').dataset.abyssal === 'built')
        await xrPage.locator('#theatre-panel input[type=checkbox]').evaluate(b => b.click()); await xrPage.waitForFunction(() => JSON.parse(document.querySelector('#world').dataset.theatre).showing === 'film')
        await xrPage.locator('#shared-media-video').evaluate(v => { v.loop = false; v.currentTime = v.duration - 0.4 })
        for (let i = 0; i < 4; i++) { await xrPage.waitForTimeout(5000); console.log(await state()) }
      } else await filmOnTheScreen(xrPage, shots)
    } else {
      await xrPage.locator('#enter').click(); await xrPage.waitForFunction(() => !!window.__holodeckTestSession)
      await xrPage.waitForTimeout(3000); await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.xrHands === '2')
      assert.equal(await xrPage.locator('#world').getAttribute('data-xr-walk'), 'left/normal')
      // The full tour has come back to the hall by now; this one begins in the media room.
      await xrPage.evaluate(([x, z]) => { const d = document.querySelector('#world').dataset, { position } = window.__holodeckTestDevice; position.x += x - Number(d.xrPoseX); position.z += Number(d.xrPoseZ) - z }, [HUB_SPAWN.position[0], HUB_SPAWN.position[2]])
      await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'hub')
      await useBareHands(xrPage)
      console.log('PASS bare hands on Quest 3')
      await xrPage.evaluate(() => window.__holodeckTestSession.end())
      await xrPage.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Enter VR')
      assert.equal(await xrPage.locator('#world').getAttribute('data-xr-hands'), '0')
      await hangTheArt(xrPage, shots)
      assert.deepEqual(xrErrors, [])
      console.log('PASS the last steps: bare hands on Quest 3, leaving VR, billboards')
    }
  }
  } catch (error) { console.log(await xrPage.evaluate(() => JSON.stringify({ ...document.querySelector('#world').dataset }).slice(0, 6000))); if (shots) await xrPage.screenshot({ path: shots + '/failed-' + process.env.PART + '.png' }).catch(() => {}); throw error }
  finally { try { const small = await xrPage.screenshot({ type: 'jpeg', quality: 60, timeout: 60000 }); console.log('SHOT' + small.toString('base64')) } catch {}; console.log('page errors', JSON.stringify(xrErrors), JSON.stringify(xrConsoleErrors.slice(0, 8))) }
  await xrContext.close()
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
