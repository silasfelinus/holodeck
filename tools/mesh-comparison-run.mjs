// Runs the local half of the ten-asset mesh comparison on the render PC: one
// command, one job at a time, through the existing ArtJob queue and relay.
// It never calls ComfyUI's /prompt, a paid API or the catalog, and never prints
// a token. Stop it whenever you like; the same command carries on.
import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { copyFile, cp, mkdir, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises'
import { homedir, platform, totalmem } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { ASSETS, buildComparison, inspectLocalJob, reconcileComparison, recordComparison, submitNextLocal } from './mesh-comparison.mjs'

const run = promisify(execFile)
const ORIGIN = 'https://kindrobots.org'
const BUDGET = { prop: 10000, hero: 30000 }
const TERMINAL = ['DONE', 'FAILED', 'CANCELLED']
const RELAY_KEYS = ['KR_MESH_STAGING_ROOT', 'KR_MESH_INPUT_ROOT', 'KR_MESH_JOURNAL_ROOT', 'KR_MESH_BLENDER_EXECUTABLE', 'KR_GPU_LEASE_FILE', 'COMFY_URL']
// The same short list the relay hands its own children: no Kind Robots token among them.
const CHILD_ENV = ['PATH', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'LANG', 'LC_ALL']
const LICENSE = 'Tencent Hunyuan 3D community license of the installed checkpoint; confirm terms before any public use'
const sleep = ms => new Promise(done => setTimeout(done, ms))
export const say = text => console.log(new Date().toLocaleTimeString() + '  ' + text)
function check(ok, message) { if (!ok) throw new Error(message) }
/** Safe only for calls that may be repeated: a site update can take it away for a few minutes. */
export async function patiently(call, tries = 20, wait = 60000) {
  for (let left = tries; ; left--) {
    try { return await call() } catch (error) {
      if (left <= 1) throw error
      say('Trying again in a minute: ' + error.message); await sleep(wait)
    }
  }
}

export async function hashFile(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
export const readJson = async (path, fallback) => {
  try { return JSON.parse(await readFile(path, 'utf8')) }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error }
}
export async function writeJson(path, value) {
  await writeFile(path + '.new', JSON.stringify(value, null, 2) + '\n')
  await rename(path + '.new', path)
}

/** Every string in the archive's manifest, with the keys and neighbours that name it. */
function strings(value, trail = '', found = []) {
  if (typeof value === 'string') found.push([value, trail])
  else if (value && typeof value === 'object') {
    const names = Object.values(value).filter(v => typeof v === 'string' && v.length < 200).join(' ')
    for (const [key, item] of Object.entries(value)) strings(item, trail + '/' + key + ' ' + (typeof item === 'string' ? names : key), found)
  }
  return found
}

/** The ten pictures, each matched by SHA-256 against the archive's own manifest. */
export async function readReferences(archive) {
  const listed = strings(await readJson(join(archive, 'manifest.json')))
  const references = {}
  for (const { id } of ASSETS) {
    const file = join(archive, 'references', id + '.png')
    check(existsSync(file), 'Missing picture: references/' + id + '.png')
    const sha256 = await hashFile(file)
    check(listed.some(([value]) => value.toLowerCase() === sha256), 'Picture does not match the archive manifest: ' + id)
    references[id] = { file, sha256 }
  }
  check(new Set(Object.values(references).map(r => r.sha256)).size === ASSETS.length, 'Two pictures are identical')
  return references
}

const ZIP = 'Kind-Universe-Mesh-Competition.zip'
const SKIP = new Set(['node_modules', '.git', 'appdata', 'windows', 'program files', 'program files (x86)', 'programdata', '$recycle.bin', 'system volume information', 'models', 'steamapps', 'steamlibrary', 'proc', 'sys', 'dev'])

/** The unzipped archive, or else its zip, wherever it was put: nearest folders first. */
export async function findArchive(roots, seconds = 180) {
  const until = Date.now() + seconds * 1000
  let level = [...new Set(roots)], zip = null
  for (let depth = 0; depth < 9 && level.length; depth++) {
    const below = []
    for (const folder of level) {
      if (Date.now() > until) return zip
      const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
      const names = new Set(entries.map(entry => entry.name))
      if (names.has('manifest.json') && names.has('references') && existsSync(join(folder, 'references', 'rubber-duck.png'))) return folder
      const packed = entries.find(entry => entry.isFile() && /^kind-universe-mesh-competition.*\.zip$/i.test(entry.name))
      if (packed) zip ??= join(folder, packed.name)
      for (const entry of entries) if (entry.isDirectory() && !SKIP.has(entry.name.toLowerCase())) below.push(join(folder, entry.name))
    }
    level = below
  }
  return zip
}
/** Where the relay's own settings say the media share is, so its downloads folder can be looked in too. */
export function shareRoots(relayEnv) {
  const found = ['KR_MESH_PRIVATE_DELIVERY_ROOT', 'KR_MEDIA_IMAGES_DIR', 'KR_SHARE_PROBE_PATH']
    .map(key => /^(.*?)[\\/](?:kindrobots|ai)(?:[\\/]|$)/i.exec(String(relayEnv[key] ?? '').trim())?.[1]).filter(Boolean)
  return [...new Set(found)]
}
async function openArchive(given, out, relayEnv) {
  if (given) { check(existsSync(join(given, 'references')), 'No references folder in ' + given); return resolve(given) }
  const unpacked = join(out, 'archive')
  say('Looking for the ten pictures on this PC, which can take a few minutes')
  const drives = platform() === 'win32' ? ['C:\\', 'D:\\', 'E:\\'].filter(existsSync) : []
  if (existsSync(join(unpacked, 'manifest.json'))) return unpacked
  const likely = [homedir(), ...shareRoots(relayEnv)].map(root => join(root, 'downloads', 'mesh'))
  const found = await findArchive(likely, 60) ?? await findArchive([homedir(), ...drives])
  check(found, 'Neither the unzipped folder nor ' + ZIP + ' turned up. Looked in ' + [...likely, homedir(), ...drives].join(', '))
  say((/\.zip$/i.test(found) ? 'Unzipping ' : 'Found them in ') + found)
  await mkdir(unpacked, { recursive: true })
  if (!/\.zip$/i.test(found)) {
    // Kept beside the results, so a share that goes away later cannot stop the run. The manifest goes last: it marks a whole copy.
    await cp(join(found, 'references'), join(unpacked, 'references'), { recursive: true })
    await copyFile(join(found, 'manifest.json'), join(unpacked, 'manifest.json'))
    return unpacked
  }
  // Windows' own tar reads zip files.
  await run(platform() === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'bsdtar', ['-xf', found, '-C', unpacked], { windowsHide: true })
  const inside = await findArchive([unpacked], 20)
  check(inside && !/\.zip$/i.test(inside), basename(found) + ' does not hold the expected pictures')
  return inside
}

/** Only the named mesh settings, from this shell or else from the running relay. */
export function pickSettings(env, relayEnv = {}) {
  return Object.fromEntries(RELAY_KEYS.map(key => [key, String(env[key] || relayEnv[key] || '').trim()]))
}
export async function relayProcess() {
  try {
    const { stdout } = await run('pm2', ['jlist'], { shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024, windowsHide: true })
    const list = JSON.parse(stdout.slice(stdout.search(/\[\s*(\{|\])/)))
    const env = list.find(p => p.name === 'kr-relay')?.pm2_env
    return env ? { ...env.env, ...env } : {}
  } catch { return {} }
}

/** A GLB job's own times, from ComfyUI's history: model load, sampling, decode and export together. */
export function executionTimes(entry) {
  const at = name => entry?.status?.messages?.find(m => m[0] === name)?.[1]?.timestamp
  const start = at('execution_start'), end = at('execution_success') ?? at('execution_error')
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? { startedAt: new Date(start).toISOString(), ms: end - start } : null
}

/** Whole-card readings while the job runs; other programs on the card count too. */
export function gpuMeter(read, now = Date.now) {
  let peak = null, joules = 0, last = null, samples = 0
  return {
    async sample() {
      const got = await read().catch(() => null)
      if (!got) { last = null; return }
      samples++
      peak = Math.max(peak ?? 0, got.usedMiB)
      const at = now()
      if (last && Number.isFinite(got.watts) && at - last.at < 15000) joules += (got.watts + last.watts) / 2 * (at - last.at) / 1000
      last = Number.isFinite(got.watts) ? { at, watts: got.watts } : null
    },
    result: () => ({ peakVramMiB: peak, cardWattHours: samples > 1 ? Math.round(joules / 36) / 100 : null, samples }),
  }
}
async function readCard() {
  const { stdout } = await run('nvidia-smi', ['--query-gpu=memory.used,power.draw', '--format=csv,noheader,nounits'], { timeout: 5000, windowsHide: true })
  const [usedMiB, watts] = stdout.trim().split('\n')[0].split(',').map(Number)
  check(Number.isFinite(usedMiB), 'No card reading')
  return { usedMiB, watts }
}

export function api(token, fetcher = fetch) {
  return async (path, body, timeout = 60000) => {
    const response = await fetcher(ORIGIN + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const result = await response.json().catch(() => null)
    check(response.ok && result?.success === true, 'Kind Robots answered ' + response.status + ' on ' + path)
    return result.data
  }
}

/** Private, unlisted copies in Kind Robots, one each; `known` holds those already made. */
export async function registerReferences(references, known, call, save) {
  for (const { id, prompt } of ASSETS) {
    if (known[id]) { check(known[id].sha256 === references[id].sha256, 'Picture changed since it was registered: ' + id); continue }
    const image = await call('/api/art/image', {
      imageData: (await readFile(references[id].file)).toString('base64'), fileType: 'png',
      fileName: 'mesh-comparison-' + id + '.png', promptString: prompt, isPublic: false, isMature: false,
    }, 180000)
    check(Number.isSafeInteger(image?.id) && image.isPublic === false, 'Picture was not registered privately: ' + id)
    known[id] = { artImageId: image.id, sha256: references[id].sha256 }
    await save()
    say('Registered ' + id + ' as private picture ' + image.id)
  }
  return known
}

async function checkpointFile(profile, comfy, given) {
  const name = { 'mv-turbo': '3D/hunyuan3d-dit-v2-mv-turbo.safetensors', 'v2.1': '3D/hunyuan_3d_v2.1.safetensors' }[profile]
  const paths = await fetch(comfy + '/internal/folder_paths', { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null).catch(() => null)
  const roots = [given, ...(paths?.checkpoints ?? []), 'D:/comfy/comfy-fast/models/checkpoints'].filter(Boolean)
  const file = roots.map(root => join(root, ...name.split('/'))).find(existsSync)
  check(file, 'Cannot find the model file ' + name + '. Add --checkpoints FOLDER')
  return file
}

function blender(executable, args) {
  return new Promise(done => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => CHILD_ENV.includes(key.toUpperCase())))
    const child = spawn(executable, args, { env, stdio: 'ignore', windowsHide: true, timeout: 600000 })
    child.on('error', () => done(-1)); child.on('close', code => done(code ?? -1))
  })
}
/** The relay's own Blender pass, straight from the raw model to the runtime budget. */
async function makeRuntime(raw, folder, limit, settings) {
  const report = join(folder, 'runtime-report.json'), made = join(folder, 'optimized.glb'), runtime = join(folder, 'runtime.glb')
  const started = Date.now()
  const code = await blender(settings.blender, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
    '--python', settings.probe, '--', raw, report, made, String(limit)])
  const metrics = await readJson(report, null)
  const ms = Date.now() - started
  if (code !== 0 || !metrics || metrics.rejected) return { runtime: null, metrics, ms, refused: metrics?.rejected ?? 'blender-exit-' + code }
  if (existsSync(made)) await rename(made, runtime)
  else await copyFile(raw, runtime)
  return { runtime, metrics, ms, refused: null }
}

