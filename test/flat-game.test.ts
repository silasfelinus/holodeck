import assert from 'node:assert/strict'
import test from 'node:test'
import { breakALegReturn, breakALegTarget, flatGameTarget, flatGameTap, mapReturnFrom, rememberFlatGameReturn, takeFlatGameReturn } from '../apps/client/src/flatGame.ts'

const FIXTURE = { at: [588, 1.65, 53], look: [586, 1.65, 53] } as const
test('flat play uses the exact Kind Robots front end, including specific cabinets', () => {
  assert.equal(flatGameTarget('slime-city')?.href, 'https://kindrobots.org/play/slime-city?from=holodeck')
  assert.equal(flatGameTarget('arcade-dune-digger-dash')?.href, 'https://kindrobots.org/play/arcade?game=dune-digger-dash&from=holodeck')
  assert.equal(flatGameTarget('memory-dungeon')?.pathname, '/play/memory')
})
test('Break a Leg uses a same-install demo and returns without forwarding unrelated URL data', () => {
  const target = breakALegTarget('https://test.invalid/holodeck/?start=cat-room&secret=omit#ignore')
  assert.equal(target.href, 'https://test.invalid/holodeck/plumber.html?start=cat-room')
  assert.equal(breakALegReturn(target.href).href, 'https://test.invalid/holodeck/?resume=game&start=cat-room')
  assert.equal(breakALegReturn('https://test.invalid/plumber.html?start=invalid').href, 'https://test.invalid/?resume=game')
})
test('Cat Room Playground selects one preset and returns to the same install and Cat Room', () => {
  const target = breakALegTarget('https://test.invalid/holodeck/?start=cat-room&secret=omit', 'cat-room-playground')
  assert.equal(target.href, 'https://test.invalid/holodeck/plumber.html?start=cat-room&course=cat-room-playground')
  assert.equal(breakALegReturn(target.href).href, 'https://test.invalid/holodeck/?resume=game&start=cat-room')
})
test('XR keeps spatial play; tools, user URLs and unknown games cannot use the flat launch', () => {
  assert.equal(flatGameTarget('slime-city', true), null)
  for (const id of ['art-studio', 'video-studio', 'mandarin', 'hybridizer', 'holodeck', 'toString', '//elsewhere.invalid', 'https://kindrobots.org/play/slime-city', null])
    assert.equal(flatGameTarget(id), null)
})
test('a deliberate press can open the game; a camera drag or different finger cannot', () => {
  const start = { pointerId: 3, clientX: 150, clientY: 200 }
  assert.equal(flatGameTap(start, { ...start, clientX: 157, clientY: 204 }), true)
  assert.equal(flatGameTap(start, { ...start, clientX: 162 }), false)
  assert.equal(flatGameTap(start, { ...start, pointerId: 2 }), false)
})
test('map return rejects malformed, oversized, stale and non-finite snapshots', () => {
  const now = 100000000
  assert.deepEqual(mapReturnFrom(JSON.stringify({ ...FIXTURE, atMs: now - 1 }), now), FIXTURE)
  for (const invalid of [undefined, 'no', 'x'.repeat(401), JSON.stringify({ ...FIXTURE, atMs: now + 3000 }),
    JSON.stringify({ ...FIXTURE, atMs: now - 45000000 }), JSON.stringify({ ...FIXTURE, at: [100001, 3, 6], atMs: now }),
    JSON.stringify({ ...FIXTURE, look: FIXTURE.at, atMs: now }), '{"at":[1e900,1,0]}'])
    assert.equal(mapReturnFrom(invalid ?? null, now), null)
})
function tab(href = 'https://holodeck.kindrobots.org/?layout=main') {
  const values = new Map<string, string>()
  const host = {
    location: { href },
    history: { state: { routerKept: true } as Record<string, unknown>,
      replaceState(next: Record<string, unknown>, _title: string, path?: string) {
        this.state = next
        if (path) host.location.href = path
      },
    },
    sessionStorage: { setItem: (k: string, v: string) => values.set(k, v), getItem: (k: string) => values.get(k) ?? null, removeItem: (k: string) => values.delete(k) },
  } as Pick<Window, 'location' | 'history' | 'sessionStorage'>
  return host
}
test('Back consumes one private tab memo, while preserving existing state', () => {
  const host = tab()
  rememberFlatGameReturn({ at: [...FIXTURE.at], look: [...FIXTURE.look] }, host)
  assert.deepEqual(takeFlatGameReturn(host), FIXTURE)
  assert.deepEqual(host.history.state, { routerKept: true })
  assert.equal(takeFlatGameReturn(host), null)
})
test('the fixed return link restores one tab memo but strips only its own query', () => {
  const host = tab()
  rememberFlatGameReturn({ at: [...FIXTURE.at], look: [...FIXTURE.look] }, host)
  host.history.replaceState({ routerKept: true }, '', 'https://holodeck.kindrobots.org/?layout=main&resume=game')
  assert.deepEqual(takeFlatGameReturn(host), FIXTURE)
  assert.equal(host.location.href, 'https://holodeck.kindrobots.org/?layout=main')
  assert.equal(takeFlatGameReturn(host), null)
  assert.equal(takeFlatGameReturn(tab('https://holodeck.kindrobots.org/?resume=game')), null)
})
