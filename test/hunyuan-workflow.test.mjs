import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildHunyuanPrompt } from '../tools/hunyuan-workflow.mjs'
import { inspectCandidate } from '../tools/mesh-candidate.mjs'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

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
