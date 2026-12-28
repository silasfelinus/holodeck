import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LiveDepthMovie } from '../apps/client/src/liveDepthMovie.ts'
import type { MediaPlayback } from '../apps/client/src/mediaPlayback.ts'

class Movie extends EventTarget {
  paused = false
  seeking = false
  ended = false
  readyState = 4
  playbackRate = 1
  currentTime = 0
  duration = 2
  videoWidth = 1280
  videoHeight = 360
  set src(_value: string) { queueMicrotask(() => this.dispatchEvent(new Event('loadeddata'))) }
  removeAttribute() {}
  load() {}
  pause() { this.paused = true }
  async play() { this.paused = false }
}

test('a late cold window teaches a bounded lookahead without cutting off 2D', async () => {
  const previous = globalThis.document
  const clock = Object.getOwnPropertyDescriptor(performance, 'now')
  let wall = 1000
  Object.defineProperty(performance, 'now', { value: () => wall, configurable: true })
  Object.defineProperty(globalThis, 'document', { value: { createElement: () => new Movie() }, configurable: true })
  const source = new Movie(); source.duration = 120
  const movie = new LiveDepthMovie(source as unknown as HTMLVideoElement)
  const requests: Array<{ start: number; signal: AbortSignal; resolve: (blob: Blob) => void }> = []
  const grant = { canDepthMovie: true, depthMovie: (start: number, signal: AbortSignal) =>
    new Promise<Blob>(resolve => requests.push({ start, signal, resolve })) } as unknown as MediaPlayback
  try {
    movie.enable(grant)
    assert.equal(movie.frame(), undefined)
    assert.equal(requests[0]?.start, 0.8)
    wall += 7000
    source.currentTime = 7
    assert.equal(movie.frame(), undefined)
    assert.equal(requests[0]?.signal.aborted, false)
    requests[0]!.resolve(new Blob([new Uint8Array([1])]))
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(movie.pending, false)
    assert.match(movie.note, /Still in 2D/)
    movie.frame(performance.now() + 2500)
    assert.equal(requests.length, 2)
    assert.ok(requests[1]!.start >= 14 && requests[1]!.start < 16)
    source.dispatchEvent(new Event('seeking'))
    assert.equal(requests[1]!.signal.aborted, true)
    assert.equal(source.currentTime, 7)
  } finally {
    movie.disable()
    if (clock) Object.defineProperty(performance, 'now', clock)
    else Reflect.deleteProperty(performance, 'now')
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'document')
    else Object.defineProperty(globalThis, 'document', { value: previous, configurable: true })
  }
})
