// The public page of the speed tests (Conductor resonance-worlds t-025): headset model,
// frame rates and Holodeck version are all that anybody gets to read of them.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { ecosystem } from '../tools/holodeck-up.mjs'
import { printPage, rowOf } from '../tools/speed-results.mjs'
import { speedPageHost } from '../apps/client/speed-page.mjs'
import { SpeedResultStore } from '../packages/gallery-core/speedStore.ts'
import { SPEED_WORLDS, WORLD_SPEED_FOLDER, nextWorldStep, parseWorldSpeed, suggestedStart } from '../packages/resonance/worldSpeed.ts'
import type { WorldSpeedResult, WorldStep } from '../packages/resonance/worldSpeed.ts'
import { SPEED_PAGE, parseSpeedPage, publicSpeed, speedPage, startFromPage } from '../packages/resonance/worldSpeedPublic.ts'

/** A made-up test; no number in here was ever measured. */
function made(fps: (step: WorldStep) => number, more: Partial<WorldSpeedResult> = {}): WorldSpeedResult {
  const result: WorldSpeedResult = { version: 1, id: '00000000-0000-4000-8000-00000000abcd', at: '2026-01-02T03:04:05.678Z', build: 'abc1234', device: 'quest3', immersive: true, target: 72, own: 90, pixels: [1234, 1357], song: true, soft: true, reduced: false, corners: true, end: 'finished', steps: [], ...more }
  for (let step = nextWorldStep(result.steps, result); step; step = nextWorldStep(result.steps, result)) {
    const target = step.kind === 'own' ? result.own : result.target, rate = Math.min(target, fps(step)), good = rate >= target
    result.steps.push({ id: step.id, verdict: good ? 'smooth' : 'slow', frames: 3571, fps: rate, middle: 13.57, slow: good ? 1000 / target : 2000 / target, late: good ? 1.13 : 44.13, script: 4.57, gpu: 8.91, drawCalls: 6421, triangles: 987654, sisters: 2, turned: 17 })
  }
  return result
}
const keysOf = (value: unknown, found = new Set<string>()): Set<string> => { if (Array.isArray(value)) for (const v of value) keysOf(v, found); else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) { found.add(k); keysOf(v, found) } return found }

test('the page has the headset, the version and frame rates, and not one other thing', () => {
  const result = made(({ world }) => world === 'abyssal' ? 60 : 72), page = speedPage([result]), text = JSON.stringify(page)
  assert.deepEqual([...keysOf(page)].sort(), ['asked', 'fps', 'headset', 'own', 'rates', 'slowest', 'step', 'tests', 'version'])
  assert.deepEqual([page.tests[0]!.headset, page.tests[0]!.version, page.tests[0]!.asked, page.tests[0]!.own], ['Quest 3', 'abc1234', 72, 90])
  // Every field that is kept and is not one of the three, by its value.
  for (const secret of [result.id, '2026', '03:04', '1234,', '1357', '3571', '13.57', '1.13', '44.13', '4.57', '8.91', '6421', '987654', 'finished', 'soft', 'smooth', 'song', 'sisters":']) assert.ok(!text.includes(secret), secret + ' is not on it')
  // A field that a later version keeps does not come along either.
  assert.deepEqual(speedPage([{ ...result, account: 7, room: 'attic', name: 'Robin', steps: result.steps.map(s => ({ ...s, title: 'A song' })) } as never]), page)
  assert.deepEqual(parseSpeedPage(JSON.parse(text)), page.tests)
})

test('nobody can write on it: a version is a commit, and a step is one there is', () => {
  const result = made(() => 72)
  assert.equal(publicSpeed({ ...result, build: 'call-me-555-0100' })!.version, 'unknown')
  assert.deepEqual(publicSpeed({ ...result, steps: [{ ...result.steps[0]!, id: 'robin-was-here/rave' }, ...result.steps.filter(s => s.sisters)] })!.rates.length, result.steps.length)
  for (const wrong of [{ tests: [{ headset: 'Robin', version: 'abc1234', asked: 72, own: 72, rates: [] }] }, { tests: [], more: 1 }, { tests: [{ headset: 'Quest 2', version: 'abc1234', asked: 72, own: 72, rates: [{ step: 'attic/rave', fps: 1, slowest: 1 }] }] }]) assert.throws(() => parseSpeedPage(wrong))
})

