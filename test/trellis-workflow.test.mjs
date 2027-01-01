import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildTrellisPrompt, COLOUR_TRIANGLES, loadTrellisSchema, TRELLIS_FILES } from '../tools/trellis-workflow.mjs'
import { pollMeshCandidate, submitMeshCandidate } from '../tools/mesh-executor.mjs'
import { info } from './trellis-schema.mjs'

const request = { profile: 'trellis2', reference: 'ref.png', jobId: 'artjob-9-attempt-1', seed: 7 }

test('colour graph bakes onto a mesh already inside the headset budget and saves the plain shape first', () => {
  const plan = buildTrellisPrompt(request, info)
  assert.equal(plan.outputKind, 'textured')
  assert.equal(plan.prompt['11'].class_type, 'SaveGLB')
  assert.equal(plan.prompt['11'].inputs.filename_prefix, 'holodeck/benchmark/artjob-9-attempt-1/mesh')
  assert.equal(plan.prompt[plan.shapeNode].inputs.filename_prefix, 'holodeck/benchmark/artjob-9-attempt-1/shape')
  const baked = plan.prompt[plan.prompt['11'].inputs.mesh[0]].inputs.mesh[0]
  const cut = plan.prompt[plan.prompt[plan.prompt[baked].inputs.mesh[0]].inputs.mesh[0]]
  assert.equal(cut.class_type, 'DecimateMesh')
  assert.equal(cut.inputs.target_face_count, COLOUR_TRIANGLES)
  assert.ok(COLOUR_TRIANGLES <= 10_000)
  const seen = new Set()
  const walk = id => { if (seen.has(id)) return; seen.add(id); for (const v of Object.values(plan.prompt[id].inputs)) if (Array.isArray(v)) walk(v[0]) }
  walk(plan.shapeNode)
  assert.ok(![...seen].some(id => /Texture/.test(plan.prompt[id].class_type)), 'the plain shape must not wait for colour')
})

test('the finished texture takes its colours from the cut-out picture and carries no metal map', () => {
  const { prompt } = buildTrellisPrompt(request, info)
  const finished = prompt[prompt['11'].inputs.mesh[0]].inputs
  const colours = prompt[finished.base_color[0]]
  assert.equal(colours.class_type, 'HolodeckPictureColours')
  assert.deepEqual(colours.inputs.mesh, finished.mesh)
  assert.equal(prompt[colours.inputs.base_color[0]].class_type, 'BakeTextureFromVoxel')
  assert.equal(prompt[colours.inputs.image[0]].class_type, 'LoadImage')
  assert.equal(prompt[colours.inputs.mask[0]].class_type, 'RemoveBackground')
  assert.ok(!('metallic' in finished) && finished.roughness)
})

test('colour graph refuses a missing model file, a missing node and a changed setting', () => {
  const without = (node, input) => ({ ...info, [node]: { ...info[node], input: { ...info[node].input, required: { ...info[node].input.required, [input]: ['COMBO', { options: [] }] } } } })
  assert.throws(() => buildTrellisPrompt(request, without('UNETLoader', 'unet_name')), new RegExp(TRELLIS_FILES.model))
  assert.throws(() => buildTrellisPrompt(request, without('LoadBackgroundRemovalModel', 'bg_removal_name')), /birefnet/)
  assert.throws(() => buildTrellisPrompt(request, { ...info, BakeTextureFromVoxel: undefined }), /Unavailable local node: BakeTextureFromVoxel/)
  const drifted = structuredClone(info)
  drifted.HolodeckOuterShell.input.required.extra = ['BOOLEAN', {}]
  assert.throws(() => buildTrellisPrompt(request, drifted), /Missing required input: HolodeckOuterShell.extra/)
  assert.throws(() => buildTrellisPrompt({ ...request, profile: 'v2.1' }, info), /Unknown colour/)
})

test('only the nodes the colour graph uses are asked for', async () => {
  const asked = []
  const got = await loadTrellisSchema(async path => { const name = path.split('/').at(-1); asked.push(name); return { [name]: info[name] } })
  const used = new Set(Object.values(buildTrellisPrompt(request, got).prompt).map(n => n.class_type))
  assert.deepEqual([...used].sort(), [...asked].sort())
})

function glb() {
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }] }
  const json = Buffer.from(JSON.stringify(doc)), n = Math.ceil(json.length / 4) * 4
  const bytes = Buffer.alloc(20 + n + 8 + 36)
  bytes.writeUInt32LE(0x46546c67, 0); bytes.writeUInt32LE(2, 4); bytes.writeUInt32LE(bytes.length, 8)
  bytes.writeUInt32LE(n, 12); bytes.writeUInt32LE(0x4e4f534a, 16); bytes.fill(32, 20, 20 + n); json.copy(bytes, 20)
  bytes.writeUInt32LE(36, 20 + n); bytes.writeUInt32LE(0x004e4942, 24 + n)
  return bytes
}

test('a finished colour run is textured; one that fails while colouring keeps its plain shape', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mesh-colour-'))
  try {
    const journalRoot = join(root, 'journal'), outputRoot = join(root, 'output')
    const folder = join(outputRoot, 'holodeck', 'benchmark', request.jobId)
    await mkdir(journalRoot); await mkdir(outputRoot)
    let entry
    const config = { journalRoot, outputRoot, fetchImpl: async url => {
      const path = new URL(url).pathname
      if (path.startsWith('/object_info/')) { const name = path.split('/').at(-1); return Response.json({ [name]: info[name] }) }
      if (path === '/prompt') return Response.json({ prompt_id: 'p-9' })
      return Response.json({ 'p-9': entry })
    } }
    await submitMeshCandidate(request, config)
    await mkdir(folder, { recursive: true })
    for (const name of ['mesh_00001_.glb', 'shape_00001_.glb']) await writeFile(join(folder, name), glb())
    const saved = name => ({ '3d': [{ filename: name, subfolder: 'holodeck/benchmark/' + request.jobId, type: 'output' }] })
    entry = { status: { completed: true, status_str: 'success' }, outputs: { 11: saved('mesh_00001_.glb'), 26: saved('shape_00001_.glb') } }
    const done = await pollMeshCandidate(request, config)
    assert.equal(done.geometryOnly, false)
    assert.match(done.output, /mesh_00001_\.glb$/)
    entry = { status: { completed: false, status_str: 'error' }, outputs: { 26: saved('shape_00001_.glb') } }
    const plain = await pollMeshCandidate(request, config)
    assert.equal(plain.geometryOnly, true)
    assert.match(plain.output, /shape_00001_\.glb$/)
    entry = { status: { completed: false, status_str: 'error' }, outputs: {} }
    await assert.rejects(pollMeshCandidate(request, config), /execution failed/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
