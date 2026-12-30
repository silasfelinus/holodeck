import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildHunyuanPrompt, loadHunyuanSchema } from '../tools/hunyuan-workflow.mjs'
import { inspectCandidate } from '../tools/mesh-candidate.mjs'
import { submitMeshCandidate, pollMeshCandidate } from '../tools/mesh-executor.mjs'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const node = (required, output, optional = {}) => ({ input: { required, optional }, output })
const int = ['INT', { min: 0, max: Number.MAX_SAFE_INTEGER }]
const float = ['FLOAT']
const str = ['STRING']
const t = name => [name]
const info = {
  ImageOnlyCheckpointLoader: node({ ckpt_name: [['3D\\hunyuan3d-dit-v2-mv-turbo.safetensors', '3D\\hunyuan_3d_v2.1.safetensors']] }, ['MODEL', 'CLIP_VISION', 'VAE']),
  LoadImage: node({ image: [['ref.png']] }, ['IMAGE', 'MASK']),
  CLIPVisionEncode: node({ clip_vision: t('CLIP_VISION'), image: t('IMAGE'), crop: [['none', 'center']] }, ['CLIP_VISION_OUTPUT']),
  Hunyuan3Dv2Conditioning: node({ clip_vision_output: t('CLIP_VISION_OUTPUT') }, ['CONDITIONING', 'CONDITIONING']),
  Hunyuan3Dv2ConditioningMultiView: node({}, ['CONDITIONING', 'CONDITIONING'], { front: t('CLIP_VISION_OUTPUT') }),
  ModelSamplingAuraFlow: node({ model: t('MODEL'), shift: float }, ['MODEL']),
  EmptyLatentHunyuan3Dv2: node({ resolution: int, batch_size: int }, ['LATENT']),
  FluxGuidance: node({ conditioning: t('CONDITIONING'), guidance: float }, ['CONDITIONING']),
  KSampler: node({ model: t('MODEL'), positive: t('CONDITIONING'), negative: t('CONDITIONING'), latent_image: t('LATENT'), seed: int, steps: int, cfg: float, sampler_name: [['euler']], scheduler: [['normal']], denoise: float }, ['LATENT']),
  VAEDecodeHunyuan3D: node({ samples: t('LATENT'), vae: t('VAE'), num_chunks: int, octree_resolution: int }, ['VOXEL']),
  VoxelToMesh: node({ voxel: t('VOXEL'), algorithm: ['COMBO', { options: ['surface net', 'basic'] }], threshold: float }, ['MESH']),
  SaveGLB: node({ mesh: t('MESH,FILE_3D_GLB'), filename_prefix: str }, []),
}
const request = { profile: 'mv-turbo', reference: 'ref.png', jobId: 'portal-001', seed: 42 }
test('headless graph uses exact registered model and native multiview front conditioning', () => {
  const plan = buildHunyuanPrompt(request, info)
  assert.equal(plan.checkpoint, '3D\\hunyuan3d-dit-v2-mv-turbo.safetensors')
  assert.deepEqual(plan.prompt['4'].inputs, { front: ['3', 0] })
  assert.deepEqual(plan.prompt['8'].inputs.positive, ['7', 0])
  assert.equal(plan.prompt['11'].inputs.filename_prefix, 'holodeck/benchmark/portal-001/mesh')
  assert.equal(plan.requiresGpuLease, true)
  assert.equal(plan.outputKind, 'geometry-only')
  const second = buildHunyuanPrompt({ ...request, profile: 'v2.1' }, info)
  assert.equal(second.prompt['6'].inputs.resolution, 4096)
  assert.equal(second.prompt['8'].inputs.steps, 30)
  assert.deepEqual(second.prompt['8'].inputs.positive, ['4', 0])
  assert.equal(second.prompt['7'], undefined)
})
const labelledViews = { back: 'back.png', right: 'right.webp', front: 'ref.png', left: 'left.jpg' }
const fourViewInfo = {
  ...info,
  LoadImage: node({ image: [Object.values(labelledViews)] }, ['IMAGE', 'MASK']),
  Hunyuan3Dv2ConditioningMultiView: node({}, ['CONDITIONING', 'CONDITIONING'],
    Object.fromEntries(Object.keys(labelledViews).map(angle => [angle, t('CLIP_VISION_OUTPUT')]))),
}

