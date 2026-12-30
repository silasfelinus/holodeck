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
export function requireThat(ok, message) { if (!ok) throw new Error(message) }
export function normalize(s) { return s.replaceAll('\\', '/') }
export function imageName(name) {
  requireThat(typeof name === 'string' && name.length <= 240 &&
    name.split('/').every(part => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(part)) &&
    /\.(png|jpe?g|webp)$/i.test(name), 'Expected safe staged Comfy input image name')
  return name
}
// A dynamic combo is a choice whose own settings arrive as 'name.setting' keys.
function dynamicChoices(spec) {
  return spec?.[0] === 'COMFY_DYNAMICCOMBO_V3' && Array.isArray(spec[1]?.options) ? spec[1].options : undefined
}
export function specOptions(spec) {
  const dynamic = dynamicChoices(spec)
  if (dynamic) return dynamic.map(choice => choice.key)
  return Array.isArray(spec?.[0]) ? spec[0] : spec?.[0] === 'COMBO' ? spec[1]?.options : undefined
}
export function validate(graph, info, verifiedReference) {
  for (const [id, node] of Object.entries(graph)) {
    const schema = info[node.class_type]
    requireThat(schema && !schema.api_node, 'Unavailable local node: ' + node.class_type)
    const required = schema.input?.required ?? {}
    const optional = { ...schema.input?.optional }
    for (const [key, spec] of Object.entries(required)) {
      const chosen = dynamicChoices(spec)?.find(choice => choice.key === node.inputs[key])
      for (const [name, inner] of Object.entries(chosen?.inputs?.required ?? {})) {
        requireThat(Object.hasOwn(node.inputs, key + '.' + name), 'Missing required input: ' + node.class_type + '.' + key + '.' + name)
        optional[key + '.' + name] = inner
      }
    }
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

// Only the executor's verified, attempt-bound content-addressed reference
// can bypass the non-recursive dropdown inventory. All other combos stay strict.
export function requireVerifiedReference(verifiedReference, reference, jobId) {
  if (verifiedReference === undefined) return
  const parts = reference.split('/')
  requireThat(verifiedReference === reference && parts.length === 3 &&
    parts[0] === 'kr-mesh' && parts[1] === jobId &&
    /^reference-[a-f0-9]{64}\.(png|jpg|webp)$/.test(parts[2]),
    'Invalid verified mesh reference')
}

const angles = Object.freeze(['front', 'left', 'back', 'right'])

function fourViewReferences(views, profile, reference, verifiedReference) {
  if (views === undefined) return undefined
  requireThat(profile === 'mv-turbo', 'Four views require the MV Turbo profile')
  requireThat(verifiedReference === undefined, 'Single-reference proof cannot authorize four views')
  requireThat(views && typeof views === 'object' &&
    (Object.getPrototypeOf(views) === Object.prototype || Object.getPrototypeOf(views) === null) &&
    Reflect.ownKeys(views).length === angles.length &&
    angles.every(angle => Object.hasOwn(views, angle)), 'Expected exactly front, left, back and right views')
  const references = Object.fromEntries(angles.map(angle => [angle, imageName(views[angle])]))
  requireThat(references.front === reference, 'Front view must match the primary reference')
  requireThat(new Set(Object.values(references).map(name => name.toLowerCase())).size === angles.length,
    'Each angle needs a distinct reference file')
  return references
}

// Four-view preparation is opt-in by the graph caller, never a request field.
// Until the executor binds a four-file receipt, every angle must be separately
// registered in the local schema. The legacy single-file bypass stays separate.
export function buildHunyuanPrompt({ profile, reference, jobId, seed }, info, { verifiedReference, labelledViews } = {}) {
  requireThat(Object.hasOwn(profiles, profile), 'Unknown local mesh profile')
  requireThat(typeof jobId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(jobId), 'Invalid job ID')
  requireThat(Number.isSafeInteger(seed) && seed >= 0, 'Invalid deterministic seed')
  const p = profiles[profile]
  const views = fourViewReferences(labelledViews, profile, reference, verifiedReference)
  const loader = info?.ImageOnlyCheckpointLoader?.input?.required?.ckpt_name
  const checkpoint = specOptions(loader)?.find(x => typeof x === 'string' && normalize(x) === p.checkpoint)
  requireThat(checkpoint, 'Expected local checkpoint not registered: ' + p.checkpoint)
  const graph = {}
  const add = (id, class_type, inputs) => { graph[id] = { class_type, inputs } }
  add('1', 'ImageOnlyCheckpointLoader', { ckpt_name: checkpoint })
  add('2', 'LoadImage', { image: imageName(reference) })
  add('3', 'CLIPVisionEncode', { clip_vision: ['1', 1], image: ['2', 0], crop: p.crop })
  const conditioning = p.multi ? { front: ['3', 0] } : { clip_vision_output: ['3', 0] }
  if (views) {
    for (const [index, angle] of angles.slice(1).entries()) {
      const load = String(12 + index * 2)
      const encode = String(13 + index * 2)
      add(load, 'LoadImage', { image: views[angle] })
      add(encode, 'CLIPVisionEncode', { clip_vision: ['1', 1], image: [load, 0], crop: p.crop })
      conditioning[angle] = [encode, 0]
    }
  }
  add('4', p.multi ? 'Hunyuan3Dv2ConditioningMultiView' : 'Hunyuan3Dv2Conditioning', conditioning)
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
  requireVerifiedReference(verifiedReference, reference, jobId)
  validate(graph, info, verifiedReference)
  return { schemaVersion: 1, profile, checkpoint, reference, seed, jobId,
    ...(views ? { labelledViews: views } : {}),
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
  return loadNodeSchemas(nodes, api, budgetMs)
}

export async function loadNodeSchemas(nodes, api, budgetMs = 55_000) {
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
