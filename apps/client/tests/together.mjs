// One song for the whole room (Conductor resonance-worlds t-024, docs/visiting-together.md): a
// page plays for the room, somebody in an emulated headset listens along by the card in front of
// them and by the player in the room, both see one Fairy Gathering in the glen, a track that is
// not everybody's leaves the other in the quiet world, and a friend by a link is told why they
// hear nothing. It has a room and a library of its own, so the rest of the run knows nothing of it.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { request } from 'node:https'
import { PrivateMediaCatalog } from '../../../packages/media-catalog/index.ts'
import { createRoomService } from '../../room-service/service.ts'
import { until } from './city-town.mjs'
import { callTheGathering, inTheGlen, toTheAltar } from './faerie.mjs'
import { bringFriend, copied, keepCopies, spot } from './friends.mjs'
import { press, settle, show, tablet, tabletAway } from './page-tools.mjs'
import { eyesIn, pullAt } from './trigger.mjs'

const ROOM = '5f0c7c1e-7a41-4c7e-9d55-1f2f6a0b9c3d', RATE = 11025
/** Chords over a slow beat, made here: nobody's recording. */
function song(seconds, root) {
  const samples = RATE * seconds, wave = Buffer.alloc(44 + samples * 2)
  wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(RATE, 24); wave.writeUInt32LE(RATE * 2, 28); wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(samples * 2, 40)
  const hz = midi => 440 * 2 ** ((midi - 69) / 12), chords = [[0, 12, 15, 19], [-4, 8, 12, 15], [-2, 10, 14, 17], [-5, 7, 10, 14]]
  for (let i = 0; i < samples; i++) {
    const t = i / RATE, beat = t % 0.5; let v = Math.sin(2 * Math.PI * 55 * beat * (1 + Math.exp(-beat * 30))) * Math.exp(-beat * 14) * 0.45
    for (const step of chords[Math.floor(t / 2) % 4]) v += Math.sin(2 * Math.PI * hz(root + step) * t) * 0.09
    wave.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2)
  }
  return wave
}
const together = page => page.evaluate(() => { const said = document.querySelector('#world').dataset.together ?? ''; return said.startsWith('{') ? JSON.parse(said) : said })
/** Waits for what the page says of the song it shares; `test` gets that as an object, or as the word for what it may do. */
async function shares(page, what, test, arg) {
  try {
    await page.waitForFunction(([test, arg]) => { const said = document.querySelector('#world').dataset.together ?? ''; return new Function('now', 'arg', 'return ' + test)(said.startsWith('{') ? JSON.parse(said) : said, arg) }, [test, arg], { timeout: 90000 })
  } catch (cause) { throw new Error(what + ': ' + JSON.stringify([await together(page), await page.locator('#music-room-line').textContent(), await page.locator('#music-status').textContent(), await page.locator('#status').textContent()]), { cause }) }
}
const wonder = (page, id) => until(page, 'the wonder ' + id, id => (document.querySelector('#world').dataset.faerieWonder ?? '') === id, id, 90000)

// Only timings, element state, response status and operation type. Never log URLs, grant
// identifiers, headers, bodies, media names or account credentials.
async function watchAudio(context, network) {
  const operation = req => {
    const path = new URL(req.url()).pathname
    if (/^\/media\/playback\/[0-9a-f]{32}$/.test(path)) return 'audio-stream'
    if (/^\/media\/playback\/[0-9a-f]{32}\//.test(path)) return 'grant-lifecycle'
    if (/^\/media\/(libraries|shared)\/.*\/playback(?:-compatible)?$/.test(path)) return 'grant-open'
    return undefined
  }
  const record = (req, status) => {
    const kind = operation(req)
    if (!kind) return
    network.push({ at: Date.now(), kind, method: req.method(), status })
    if (network.length > 60) network.shift()
  }
  context.on('response', response => record(response.request(), response.status()))
  context.on('requestfailed', req => record(req, 'request-failed'))
  await context.addInitScript(() => {
    const trace = []
    const snapshot = audio => ({
      deck: audio.id, state: audio.readyState, network: audio.networkState,
      paused: audio.paused, seeking: audio.seeking, ended: audio.ended,
      time: Number(audio.currentTime.toFixed(3)), duration: Number.isFinite(audio.duration) ? audio.duration : null,
      buffered: Array.from({ length: audio.buffered.length }, (_, i) => [audio.buffered.start(i), audio.buffered.end(i)]),
      error: audio.error?.code ?? null,
    })
    window.__sharedAudioProof = () => ({ events: trace, current: [...document.querySelectorAll('#music-audio, #music-audio-2')].map(snapshot) })
    for (const type of ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'play', 'playing', 'waiting', 'stalled', 'suspend', 'pause', 'seeking', 'seeked', 'emptied', 'abort', 'error', 'ended']) {
      document.addEventListener(type, event => {
        const audio = event.target
        if (!(audio instanceof HTMLAudioElement) || !['music-audio', 'music-audio-2'].includes(audio.id)) return
        trace.push({ at: Date.now(), event: type, ...snapshot(audio) })
        if (trace.length > 100) trace.shift()
      }, true)
    }
  })
}