async function stagedReference(settings, attempt) {
  const receipt = await readJson(join(settings.staging, attempt, 'receipt.json'), null)
  if (receipt) return receipt.referenceSha256
  const names = await readdir(join(settings.input, 'kr-mesh', attempt)).catch(() => [])
  return names.map(name => /^reference-([a-f0-9]{64})\./.exec(name)?.[1]).find(Boolean) ?? null
}

async function leaseReleased(path, attempt) {
  for (let i = 0; i < 40; i++) {
    const held = await readJson(path + '.mesh.json', {}).catch(() => ({ attemptId: attempt }))
    if (held.attemptId !== attempt) return true
    await sleep(3000)
  }
  return false
}

/** Watches one job to its end. Only a finished job is ever recorded. */
export async function follow(call, jobId, submittedAt) {
  const meter = gpuMeter(readCard)
  let ran = null, shown = '', warned = 0
  while (true) {
    const data = await call('/api/art/queue/' + jobId).catch(error => { say('Waiting for Kind Robots: ' + error.message); return null })
    const job = data?.job
    if (job) {
      const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload
      const stage = job.status === 'RUNNING' ? payload?.meshProgress?.stage ?? 'claimed' : ''
      if (job.status === 'RUNNING') ran ??= Date.now()
      const line = job.status.toLowerCase() + (stage ? ', ' + stage : '')
      if (line !== shown) { say('Job ' + jobId + ': ' + line); shown = line }
      if (stage === 'blocked' && Date.now() - warned > 600000) {
        warned = Date.now()
        say('The relay has paused this job and art is waiting behind it. "pm2 restart kr-relay" lets it try again.')
      }
      if (TERMINAL.includes(job.status)) return { job, payload, queueMs: ran ? ran - submittedAt : null, card: meter.result() }
    }
    for (let i = 0; i < 5; i++) { if (ran) await meter.sample(); await sleep(3000) }
  }
}

