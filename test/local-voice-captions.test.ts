import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LocalVoiceCaptions } from '../apps/client/src/localVoiceCaptions.ts'
import type { CaptionRecognition, CaptionView } from '../apps/client/src/localVoiceCaptions.ts'

const track = { kind: 'audio', readyState: 'live', muted: false, enabled: true } as MediaStreamTrack
function fixture(available = 'available') {
  const views: CaptionView[] = []
  let started: MediaStreamTrack | undefined, aborted = 0, calls = 0
  let last: CaptionRecognition | undefined
  class Engine implements CaptionRecognition {
    static async available(options: { langs: string[]; processLocally: true }) {
      calls++
      assert.deepEqual(options, { langs: ['en-US'], processLocally: true })
      return available
    }
    processLocally = false
    lang = ''
    continuous = true
    interimResults = true
    onresult: CaptionRecognition['onresult'] = null
    onerror: CaptionRecognition['onerror'] = null
    onend: CaptionRecognition['onend'] = null
    constructor() { last = this }
    start(input: MediaStreamTrack) {
      assert.equal(this.processLocally, true)
      assert.equal(this.lang, 'en-US')
      assert.equal(this.continuous, false)
      assert.equal(this.interimResults, false)
      started = input
    }
    abort() { aborted++ }
  }
  return { Engine, views, captions: new LocalVoiceCaptions(view => views.push(view)),
    last: () => last, started: () => started, aborted: () => aborted, calls: () => calls }
}
test('requires installed local engine and passes only an existing audio track', async () => {
  const f = fixture()
  assert.equal(await f.captions.start(f.Engine, { track, current: () => true }, 'peer'), true)
  assert.equal(f.started(), track)
  f.last()!.onresult!({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: 'partial' } }] })
  assert.equal(f.views.at(-1)?.text, '')
  f.last()!.onresult!({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'A'.repeat(300) } }] })
  assert.equal(f.views.at(-1)?.text.length, 240)
  f.last()!.onend!()
  assert.equal(f.calls(), 1)
  f.captions.stop()
  assert.equal(f.views.at(-1)?.text, '')
})
test('unavailable, muted and unsupported cases never start or install', async () => {
  const f = fixture('downloadable')
  assert.equal(await f.captions.start(f.Engine, { track, current: () => true }, 'peer'), false)
  assert.equal(f.started(), undefined)
  assert.equal(await f.captions.start(undefined, { track, current: () => true }, 'peer'), false)
  assert.equal(await f.captions.start(f.Engine, { track, current: () => false }, 'peer'), false)
  assert.equal(f.calls(), 1)
})
test('scope loss aborts and suppresses queued results, with no automatic retry', async () => {
  const f = fixture()
  let current = true
  await f.captions.start(f.Engine, { track, current: () => current }, 'peer')
  const late = f.last()!.onresult!
  current = false
  f.captions.reconcile()
  assert.equal(f.aborted(), 1)
  late({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'private old peer' } }] })
  assert.equal(f.views.at(-1)?.text, '')
  assert.equal(f.calls(), 1)
})
test('stale capability response cannot start a recognizer after stop', async () => {
  const f = fixture()
  const pending = f.captions.start(f.Engine, { track, current: () => true }, 'peer')
  f.captions.stop()
  assert.equal(await pending, false)
  assert.equal(f.started(), undefined)
})
