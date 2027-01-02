import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scanVault } from '../tools/asset-intake.mjs'
import { runVault, MAX_ATTEMPTS, defaultGpuBusy, listVaultPacks, queueVaultPack, queueVaultPacks, watchVault, withVaultRunLock } from '../tools/unreal-vault.mjs'

function put(path, body = 'fixture') { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, body) }
function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'unreal-vault-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const fab = join(root, 'fab'), ue = join(root, 'cinemai'), work = join(root, 'work'), priv = join(root, 'private')
  for (const folder of [fab, ue, work, priv]) mkdirSync(folder)
  for (const pack of ['Good-a1', 'Bad-b2', 'Unlicensed-c3', 'Engine-e5']) put(join(fab, pack, 'Content', pack.split('-')[0], 'Prop.uasset'), pack)
  put(join(ue, 'Content', 'Creatures', 'Dragon.uasset'))
  put(join(fab, 'Walls-d4', 'walls.glb'), 'not inspected')
  const { output } = scanVault(fab, ue, work, { limit: 0 })
  const entry = pack => ({ sourcePath: join(fab, pack), mount: pack.split('-')[0], license: 'fab-standard-personal',
    ueOnly: false, privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'owner-reviewed-record', reference: 'synthetic fixture record ' + pack } })
  const ledger = join(work, 'ledger.json')
  writeFileSync(ledger, JSON.stringify({ schemaVersion: 1, packs: [entry('Good-a1'), entry('Bad-b2'), entry('Engine-e5')] }))
  return { fab, work, priv, inventory: output, ledger }
}
function fakes(calls) {
  return {
    inventory: (source, work) => { calls.inventory.push(source); const p = join(work, 'inv-' + calls.inventory.length + '.json'); writeFileSync(p, '{}'); return p },
    windows: (source, work, editor, inv, ledger, priv, { offset }) => {
      calls.windows.push([source, offset])
      if (source.endsWith('Bad-b2')) return { status: 'stopped', nextOffset: offset, held: 0, windows: [{ status: 'stopped', reason: 'synthetic engine failure' }] }
      return offset === 0
        ? { status: 'window-limit', nextOffset: 200, held: 1, windows: [{ delivered: 199 }] }
        : { status: 'end-of-pack', nextOffset: null, held: 0, windows: [{ delivered: 12 }] }
    },
    gpuBusy: () => null,
    plan: (inv, ledger, source, kind) => kind ? { exportable: 0, held: 0, heldReasons: [], animals: 0, clipsFound: 0 } : source.endsWith('Engine-e5') && !calls.unblocked
      ? { exportable: 0, held: 46, heldReasons: [{ reason: 'External or unsupported package: /Engine/X', objects: 46 }] }
      : { exportable: 5, held: 0, heldReasons: [] },
  }
}

test('one command converts eligible packs, holds the rest and survives a failing pack', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const result = runVault(inventory, work, 'editor', ledger, priv, {}, fakes(calls))
  const state = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  const by = pack => Object.values(state).find(r => r.pack === pack)
  assert.equal(by('Good-a1').status, 'done')
  assert.equal(by('Good-a1').delivered, 211)
  assert.equal(by('Bad-b2').status, 'failed')
  assert.match(by('Bad-b2').reason, /synthetic engine failure/)
  assert.equal(by('Unlicensed-c3').status, 'held')
  assert.equal(by('Unlicensed-c3').reason, 'held-license')
  assert.match(by('Creatures').reason, /CinemAI/)
  assert.equal(by('Walls-d4').status, 'not-unreal')
  // A pack whose every object is held is never called done and never reaches the exporter.
  assert.equal(by('Engine-e5').status, 'blocked-dependencies')
  assert.match(by('Engine-e5').reason, /Engine\/X/)
  assert.equal(calls.windows.filter(([s]) => s.endsWith('Engine-e5')).length, 0)
  // Rerun: finished pack is skipped, the failed one resumes without a new inventory, then gives up.
  for (let i = 1; i < MAX_ATTEMPTS; i++) runVault(inventory, work, 'editor', ledger, priv, {}, fakes(calls))
  const after = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  assert.equal(Object.values(after).find(r => r.pack === 'Bad-b2').status, 'gave-up')
  assert.equal(calls.inventory.filter(s => s.endsWith('Good-a1')).length, 1)
  assert.equal(calls.inventory.filter(s => s.endsWith('Bad-b2')).length, 1)
  assert.equal(calls.windows.filter(([s]) => s.endsWith('Good-a1')).length, 2)
  // After a policy change the blocked pack converts on the next run without a new inventory.
  calls.unblocked = true
  runVault(inventory, work, 'editor', ledger, priv, {}, fakes(calls))
  const final = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  assert.equal(Object.values(final).find(r => r.pack === 'Engine-e5').status, 'done')
  assert.equal(calls.inventory.filter(s => s.endsWith('Engine-e5')).length, 1)
})