async function observe(manifest, next, outcome, settings) {
  const { job, payload, queueMs, card } = outcome
  const attempt = 'artjob-' + job.id + '-attempt-' + job.attempts
  const staged = await stagedReference(settings, attempt)
  check(staged, 'Job ' + job.id + ' ended as ' + job.status + ' before it read its picture, so there is nothing to record. Cancelled jobs need a new --suite name')
  const journal = await readJson(join(settings.journal, attempt + '.prompt.json'), null)
  const history = journal && await fetch(settings.comfy + '/history/' + journal.promptId, { signal: AbortSignal.timeout(30000) }).then(r => r.json()).catch(() => null)
  const times = journal && executionTimes(history?.[journal.promptId])
  const folder = join(settings.out, 'evidence', next.asset + '--' + next.model)
  await mkdir(folder, { recursive: true })
  const raw = join(settings.staging, attempt, 'model.glb'), validated = join(settings.staging, attempt, 'validated.glb')
  const success = job.status === 'DONE'
  // A refused model still has raw bytes, worth looking at beside the refusal.
  const pass = existsSync(raw) ? await makeRuntime(raw, folder, BUDGET[next.budget], settings) : null
  if (existsSync(validated)) await copyFile(validated, join(folder, 'master.glb'))
  const validation = await readJson(join(settings.staging, attempt, 'validation.json'), null)
  const observation = {
    provider: 'local', model: next.model, modelRevision: settings.weights[next.model].name, license: LICENSE,
    startedAt: times?.startedAt ?? new Date(job.updatedAt ?? Date.now()).toISOString(),
    settings: {
      seed: manifest.seed, attempt, promptId: journal?.promptId ?? null, startedAtSource: times ? 'comfy-history' : 'job-updated',
      inferenceCovers: 'model load, sampling, decode and export', vramCovers: 'whole card, all programs',
      cardWattHours: card.cardWattHours, cardSamples: card.samples, hostRamMiB: Math.round(totalmem() / 1048576),
      relayValidation: validation?.metrics ?? null, relayFailure: payload?.meshFailure ?? null,
      runtimePass: pass && { metrics: pass.metrics, ms: pass.ms, refused: pass.refused },
    },
    status: success ? 'success' : 'failed', recovered: await leaseReleased(settings.lease, attempt), chargedCents: 0, jobId: job.id,
    checkpointSha256: settings.weights[next.model].sha256, stagedInputSha256: staged,
    measurements: { queueMs, inferenceMs: times?.ms ?? null, textureMs: null, exportMs: null, peakVramMiB: card.peakVramMiB, peakRamMiB: null, cleanupMs: null, questFrameMs: null },
    scores: null, reviewer: null, maxTexturePixels: null, catalog: null,
    ...(success ? {} : { failure: String(job.error || payload?.meshFailure?.reason || job.status).slice(0, 300) }),
  }
  if (success) observation.catalog = (await patiently(() => inspectLocalJob(manifest, next.requestKey, job.id, settings.token))).catalog
  const files = success ? [raw, pass?.runtime ?? undefined, existsSync(validated) ? validated : undefined] : []
  return recordComparison(manifest, next.requestKey, observation, settings.references[next.asset].file, ...files)
}

