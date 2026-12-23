import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('../tools/garment-fit.py', import.meta.url))
const fixture = fileURLToPath(new URL('./fixtures/garment-fit-fixture.py', import.meta.url))
const python = process.platform === 'win32' ? 'python' : 'python3'
const ready = spawnSync(python, ['-c', 'import numpy, scipy']).status === 0
const run = (...args) => spawnSync(python, args, { encoding: 'utf8' })

function glb(path) {
  const data = readFileSync(path), length = data.readUInt32LE(12)
  assert.equal(data.readUInt32LE(8), data.length)
  const doc = JSON.parse(data.subarray(20, 20 + length)), bin = data.subarray(28 + length)
  const read = index => {
    const accessor = doc.accessors[index], view = doc.bufferViews[accessor.bufferView]
    const type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[accessor.componentType]
    const bytes = Uint8Array.from(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength))
    return new type(bytes.buffer)
  }
  const { attributes, indices } = doc.meshes[0].primitives[0]
  return { doc, read, attributes, indices }
}

test('a lined garment of the wrong size ends up outside the skin and on the same bones',
  { skip: !ready && 'needs numpy and scipy' }, t => {
    const root = mkdtempSync(join(tmpdir(), 'garment-fit-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    assert.equal(run(fixture, root).status, 0)
    const body = join(root, 'body.glb'), before = readFileSync(body)
    const fitted = run(tool, body, join(root, 'garment.glb'), join(root, 'out'), '--name', 'tube', '--cover', 'torso')
    assert.equal(fitted.status, 0, fitted.stderr)
    assert.deepEqual(readFileSync(body), before)

    const report = JSON.parse(readFileSync(join(root, 'out/tube-report.json')))
    assert.ok(report.liningFacesRemoved > 0)
    assert.ok(report.insideSkinAfter < 0.02, `inside ${report.insideSkinAfter}`)
    assert.ok(report.bodyTrianglesHidden > 0.1 && report.bodyTrianglesHidden < 0.7)

    const suit = glb(join(root, 'out/tube-garment.glb'))
    assert.deepEqual(suit.doc.skins[0].joints.map(joint => suit.doc.nodes[joint].name), ['Hips', 'Spine', 'Head'])
    const joints = suit.read(suit.attributes.JOINTS_0), weights = suit.read(suit.attributes.WEIGHTS_0)
    for (let i = 0; i < weights.length; i += 4) {
      const four = [0, 1, 2, 3].map(k => weights[i + k])
      assert.ok(Math.abs(four.reduce((a, b) => a + b) - 1) < 1e-4)
      four.forEach((weight, k) => weight > 0 && assert.notEqual(joints[i + k], 2, 'nothing may follow the head'))
    }

    const layered = run(tool, join(root, 'out/tube-body.glb'), join(root, 'garment.glb'), join(root, 'out'),
      '--name', 'placed', '--cover', 'torso', '--placed')
    assert.equal(layered.status, 0, layered.stderr)
    const placed = glb(join(root, 'out/placed-garment.glb'))
    assert.equal(placed.doc.accessors[placed.attributes.POSITION].max[1].toFixed(2), '2.10', 'a placed piece keeps its size')

    const wrong = run(tool, join(root, 'garment.glb'), body, join(root, 'out'))
    assert.notEqual(wrong.status, 0)
    assert.match(wrong.stderr, /no skeleton/)
  })
