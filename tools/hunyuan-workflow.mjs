// Pure local ComfyUI API graph preparation. No network, queue submission or GPU use.
// Call from the existing leased ArtJob worker, never a second scheduler.
const profiles = Object.freeze({
  'mv-turbo': Object.freeze({
    checkpoint: '3D/hunyuan3d-dit-v2-mv-turbo.safetensors',
    resolution: 3072, steps: 20, cfg: 4, crop: 'none', multi: true,
  }),
  'v2.1': Object.freeze({
    checkpoint: '3D/hunyuan_3d_v2.1.safetensors',
    resolution: 4096, steps: 30, cfg: 5, crop: 'center', multi: false,
  }),
})
function requireThat(ok, message) { if (!ok) throw new Error(message) }
function normalize(s) { return s.replaceAll('\\', '/') }
function imageName(name) {
  requireThat(typeof name === 'string' && name.length <= 240 &&
    name.split('/').every(part => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(part)) &&
    /\.(png|jpe?g|webp)$/i.test(name), 'Expected safe staged Comfy input image name')
  return name
}
function specOptions(spec) {
  return Array.isArray(spec?.[0]) ? spec[0] : spec?.[0] === 'COMBO' ? spec[1]?.options : undefined
}
function validate(graph, info, verifiedReference) {
  for (const [id, node] of Object.entries(graph)) {
    const schema = info[node.class_type]
    requireThat(schema && !schema.api_node, 'Unavailable local node: ' + node.class_type)
    const required = schema.input?.required ?? {}
    const optional = schema.input?.optional ?? {}
    for (const key of Object.keys(required)) {
      requireThat(Object.hasOwn(node.inputs, key), 'Missing required input: ' + node.class_type + '.' + key)
    }
    for (const [key, value] of Object.entries(node.inputs)) {
      const spec = required[key] ?? optional[key]
      requireThat(spec, 'Unknown input: ' + node.class_type + '.' + key)
      if (Array.isArray(value)) {
        const upstream = graph[value[0]]
        const type = upstream && info[upstream.class_type]?.output?.[value[1]]
        requireThat(type && typeof spec[0] === 'string' &&
          spec[0].split(',').includes(type), 'Incompatible graph edge: ' + id + '.' + key)
      } else {
        const options = specOptions(spec)
        if (options) requireThat(options.includes(value) ||
          (node.class_type === 'LoadImage' && key === 'image' && value === verifiedReference),
          'Unregistered option: ' + node.class_type + '.' + key)
        if (spec[0] === 'INT' || spec[0] === 'FLOAT') {
          requireThat(typeof value === 'number' && Number.isFinite(value) &&
            (spec[0] !== 'INT' || Number.isSafeInteger(value)) &&
            value >= (spec[1]?.min ?? -Infinity) && value <= (spec[1]?.max ?? Infinity),
            'Numeric input outside schema: ' + node.class_type + '.' + key)
        }
      }
    }
  }
}