export function parseArgs(args) {
  const options = { suite: 'ferngrotto-1', seed: 7817, rights: false, check: false }
  const names = { '--archive': 'archive', '--out': 'out', '--suite': 'suite', '--seed': 'seed', '--conductor': 'conductor', '--checkpoints': 'checkpoints' }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--rights-cleared') options.rights = true
    else if (args[i] === '--check') options.check = true
    else { check(names[args[i]] && args[i + 1] && !args[i + 1].startsWith('--'), 'Unknown or empty option: ' + args[i]); options[names[args[i]]] = args[++i] }
  }
  options.seed = Number(options.seed)
  check(options.out, 'Usage: node tools/mesh-comparison-run.mjs --out FOLDER --rights-cleared [--archive FOLDER] [--check]')
  check(options.rights || options.check, 'Add --rights-cleared to say that these ten pictures are yours to use')
  return options
}

/** Everything that could stop the run, looked at before anything is uploaded or queued. */
async function prepare(options) {
  const token = (process.env.KR_API_TOKEN || process.env.KR_RELAY_TOKEN || '').trim()
  check(token, 'KR_API_TOKEN is not set in this window. Open a new PowerShell window and try again')
  const relay = await relayProcess()
  const found = pickSettings(process.env, relay)
  for (const key of RELAY_KEYS.slice(0, 4)) check(found[key], key + ' is not set here or in kr-relay')
  const settings = {
    token, out: resolve(options.out), staging: await realpath(found.KR_MESH_STAGING_ROOT), input: await realpath(found.KR_MESH_INPUT_ROOT),
    journal: await realpath(found.KR_MESH_JOURNAL_ROOT), blender: await realpath(found.KR_MESH_BLENDER_EXECUTABLE),
    lease: found.KR_GPU_LEASE_FILE || join(homedir(), '.kind-robots', 'gpu.lease'), comfy: (found.COMFY_URL || 'http://127.0.0.1:8188').replace(/\/$/, ''),
  }
  const host = new URL(settings.comfy).hostname
  check(['127.0.0.1', 'localhost', '[::1]'].includes(host), 'ComfyUI must be on this PC')
  const homes = [options.conductor && join(options.conductor, 'ops', 'home-server'), relay.pm_cwd, relay.cwd].filter(Boolean)
  settings.probe = homes.map(home => join(home, 'relay_mesh_blender_probe.py')).find(existsSync)
  check(settings.probe, 'Cannot find the relay\'s Blender script. Add --conductor D:\\code\\conductor')
  await api(token)('/api/art/queue/stats?summary=true')
  say('Kind Robots accepts this PC\'s sign-in')
  await mkdir(settings.out, { recursive: true })
  settings.references = await readReferences(await openArchive(options.archive, settings.out, relay))
  say('All ten pictures match the archive manifest')
  const cache = join(settings.out, 'model-files.json'), weights = await readJson(cache, {})
  for (const profile of ['mv-turbo', 'v2.1']) {
    const file = await checkpointFile(profile, settings.comfy, options.checkpoints)
    if (weights[profile]?.file !== file) {
      say('Reading the ' + profile + ' model file, which can take a few minutes')
      weights[profile] = { file, name: file.split(/[\\/]/).at(-1), sha256: await hashFile(file) }
      await writeJson(cache, weights)
    }
  }
  settings.weights = weights
  await readCard().catch(() => say('No NVIDIA readings here, so memory and power stay blank'))
  return settings
}

