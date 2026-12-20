// The Serendipity test walkthrough, as Kind Robots stores it: the owner's
// answer for each step (an append-only log there; the newest per step here)
// and the one step the owner is on, which the Serendipity page follows. The
// Holodeck owns the script; Kind Robots owns the answers. This module only
// validates what crosses between them, strictly, in both directions.
export const WALKTHROUGH_ID = 'serendipity-unlocks'

/** The Serendipity page's own panel keys. */
export const WALK_PANELS = ['chat', 'voices', 'media', 'video', 'settings', 'queue', 'commands', 'feed', 'effects', 'art', 'operations'] as const
export type WalkPanel = typeof WALK_PANELS[number]
export const WALK_VERDICTS = ['pass', 'problem', 'skip'] as const
export type WalkVerdict = typeof WALK_VERDICTS[number]
export type WalkDevice = 'xr' | 'desktop'
export type WalkMode = 'standard' | 'mature'

export type WalkAnswerInput = {
  walkthrough: typeof WALKTHROUGH_ID; scriptVersion: number; stepId: string; title: string
  verdict: WalkVerdict; choice: string | null; note: string | null; device: WalkDevice; build: string
}
export type WalkAnswer = Omit<WalkAnswerInput, 'walkthrough'> & { answeredAt: string }
export type WalkStageInput = { walkthrough: typeof WALKTHROUGH_ID; stepId: null } | {
  walkthrough: typeof WALKTHROUGH_ID; stepId: string; title: string; instruction: string
  panel: WalkPanel | null; mode: WalkMode | null; voice: boolean
}
export type WalkStage = { stepId: string; title: string; instruction: string; panel: WalkPanel | null; mode: WalkMode | null; voice: boolean; at: string }
export type WalkState = { walkthrough: typeof WALKTHROUGH_ID; version: 1; answers: WalkAnswer[]; stage: WalkStage | null }
export type WalkReport = { number: number; url: string }

const STEP_ID = /^[a-z][a-z0-9-]{0,63}$/
const BUILD = /^[A-Za-z0-9._-]{1,40}$/
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u
const UNSAFE_NOTE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u

function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)))
    throw Error('Invalid walkthrough data')
  return value as Record<string, unknown>
}
function line(value: unknown, limit: number): string {
  if (typeof value !== 'string') throw Error('Invalid walkthrough text')
  const text = value.trim()
  if (!text || text.length > limit || UNSAFE.test(text)) throw Error('Invalid walkthrough text')
  return text
}
function note(value: unknown): string | null {
  if (value === null) return null
  if (typeof value !== 'string') throw Error('Invalid walkthrough note')
  const text = value.replace(/\r\n?/g, '\n').trim()
  if (!text || text.length > 500 || UNSAFE_NOTE.test(text)) throw Error('Invalid walkthrough note')
  return text
}
function step(value: unknown): string {
  if (typeof value !== 'string' || !STEP_ID.test(value)) throw Error('Invalid walkthrough step')
  return value
}
function version(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > 9999) throw Error('Invalid walkthrough version')
  return value
}
function when(value: unknown): string {
  if (typeof value !== 'string' || value.length > 40 || !Number.isFinite(Date.parse(value))) throw Error('Invalid walkthrough time')
  return value
}
const verdict = (value: unknown): WalkVerdict => {
  if (!(WALK_VERDICTS as readonly unknown[]).includes(value)) throw Error('Invalid walkthrough verdict')
  return value as WalkVerdict
}
const device = (value: unknown): WalkDevice => {
  if (value !== 'xr' && value !== 'desktop') throw Error('Invalid walkthrough device')
  return value
}
const build = (value: unknown): string => {
  if (typeof value !== 'string' || !BUILD.test(value)) throw Error('Invalid walkthrough build')
  return value
}
const panel = (value: unknown): WalkPanel | null => {
  if (value !== null && !(WALK_PANELS as readonly unknown[]).includes(value)) throw Error('Invalid walkthrough panel')
  return value as WalkPanel | null
}
const mode = (value: unknown): WalkMode | null => {
  if (value !== null && value !== 'standard' && value !== 'mature') throw Error('Invalid walkthrough mode')
  return value
}