test('a busy GPU or a spent time budget leaves packs pending for the next run', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const busy = runVault(inventory, work, 'editor', ledger, priv, {}, { ...fakes(calls), gpuBusy: () => 'GPU 97% busy' })
  assert.match(busy.status, /^gpu-busy/)
  assert.equal(busy.worked, 0)
  assert.equal(calls.windows.length, 0)
  let clock = 0
  const late = runVault(inventory, work, 'editor', ledger, priv, { maxHours: 1, now: () => (clock += 4000 * 1000) }, fakes(calls))
  assert.equal(late.status, 'time-limit')
  const state = JSON.parse(readFileSync(late.statePath, 'utf8')).packs
  assert.ok(Object.values(state).filter(r => r.status === 'pending').length >= 1)
  assert.throws(() => runVault(inventory, work, 'editor', ledger, priv, { maxPacks: 0 }, fakes(calls)), /maxPacks/)
})

test('an unreachable delivery folder stops the run without using pack attempts', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  assert.throws(() => runVault(inventory, work, 'editor', ledger, join(priv, 'missing'), {}, fakes(calls)), /not reachable/)
  assert.equal(calls.inventory.length, 0)
  // Lost mid-run: the pack stays pending with no attempt counted.
  const lost = { ...fakes(calls), windows: () => { rmSync(priv, { recursive: true }); throw Error('share went away') } }
  const result = runVault(inventory, work, 'editor', ledger, priv, {}, lost)
  assert.equal(result.status, 'private-root-unreachable')
  const state = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  assert.ok(Object.values(state).every(r => r.status !== 'failed' && (r.attempts ?? 0) === 0))
})

test('inventory staging copies are reclaimed and a full scratch budget stops cleanly without costing attempts', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const base = fakes(calls)
  const staged = []
  const steps = { ...base,
    inventory: (source) => {
      calls.inventory.push(source)
      const folder = join(work, 'unreal-inventory-abc' + calls.inventory.length)
      put(join(folder, 'Content', 'Big.uasset'), 'x'.repeat(1000)); put(join(folder, 'inventory.json'), '{"n":' + calls.inventory.length + '}')
      staged.push(folder)
      return join(folder, 'inventory.json')
    },
    windows: (source, ...rest) => {
      if (source.endsWith('Good-a1') && !calls.roomy) throw Error('Unreal scratch budget exceeded; retain receipts and reclaim completed workspaces before retrying')
      return base.windows(source, ...rest)
    } }
  put(join(work, 'keep-me', 'note.txt'))
  const result = runVault(inventory, work, 'editor', ledger, priv, {}, steps)
  assert.match(result.status, /^scratch-budget: /)
  const state = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  const good = Object.values(state).find(r => r.pack === 'Good-a1')
  assert.equal(good.status, 'pending')
  assert.equal(good.attempts, 0)
  // Only the inventory report survives; the staged package copy is gone, other folders untouched.
  assert.ok(staged.length > 0 && staged.every(folder => !existsSync(folder)))
  assert.equal(readFileSync(good.inventory, 'utf8'), '{"n":' + (calls.inventory.indexOf(calls.inventory.find(s => s.endsWith('Good-a1'))) + 1) + '}')
  assert.ok(good.inventory.startsWith(join(work, 'vault-inventories')))
  assert.ok(existsSync(join(work, 'keep-me', 'note.txt')))
  calls.roomy = true
  runVault(inventory, work, 'editor', ledger, priv, {}, steps)
  const after = JSON.parse(readFileSync(result.statePath, 'utf8')).packs
  assert.equal(Object.values(after).find(r => r.pack === 'Good-a1').status, 'done')
  assert.equal(calls.inventory.filter(s => s.endsWith('Good-a1')).length, 1)
})

