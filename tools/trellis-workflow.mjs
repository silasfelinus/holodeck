// Shape and colour in one pass with Microsoft's TRELLIS.2, using nodes that ship
// with ComfyUI 0.41 and two small ones of our own. Pure graph preparation: no network, submission or GPU.
import { imageName, loadNodeSchemas, normalize, requireThat, requireVerifiedReference, specOptions, validate } from './hunyuan-workflow.mjs'

export const TRELLIS_PROFILE = 'trellis2'
// The finished model is cut to the headset budget before its texture is baked,
// so nothing has to simplify a textured surface afterwards (that tears seams).
export const COLOUR_TRIANGLES = 9_500
const SHAPE_TRIANGLES = 90_000
const TEXTURE = 1024
const VOXELS = 1024
export const TRELLIS_FILES = Object.freeze({
  model: 'trellis_2_int8_convrot.safetensors',
  shape: 'trellis_2_shape_vae_bf16.safetensors',
  texture: 'trellis_2_texture_vae_bf16.safetensors',
  vision: 'dino_v3_vit_l.safetensors',
  cutout: 'birefnet.safetensors',
})
const LOADERS = {
  model: ['UNETLoader', 'unet_name'], shape: ['VAELoader', 'vae_name'], texture: ['VAELoader', 'vae_name'],
  vision: ['CLIPVisionLoader', 'clip_name'], cutout: ['LoadBackgroundRemovalModel', 'bg_removal_name'],
}
export const SHELL_NODE = 'HolodeckOuterShell'
export const COLOUR_NODE = 'HolodeckPictureColours'
const NODES = ['LoadImage', 'LoadBackgroundRemovalModel', 'RemoveBackground', 'ImageCropToMask', 'CLIPVisionLoader',
  'Trellis2Conditioning', 'UNETLoader', 'VAELoader', 'CFGOverride', 'RescaleCFG', 'ModelSamplingSD3',
  'EmptyTrellis2LatentStructure', 'KSampler', 'VaeDecodeStructureTrellis2', 'Trellis2ShapeStage', 'Trellis2UpsampleStage',
  'VaeDecodeShapeTrellis', SHELL_NODE, 'DecimateMesh', 'MeshSmoothNormals', 'Trellis2TextureStage',
  'VaeDecodeTextureTrellis', 'UnwrapMesh', 'BakeTextureFromVoxel', COLOUR_NODE, 'BakeNormalMapFromMesh', 'ApplyTextureToMesh', 'SaveGLB']