/** One tap, on its way to Kind Robots. */
export function parseWalkAnswerInput(value: unknown): WalkAnswerInput {
  const row = exact(value, ['walkthrough', 'scriptVersion', 'stepId', 'title', 'verdict', 'choice', 'note', 'device', 'build'])
  if (row.walkthrough !== WALKTHROUGH_ID) throw Error('Unknown walkthrough')
  return { walkthrough: WALKTHROUGH_ID, scriptVersion: version(row.scriptVersion), stepId: step(row.stepId), title: line(row.title, 120),
    verdict: verdict(row.verdict), choice: row.choice === null ? null : line(row.choice, 80), note: note(row.note),
    device: device(row.device), build: build(row.build) }
}
/** Kind Robots' receipt for a saved answer. */
export function parseWalkAnswer(value: unknown): WalkAnswer {
  const row = exact(value, ['stepId', 'scriptVersion', 'title', 'verdict', 'choice', 'note', 'device', 'build', 'answeredAt'])
  return { stepId: step(row.stepId), scriptVersion: version(row.scriptVersion), title: line(row.title, 160), verdict: verdict(row.verdict),
    choice: row.choice === null ? null : line(row.choice, 120), note: note(row.note), device: device(row.device),
    build: build(row.build), answeredAt: when(row.answeredAt) }
}
/** The step the owner is on and what it needs on the Serendipity page, or a clear. */
export function parseWalkStageInput(value: unknown): WalkStageInput {
  if (value && typeof value === 'object' && !Array.isArray(value) && (value as Record<string, unknown>).stepId === null) {
    if (exact(value, ['walkthrough', 'stepId']).walkthrough !== WALKTHROUGH_ID) throw Error('Unknown walkthrough')
    return { walkthrough: WALKTHROUGH_ID, stepId: null }
  }
  const row = exact(value, ['walkthrough', 'stepId', 'title', 'instruction', 'panel', 'mode', 'voice'])
  if (row.walkthrough !== WALKTHROUGH_ID) throw Error('Unknown walkthrough')
  if (typeof row.voice !== 'boolean') throw Error('Invalid walkthrough stage')
  return { walkthrough: WALKTHROUGH_ID, stepId: step(row.stepId), title: line(row.title, 120), instruction: line(row.instruction, 300),
    panel: panel(row.panel), mode: mode(row.mode), voice: row.voice }
}
export function parseWalkStage(value: unknown): WalkStage | null {
  if (value === null) return null
  const row = exact(value, ['stepId', 'title', 'instruction', 'panel', 'mode', 'voice', 'at'])
  if (typeof row.voice !== 'boolean') throw Error('Invalid walkthrough stage')
  return { stepId: step(row.stepId), title: line(row.title, 120), instruction: line(row.instruction, 300),
    panel: panel(row.panel), mode: mode(row.mode), voice: row.voice, at: when(row.at) }
}
/** The owner's newest answer per step, each step once. */
export function parseWalkState(value: unknown): WalkState {
  const row = exact(value, ['walkthrough', 'version', 'answers', 'stage'])
  if (row.walkthrough !== WALKTHROUGH_ID || row.version !== 1 || !Array.isArray(row.answers) || row.answers.length > 200)
    throw Error('Invalid walkthrough state')
  const answers = row.answers.map(parseWalkAnswer)
  if (new Set(answers.map(answer => answer.stepId)).size !== answers.length) throw Error('Invalid walkthrough state')
  return { walkthrough: WALKTHROUGH_ID, version: 1, answers, stage: parseWalkStage(row.stage) }
}
export function parseWalkTotal(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > 500) throw Error('Invalid walkthrough total')
  return value
}
/** The results issue Kind Robots filed: only ever on its own repository. */
export function parseWalkReport(value: unknown): WalkReport {
  const row = exact(value, ['number', 'url'])
  if (typeof row.number !== 'number' || !Number.isSafeInteger(row.number) || row.number < 1 ||
      typeof row.url !== 'string' || row.url !== 'https://github.com/silasfelinus/kind_robots/issues/' + row.number)
    throw Error('Invalid walkthrough report')
  return { number: row.number, url: row.url }
}