test('opt-in four-view graph binds each distinct view to its matching conditioning slot', () => {
  const plan = buildHunyuanPrompt(request, fourViewInfo, { labelledViews })
  assert.deepEqual(Object.keys(plan.labelledViews), ['front', 'left', 'back', 'right'])
  assert.deepEqual(plan.labelledViews, labelledViews)
  const slots = plan.prompt['4'].inputs
  assert.deepEqual(Object.keys(slots), ['front', 'left', 'back', 'right'])
  for (const [angle, edge] of Object.entries(slots)) {
    const encoder = plan.prompt[edge[0]]
    const loader = plan.prompt[encoder.inputs.image[0]]
    assert.equal(encoder.class_type, 'CLIPVisionEncode')
    assert.equal(loader.class_type, 'LoadImage')
    assert.equal(loader.inputs.image, labelledViews[angle])
    assert.deepEqual(encoder.inputs.clip_vision, ['1', 1])
  }
  assert.equal(plan.outputKind, 'geometry-only')
  assert.deepEqual(buildHunyuanPrompt({ ...request, labelledViews }, fourViewInfo),
    buildHunyuanPrompt(request, info))
})

test('four-view input fails closed for partial, duplicate, misplaced or unregistered images', () => {
  const plan = (views, overrides = {}, schema = fourViewInfo) =>
    buildHunyuanPrompt({ ...request, ...overrides }, schema, { labelledViews: views })
  assert.throws(() => plan({ front: 'ref.png' }), /Expected exactly front, left, back and right/)
  assert.throws(() => plan({ ...labelledViews, top: 'top.png' }), /Expected exactly front, left, back and right/)
  assert.throws(() => plan({ ...labelledViews, right: 'REF.png' }), /distinct reference/)
  assert.throws(() => plan({ ...labelledViews, right: '../outside.png' }), /safe staged/)
  assert.throws(() => plan({ ...labelledViews, right: 'https://example.test/right.png' }), /safe staged/)
  assert.throws(() => plan({ ...labelledViews, front: 'new.png' }), /must match/)
  assert.throws(() => plan({ ...labelledViews, right: 'missing.png' }), /Unregistered option/)
  assert.throws(() => plan(labelledViews, { profile: 'v2.1' }), /require the MV Turbo profile/)
  assert.throws(() => plan(labelledViews, {}, { ...fourViewInfo,
    Hunyuan3Dv2ConditioningMultiView: info.Hunyuan3Dv2ConditioningMultiView }), /Unknown input/)
  assert.throws(() => buildHunyuanPrompt(request, fourViewInfo, {
    labelledViews, verifiedReference: request.reference,
  }), /Single-reference proof/)
})

