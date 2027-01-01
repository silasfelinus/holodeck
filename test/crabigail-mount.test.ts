import assert from 'node:assert/strict'
import test from 'node:test'
import { CrabigailMount, TsunamonaMount, crabigailSelection } from '../apps/client/src/crabigailMount.ts'

const library = 'sunset-models', item = 'a'.repeat(64)
const access = { origin: 'https://catalog.example', bearer: 'private-session' }
const selection = crabigailSelection(library, item)!
const shelf = { id: library, kinds: ['model'] }
const model = { id: item, kind: 'model', name: 'Crabigail-rigged.glb', bytes: 4302140 }
const flush = () => new Promise(resolve => setImmediate(resolve))
function harness(rows = [shelf], items = [model]) {
  const calls: unknown[] = [], requests: string[] = []
  const fetcher: typeof fetch = async (url, options) => {
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer private-session')
    assert.equal(options?.redirect, 'error')
    requests.push(String(url))
    return Response.json(String(url).includes('/items?') ? { items } : { libraries: rows })
  }
  const mount = new CrabigailMount(selection, async grant => { calls.push(grant); return !!grant }, fetcher)
  return { mount, calls, requests }
}
test('configured IDs must be opaque and non-mature', () => {
  assert.equal(crabigailSelection('personal-private', item), null)
  assert.equal(crabigailSelection('../bad', item), null)
  assert.equal(crabigailSelection(library, 'Crabigail.glb'), null)
  assert.deepEqual(selection, { library, item })
})
test('mounts once, refreshes catalog without reloading, restores procedural on exit', async () => {
  const { mount, calls, requests } = harness()
  mount.update(false, access, 0)
  assert.equal(requests.length, 0)
  mount.update(true, access, 0)
  mount.update(true, access, 1)
  await flush()
  assert.equal(requests.length, 2)
  assert.deepEqual(calls, [{ access, item: { library, item, name: model.name, bytes: model.bytes } }])
  mount.update(true, access, 30_001)
  await flush()
  assert.equal(requests.length, 4)
  assert.equal(calls.length, 1)
  mount.update(false, access, 30_002)
  assert.equal(calls.at(-1), null)
})
test('denies mature shelf, absent item, wrong bytes and insecure origin', async () => {
  for (const h of [harness([{ ...shelf, mature: true }]), harness([shelf], [{ ...model, id: 'b'.repeat(64) }]),
    harness([shelf], [{ ...model, bytes: 1 }])]) {
    h.mount.update(true, access, 0)
    await flush()
    assert.deepEqual(h.calls, [])
  }
  const h = harness()
  h.mount.update(true, { ...access, origin: 'http://catalog.example' }, 0)
  await flush()
  assert.equal(h.requests.length, 0)
})
test('a late catalog response cannot mount after disconnect', async () => {
  let resolve!: (response: Response) => void
  const calls: unknown[] = []
  const fetcher: typeof fetch = () => new Promise(r => { resolve = r })
  const mount = new CrabigailMount(selection, async grant => { calls.push(grant); return !!grant }, fetcher)
  mount.update(true, access, 0)
  mount.clear()
  resolve(Response.json({ libraries: [shelf] }))
  await flush()
  assert.deepEqual(calls, [null])
})
test('catalog revocation on refresh restores procedural actor', async () => {
  const rows = [shelf], h = harness(rows)
  h.mount.update(true, access, 0)
  await flush()
  rows.length = 0
  h.mount.update(true, access, 30_001)
  await flush()
  assert.equal(h.calls.length, 2)
  assert.equal(h.calls.at(-1), null)
})

test('Tsunamona has its own reviewed identity, size and independent fallback', async () => {
  const tsunaId = 'b'.repeat(64)
  const calls: unknown[] = [], queries: string[] = []
  const pilot = { id: tsunaId, kind: 'model', name: 'Tsunamona-pilot.glb', bytes: 217852 }
  let entries = [pilot]
  const fetcher: typeof fetch = async (url) => {
    if (String(url).includes('/items?')) {
      queries.push(new URL(String(url)).searchParams.get('query')!)
      return Response.json({ items: entries })
    }
    return Response.json({ libraries: [shelf] })
  }
  const mount = new TsunamonaMount(crabigailSelection(library, tsunaId), async grant => {
    calls.push(grant)
    return !!grant
  }, fetcher)
  mount.update(true, access, 0)
  await flush()
  assert.deepEqual(queries, ['Tsunamona'])
  assert.deepEqual(calls, [{ access, item: { library, item: tsunaId, name: pilot.name, bytes: pilot.bytes } }])
  entries = [{ ...pilot, bytes: model.bytes }]
  mount.update(true, access, 30_001)
  await flush()
  assert.equal(calls.at(-1), null)
})

test('an unconfigured Tsunamona never makes a catalog request', async () => {
  const mount = new TsunamonaMount(null, async () => { assert.fail('Unexpected selection') },
    async () => { assert.fail('Unexpected fetch') })
  mount.update(true, access, 0)
  await flush()
})