test('the GPU counts as busy only when every sample in the window is busy', () => {
  const feed = values => { const pauses = []; return [{ samples: values.length, pauseMs: 10, read: () => values.shift(), pause: ms => pauses.push(ms) }, pauses] }
  const [spike] = feed([100, 100, 12])
  assert.equal(defaultGpuBusy(60, spike), null)
  const [steady, pauses] = feed([99, 100, 98])
  assert.match(defaultGpuBusy(60, steady), /^GPU 98% busy for /)
  assert.equal(pauses.length, 2)
  const [idle, none] = feed([5, 100, 100])
  assert.equal(defaultGpuBusy(60, idle), null)
  assert.equal(none.length, 0)
  assert.equal(defaultGpuBusy(60, { samples: 2, read: () => null, pause: () => {} }), 'nvidia-smi unavailable')
})


test('selected pack requests are durable and idempotent; queued runner ignores unselected packs', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const by = name => listVaultPacks(inventory, work).find(pack => pack.name === name)
  const good = by('Good-a1')
  assert.throws(() => queueVaultPack(inventory, work, '../source'), /Invalid pack ID/)
  assert.throws(() => queueVaultPack(inventory, work, '0000000000000000'), /not an eligible/)
  assert.throws(() => queueVaultPack(inventory, work, by('Walls-d4').id), /not an eligible/)
  assert.equal(queueVaultPack(inventory, work, good.id).queued, true)
  assert.equal(queueVaultPack(inventory, work, good.id).queued, true)
  assert.equal(by('Good-a1').queued, true)
  assert.equal(by('Bad-b2').queued, false)
  const busy = runVault(inventory, work, 'editor', ledger, priv, { queuedOnly: true }, { ...fakes(calls), gpuBusy: () => 'busy' })
  assert.match(busy.status, /^gpu-busy/)
  assert.equal(by('Good-a1').status, 'pending')
  const result = runVault(inventory, work, 'editor', ledger, priv, { queuedOnly: true }, fakes(calls))
  assert.equal(result.worked, 1)
  assert.equal(by('Good-a1').status, 'done')
  assert.equal(by('Good-a1').delivered, 211)
  assert.equal(calls.inventory.length, 1)
  assert.equal(runVault(inventory, work, 'editor', ledger, priv, { queuedOnly: true }, fakes(calls)).worked, 0)
  queueVaultPack(inventory, work, by('Unlicensed-c3').id)
  runVault(inventory, work, 'editor', ledger, priv, { queuedOnly: true }, fakes(calls))
  assert.equal(by('Unlicensed-c3').status, 'held')
  assert.equal(calls.inventory.length, 1)
})


