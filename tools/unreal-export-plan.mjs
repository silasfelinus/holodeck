import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { candidateManifest } from './unreal-inventory.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const packagePath = /^\/Game\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)+$/
const safeName = /^[A-Za-z0-9_-]+$/
const decisions = ['allowed', 'denied', 'unreviewed']
// Observed stock UE 5.7 references from the Clay Forest Village pot audit.
// These are engine implementation dependencies, not portable asset inputs.
// Never accept arbitrary /Engine, /Script, plugin or missing /Game paths.
const stockDependencies = new Set([
  '/Script/NavigationSystem',
  '/Engine/Functions/Engine_MaterialFunctions01/ImageAdjustment/CheapContrast_RGB',
  '/Engine/Functions/Engine_MaterialFunctions02/HueShift',
  '/Engine/Functions/Engine_MaterialFunctions02/Utility/BreakOutFloat3Components',
  '/Engine/Functions/Engine_MaterialFunctions02/Utility/MakeFloat2',
  '/Engine/Functions/Engine_MaterialFunctions02/WorldPositionOffset/ObjectPivotPoint',
])
// Stock engine material functions are node graphs: they shape a material but
// carry no Epic artwork into an exported model, so the whole class is accepted
// (Ferngrotto vault survey 2026-12-18: FlattenNormal, WorldAlignedBlend,
// Blend_Lighten and similar held every mesh in real packs). Engine meshes,
// /Script modules beyond the audited ones, plugins and missing /Game paths stay blocked.
const engineFunction = /^\/Engine\/Functions\/[A-Za-z0-9_]+(?:\/[A-Za-z0-9_-]+)+$/
const engineBlendFunctions = new Set([
  '/Engine/EngineMaterials/BlendFunc_DefBase',
  '/Engine/EngineMaterials/BlendFunc_DefBlend',
])
// Epic's own small textures and materials, installed with the engine. Owner
// decision 2026-12-23: usable in the private library. Each model that uses one
// is marked, because it needs a licence check before any public release.
const engineContent = /^\/Engine\/(?:EngineMaterials|EngineResources|EngineVolumetrics|EngineDebugMaterials|Engine_MI_Shaders|ArtTools)(?:\/[A-Za-z0-9_-]+)+$/
// Code modules an animated body refers to. They hold no artwork and are never copied.
const characterModules = new Set(['Engine', 'PhysicsCore', 'ClothingSystemRuntimeCommon', 'ClothingSystemRuntimeInterface',
  'ClothingSystemRuntimeNv', 'ChaosCloth', 'AnimGraphRuntime', 'AnimationCore', 'AnimationModifiers',
  'AnimationBlueprintLibrary', 'AnimationData', 'IKRig', 'ControlRig', 'RigVM', 'NavigationSystem', 'InterchangeCore',
  'InterchangeEngine', 'InterchangeFactoryNodes', 'InterchangePipelines'].map(name => '/Script/' + name))
// A reference that can only be a picture, judged by its name because the file
// itself is absent: a texture prefix, a map suffix, or a Textures folder. A name
// that says mesh, material, skeleton or the like is never taken for a picture.
const otherKind = /^(?:M|MI|MM|MF|MPC|MAT|SM|SK|SKM|SKEL|ABP|BP|PHYS|PA|AM|AS|NS|NE|PS|S)_/i
const mapName = /^(?:T|TX|TEX)_|_(?:BaseColou?r|Base_Colou?r|Albedo|Alb|Diffuse|Normal|Roughness|Metallic|Metalness|Specular|Emissive|Opacity|Occlusion|Height|Mask|BC|ORM|AO)$/i
export function looksLikeTexture(path) {
  const parts = path.split('/'), name = parts.pop()
  return !otherKind.test(name) && (mapName.test(name) || parts.some(part => /^textures?$/i.test(part)))
}
function check(condition, message) {
  if (!condition) throw Error(message)
}

