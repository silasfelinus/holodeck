import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectFile } from '../tools/inspect-glb.mjs'

const tool = name => fileURLToPath(new URL('../tools/' + name, import.meta.url))
const python = process.platform === 'win32' ? 'python' : 'python3'
const skip = spawnSync(python, ['--version']).status !== 0

function glb(document, floats) {
  const bin = Buffer.from(new Float32Array(floats).buffer)
  const text = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], ...document }))
  const json = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)])
  const out = Buffer.alloc(20), mid = Buffer.alloc(8)
  out.write('glTF', 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(28 + json.length + bin.length, 8)
  out.writeUInt32LE(json.length, 12); out.write('JSON', 16)
  mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4)
  return Buffer.concat([out, json, mid, bin])
}
const animal = (skins = [{ joints: [1, 2] }]) => glb({
  nodes: [{ mesh: 0, skin: 0, name: 'Unicorn' }, { name: 'root', children: [2] }, { name: 'head' }], skins,
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  bufferViews: [{ buffer: 0, byteLength: 36 }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }] }, [0, 0, 0, 1, 0, 0, 0, 1, 0])
// Two keyframes at 0 s and 1 s; bones are listed in a different order from the animal's.
const clip = (bones, value) => glb({
  nodes: bones.map(name => ({ name })), bufferViews: [{ buffer: 0, byteLength: 8 }, { buffer: 0, byteOffset: 8, byteLength: 24 }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
    { bufferView: 1, componentType: 5126, count: 2, type: 'VEC3' }],
  animations: [{ samplers: [{ input: 0, output: 1, interpolation: 'LINEAR' }],
    channels: bones.map((_, node) => ({ sampler: 0, target: { node, path: 'translation' } })) }] }, [0, 1, 0, 0, 0, value, 0, 0])

function merge(t, model, clips) {
  const root = mkdtempSync(join(tmpdir(), 'glb-merge-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = join(root, 'model.glb')
  writeFileSync(path, model)
  const rows = clips.map(([name, bytes], i) => { const file = join(root, i + '.glb'); writeFileSync(file, bytes); return [name, file] })
  const run = spawnSync(python, ['-c', 'import runpy,sys,json; print(json.dumps(runpy.run_path(sys.argv[1])["merge_clips"](sys.argv[2], json.loads(sys.argv[3]))))',
    tool('glb-merge-clips.py'), path, JSON.stringify(rows)], { encoding: 'utf8' })
  return { path, run, result: run.status === 0 ? JSON.parse(run.stdout) : null }
}

test('clips join the animal by bone name, with their own keyframes', { skip }, t => {
  const { path, run, result } = merge(t, animal(), [['Idle', clip(['head', 'root'], 5)], ['Walk', clip(['root', 'head', 'saddle'], 7)],
    ['Walk', clip(['head'], 9)], ['Dragon', clip(['wing_l', 'wing_r', 'root'], 1)], ['Junk', Buffer.from('not a model at all, sorry....')]])
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(result.added, ['Idle', 'Walk', 'Walk 2'])
  assert.deepEqual(result.skipped.map(row => row[0]), ['Dragon', 'Junk'])
  assert.match(result.skipped[0][1], /1 of 3 moving bones/)
  assert.equal(result.joints, 2)
  const metrics = inspectFile(path)
  assert.equal(metrics.animations, 3)
  assert.equal(metrics.skins, 1)
  const bytes = readFileSync(path), length = bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.subarray(20, 20 + length)), bin = bytes.subarray(28 + length)
  assert.deepEqual(doc.animations[0].channels.map(c => c.target.node), [2, 1])
  const values = doc.animations.map(({ samplers }) => {
    const accessor = doc.accessors[samplers[0].output], view = doc.bufferViews[accessor.bufferView]
    return bin.readFloatLE(view.byteOffset + accessor.byteOffset + 12)
  })
  assert.deepEqual(values, [5, 7, 9])
})

test('an animal without usable clips is unchanged; a body without bones is refused', { skip }, t => {
  const still = merge(t, animal(), [])
  assert.deepEqual(still.result.added, [])
  assert.ok(readFileSync(still.path).equals(animal()))
  assert.match(merge(t, animal([]), []).run.stderr, /no skeleton/)
})

// Unreal itself cannot run here, so a stand-in module writes the files.
test('the character exporter delivers one file and explains every clip it left out', { skip }, t => {
  const root = mkdtempSync(join(tmpdir(), 'character-export-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(join(root, 'body.src'), animal())
  writeFileSync(join(root, 'clip.src'), clip(['root', 'head'], 3))
  writeFileSync(join(root, 'unreal.py'), `
import shutil, os
HERE = os.path.dirname(os.path.abspath(__file__))
class Asset:
    def __init__(self, path): self.path = path
    def get_path_name(self): return self.path
    def get_editor_property(self, name): return 'add' if 'Lean' in self.path else 'none'
class SkeletalMesh(Asset): pass
class AnimSequence(Asset): pass
class AdditiveAnimationType: AAT_NONE = 'none'
class GLTFExportOptions:
    def __init__(self): self.values = {}
    def set_editor_property(self, name, value): self.values[name] = value
class Messages: errors = []; warnings = []
class GLTFExporter:
    @staticmethod
    def export_to_gltf(asset, path, options, actors):
        assert options.values['export_vertex_skin_weights'] is True
        if 'Bad' in asset.path: return None
        shutil.copyfile(os.path.join(HERE, 'body.src' if isinstance(asset, SkeletalMesh) else 'clip.src'), path)
        return Messages()
def load_asset(path): return (SkeletalMesh if 'SK_' in path else AnimSequence)(path)
def log(message): pass
`)
  const at = name => '/Game/Unicorns/' + name + '.' + name
  const run = spawnSync(python, ['-c', `import sys, json, runpy
from pathlib import Path
sys.path.insert(0, sys.argv[2])
request = {"clips": json.loads(sys.argv[3])}
print(json.dumps(runpy.run_path(sys.argv[1])["export_character"](Path(sys.argv[2]), request, "${at('SK_Unicorn')}", "a.glb")))`,
  tool('unreal-character-export.py'), root, JSON.stringify([at('Idle'), at('Lean'), at('Bad')])], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const { warnings } = JSON.parse(run.stdout)
  assert.match(warnings.join('\n'), /Lean: Additive clip[\s\S]*Bad: glTF exporter failed[\s\S]*2 bones, 1 of 3 clips/)
  const metrics = inspectFile(join(root, 'a.glb'))
  assert.equal(metrics.animations, 1)
  assert.equal(spawnSync('ls', [join(root, 'Saved', 'holodeck-clips')], { encoding: 'utf8' }).stdout ?? '', '')
})
