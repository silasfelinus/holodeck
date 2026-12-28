// Makes a short list of coloured models on the render PC from the pictures the
// mesh comparison already registered: one job at a time, through the ordinary
// ArtJob queue and relay. No paid service, no catalogue change, no token output.
// Stop it whenever you like; the same command carries on.
import { existsSync } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ASSETS } from './mesh-comparison.mjs'
import { api, follow, patiently, readJson, relayProcess, say, writeJson } from './mesh-comparison-run.mjs'

export const SHORT_LIST = Object.freeze(['rubber-duck', 'treasure-chest', 'wearable-hat', 'magic-blaster', 'robot-companion'])
function check(ok, message) { if (!ok) throw new Error(message) }

export function parseArgs(args) {
  const options = { pictures: 'D:/holodeck-work/mesh-comparison/references.json', out: 'D:/holodeck-work/mesh-colour', suite: 'colour-1', seed: 7817, assets: [...SHORT_LIST] }
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i]?.replace(/^--/, ''), value = args[i + 1]
    check(args[i]?.startsWith('--') && Object.hasOwn(options, name) && value && !value.startsWith('--'), 'Unknown or empty option: ' + args[i])
    options[name] = name === 'assets' ? value.split(',') : name === 'seed' ? Number(value) : value
  }
  check(/^[a-z0-9][a-z0-9_-]{0,39}$/.test(options.suite), 'Invalid suite name')
  check(Number.isSafeInteger(options.seed) && options.seed >= 0, 'Invalid seed')
  check(options.assets.length && options.assets.every(id => ASSETS.some(asset => asset.id === id)), 'Unknown model name in --assets')
  return options
}

export function colourRequest(options, asset, artImageId) {
  check(Number.isSafeInteger(artImageId) && artImageId > 0, 'No registered picture for ' + asset)
  return { requestKey: ['holodeck', 'colour', options.suite, asset, 'trellis2'].join(':'), priority: 0,
    payload: { media: 'mesh-3d', mesh3d: { schemaVersion: 1, profile: 'trellis2', referenceArtImageId: artImageId, seed: options.seed } } }
}

/** One line a person can act on: what came out, how big, how long, how much of the card. */
export function describe(result) {
  if (result.status !== 'DONE') return `${result.asset}: failed, ${result.error}`
  return `${result.asset}: ${result.coloured ? 'in color' : 'PLAIN, coloring failed'}, ${result.triangles ?? '?'} triangles, ` +
    `${(result.bytes / 1e6).toFixed(1)} MB, ${(result.ms / 60000).toFixed(1)} minutes, card peak ${result.peakVramMiB ?? '?'} MB`
}

async function main(args) {
  const options = parseArgs(args), out = resolve(options.out), evidence = join(out, 'evidence')
  const token = (process.env.KR_API_TOKEN || process.env.KR_RELAY_TOKEN || '').trim()
  check(token, 'KR_API_TOKEN is not set in this window. Open a new PowerShell window and try again')
  const staging = process.env.KR_MESH_STAGING_ROOT || (await relayProcess()).KR_MESH_STAGING_ROOT
  check(staging && existsSync(staging), 'KR_MESH_STAGING_ROOT is not set here or in kr-relay')
  const pictures = await readJson(options.pictures, null)
  check(pictures, 'No registered pictures at ' + options.pictures)
  await mkdir(evidence, { recursive: true })
  const call = api(token), file = join(evidence, 'colour-results.json')
  const results = await readJson(file, {})
  for (const [index, asset] of options.assets.entries()) {
    const request = colourRequest(options, asset, pictures[asset]?.artImageId)
    if (results[request.requestKey]) { say(describe(results[request.requestKey])); continue }
    // The same key names the same job, so a restart never queues twice.
    const sent = await patiently(() => call('/api/art/queue/mesh-enqueue', request))
    say(`${index + 1} of ${options.assets.length}: ${asset}, job ${sent.jobId}`)
    const started = Date.now()
    const { job, payload, queueMs, card } = await follow(call, sent.jobId, started)
    const folder = join(staging, 'artjob-' + job.id + '-attempt-' + job.attempts)
    const receipt = await readJson(join(folder, 'receipt.json'), null), validation = await readJson(join(folder, 'validation.json'), null)
    for (const [from, to] of [['model.glb', asset + '.glb'], ['validated.glb', asset + '--validated.glb']])
      if (existsSync(join(folder, from))) await copyFile(join(folder, from), join(evidence, to))
    results[request.requestKey] = {
      asset, jobId: job.id, status: job.status, error: job.status === 'DONE' ? null : String(job.error || job.status).slice(0, 300),
      coloured: receipt ? receipt.geometryOnly === false : null, bytes: receipt?.artifact?.bytes ?? null,
      triangles: validation?.metrics?.triangles ?? null, refused: payload?.meshFailure ?? null,
      queueMs, ms: Date.now() - started - (queueMs ?? 0), peakVramMiB: card.peakVramMiB, cardWattHours: card.cardWattHours,
    }
    await writeJson(file, results)
    say(describe(results[request.requestKey]))
  }
  say('COLOR LIST DONE. The models are in ' + evidence)
}

// pm2 imports the script from its own wrapper, and names it in pm_exec_path.
const started = [process.argv[1], process.env.pm_exec_path].filter(Boolean).map(path => pathToFileURL(resolve(path)).href.toLowerCase())
if (started.includes(import.meta.url.toLowerCase())) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Stopped: ' + error.message + '\nNothing is lost; the same command carries on from here.')
    process.exitCode = 1
  })
}