async function main(args) {
  const options = parseArgs(args)
  const settings = await prepare(options)
  if (options.check) { say('Everything is in place. Nothing was uploaded or queued'); return }
  const call = api(settings.token)
  const at = name => join(settings.out, name)
  const known = await readJson(at('references.json'), {})
  await registerReferences(settings.references, known, call, () => writeJson(at('references.json'), known))
  const manifest = { schemaVersion: 1, suiteId: options.suite, seed: options.seed, cloud: {}, budgetCents: 0,
    references: Object.fromEntries(ASSETS.map(({ id }) => [id, { artImageId: known[id].artImageId, sha256: known[id].sha256, rightsCleared: options.rights }])) }
  const before = await readJson(at('manifest.json'), null)
  check(!before || JSON.stringify(before) === JSON.stringify(manifest), 'This folder already holds a different run. Choose another --out')
  await writeJson(at('manifest.json'), manifest)
  const total = buildComparison(manifest).runs.length
  const receipts = await readJson(at('receipts.json'), []), jobs = await readJson(at('jobs.json'), {})
  while (true) {
    const report = reconcileComparison(manifest, receipts)
    await writeJson(at('report.json'), report)
    check(!report.recoveryRequired, 'The relay still holds the last job. Check kr-relay before going on')
    const next = report.next
    if (!next) break
    const sent = await patiently(() => submitNextLocal(manifest, receipts, settings.token))
    // The same request key returns the same job, so a restart never queues twice.
    jobs[next.requestKey] ??= { jobId: sent.jobId, submittedAt: new Date().toISOString() }
    check(jobs[next.requestKey].jobId === sent.jobId, 'Kind Robots returned a different job for ' + next.requestKey)
    await writeJson(at('jobs.json'), jobs)
    say(`${receipts.length + 1} of ${total}: ${next.asset}, ${next.model}, job ${sent.jobId}`)
    const outcome = await follow(call, sent.jobId, Date.parse(jobs[next.requestKey].submittedAt))
    receipts.push(await observe(manifest, next, outcome, settings))
    await writeJson(at('receipts.json'), receipts)
    say(`${next.asset}, ${next.model}: ${receipts.at(-1).status}`)
  }
  for (const name of ['manifest.json', 'jobs.json', 'receipts.json', 'report.json']) await copyFile(at(name), join(settings.out, 'evidence', name))
  say('All ' + total + ' are done. The results are in ' + join(settings.out, 'evidence'))
}

// pm2 imports the script from its own wrapper, and names it in pm_exec_path.
const started = [process.argv[1], process.env.pm_exec_path].filter(Boolean).map(path => pathToFileURL(resolve(path)).href.toLowerCase())
if (started.includes(import.meta.url.toLowerCase())) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Stopped: ' + error.message + '\nNothing is lost; the same command carries on from here.')
    process.exitCode = 1
  })
}