// Planning only: never authorization to load, export or distribute assets.
export function planStaticMeshExports(bytes, review, selected, { characters = false, allowMissingTextures = false } = {}) {
  check(Buffer.isBuffer(bytes), 'Expected exact inventory bytes')
  const inventorySha256 = hash(bytes)
  const report = JSON.parse(bytes.toString('utf8'))
  const manifest = candidateManifest(report)
  check(review?.schemaVersion === 1 && review.inventorySha256 === inventorySha256 &&
    Array.isArray(review.packs), 'Review must match the exact inventory digest')
  check(Array.isArray(selected) && selected.length > 0 && selected.length <= 100 &&
    new Set(selected).size === selected.length && selected.every(id => typeof id === 'string'),
    'Select 1–100 unique candidate object paths')
  const approvals = new Map()
  for (const row of review.packs) {
    check(typeof row?.pack === 'string' && safeName.test(row.pack) && !approvals.has(row.pack) &&
      typeof row.evidence === 'string' && row.evidence.trim() && row.evidence.length <= 1000 &&
      decisions.includes(row.conversion) && decisions.includes(row.privateBrowserDelivery),
      'Invalid or duplicate pack review')
    approvals.set(row.pack, row)
  }
  const packages = new Map()
  for (const row of report.assets) {
    const rows = packages.get(row.packageName) ?? []
    rows.push(row)
    packages.set(row.packageName, rows)
  }
  // A material remembers the mesh its editor preview showed. When a pack's folder
  // was renamed, that path no longer exists, but the mesh is still in the pack
  // under the same name. A material never takes anything else from a mesh, so
  // this missing path costs an exported model nothing.
  const meshes = new Set(report.assets.filter(row => row.className === 'SkeletalMesh' || row.className === 'StaticMesh').map(row => row.assetName))
  const oldPreview = (row, path) => (row.className === 'Material' || row.className === 'MaterialInstanceConstant') &&
    packagePath.test(path) && !packages.has(path) && meshes.has(path.split('/').pop())
  // Owner decision 2027-01-02: a picture the pack never shipped does not hold a
  // model. Unreal exports it without that picture, so it is always named.
  const lostTexture = (row, path) => allowMissingTextures && (row.className === 'Material' || row.className === 'MaterialInstanceConstant') &&
    packagePath.test(path) && !packages.has(path) && looksLikeTexture(path)
  const candidates = new Map(manifest.candidates.map(row => [row.objectPath, row]))
  const entries = selected.map(objectPath => {
    const candidate = candidates.get(objectPath)
    check(candidate, 'Unknown candidate: ' + objectPath)
    const reasons = new Set()
    const visited = new Set()
    const reviewedPacks = new Set()
    const engineReferences = new Set(), engineArt = new Set(), missingTextures = new Set()
    const root = objectPath.slice(0, objectPath.lastIndexOf('.'))
    if (!(characters ? ['SkeletalMesh', 'AnimSequence'] : ['StaticMesh']).includes(candidate.className))
      reasons.add('Only static meshes are supported by this pilot')
    if (!safeName.test(objectPath.slice(objectPath.lastIndexOf('.') + 1))) reasons.add('Unsupported object name')
    const pending = new Set([root])
    while (pending.size) {
      const path = pending.values().next().value
      pending.delete(path)
      if (visited.has(path)) continue
      if (visited.size >= 10000) {
        reasons.add('Dependency traversal budget exceeded')
        break
      }
      visited.add(path)
      const art = engineContent.test(path) && !engineBlendFunctions.has(path)
      if ((art || stockDependencies.has(path) || engineFunction.test(path) || engineBlendFunctions.has(path) ||
          (characters && characterModules.has(path))) && typeof report.engine === 'string' &&
          /^5\.7\.\d+(?:-|$)/.test(report.engine)) {
        engineReferences.add(path)
        if (art) engineArt.add(path)
        continue
      }
      if (!packagePath.test(path)) {
        reasons.add('External or unsupported package: ' + path)
        continue
      }
      const rows = packages.get(path)
      if (!rows) {
        reasons.add('Missing registry dependency: ' + path)
        continue
      }
      const pack = path.split('/')[2]
      const approval = approvals.get(pack)
      if (!approval || approval.conversion !== 'allowed' || approval.privateBrowserDelivery !== 'allowed') {
        reasons.add('Conversion or private browser delivery not approved: ' + pack)
      } else reviewedPacks.add(pack)
      for (const row of rows) {
        if (row.dependencies === null) reasons.add('Unknown registry dependencies: ' + path)
        else for (const dependency of row.dependencies) {
          if (visited.has(dependency) || oldPreview(row, dependency)) continue
          if (lostTexture(row, dependency)) missingTextures.add(dependency)
          else pending.add(dependency)
        }
      }
    }
    return {
      objectPath, className: candidate.className, pack: candidate.pack,
      status: reasons.size ? 'blocked' : 'eligible-for-export-review',
      reasons: [...reasons].sort(), registryPackages: [...visited].sort(),
      engineReferences: [...engineReferences].sort(),
      ...(engineArt.size ? { engineContent: [...engineArt].sort() } : {}),
      ...(missingTextures.size ? { missingTextures: [...missingTextures].sort() } : {}),
      evidence: [...reviewedPacks].sort().map(pack => ({ pack, reference: approvals.get(pack).evidence })),
      proposedFilename: hash(objectPath).slice(0, 32) + '.glb', executable: false,
    }
  })
  return { schemaVersion: 1, inventorySha256, status: 'planning-only', executable: false, entries }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    check(process.argv.length === 6,
      'Usage: node tools/unreal-export-plan.mjs inventory.json review.json selection.json new-plan.json')
    const [, , inventory, review, selection, output] = process.argv
    const plan = planStaticMeshExports(readFileSync(inventory),
      JSON.parse(readFileSync(review, 'utf8')), JSON.parse(readFileSync(selection, 'utf8')))
    writeFileSync(output, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' })
    console.log('Wrote non-executable export plan:', output)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