export async function listenTogether(browser, { key, cert, origin, scratch, bundle, shots }) {
  const root = join(scratch, 'together'), libraries = ['music', 'own'].map(id => join(root, id))
  for (const path of libraries) await mkdir(path, { recursive: true })
  await writeFile(join(libraries[0], 'a-first-tide.wav'), song(420, 45)); await writeFile(join(libraries[0], 'b-second-tide.wav'), song(420, 50)); await writeFile(join(libraries[1], 'c-only-robins.wav'), song(180, 40))
  const names = { 'mock.jwt.robin': [1, 'Robin'], 'mock.jwt.kim': [2, 'Kim'] }
  const identity = { async identify(bearer) { const who = names[bearer]; return who ? { id: who[0], admin: who[0] === 1 } : null }, async authorize(_bearer, ref) { return ref.kind !== 'asset' }, async playerName(bearer) { return names[bearer]?.[1] ?? null }, async showsMature() { return false } }
  const media = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 17), roots: libraries.map((path, i) => ({ id: ['music', 'own'][i], root: path, label: ['Music', 'My own'][i], enabled: true, allowedUserIds: i ? [1] : [1, 2], classification: 'reviewed-general', kinds: ['audio'] })) })
  const service = createRoomService({ root: join(root, 'rooms'), origins: [origin], identity, tls: { key, cert }, media }), roomOrigin = 'https://127.0.0.1:' + (await service.listen(0)).port
  const contexts = [], networks = []
  try {
    await new Promise((resolve, reject) => {
      const asked = request(roomOrigin + '/rooms', { method: 'POST', ca: cert, headers: { Origin: origin, Authorization: 'Bearer mock.jwt.robin', 'Content-Type': 'application/json' } }, answer => { answer.resume(); answer.on('end', () => answer.statusCode < 300 ? resolve() : reject(new Error('A room for two: ' + answer.statusCode))) })
      asked.on('error', reject)
      asked.end(JSON.stringify({ schemaVersion: 1, roomId: ROOM, locationId: 7, name: 'Two at the altar', access: { ownerId: 1, editors: [], viewers: [2] }, scene: { spawn: { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] }, environment: { background: '#355566', ambient: 0.8 }, lights: [], objects: [] } }))
    })
    const enter = async (bearer, init) => {
      const context = await browser.newContext({ viewport: { width: 1000, height: 600 } }); contexts.push(context)
      const network = []; networks.push(network); await watchAudio(context, network)
      await tabletAway(context); if (init) await context.addInitScript({ content: init })
      await context.route('**/*', route => [origin, roomOrigin].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message))
      await page.goto(origin + '/?start=hall', { waitUntil: 'load' }); await page.locator('#room-opening').waitFor({ state: 'hidden', timeout: 120000 })
      await show(page, '#account-panel'); await page.evaluate(() => { document.querySelector('#join-other').open = true })
      await page.locator('#room-endpoint').fill(roomOrigin); await page.locator('#room-id').fill(ROOM); await page.locator('#session-token').fill(bearer)
      await page.getByRole('button', { name: 'Join room', exact: true }).click()
      await until(page, 'the room', () => !!document.querySelector('#world').dataset.roomRevision); await show(page, '#account-panel', false)
      return { page, errors }
    }
    const { page: robin, errors: hers } = await enter('mock.jwt.robin')
    const { page: kim, errors: theirs } = await enter('mock.jwt.kim', bundle && bundle + `
      ;(() => { const device = new IWER.XRDevice(IWER.metaQuest3); device.stereoEnabled = true; device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device })()`)
    await kim.waitForFunction(() => !document.querySelector('#enter')?.disabled); await kim.locator('#enter').click()
    await until(kim, 'the headset', () => Number(document.querySelector('#world').dataset.xrFrames) >= 5 && document.querySelector('#world').dataset.xrHands === '2', undefined, 90000)

    // Robin finds a track in the Music panel, and plays it for the room.
    await show(robin, '#flat-music'); assert.equal(await robin.locator('#music-room').isVisible(), false, 'nothing plays, nothing to share')
    const find = async library => {
      await until(robin, 'the library ' + library, id => [...document.querySelector('#music-library').options].some(option => option.value === id) && !document.querySelector('#music-library').disabled, library)
      await robin.locator('#music-library').selectOption(library)
      await until(robin, 'the search', () => !document.querySelector('#music-search').disabled); await robin.locator('#music-search').click()
    }
    await find('music'); await robin.getByRole('button', { name: /^Play a.first.tide/i }).click()
    await until(robin, 'music', () => !document.querySelector('#music-audio').paused || !document.querySelector('#music-audio-2').paused)
    await robin.getByRole('button', { name: 'Play for the room', exact: true }).click()
    await shares(robin, 'Robin plays for the room', 'now.mine && now.playing && now.track')
    assert.equal(await robin.locator('#music-room').textContent(), 'Stop for the room')
    // Kim, in a headset, is asked by a card that hangs before them, and pulls the trigger at it.
    await shares(kim, 'word of it', 'now === "open:yes"'); await settle(kim, 6)
    await pullAt(kim, [0, -0.47, 1.15])
    await shares(kim, 'the card in the headset', '!now.mine && now.playing && now.track && Math.abs(now.off) < 60')
    await shares(robin, 'somebody listens along', 'now.others === 1')
    // The player in the room has a key for it: alone again, and back.
    const byKey = async () => {
      await until(kim, 'the key on the jukebox', () => !!JSON.parse(document.querySelector('#world').dataset.jukebox ?? '{}').places?.together, undefined, 90000)
      const at = await kim.evaluate(() => JSON.parse(document.querySelector('#world').dataset.jukebox).places.together), eyes = await eyesIn(kim, [0, 0, 0])
      await pullAt(kim, at.map((v, i) => v - eyes[i]))
    }
    await byKey(); await shares(kim, 'alone again', 'now === "open:yes"'); await shares(robin, 'nobody listens along', 'now.others === 0')
    await byKey(); await shares(kim, 'and back in the middle of it', 'now.track && now.playing && Math.abs(now.off) < 60')
    if (shots) { await kim.screenshot({ path: shots + '/holodeck-together-jukebox.png' }); await robin.screenshot({ path: shots + '/holodeck-together-panel.png' }) }

    // Both go to the glen. Whoever calls at the altar calls for both.
    await show(robin, '#flat-music', false)
    await Promise.all([inTheGlen(robin), inTheGlen(kim)]); await toTheAltar(robin); await callTheGathering(robin)
    await Promise.all([wonder(robin, 'faerie-gathering'), wonder(kim, 'faerie-gathering')])
    await shares(kim, 'one gathering for both', 'now.wonder === "faerie-gathering" && Math.abs(now.off) < 60')
    // And they see each other there: a place in the room is told only while it is one the service takes.
    await Promise.all([robin, kim].map(page => until(page, 'the other in the glen', () => document.querySelector('#world').dataset.remotePlayers === '1')))
    // Later still, too. The service leaves out whoever has not said where they are for three seconds, which a slow machine
    // does between two of its frames, and a refused place does for good: so it is asked for again, not only once.
    await robin.waitForTimeout(12000); await Promise.all([robin, kim].map(page => until(page, 'the other, still in the glen', () => document.querySelector('#world').dataset.remotePlayers === '1')))
    if (shots) { await robin.screenshot({ path: shots + '/holodeck-together-robin.png' }); await kim.screenshot({ path: shots + '/holodeck-together-kim.png' }) }

    // A track of Robin's own is not for Kim to hear, who is told so and no more; the next one brings them back.
    await show(robin, '#flat-music'); await find('own'); await robin.getByRole('button', { name: /^Play c.only.robins/i }).click()
    await shares(robin, 'Robin\'s own track', 'now.track && /only/.test(now.track)')
    await shares(kim, 'a track that Kim may not open', 'now.track === null')
    assert.match(await kim.locator('#music-room-line').textContent(), /Robin plays something that is not in your library/)
    assert.equal(await kim.evaluate(() => document.documentElement.innerHTML.includes('robins') || JSON.stringify(document.querySelector('#world').dataset).includes('robins')), false, 'not even its name')
    await find('music'); await robin.getByRole('button', { name: /^Play b.second.tide/i }).click()
    await shares(kim, 'the next one that Kim may', 'now.track && /second/.test(now.track) && now.playing && now.off !== null && Math.abs(now.off) < 60 && [...document.querySelectorAll("#music-audio, #music-audio-2")].some(audio => !audio.paused && !audio.seeking && audio.readyState >= 3 && audio.currentTime > 0)')

    // Somebody by the link hears nothing, and reads why.
    await show(robin, '#flat-music', false); await keepCopies(robin); await robin.locator('#friends-open').evaluate(button => button.click()); await settle(robin)
    await press(robin, spot('make', false)); await until(robin, 'a link', () => JSON.parse(document.querySelector('#world').dataset.company).link); await press(robin, spot('copy', true))
    // A third page starts up on this machine now, and has ten seconds for each time it asks at the door: Kim has done with the
    // headset, and Robin's window can be small, so that two glens drawn without a graphics card leave it some.
    await kim.locator('#enter').evaluate(button => button.click()); await until(kim, 'the page again', () => document.querySelector('#enter').textContent === 'Enter VR')
    await Promise.all([robin, kim].map(page => page.setViewportSize({ width: 320, height: 200 })))
    const { page: sam, errors: guests, close } = await bringFriend(browser, roomOrigin, await copied(robin, /#invite=/), 'Sam')
    await shares(sam, 'a guest is told', 'now === "open:account"'); assert.match(await sam.locator('#music-room-line').textContent(), /^Robin plays music for the room\. Only accounts/)
    assert.equal(await sam.locator('#music-room').isVisible(), false); assert.equal(await sam.evaluate(() => [...document.querySelectorAll('#music-audio, #music-audio-2')].some(audio => audio.src)), false)
    await tablet(robin, false)
    // Over for the room, and Robin's own goes on.
    await robin.locator('#music-room').evaluate(button => button.click()); await shares(sam, 'it is over', 'now === ""'); await shares(kim, 'over for Kim too', 'now === ""')
    assert.equal(await robin.evaluate(() => [...document.querySelectorAll('#music-audio, #music-audio-2')].some(audio => !audio.paused)), true)
    await close()
    assert.deepEqual([hers, theirs, guests], [[], [], []])
    console.log('PASS one song for the room: a page plays it, an emulated Quest listens along by the card and by the player in the room, both see one Fairy Gathering, a track that is not everybody\'s is not named, and a guest is told why they hear nothing')
  } catch (cause) {
    for (const [i, context] of contexts.entries()) {
      const page = context.pages()[0]
      const audio = await page?.evaluate(() => window.__sharedAudioProof?.()).catch(() => null)
      console.log('SHARED_AUDIO_PROOF ' + JSON.stringify({ participant: i === 0 ? 'host' : 'listener', audio, network: networks[i] }))
    }
    if (shots) for (const [i, context] of contexts.entries()) await context.pages()[0]?.screenshot({ path: shots + '/holodeck-together-failed-' + i + '.png' }).catch(() => {})
    throw cause
  } finally {
    for (const context of contexts) await context.close()
    await service.close()
  }
}