export function buildTrellisPrompt({ profile, reference, jobId, seed }, info, { verifiedReference } = {}) {
  requireThat(profile === TRELLIS_PROFILE, 'Unknown colour mesh profile')
  requireThat(typeof jobId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(jobId), 'Invalid job ID')
  requireThat(Number.isSafeInteger(seed) && seed >= 0, 'Invalid deterministic seed')
  const files = Object.fromEntries(Object.entries(TRELLIS_FILES).map(([part, name]) => {
    const [node, input] = LOADERS[part]
    const file = specOptions(info?.[node]?.input?.required?.[input])
      ?.find(x => typeof x === 'string' && normalize(x).split('/').at(-1) === name)
    requireThat(file, 'Expected local colour model not registered: ' + name)
    return [part, file]
  }))
  const graph = {}
  const add = (id, class_type, inputs) => { graph[id] = { class_type, inputs } }
  add('1', 'LoadImage', { image: imageName(reference) })
  add('2', 'LoadBackgroundRemovalModel', { bg_removal_name: files.cutout })
  add('3', 'RemoveBackground', { bg_removal_model: ['2', 0], image: ['1', 0] })
  add('4', 'ImageCropToMask', { images: ['1', 0], masks: ['3', 0], width: 1024, height: 1024,
    pad_factor: 1.1, grow_mask: 0, background: '#000000' })
  add('5', 'CLIPVisionLoader', { clip_name: files.vision })
  add('6', 'Trellis2Conditioning', { clip_vision_model: ['5', 0], image: ['4', 0] })
  add('7', 'UNETLoader', { unet_name: files.model, weight_dtype: 'default' })
  add('8', 'VAELoader', { vae_name: files.shape })
  add('9', 'VAELoader', { vae_name: files.texture })
  // Guidance windows and rescaling as in ComfyUI's own TRELLIS.2 template.
  add('10', 'CFGOverride', { model: ['7', 0], cfg: 1, start_percent: 0.667, end_percent: 1 })
  add('12', 'RescaleCFG', { model: ['10', 0], multiplier: 0.7 })
  add('13', 'ModelSamplingSD3', { model: ['12', 0], shift: 5 })
  add('14', 'CFGOverride', { model: ['7', 0], cfg: 1, start_percent: 0.769, end_percent: 1 })
  add('15', 'RescaleCFG', { model: ['14', 0], multiplier: 0.5 })
  const sample = (id, model, stage, latent, steps, cfg, scheduler) => add(id, 'KSampler', {
    model: [model, 0], positive: [stage, 0], negative: [stage, 1], latent_image: latent,
    seed, steps, cfg, sampler_name: 'euler', scheduler, denoise: 1 })
  add('16', 'EmptyTrellis2LatentStructure', { batch_size: 1 })
  sample('17', '13', '6', ['16', 0], 12, 7.5, 'normal')
  add('18', 'VaeDecodeStructureTrellis2', { samples: ['17', 0], vae: ['8', 0], resolution: '32' })
  add('19', 'Trellis2ShapeStage', { positive: ['6', 0], negative: ['6', 1], voxel: ['18', 0] })
  sample('20', '15', '19', ['19', 2], 20, 7.5, 'normal')
  add('21', 'Trellis2UpsampleStage', { positive: ['19', 0], negative: ['19', 1], shape_latent: ['20', 0],
    vae: ['8', 0], target_resolution: VOXELS })
  sample('22', '15', '21', ['21', 2], 12, 7.5, 'simple')
  add('23', 'VaeDecodeShapeTrellis', { samples: ['22', 0], vae: ['8', 0] })
  // TRELLIS.2 draws solids as a hollow wall with pinholes and mixed face directions.
  // ComfyUI's RemeshMesh keeps both walls joined through them, and DecimateMesh then
  // stalls near 280,000 triangles. This node (Conductor, ops/home-server) keeps the outside.
  add('24', SHELL_NODE, { mesh: ['23', 0], resolution: 512 })
  // The plain shape is saved first: it is what is kept when colouring fails.
  add('25', 'DecimateMesh', { mesh: ['24', 0], target_face_count: SHAPE_TRIANGLES, placement_mode: 'midpoint' })
  add('26', 'SaveGLB', { mesh: ['25', 0], filename_prefix: 'holodeck/benchmark/' + jobId + '/shape' })
  add('27', 'Trellis2TextureStage', { positive: ['21', 0], negative: ['21', 1], shape_latent: ['22', 0] })
  sample('28', '7', '27', ['27', 2], 12, 1, 'normal')
  add('29', 'VaeDecodeTextureTrellis', { samples: ['28', 0], vae: ['9', 0], shape_subdivides: ['23', 1] })
  add('30', 'DecimateMesh', { mesh: ['24', 0], target_face_count: COLOUR_TRIANGLES, placement_mode: 'midpoint' })
  add('31', 'MeshSmoothNormals', { mesh: ['30', 0], crease_angle: 180 })
  add('32', 'UnwrapMesh', { mesh: ['31', 0], segmenter: 'pec', resolution: TEXTURE, padding: 2, weld_distance: 0.0002 })
  add('33', 'BakeTextureFromVoxel', { mesh: ['32', 0], voxel_colors: ['29', 0], texture_size: TEXTURE, reference_mesh: ['23', 0] })
  add('34', 'BakeNormalMapFromMesh', { low_poly: ['32', 0], high_poly: ['24', 0], resolution: TEXTURE,
    cage_distance: 0.05, ignore_backfaces: true })
  // TRELLIS.2 paints darker than its picture. This node (Conductor, same file as the shell)
  // moves the texture to the picture's colours, or leaves it alone when it cannot tell.
  add('36', COLOUR_NODE, { mesh: ['32', 0], base_color: ['33', 0], image: ['1', 0], mask: ['3', 0] })
  // No metal map: rooms have no reflections for metal to show, so it only turns gold brown.
  add('35', 'ApplyTextureToMesh', { mesh: ['32', 0], base_color: ['36', 0],
    roughness: ['33', 2], normal_map: ['34', 0] })
  add('11', 'SaveGLB', { mesh: ['35', 0], filename_prefix: 'holodeck/benchmark/' + jobId + '/mesh' })
  requireVerifiedReference(verifiedReference, reference, jobId)
  validate(graph, info, verifiedReference)
  return { schemaVersion: 1, profile, checkpoint: files.model, reference, seed, jobId,
    outputNode: '11', outputPrefix: graph['11'].inputs.filename_prefix, shapeNode: '26', prompt: graph,
    outputKind: 'textured', requiresGpuLease: true }
}

export const loadTrellisSchema = (api, budgetMs) => loadNodeSchemas(NODES, api, budgetMs)
