import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../tools/unreal-glb-repair.py', import.meta.url))
const python = process.platform === 'win32' ? 'python' : 'python3'
const available = spawnSync(python, ['--version']).status === 0

function glb(json) {
  const text = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4)), bin = Buffer.from('ior:inf!')
  const head = Buffer.alloc(20), binHead = Buffer.alloc(8)
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + bin.length, 8)
  head.writeUInt32LE(text.length, 12); head.write('JSON', 16)
  binHead.writeUInt32LE(bin.length, 0); binHead.write('BIN\0', 4)
  return Buffer.concat([head, text, binHead, bin])
}
function repair(t, json) {
  const root = mkdtempSync(join(tmpdir(), 'glb-repair-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = join(root, 'model.glb'), before = glb(json)
  writeFileSync(path, before)
  const run = spawnSync(python, ['-c',
    'import runpy,sys; print(runpy.run_path(sys.argv[1])["repair_non_finite_ior"](sys.argv[2]))', script, path],
  { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const after = readFileSync(path), length = after.readUInt32LE(12)
  assert.equal(after.length, before.length)
  assert.deepEqual(after.subarray(20 + length), before.subarray(20 + length))
  return { count: Number(run.stdout), text: after.subarray(20, 20 + length).toString() }
}

test('non-finite refraction becomes the glTF default without moving any bytes', { skip: !available }, t => {
  const { count, text } = repair(t,
    '{"materials":[{"ext":{"ior":inf}},{"ext":{"ior":-nan(ind)}},{"ext":{"ior":1.33}}]}')
  assert.equal(count, 2)
  assert.deepEqual(JSON.parse(text).materials.map(m => m.ext.ior), [1.5, 1.5, 1.33])
})

test('names and invalid geometry numbers are never touched', { skip: !available }, t => {
  const json = '{"name":"\\"ior\\":inf,","max":[inf]}'
  const { count, text } = repair(t, json)
  assert.equal(count, 0)
  assert.equal(text.trimEnd(), json)
})