test('only a test that says how fast a headset is gets there, the newest ten', () => {
  const result = made(() => 72)
  for (const not of [{ device: 'desktop' as const }, { device: 'headset' as const }, { immersive: false }, { song: false }, { reduced: true }, { steps: result.steps.map(s => ({ ...s, sisters: 1 })) }]) assert.equal(publicSpeed({ ...result, ...not }), null)
  const many = Array.from({ length: 14 }, (_, i) => ({ ...result, at: '2026-01-' + String(i + 10) + 'T00:00:00.000Z', build: 'abc12' + String(i + 10) }))
  assert.deepEqual(speedPage(many).tests.map(t => t.version), Array.from({ length: 10 }, (_, i) => 'abc12' + (23 - i)))
})

test('what a headset begins with can be told from the page as from the test itself', () => {
  for (const fps of [() => 90, ({ world, turn }: WorldStep) => world !== 'abyssal' || turn === 'detail-2' ? 90 : 61, ({ world, turn }: WorldStep) => world !== 'neon' || turn === 'corners' ? 90 : 50, ({ kind }: WorldStep) => kind === 'own' ? 80 : 72]) {
    const result = made(fps), found = startFromPage(speedPage([result]).tests[0]!)
    assert.deepEqual(found, { device: 'quest3', start: suggestedStart(result) })
    assert.ok(rowOf(result) && printPage(speedPage([result]).tests).includes(JSON.stringify(found!.start)))
  }
  const half = made(() => 72); half.steps = half.steps.filter(s => !s.id.startsWith(SPEED_WORLDS.at(-1)!.id))
  assert.equal(startFromPage(speedPage([half]).tests[0]!), null, 'not from half a test')
})

test('the page\u2019s own server reads what the room service keeps, tests from before the page included, and only answers for this address', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-speed-page-')), folder = join(root, WORLD_SPEED_FOLDER), store = new SpeedResultStore(root, WORLD_SPEED_FOLDER, parseWorldSpeed)
  let clock = 0
  const host = speedPageHost(folder, () => clock), server = createServer((req, res) => { void host(req, res, () => { res.writeHead(404); res.end('next') }) })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  const at = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  try {
    assert.deepEqual(await (await fetch(at + SPEED_PAGE)).json(), { tests: [] }, 'nobody has run one')
    const result = made(() => 72)
    await store.save(31337, result)
    // What is not a file of the store's is not followed.
    await writeFile(join(root, 'elsewhere.json'), JSON.stringify({ version: 1, results: [{ ...result, build: 'fffffff' }] })); await symlink(join(root, 'elsewhere.json'), join(folder, '5.json')); await mkdir(join(folder, '6.json')); await writeFile(join(folder, '7.json'), 'no')
    assert.deepEqual(await (await fetch(at + SPEED_PAGE)).json(), { tests: [] }, 'read again only after a while')
    clock = 60_000
    const res = await fetch(at + SPEED_PAGE + '?account=31337'), text = await res.text()
    assert.equal(res.status, 200); assert.deepEqual(JSON.parse(text), speedPage([result])); assert.ok(!text.includes('31337'), 'nor whose it is')
    assert.equal(res.headers.get('access-control-allow-origin'), null); assert.equal(res.headers.get('cache-control'), 'no-store')
    assert.equal((await fetch(at + SPEED_PAGE, { method: 'POST', body: '{}' })).status, 405)
    for (const other of ['/' + WORLD_SPEED_FOLDER + '/31337.json', SPEED_PAGE + '/31337', '/speed-results']) assert.equal(await (await fetch(at + other)).text(), 'next', other)
  } finally { server.close(); await rm(root, { recursive: true, force: true }) }
  const file = ecosystem({ node: 'node', name: 'a.b.ts.net', ip: '100.1.1.1', port: 8787, clientPort: 5173, rooms: join('/data', 'holodeck-rooms'), media: '/data/media', key: 'k', cert: 'c', clientBuild: 'b' })
  assert.ok(file.includes(JSON.stringify(join('/data', 'holodeck-rooms', WORLD_SPEED_FOLDER))), 'the launcher names the folder that the room service writes')
})