test('batch receipts reject the entire invalid selection and resume a partial write without changing existing receipts', t => {
  const { work, inventory } = fixture(t)
  const by = name => listVaultPacks(inventory, work).find(pack => pack.name === name)
  const good = by('Good-a1'), bad = by('Bad-b2'), engine = by('Engine-e5'), walls = by('Walls-d4')
  assert.throws(() => queueVaultPacks(inventory, work, [good.id, good.id]), /Invalid vault message/)
  assert.deepEqual(queueVaultPacks(inventory, work, [good.id, walls.id]), { accepted: false })
  assert.deepEqual(queueVaultPacks(inventory, work, [good.id, '0000000000000000']), { accepted: false })
  assert.equal(by('Good-a1').queued, false)
  // Models a lost response or interruption after writing the first receipt only.
  queueVaultPack(inventory, work, good.id, () => 0)
  const receipt = id => join(work, 'unreal-vault-queue', id + '.json')
  const before = readFileSync(receipt(good.id), 'utf8')
  assert.deepEqual(queueVaultPacks('latest', work, [good.id, bad.id], () => 5000), { accepted: true })
  const tool = fileURLToPath(new URL('../tools/unreal-vault.mjs', import.meta.url))
  const run = spawnSync(process.execPath, [tool, 'queue-batch', 'latest', work, bad.id, good.id], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(JSON.parse(run.stdout), { accepted: true })
  assert.equal(readFileSync(receipt(good.id), 'utf8'), before)
  const after = readFileSync(receipt(bad.id), 'utf8')
  assert.deepEqual(JSON.parse(after), { schemaVersion: 1, id: bad.id, requestedAt: '1970-01-01T00:00:05.000Z' })
  assert.deepEqual(queueVaultPacks('latest', work, [bad.id, good.id], () => 6000), { accepted: true })
  assert.equal(readFileSync(receipt(bad.id), 'utf8'), after)
  assert.equal(existsSync(receipt(engine.id)), false)
})

test('a stopped window group persists completed cursor and does not double count on retry', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const pack = () => listVaultPacks(inventory, work).find(p => p.name === 'Good-a1')
  queueVaultPack(inventory, work, pack().id)
  const steps = { ...fakes(calls), windows: (source, work, editor, inv, ledger, priv, { offset }) => {
    calls.windows.push([source, offset])
    if (offset === 0) return { status: 'stopped', nextOffset: 25,
      windows: [{ delivered: 20 }, { status: 'stopped', reason: 'interrupted' }] }
    assert.equal(offset, 25)
    return { status: 'end-of-pack', nextOffset: null, windows: [{ delivered: 3 }] }
  } }
  runVault(inventory, work, 'editor', ledger, priv, { queuedOnly: true }, steps)
  assert.equal(pack().status, 'failed')
  assert.equal(pack().delivered, 20)
  runVault(inventory, work, 'editor', ledger, priv, { queuedOnly: true }, steps)
  assert.equal(pack().status, 'done')
  assert.equal(pack().delivered, 23)
  assert.deepEqual(calls.windows.map(row => row[1]), [0, 25])
})

test('watcher automatically consumes a new request after a busy GPU and then idles', async t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const good = () => listVaultPacks(inventory, work).find(p => p.name === 'Good-a1')
  const controller = new AbortController()
  let cycle = 0, runs = 0
  const reports = []
  await watchVault([inventory, work, 'editor', ledger, priv], { pollMs: 1000 }, {
    signal: controller.signal,
    report: value => reports.push(JSON.parse(value)),
    sleep: async () => {
      ++cycle
      if (cycle === 1) queueVaultPack(inventory, work, good().id)
      if (cycle === 4) controller.abort()
    },
    run: (...args) => {
      ++runs
      assert.equal(args.at(-1).queuedOnly, true)
      return runVault(...args, { ...fakes(calls), gpuBusy: () => runs === 1 ? 'busy' : null })
    },
  })
  assert.equal(runs, 2)
  assert.equal(good().status, 'done')
  assert.equal(calls.inventory.length, 1)
  assert.deepEqual(reports.map(r => r.status), ['idle', 'gpu-busy: busy', 'all-eligible-packs-visited', 'idle'])
})