test('graph fails closed on missing checkpoint, unknown nodes, traversal and schema drift', () => {
  assert.throws(() => buildHunyuanPrompt({ ...request, reference: '../ref.png' }, info), /safe staged/)
  assert.throws(() => buildHunyuanPrompt({ ...request, jobId: '../x' }, info), /Invalid job/)
  assert.throws(() => buildHunyuanPrompt(request, { ...info, ImageOnlyCheckpointLoader: node({ ckpt_name: [[]] }, []) }), /not registered/)
  assert.throws(() => buildHunyuanPrompt(request, { ...info, SaveGLB: { ...info.SaveGLB, api_node: true } }), /Unavailable local node/)
  assert.throws(() => buildHunyuanPrompt(request, { ...info, SaveGLB: node({ mesh: t('IMAGE'), filename_prefix: str }, []) }), /Incompatible graph edge/)
})
test('candidate receipt refuses other job output and malformed GLB', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mesh-candidate-'))
  try {
    const plan = buildHunyuanPrompt(request, info)
    const other = join(root, 'other.glb')
    await writeFile(other, 'invalid')
    await assert.rejects(inspectCandidate(plan, { promptId: 'p1', file: other }, root), /outside job scope/)
    const dir = join(root, 'holodeck', 'benchmark', 'portal-001')
    await mkdir(dir, { recursive: true })
    const file = join(dir, 'mesh_00001_.glb')
    await writeFile(file, 'invalid')
    await assert.rejects(inspectCandidate(plan, { promptId: 'p1', file }, root), /inspection limits/)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('leased mesh submission is durable, resumes without duplicate POST, and polls the exact output node', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mesh-executor-'))
  try {
    const journalRoot = join(root, 'journal')
    const outputRoot = join(root, 'output')
    await mkdir(journalRoot)
    await mkdir(outputRoot)
    let posted = 0
    let entry
    const config = {
      journalRoot, outputRoot,
      fetchImpl: async (url, options) => {
        const path = new URL(url).pathname
        assert.equal(options.redirect, 'error')
        if (path.startsWith('/object_info/')) {
          const name = path.split('/').at(-1)
          return Response.json({ [name]: info[name] })
        }
        if (path === '/prompt') {
          posted++
          assert.equal(JSON.parse(options.body).prompt['11'].class_type, 'SaveGLB')
          return Response.json({ prompt_id: 'prompt-1' })
        }
        assert.equal(path, '/history/prompt-1')
        return Response.json(entry ? { 'prompt-1': entry } : {})
      },
    }
    const receipt = await submitMeshCandidate(request, config)
    assert.equal(receipt.promptId, 'prompt-1')
    assert.deepEqual(await submitMeshCandidate(request, config), receipt)
    assert.equal(posted, 1)
    assert.deepEqual(await pollMeshCandidate(request, config), { status: 'pending', promptId: 'prompt-1' })
    await assert.rejects(submitMeshCandidate({ ...request, seed: 9 }, config), /mismatched/)
    const dir = join(outputRoot, 'holodeck', 'benchmark', request.jobId)
    await mkdir(dir, { recursive: true })
    const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: 36 }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }] }
    const json = Buffer.from(JSON.stringify(doc))
    const n = Math.ceil(json.length / 4) * 4
    const bytes = Buffer.alloc(20 + n + 8 + 36)
    bytes.writeUInt32LE(0x46546c67, 0)
    bytes.writeUInt32LE(2, 4)
    bytes.writeUInt32LE(bytes.length, 8)
    bytes.writeUInt32LE(n, 12)
    bytes.writeUInt32LE(0x4e4f534a, 16)
    bytes.fill(32, 20, 20 + n)
    json.copy(bytes, 20)
    bytes.writeUInt32LE(36, 20 + n)
    bytes.writeUInt32LE(0x004e4942, 24 + n)
    await writeFile(join(dir, 'mesh_00001_.glb'), bytes)
    entry = {
      status: { completed: true, status_str: 'success' },
      outputs: { '11': { '3d': [{ filename: 'mesh_00001_.glb',
        subfolder: 'holodeck/benchmark/' + request.jobId, type: 'output' }] } },
    }
    const result = await pollMeshCandidate(request, config)
    assert.equal(result.status, 'candidate')
    assert.equal(result.inspection.estimatedDefinitionTriangles, 1)
    assert.equal(result.approval, 'not-reviewed')
    entry.outputs['11']['3d'][0].subfolder = '../elsewhere'
    await assert.rejects(pollMeshCandidate(request, config), /outside attempt scope/)
    entry.outputs = { '10': { '3d': [] } }
    await assert.rejects(pollMeshCandidate(request, config), /exactly one/)
    entry.status.status_str = 'error'
    await assert.rejects(pollMeshCandidate(request, config), /execution failed/)
    assert.equal(posted, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('lost submit response blocks resubmission and nonloopback endpoints fail closed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mesh-uncertain-'))
  try {
    const journalRoot = join(root, 'journal')
    const outputRoot = join(root, 'output')
    await mkdir(journalRoot)
    await mkdir(outputRoot)
    let posted = 0
    const config = {
      journalRoot, outputRoot,
      fetchImpl: async url => {
        if (new URL(url).pathname.startsWith('/object_info/')) {
          const name = new URL(url).pathname.split('/').at(-1)
          return Response.json({ [name]: info[name] })
        }
        posted++
        throw new Error('lost response')
      },
    }
    await assert.rejects(submitMeshCandidate(request, config), /lost response/)
    await assert.rejects(submitMeshCandidate(request, config), /uncertain/)
    assert.equal(posted, 1)
    await assert.rejects(submitMeshCandidate(request, { ...config, comfyUrl: 'https://example.com' }), /loopback/)
    await assert.rejects(pollMeshCandidate(request, config), /mismatched/)
  } finally { await rm(root, { recursive: true, force: true }) }
})


