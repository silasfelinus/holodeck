import assert from 'node:assert/strict'
import test from 'node:test'
import { CABINETS, cabinetFor, parseCabinetVisual } from '../packages/scene-protocol/arcade-bank.ts'
import { GAMES, gameOwnsLocation } from '../packages/scene-protocol/games.ts'
import { publicArcadeCabinetHost } from '../apps/room-service/arcade-cabinet.ts'

test('39 unique Arcade entries reuse exact native, linked or preview game routes', () => {
  assert.equal(new Set(CABINETS.map(c => c.slug)).size, 39)
  assert.equal(new Set(CABINETS.map(c => c.game)).size, 39)
  assert.deepEqual(['native','linked','preview'].map(kind => CABINETS.filter(c => c.kind === kind).length), [34,3,2])
  assert.equal(cabinetFor('chessweeper-triple')?.game, 'chessweeper')
  assert.equal(cabinetFor('rainbow-bullet-hell-space-princess')?.game, 'space-princess')
  assert.equal(cabinetFor('save-the-plumber')?.kind, 'preview')
  assert.equal(cabinetFor('kind-pinball')?.deck, 'pinball')
  for (const { game, slug, kind } of CABINETS) {
    const path = new URL(GAMES[game].path, 'https://kindrobots.org')
    assert(gameOwnsLocation(game, path.pathname, path.search))
    assert.equal(path.searchParams.get('game'), kind === 'native' ? slug : null)
    for (const side of ['left','right']) assert.deepEqual(parseCabinetVisual(slug+'/'+side), { slug, part: side })
  }
})

test('visual routes reject non-catalog paths and retain pilot compatibility', () => {
  for (const value of ['../left', '291185/left', 'bah/left', 'kind-pinball/right/', 'kind-pinball/left?token=x', 'kind-pinball/shell', '__proto__/left', 'kind-pinball/left/nested', 'space-princess/left']) assert.equal(parseCabinetVisual(value), null, value)
  assert.deepEqual(parseCabinetVisual('shell'), { part: 'shell' })
  assert.deepEqual(parseCabinetVisual('left'), { slug: 'dune-digger-dash', part: 'left' })
})

test('public proxy fetches only exact WebPs without user credentials', async () => {
  const seen: string[] = []
  const serve = publicArcadeCabinetHost('.', 'https://kindrobots.example', async (input, init) => {
    seen.push(String(input))
    assert.equal(init?.credentials, 'omit')
    assert.equal(new Headers(init?.headers).has('Authorization'), false)
    assert.equal(init?.redirect, 'error')
    return new Response('webp', {headers:{'Content-Type':'image/webp'}})
  })
  for (const { slug } of CABINETS) for (const part of ['left','right'] as const) await serve({slug,part})
  assert.equal(new Set(seen).size, 78)
  const wrong = publicArcadeCabinetHost('.', 'https://kindrobots.example', async () => new Response('png', {headers:{'Content-Type':'image/png'}}))
  await assert.rejects(wrong({slug:'kind-pinball',part:'left'}), {status:502})
})