test('watcher waits on temporary host failure without stopping', async t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const good = listVaultPacks(inventory, work).find(p => p.name === 'Good-a1')
  queueVaultPack(inventory, work, good.id)
  const controller = new AbortController()
  const reports = []
  let attempts = 0
  const calls = { inventory: [], windows: [] }
  await watchVault([inventory, work, 'editor', ledger, priv], { pollMs: 1000 }, {
    signal: controller.signal,
    report: value => reports.push(JSON.parse(value)),
    sleep: async () => { if (attempts === 2) controller.abort() },
    run: (...args) => {
      if (++attempts === 1) throw Error('private storage temporarily unavailable')
      return runVault(...args, fakes(calls))
    },
  })
  assert.equal(reports[0].status, 'waiting')
  assert.equal(reports[1].worked, 1)
})

test('workspace lock rejects concurrent runs and can reclaim a known dead owner', t => {
  const { work } = fixture(t)
  const lock = join(work, 'unreal-vault-run.lock')
  withVaultRunLock(work, () => {
    assert.throws(() => withVaultRunLock(work, () => assert.fail('concurrent run')), /already running/)
  })
  assert.equal(existsSync(lock), false)
  mkdirSync(lock)
  writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: 999999, token: 'old' }))
  assert.equal(withVaultRunLock(work, () => 'recovered', () => false), 'recovered')
  assert.equal(existsSync(lock), false)
  assert.throws(() => withVaultRunLock(work, () => { throw Error('failed run') }), /failed run/)
  assert.equal(existsSync(lock), false)
})

test('"latest" finds the newest scan, and the unimported list skips finished packs and matches every search word', async t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const { latestInventory, unimportedPacks, packLabel, canQueuePack } = await import('../tools/unreal-vault.mjs')
  assert.equal(latestInventory(work), inventory)
  const calls = { inventory: [], windows: [] }
  runVault('latest', work, 'editor', ledger, priv, { maxPacks: 50 }, fakes(calls))
  const packs = listVaultPacks('latest', work)
  const rows = unimportedPacks(packs)
  assert.equal(rows.some(p => p.name === 'Good-a1'), false, 'a done pack is imported')
  assert.ok(rows.some(p => p.name === 'Bad-b2'))
  assert.deepEqual(unimportedPacks(packs, 'unlicensed C3').map(p => p.name), ['Unlicensed-c3'])
  const by = name => packs.find(p => p.name === name)
  assert.equal(packLabel(by('Good-a1')), 'Imported: 211 models')
  assert.equal(packLabel(by('Unlicensed-c3')), 'Held: no licence record in the ledger')
  assert.equal(canQueuePack(by('Unlicensed-c3')), false)
  assert.equal(canQueuePack(by('Bad-b2')), true)
  assert.equal(packLabel(by('Walls-d4')), 'Already portable (no Unreal step)')
  queueVaultPack('latest', work, by('Bad-b2').id)
  assert.equal(packLabel(listVaultPacks('latest', work).find(p => p.name === 'Bad-b2')), 'Queued: imports when the PC is free')
  rmSync(inventory)
  assert.throws(() => latestInventory(work), /No vault-inventory/)
})

test('the unimported search also looks at file names inside packs and always gives the counts', async t => {
  const { fab, work, priv, ledger } = fixture(t)
  const { searchVault } = await import('../tools/unreal-vault.mjs')
  put(join(fab, 'Bad-b2', 'Content', 'Bad', 'Instruments', 'SM_Saxophone.uasset'), 'sax')
  const { output } = scanVault(fab, join(fab, '..', 'cinemai'), work, { limit: 0 })
  runVault(output, work, 'editor', ledger, priv, { maxPacks: 50 }, fakes({ inventory: [], windows: [] }))
  const sax = searchVault(output, work, 'sax')
  assert.deepEqual(sax.rows.map(row => [row.name, row.found]), [['Bad-b2', 'SM_Saxophone.uasset']])
  assert.equal(sax.total, 6)
  assert.equal(sax.imported, 1)
  assert.equal(sax.unimported, 5)
  assert.equal(sax.convertible, 2) // the failed pack and the one blocked on engine pieces can be retried
  // A pack-name match needs no file to say why it matched.
  assert.deepEqual(searchVault(output, work, 'walls').rows.map(row => [row.name, row.found]), [['Walls-d4', '']])
  assert.equal(searchVault(output, work, 'trombone').rows.length, 0)
  assert.equal(searchVault(output, work).rows.length, 5)
})

