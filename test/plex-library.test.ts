import { test } from 'node:test'
import assert from 'node:assert/strict'
import { laterPlace, PlexLibrary, progressOf } from '../apps/client/src/plexLibrary.ts'
import type { PlexMark } from '../apps/client/src/plexLibrary.ts'
import { LIBRARY_STYLE, LIBRARY_VIEW, listCorner, onListCorner, onRemoveCorner } from '../apps/client/src/libraryTabletLayout.ts'
import { LibrarySurface } from '../apps/client/src/librarySurface.ts'

const ITEM = 'a'.repeat(64)
const mark = (more: Partial<PlexMark> = {}): PlexMark => ({ seconds: 2400, duration: 7200, watched: false, at: 5000, watchId: 'c'.repeat(24), listed: false, ...more })
const tick = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))

async function linked(answers: Record<string, (json: any) => unknown>) {
  const asked: { path: string; json: any }[] = [], clock = { now: 0 }
  let changes = 0
  const plex = new PlexLibrary(async (path, options = {}) => {
    asked.push({ path, json: options.json })
    if (path === '/media/plex') return { linked: true, ready: true, shelves: [{ id: 'watchlist', count: 2 }, { id: 'nonsense', count: 1 }] }
    const answer = answers[path]
    if (!answer) throw Error('no answer')
    return answer(options.json)
  }, () => { changes++ }, () => clock.now)
  await plex.refresh()
  return { plex, asked, clock, changes: () => changes }
}

test('the later of the two places counts', () => {
  const here = { seconds: 600, duration: 7200, at: 9000 }
  assert.equal(laterPlace(here, mark())!.seconds, 600)
  assert.equal(laterPlace({ ...here, at: 4000 }, mark())!.seconds, 2400)
  assert.equal(laterPlace({ ...here, seconds: 0 }, mark())!.seconds, 2400)
  assert.equal(laterPlace(here, null), here)
  assert.deepEqual(progressOf(undefined, mark({ seconds: 0, watched: true })), { progress: 0, resume: false, watched: true })
  assert.deepEqual(progressOf(undefined, mark({ watched: true })), { progress: 1 / 3, resume: true, watched: false }, 'under way again')
  assert.equal(progressOf({ seconds: 7200, duration: 7200, at: 4000 }, mark({ seconds: 0, watched: true })).watched, true)
})

test('nothing is asked without a linked Plex, and a screenful is asked together', async () => {
  const none = new PlexLibrary(async () => ({ linked: false }), () => {})
  await none.refresh()
  assert.equal(none.mark('movies', ITEM), undefined)
  assert.equal(await none.place('movies', ITEM), undefined)
  const { plex, asked } = await linked({ '/media/plex/marks': json => ({ marks: json.refs.map(() => mark()) }) })
  assert.deepEqual(plex.shelves.map(row => row.id), ['watchlist'])
  for (const letter of 'abc') assert.equal(plex.mark('movies', letter.repeat(64)), undefined)
  plex.mark('movies', ITEM)
  await tick(90)
  assert.deepEqual(asked.filter(row => row.path === '/media/plex/marks').map(row => row.json.refs.length), [3])
  assert.equal(plex.mark('movies', ITEM)!.seconds, 2400)
})

test('Plex hears every ten seconds and at once on a pause, and only about the film that is on', async () => {
  const { plex, asked, clock } = await linked({ '/media/plex/place': () => ({ mark: mark() }), '/media/plex/progress': json => ({ mark: mark({ seconds: json.seconds }) }) })
  const told = () => asked.filter(row => row.path === '/media/plex/progress').map(row => [row.json.seconds, row.json.state])
  await plex.progress('movies', ITEM, 100, 7200, 'playing')
  assert.deepEqual(told(), [], 'opened some other way')
  assert.equal((await plex.place('movies', ITEM))!.seconds, 2400)
  for (const [at, seconds, state] of [[0, 2401, 'playing'], [5000, 2406, 'playing'], [10_000, 2411, 'playing'], [11_000, 2412, 'paused'], [12_000, 2412, 'stopped']] as const) { clock.now = at; await plex.progress('movies', ITEM, seconds, 7200, state) }
  assert.deepEqual(told(), [[2401, 'playing'], [2411, 'playing'], [2412, 'paused'], [2412, 'stopped']])
  await plex.progress('movies', 'b'.repeat(64), 100, 7200, 'paused')
  assert.equal(told().length, 4)
})

test('a film that began without Plex\'s place never writes over it from behind', async () => {
  let up = false
  const { plex, asked, clock } = await linked({ '/media/plex/place': () => { if (!up) throw Error('away'); return { mark: mark() } }, '/media/plex/progress': json => ({ mark: mark({ seconds: json.seconds }) }) })
  const told = () => asked.filter(row => row.path === '/media/plex/progress').map(row => row.json.seconds)
  assert.equal(await plex.place('movies', ITEM), undefined)
  clock.now = 0; await plex.progress('movies', ITEM, 70, 7200, 'playing')
  up = true
  clock.now = 10_000; await plex.progress('movies', ITEM, 80, 7200, 'playing')
  assert.deepEqual(told(), [])
  clock.now = 20_000; await plex.progress('movies', ITEM, 2500, 7200, 'playing')
  assert.deepEqual(told(), [2500])
})

test('the bookmark changes once Plex has taken it, and says so when it has not', async () => {
  let fails = true
  const { plex } = await linked({ '/media/plex/marks': json => ({ marks: json.refs.map(() => mark()) }), '/media/plex/watchlist': () => { if (fails) throw Error('away'); return {} } })
  const said: string[] = []
  plex.onTrouble = message => said.push(message)
  plex.mark('movies', ITEM); await tick(90)
  const button = () => plex.bookmark(plex.mark('movies', ITEM))!
  button().toggle()
  assert.equal(button().busy, true)
  await tick()
  assert.ok(!button().saved && !button().busy && said.length === 1)
  fails = false
  button().toggle(); await tick()
  assert.equal(button().saved, true)
  assert.equal(plex.bookmark(mark({ watchId: undefined })), undefined, 'a home video has no place on a Watchlist')
})

test('on the tablet the bookmark and the star are different corners', () => {
  const surface = new LibrarySurface(LIBRARY_VIEW, LIBRARY_STYLE)
  surface.sync({ key: 'films', total: 50, shape: 'poster', layout: 'grid', letters: [], at: () => undefined, want: () => {} })
  const tile = surface.rect(0), corner = listCorner(tile), x = corner.x + corner.width / 2, y = corner.y + corner.height / 2
  assert.ok(onListCorner(tile, x, y) && !onRemoveCorner(tile, x, y))
  assert.ok(!onListCorner(tile, tile.x + tile.width / 2, tile.y + tile.height / 2))
})
