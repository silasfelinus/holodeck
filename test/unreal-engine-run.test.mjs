import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { runEngine, TIME_LIMIT } from '../tools/unreal-engine-run.mjs'
import { runBatch } from '../tools/unreal-export-batch.mjs'

const hang = 'setInterval(() => {}, 1000)'
// Stand-in for Unreal: runs a line of JavaScript and leaves its process id.
const engine = (root, code, options) => runEngine(process.execPath,
  ['-e', "require('fs').writeFileSync('pid', String(process.pid));" + code],
  { cwd: root, env: process.env, finished: join(root, 'done.json'), ...options })
const gone = root => assert.throws(() => process.kill(Number(readFileSync(join(root, 'pid'), 'utf8')), 0), { code: 'ESRCH' })
function folder(run) {
  const root = mkdtempSync(join(tmpdir(), 'engine-run-'))
  try { run(root) } finally { rmSync(root, { recursive: true, force: true }) }
}

test('Unreal that finished its work but never closes is closed and counts as finished', () => folder(root => {
  const result = engine(root, "require('fs').writeFileSync('done.json', '{}');" + hang, { graceMs: 200, limitMs: 20_000 })
  assert.equal(result.status, 0)
  gone(root)
}))

test('Unreal that hangs before finishing is closed at the time limit and does not count', () => folder(root => {
  const result = engine(root, hang, { graceMs: 200, limitMs: 1000 })
  assert.equal(result.status, TIME_LIMIT)
  gone(root)
}))

test('Unreal that closes by itself keeps its own result, also after finishing', () => folder(root => {
  assert.equal(engine(root, '', { graceMs: 20_000 }).status, 0)
  assert.equal(engine(root, 'process.exit(3)', { graceMs: 20_000 }).status, 3)
  assert.equal(engine(root, "require('fs').writeFileSync('done.json', '{}');process.exit(3)", { graceMs: 20_000 }).status, 3)
  assert.notEqual(runEngine(join(root, 'missing'), [], { cwd: root, env: process.env, finished: join(root, 'x') }).status, 0)
}))

test('a batch whose Unreal never closes is finished, and one stuck halfway is not', () => folder(root => {
  const source = join(root, 'pack'), mount = 'Kitten'
  mkdirSync(join(source, 'Content', mount), { recursive: true })
  writeFileSync(join(source, 'Content', mount, 'A.uasset'), 'package')
  const inventory = JSON.stringify({ schemaVersion: 1, engine: '5.7.4', assets: [
    { packageName: '/Game/' + mount + '/A', assetName: 'A', className: 'StaticMesh', dependencies: [] }] })
  const at = name => join(root, name)
  writeFileSync(at('inventory.json'), inventory)
  writeFileSync(at('ledger.json'), JSON.stringify({ schemaVersion: 1, packs: [{ sourcePath: source, mount,
    license: 'fab-standard-personal', ueOnly: false, privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }] }))
  writeFileSync(at('UnrealEditor-Cmd.exe'), 'stand-in')
  const run = (work, last) => {
    mkdirSync(at(work))
    const code = `const fs = require('fs'), batch = JSON.parse(fs.readFileSync('batch-request.json')), item = batch.requests[0]
      fs.writeFileSync('inventory.json', ${JSON.stringify(inventory)})
      fs.writeFileSync(item.filename + '.receipt.json', JSON.stringify({ schemaVersion: 1, objectPath: item.objectPath,
        filename: item.filename, status: 'failed', error: 'stand-in' }))
      ${last ? "fs.writeFileSync('batch-engine-result.json', '{}')" : ''}
      ${hang}`
    return runBatch(source, at(work), at('UnrealEditor-Cmd.exe'), at('inventory.json'), at('ledger.json'), {},
      (editor, args, options) => runEngine(process.execPath, ['-e', code], { ...options, graceMs: 200, limitMs: 3000 }))
  }
  const finished = run('work', true)
  assert.equal(finished.status, 'batch-finished')
  assert.deepEqual(finished.results.map(row => row.error), ['stand-in'])
  assert.ok(existsSync(join(finished.folder, 'batch-result.json')))
  assert.equal(run('stuck', false).status, 'engine-interrupted')
}))
