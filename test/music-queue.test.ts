import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_QUEUE, MusicQueue } from '../apps/client/src/musicQueue.ts'
import type { Track } from '../apps/client/src/musicQueue.ts'

const track = (title: string, album?: string): Track => ({ library: 'music', id: title.repeat(64).slice(0, 64), title, album })
const tracks = (names: string, album?: string) => [...names].map(name => track(name, album))
const play = (queue: MusicQueue, ended = true) => { const next = queue.next(ended); if (next !== undefined) queue.go(next); return next === undefined ? undefined : queue.current!.title }

test('in order, a queue plays to its end, round again or one track over and over', () => {
  const queue = new MusicQueue()
  queue.set(tracks('abc'), 1)
  assert.deepEqual([play(queue), play(queue)], ['c', undefined])
  queue.repeat = 'queue'
  assert.equal(play(queue), 'a')
  queue.repeat = 'track'
  assert.equal(play(queue), 'a')
  assert.equal(play(queue, false), 'b', 'Next still goes on')
  assert.equal(queue.previous(), 0)
})

test('a shuffle plays everything once, then stops or starts a new round', () => {
  const queue = new MusicQueue(() => 0.99)
  queue.set(tracks('abcde'), 2); queue.shuffle = true
  const round = [queue.current!.title]
  for (let title = play(queue); title; title = play(queue)) round.push(title)
  assert.deepEqual([...round].sort().join(''), 'abcde')
  queue.repeat = 'queue'
  const again = Array.from({ length: 5 }, () => play(queue)!)
  assert.deepEqual([...again].sort().join(''), 'abcde')
  assert.notEqual(again[0], round.at(-1), 'never the same one twice running')
  queue.back()
  assert.equal(queue.current!.title, again[3], 'back is what was heard before')
})

test('what comes next stays the same until something changes, and Play next is next even in a shuffle', () => {
  let roll = 0
  const queue = new MusicQueue(() => (roll += 0.37) % 1)
  queue.set(tracks('abcdefgh'), 0); queue.shuffle = true
  assert.equal(queue.next(true), queue.next(true))
  queue.add(track('z'), 'next')
  assert.equal(queue.tracks[queue.next(true)!]!.title, 'z')
  assert.equal(play(queue), 'z')
})

test('taking tracks out keeps the place, and says when the playing one went', () => {
  const queue = new MusicQueue()
  queue.set(tracks('abcd'), 2)
  assert.equal(queue.remove(0), false)
  assert.equal(queue.current!.title, 'c')
  assert.equal(queue.keep(row => row.title !== 'c'), true)
  assert.deepEqual([queue.tracks.map(row => row.title).join(''), queue.at], ['bd', -1])
})

test('a queue has room for a long album list around the chosen track, and no more', () => {
  const queue = new MusicQueue(), many = Array.from({ length: 900 }, (_, i) => track('n' + i))
  queue.set(many, 700)
  assert.equal(queue.tracks.length, MAX_QUEUE)
  assert.equal(queue.current!.title, 'n700')
  assert.equal(queue.add(track('one more')), -1)
})

test('an album runs on without a seam; a shuffle or another record does not', () => {
  const queue = new MusicQueue()
  queue.set([...tracks('ab', 'Moon'), ...tracks('c', 'Sun')], 0)
  const [a, b, c] = queue.tracks
  assert.equal(queue.joined(a, b), true)
  assert.equal(queue.joined(b, c), false)
  queue.shuffle = true
  assert.equal(queue.joined(a, b), false)
})

test('shuffle skips a locked video and later includes an unlocked one', () => {
  const queue = new MusicQueue(() => 0)
  const video = { library: 'movies', id: 'v', title: 'Synthetic video', kind: 'video' as const }
  const song = { library: 'music', id: 'a', title: 'Synthetic song' }
  let unlocked = false
  queue.allowed = track => track.kind !== 'video' || unlocked
  queue.set([video, song]); queue.shuffle = true
  assert.equal(queue.next(), 1)
  queue.go(1)
  assert.equal(queue.next(), undefined)
  unlocked = true
  assert.equal(queue.next(), 0)
})
