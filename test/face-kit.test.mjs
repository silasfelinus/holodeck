import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VISEMES } from '../packages/scene-protocol/character.ts'

const tool = fileURLToPath(new URL('../tools/face-kit.py', import.meta.url))
const fixture = fileURLToPath(new URL('./fixtures/face-kit-fixture.py', import.meta.url))
const python = process.platform === 'win32' ? 'python' : 'python3'
const ready = spawnSync(python, ['-c', 'import numpy, scipy, PIL']).status === 0
const run = (...args) => spawnSync(python, args, { encoding: 'utf8' })

function meshes(path) {
  const data = readFileSync(path), length = data.readUInt32LE(12)
  assert.equal(data.readUInt32LE(8), data.length)
  const doc = JSON.parse(data.subarray(20, 20 + length)), bin = data.subarray(28 + length)
  const read = index => {
    const accessor = doc.accessors[index], view = doc.bufferViews[accessor.bufferView]
    const bytes = Uint8Array.from(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength))
    return new ({ 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[accessor.componentType])(bytes.buffer)
  }
  return Object.fromEntries(doc.meshes.map(mesh => {
    const [{ attributes, indices, targets = [] }] = mesh.primitives, names = mesh.extras?.targetNames ?? []
    return [mesh.name, { names, at: read(attributes.POSITION), faces: read(indices), move: name => read(targets[names.indexOf(name)].POSITION) }]
  }))
}
const biggest = values => values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)

/** Edges with only one triangle, matching corners by where they are: a crack in the skin, or the inside of the lips. */
function openEdges(parts, morph) {
  const seen = new Map()
  for (const { at, faces, names, move } of parts) {
    const by = morph && names.length ? move(morph) : null
    const spot = i => [0, 1, 2].map(k => Math.round((at[3 * i + k] + (by ? by[3 * i + k] : 0)) * 2e4)).join()
    for (let i = 0; i < faces.length; i += 3) {
      const corners = [0, 1, 2].map(k => spot(faces[i + k]))
      if (new Set(corners).size < 3) continue
      for (let k = 0; k < 3; k++) { const edge = [corners[k], corners[(k + 1) % 3]].sort().join('|'); seen.set(edge, (seen.get(edge) ?? 0) + 1) }
    }
  }
  return [...seen].filter(([, count]) => count === 1).map(([edge]) => edge.split('|').map(end => end.split(',').map(n => n / 2e4)))
}

test('a face gets a mouth that opens, lids and layers that move with it', { skip: !ready && 'needs numpy, scipy and Pillow' }, t => {
  const root = mkdtempSync(join(tmpdir(), 'face-kit-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const drawn = run(fixture, root)
  assert.equal(drawn.status, 0, drawn.stderr)
  const body = join(root, 'body.glb'), before = readFileSync(body)
  const built = run(tool, body, join(root, 'marks.json'), join(root, 'out'), '--name', 'egg')
  assert.equal(built.status, 0, built.stderr)
  assert.deepEqual(readFileSync(body), before)

  const report = JSON.parse(readFileSync(join(root, 'out/egg-face.json')))
  assert.deepEqual(report.layers, ['face', 'makeup', 'freckles', 'jewelry'])
  assert.ok(report.openMetres > 0.012, `opens ${report.openMetres}`)
  for (const name of VISEMES) assert.ok(report.morphs.includes(name), name)

  const { body: still, face, mouth, lids } = meshes(join(root, 'out/egg-face.glb'))
  assert.deepEqual(still.names, [])
  for (const part of [face, mouth, lids]) assert.deepEqual(part.names, report.morphs)
  assert.equal(biggest(face.move('sil')), 0)
  assert.ok(biggest(face.move('smile')) > 0.005)
  assert.ok(biggest(mouth.move('aa')) > 0.01, 'the lower teeth go down with the jaw')
  assert.equal(biggest(face.move('blinkLeft')), 0)
  const left = lids.move('blinkLeft'), right = lids.move('blinkRight')
  for (let i = 0; i < left.length; i += 3) assert.ok(lids.at[i] > 0 ? biggest(right.slice(i, i + 3)) === 0 : biggest(left.slice(i, i + 3)) === 0)

  // However the face moves, the only open edges are the ones turned in behind the lips.
  for (const morph of [null, 'aa', 'ou', 'smile', 'browUp']) for (const edge of openEdges([still, face], morph)) for (const [x, y, z] of edge) {
    assert.ok(Math.abs(x) < 0.045 && y > 1.5 && y < 1.58 && z > 0.06, `${morph}: a crack at ${[x, y, z]}`)
  }

  const { makeup, 'makeup-lids': shades } = meshes(join(root, 'out/egg-makeup.glb'))
  assert.deepEqual(makeup.names, report.morphs)
  assert.ok(biggest(makeup.move('aa')) > 0.01 && biggest(shades.move('blinkLeft')) > 0.005)

  const wrong = run(tool, body, join(root, 'wrong.json'), join(root, 'out'))
  assert.notEqual(wrong.status, 0)
  assert.match(wrong.stderr, /lip line/)
})
