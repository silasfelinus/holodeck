import assert from 'node:assert/strict'
import test from 'node:test'
import { acceptVideoGenMessage, boundedVideoGenBlob, canSendToVideoGen, VIDEO_GEN_ORIGIN } from '../apps/client/src/videoGenHandoff.ts'

test('the shortcut ignores finished stereo outputs and over-budget or unsupported files', () => {
  assert.equal(canSendToVideoGen('clip.mov', 900), true)
  assert.equal(canSendToVideoGen('still.png', 1000), true)
  assert.equal(canSendToVideoGen('done.Full-SBS.mp4', 900), false)
  assert.equal(canSendToVideoGen('whole-film.mp4', 101*1024*1024), false)
  assert.equal(canSendToVideoGen('note.txt', 1), false)
})

test('the handoff requires the selected popup, exact origin, nonce, phase and admin actor', () => {
  const popup = {} as Window
  const ready = { origin: VIDEO_GEN_ORIGIN, source: popup, data: { protocol: 'kindrobots:video-gen:v1', nonce: 'nonce', actor: 4, phase: 'ready' } }
  assert.equal(acceptVideoGenMessage(ready, popup, 'nonce', 4, 'ready'), true)
  assert.equal(acceptVideoGenMessage({ ...ready, origin: 'https://kindrobots.org.invalid' }, popup, 'nonce', 4, 'ready'), false)
  assert.equal(acceptVideoGenMessage({ ...ready, source: {} as Window }, popup, 'nonce', 4, 'ready'), false)
  assert.equal(acceptVideoGenMessage(ready, popup, 'nonce', 5, 'ready'), false)
  assert.equal(acceptVideoGenMessage(ready, popup, 'another', 4, 'ready'), false)
  assert.equal(acceptVideoGenMessage(ready, popup, 'nonce', 4, 'accepted'), false)
})

test('file bytes are bounded even without a length header and fail closed on access change', async () => {
  assert.equal(await (await boundedVideoGenBlob(new Response('sample'), 6, () => true)).text(), 'sample')
  await assert.rejects(boundedVideoGenBlob(new Response('too big'), 3, () => true), /over/)
  let calls = 0
  await assert.rejects(boundedVideoGenBlob(new Response('sample'), 10, () => calls++ === 0), /access/)
})