test('targeted schema requests match each profile and fail before submitting on missing node', async () => {
  const paths = []
  const api = async (path, body, timeout) => {
    assert.ok(path.startsWith('/object_info/'))
    assert.equal(body, undefined)
    assert.ok(timeout > 0 && timeout <= 55000)
    const name = path.split('/').at(-1)
    paths.push(name)
    return { [name]: info[name] }
  }
  const mv = await loadHunyuanSchema('mv-turbo', api)
  assert.equal(paths.length, 11)
  assert.equal(buildHunyuanPrompt(request, mv).profile, 'mv-turbo')
  assert.ok(paths.includes('FluxGuidance'))
  paths.length = 0
  const single = await loadHunyuanSchema('v2.1', api)
  assert.equal(paths.length, 10)
  assert.ok(!paths.includes('FluxGuidance'))
  assert.equal(buildHunyuanPrompt({ ...request, profile: 'v2.1' }, single).profile, 'v2.1')
  await assert.rejects(loadHunyuanSchema('mv-turbo', async () => ({})), /Unavailable local node/)
  await assert.rejects(loadHunyuanSchema('mv-turbo', async () => { throw Error('timeout') }), /ImageOnlyCheckpointLoader/)
})

test('nested staged image is verified through ComfyUI before bypassing the dropdown', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mesh-nested-'))
  try {
    const journalRoot = join(root, 'journal')
    const outputRoot = join(root, 'output')
    await mkdir(journalRoot)
    await mkdir(outputRoot)
    const bytes = Buffer.from('fixture image')
    const hash = createHash('sha256').update(bytes).digest('hex')
    const jobId = 'artjob-77-attempt-2'
    const filename = 'reference-' + hash + '.webp'
    const nested = { ...request, jobId, reference: 'kr-mesh/' + jobId + '/' + filename }
    assert.throws(() => buildHunyuanPrompt(nested, info), /Unregistered option/)
    assert.throws(() => buildHunyuanPrompt({ ...nested, jobId: 'other' }, info,
      { verifiedReference: nested.reference }), /Invalid verified/)
    let verified = false
    let posted = 0
    let responseBytes = Buffer.from('wrong bytes')
    const config = { journalRoot, outputRoot, fetchImpl: async (url, options) => {
      const u = new URL(url)
      if (u.pathname === '/view') {
        assert.equal(u.searchParams.get('filename'), filename)
        assert.equal(u.searchParams.get('subfolder'), 'kr-mesh/' + jobId)
        assert.equal(u.searchParams.get('type'), 'input')
        verified = true
        return new Response(responseBytes)
      }
      if (u.pathname.startsWith('/object_info/')) {
        const name = u.pathname.split('/').at(-1)
        return Response.json({ [name]: info[name] })
      }
      assert.equal(u.pathname, '/prompt')
      assert.ok(verified)
      assert.equal(JSON.parse(options.body).prompt['2'].inputs.image, nested.reference)
      posted++
      return Response.json({ prompt_id: 'nested-prompt' })
    } }
    await assert.rejects(submitMeshCandidate(nested, config), /integrity mismatch/)
    assert.equal(posted, 0)
    responseBytes = bytes
    assert.equal((await submitMeshCandidate(nested, config)).promptId, 'nested-prompt')
    assert.equal(posted, 1)
    verified = false
    await submitMeshCandidate(nested, config)
    assert.equal(verified, false)
    assert.equal(posted, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})


test('reference transport failures remain pre-intent and preserve a diagnostic category', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mesh-reference-timeout-'))
  try {
    const journalRoot = join(root, 'journal')
    const outputRoot = join(root, 'output')
    await mkdir(journalRoot)
    await mkdir(outputRoot)
    const jobId = 'artjob-77-attempt-2'
    const nested = { ...request, jobId,
      reference: 'kr-mesh/' + jobId + '/reference-' + 'a'.repeat(64) + '.webp' }
    let calls = 0
    const config = { journalRoot, outputRoot, fetchImpl: async (url, options) => {
      calls++
      assert.equal(new URL(url).pathname, '/view')
      assert.ok(options.signal instanceof AbortSignal)
      throw new DOMException('private transport detail', 'TimeoutError')
    } }
    for (let attempt = 0; attempt < 2; attempt++) {
      await assert.rejects(submitMeshCandidate(nested, config),
        error => error.message === 'Staged reference request failed' &&
          error.cause.name === 'TimeoutError')
    }
    assert.equal(calls, 2)
    await assert.rejects(loadHunyuanSchema('mv-turbo', () => {
      assert.fail('expired budget must not call API')
    }, 0), /deadline exhausted/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
