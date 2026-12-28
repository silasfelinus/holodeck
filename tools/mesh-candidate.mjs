// An immutable, local-only geometry candidate receipt. Not catalog approval.
import { inspectFile } from './inspect-glb.mjs'
import { realpath, stat } from 'node:fs/promises'
import { relative, isAbsolute, extname } from 'node:path'

export async function inspectCandidate(plan, { promptId, file }, outputRoot) {
  if (!plan || plan.schemaVersion !== 1 || !['geometry-only', 'textured'].includes(plan.outputKind) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(plan.jobId) ||
      !['mesh', 'shape'].some(name => plan.outputPrefix === 'holodeck/benchmark/' + plan.jobId + '/' + name) ||
      (plan.outputKind === 'textured' && !plan.outputPrefix.endsWith('/mesh'))) {
    throw new Error('Invalid mesh plan')
  }
  if (typeof promptId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(promptId)) throw new Error('Invalid prompt receipt')
  const root = await realpath(outputRoot)
  if (root.startsWith('\\\\') || root.startsWith('//')) throw new Error('Local output root required')
  const actual = await realpath(file)
  const rel = relative(root, actual).replaceAll('\\', '/')
  if (isAbsolute(rel) || rel.startsWith('../') || extname(actual).toLowerCase() !== '.glb' ||
      !rel.startsWith(plan.outputPrefix + '_') ||
      !/^(mesh|shape)_[0-9]+_?\.glb$/i.test(rel.split('/').at(-1))) throw new Error('Output outside job scope')
  if (!(await stat(actual)).isFile()) throw new Error('Expected local GLB file')
  return {
    schemaVersion: 1, jobId: plan.jobId, promptId, profile: plan.profile,
    checkpoint: plan.checkpoint, reference: plan.reference, seed: plan.seed,
    output: rel, status: 'candidate', geometryOnly: plan.outputKind === 'geometry-only',
    inspection: inspectFile(actual),
    approval: 'not-reviewed',
  }
}