test('a whole-vault run waits for the GPU inside its time budget', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }, lines = []
  let clock = 0, readings = 3
  const steps = { ...fakes(calls), pause: ms => { clock += ms }, progress: line => lines.push(line) }
  const options = { waitForGpu: true, maxHours: 1, now: () => clock }
  const freed = runVault(inventory, work, 'editor', ledger, priv, options, { ...steps, gpuBusy: () => readings-- > 0 ? 'GPU 100% busy' : null })
  assert.equal(freed.status, 'all-eligible-packs-visited')
  assert.equal(clock, 3 * 2 * 60 * 1000)
  assert.equal(lines.filter(line => /^Waiting for the GPU/.test(line)).length, 1)
  assert.ok(lines.some(line => /Good-a1: done, 211 models/.test(line)))
})

test('waiting for the GPU ends at the time budget and never waits on a missing nvidia-smi', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  let clock = 0
  const run = gpuBusy => runVault(inventory, work, 'editor', ledger, priv, { waitForGpu: true, maxHours: 1, now: () => clock },
    { ...fakes(calls), gpuBusy, pause: ms => { clock += ms } })
  assert.match(run(() => 'nvidia-smi unavailable').status, /^gpu-busy: nvidia-smi unavailable/)
  assert.equal(clock, 0)
  assert.match(run(() => 'GPU 100% busy').status, /^gpu-busy/)
  assert.equal(clock, 3600 * 1000)
  assert.equal(calls.windows.length, 0)
})

test('packs that gave up on one bad model get one fresh start and record what was skipped', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }
  const stuck = { ...fakes(calls), windows: () => ({ status: 'stopped', nextOffset: 0,
    windows: [{ reason: 'Incomplete window; retain receipts and retry this offset' }] }) }
  const read = path => Object.values(JSON.parse(readFileSync(path, 'utf8')).packs).find(r => r.pack === 'Good-a1')
  let result
  for (let i = 0; i < MAX_ATTEMPTS + 1; i++) result = runVault(inventory, work, 'editor', ledger, priv, {}, stuck)
  // One fresh start, then the ordinary limit applies again.
  assert.equal(read(result.statePath).partialRetry, true)
  assert.equal(read(result.statePath).status, 'gave-up')
})

test('skipped models are recorded on a finished pack', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const skipped = [{ objectPath: '/Game/Good/Prop.Prop', status: 'inspection-failed', error: 'bad number' }]
  const result = runVault(inventory, work, 'editor', ledger, priv, {}, { ...fakes({ inventory: [], windows: [] }),
    windows: () => ({ status: 'end-of-pack', nextOffset: null, windows: [{ delivered: 4, skipped }] }) })
  const pack = Object.values(JSON.parse(readFileSync(result.statePath, 'utf8')).packs).find(r => r.pack === 'Good-a1')
  assert.equal(pack.status, 'done')
  assert.equal(pack.delivered, 4)
  assert.deepEqual(pack.skipped, skipped)
})