export function buildHunyuanPrompt({ profile, reference, jobId, seed }, info, { verifiedReference } = {}) {
  requireThat(Object.hasOwn(profiles, profile), 'Unknown local mesh profile')
  requireThat(typeof jobId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(jobId), 'Invalid job ID')
  requireThat(Number.isSafeInteger(seed) && seed >= 0, 'Invalid deterministic seed')
  const p = profiles[profile]
  const loader = info?.ImageOnlyCheckpointLoader?.input?.required?.ckpt_name
  const checkpoint = specOptions(loader)?.find(x => typeof x === 'string' && normalize(x) === p.checkpoint)
  requireThat(checkpoint, 'Expected local checkpoint not registered: ' + p.checkpoint)
  const graph = {}
  const add = (id, class_type, inputs) => { graph[id] = { class_type, inputs } }
  add('1', 'ImageOnlyCheckpointLoader', { ckpt_name: checkpoint })
  add('2', 'LoadImage', { image: imageName(reference) })
  add('3', 'CLIPVisionEncode', { clip_vision: ['1', 1], image: ['2', 0], crop: p.crop })
  add('4', p.multi ? 'Hunyuan3Dv2ConditioningMultiView' : 'Hunyuan3Dv2Conditioning',
    p.multi ? { front: ['3', 0] } : { clip_vision_output: ['3', 0] })
  const flow = info.ModelSamplingAuraFlow?.input
  const modelInputs = { model: ['1', 0], shift: 1 }
  if (flow?.required?.sampling || flow?.optional?.sampling) modelInputs.sampling = 'flow'
  add('5', 'ModelSamplingAuraFlow', modelInputs)
  add('6', 'EmptyLatentHunyuan3Dv2', { resolution: p.resolution, batch_size: 1 })
  if (p.multi) add('7', 'FluxGuidance', { conditioning: ['4', 0], guidance: 3.5 })
  add('8', 'KSampler', {
    model: ['5', 0], positive: [p.multi ? '7' : '4', 0], negative: ['4', 1],
    latent_image: ['6', 0], seed, steps: p.steps, cfg: p.cfg,
    sampler_name: 'euler', scheduler: 'normal', denoise: 1,
  })
  add('9', 'VAEDecodeHunyuan3D', { samples: ['8', 0], vae: ['1', 2], num_chunks: 8000, octree_resolution: 256 })
  add('10', 'VoxelToMesh', { voxel: ['9', 0], algorithm: 'surface net', threshold: 0.6 })
  add('11', 'SaveGLB', { mesh: ['10', 0], filename_prefix: 'holodeck/benchmark/' + jobId + '/mesh' })
  // Only the executor's verified, attempt-bound content-addressed reference
  // can bypass the non-recursive dropdown inventory. All other combos stay strict.
  if (verifiedReference !== undefined) {
    const parts = reference.split('/')
    requireThat(verifiedReference === reference && parts.length === 3 &&
      parts[0] === 'kr-mesh' && parts[1] === jobId &&
      /^reference-[a-f0-9]{64}\.(png|jpg|webp)$/.test(parts[2]),
      'Invalid verified mesh reference')
  }
  validate(graph, info, verifiedReference)
  return { schemaVersion: 1, profile, checkpoint, reference, seed, jobId,
    outputNode: '11', outputPrefix: graph['11'].inputs.filename_prefix, prompt: graph,
    outputKind: 'geometry-only', requiresGpuLease: true }
}


// Query only the local nodes used by this profile, never the complete registry.
// The caller provides the bounded loopback transport. No submission is performed.
export async function loadHunyuanSchema(profile, api, budgetMs = 55_000) {
  requireThat(Object.hasOwn(profiles, profile), 'Unknown local mesh profile')
  const multi = profiles[profile].multi
  const nodes = ['ImageOnlyCheckpointLoader', 'LoadImage', 'CLIPVisionEncode',
    multi ? 'Hunyuan3Dv2ConditioningMultiView' : 'Hunyuan3Dv2Conditioning',
    'ModelSamplingAuraFlow', 'EmptyLatentHunyuan3Dv2',
    ...(multi ? ['FluxGuidance'] : []), 'KSampler', 'VAEDecodeHunyuan3D',
    'VoxelToMesh', 'SaveGLB']
  const info = {}
  // Leave time for the 30s prompt POST inside the relay's 90s child deadline.
  requireThat(Number.isFinite(budgetMs) && budgetMs > 0 && budgetMs <= 55_000,
    'Comfy schema deadline exhausted')
  const deadline = performance.now() + budgetMs
  for (const name of nodes) {
    const remaining = Math.floor(deadline - performance.now())
    requireThat(remaining > 0, 'Comfy schema deadline exceeded before ' + name)
    let response
    try { response = await api('/object_info/' + name, undefined, remaining) }
    catch (error) { throw new Error('Comfy schema request failed for ' + name, { cause: error }) }
    requireThat(response && Object.hasOwn(response, name) && response[name] &&
      typeof response[name] === 'object', 'Unavailable local node: ' + name)
    info[name] = response[name]
  }
  return info
}