test('an animated-only pack converts its animals; a finished pack is revisited once for built-in textures', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const passes = [], base = fakes({ inventory: [], windows: [] })
  const steps = { ...base,
    plan: (inv, rows, source, kind) => {
      const animals = source.endsWith('Good-a1')
      if (kind === 'characters') return { exportable: animals ? 2 : 0, held: 0, heldReasons: [], animals: animals ? 2 : 0, clipsFound: animals ? 9 : 0 }
      if (kind === 'engine-textures') return { exportable: 3, held: 0, heldReasons: [] }
      return animals ? { exportable: 0, held: 0, heldReasons: [{ reason: 'No static mesh candidates in this window', objects: 1 }] }
        : { exportable: 5, held: 3, heldReasons: [] }
    },
    windows: (source, w, editor, inv, l, p, options) => {
      passes.push([source.split(/[\\/]/).pop(), options.kind ?? 'static', options.limit])
      return { status: 'end-of-pack', nextOffset: null, windows: [{ delivered: 2, ...(options.kind === 'characters' ? { clips: 9 } : {}) }] }
    } }
  const read = path => { const packs = JSON.parse(readFileSync(path, 'utf8')); return { packs, by: name => Object.values(packs.packs).find(r => r.pack === name) } }
  let result = runVault(inventory, work, 'editor', ledger, priv, { only: 'good' }, steps)
  assert.deepEqual(passes, [['Good-a1', 'characters', 5]])
  const animal = read(result.statePath).by('Good-a1')
  assert.equal(animal.status, 'done')
  assert.equal(animal.delivered, 2)
  assert.equal(animal.passes.characters.clips, 9)
  assert.throws(() => runVault(inventory, work, 'editor', ledger, priv, { only: 'zebra' }, steps), /No pack name contains/)

  result = runVault(inventory, work, 'editor', ledger, priv, {}, steps)
  // New packs already include built-in-texture models, so no second visit.
  assert.deepEqual(passes.slice(1), [['Bad-b2', 'static', 25], ['Engine-e5', 'static', 25]])
  // A pack finished before that was allowed gets exactly one.
  const { packs } = read(result.statePath)
  delete Object.values(packs.packs).find(r => r.pack === 'Engine-e5').engineContentPolicy
  writeFileSync(result.statePath, JSON.stringify(packs))
  for (let i = 0; i < 2; i++) runVault(inventory, work, 'editor', ledger, priv, {}, steps)
  assert.deepEqual(passes.slice(3), [['Engine-e5', 'engine-textures', 25]])
  assert.equal(read(result.statePath).by('Engine-e5').delivered, 4)
})

test('a pack larger than the scratch limit waits without stopping the others', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const calls = { inventory: [], windows: [] }, base = fakes(calls)
  const result = runVault(inventory, work, 'editor', ledger, priv, {}, { ...base,
    inventory: (source, folder) => {
      if (source.endsWith('Bad-b2')) throw Error('Unreal inventory failed: Pack larger than scratch limit: needs 50.0 GiB, limit 40.0 GiB')
      return base.inventory(source, folder)
    } })
  const by = name => Object.values(JSON.parse(readFileSync(result.statePath, 'utf8')).packs).find(r => r.pack === name)
  assert.equal(result.status, 'all-eligible-packs-visited')
  assert.equal(by('Bad-b2').status, 'pending')
  assert.equal(by('Bad-b2').attempts, 0)
  assert.equal(by('Good-a1').status, 'done')
})

test('a pack finished before missing textures were allowed gets one visit for those models', t => {
  const { work, priv, inventory, ledger } = fixture(t)
  const passes = [], steps = { ...fakes({ inventory: [], windows: [] }),
    plan: (inv, rows, source, kind) => kind === 'characters' ? { exportable: 0, held: 0, heldReasons: [], animals: 0, clipsFound: 0 }
      : { exportable: kind ? 3 : 5, held: kind ? 0 : 3, heldReasons: [] },
    windows: (source, w, editor, inv, l, p, options) => {
      passes.push(options.kind ?? 'static')
      return { status: 'end-of-pack', nextOffset: null, windows: [{ delivered: 2 }] }
    } }
  const go = () => runVault(inventory, work, 'editor', ledger, priv, { only: 'good' }, steps)
  const { statePath } = go()
  go()
  assert.deepEqual(passes, ['static'])
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  delete Object.values(state.packs).find(r => r.pack === 'Good-a1').missingTexturePolicy
  writeFileSync(statePath, JSON.stringify(state))
  go(); go()
  assert.deepEqual(passes, ['static', 'missing-textures'])
})
