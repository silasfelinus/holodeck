import assert from 'node:assert/strict'
import test from 'node:test'
import { Walkthrough, WalkTransportError, isWalkAction, walkActionAt, WALK_BUTTONS, WALK_ENTRY, WALK_RETRY_MS } from '../apps/client/src/walkthrough.ts'
import type { WalkTransport } from '../apps/client/src/walkthrough.ts'
import { WalkthroughClient } from '../apps/client/src/walkthroughClient.ts'
import { WALK_LINE, WALK_LINES, WALK_SCRIPT_VERSION, WALK_STEPS, wrapWalkText } from '../apps/client/src/walkthroughScript.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { parseWalkAnswerInput, parseWalkReport, parseWalkStageInput, parseWalkState, WALK_PANELS, WALKTHROUGH_ID } from '../packages/scene-protocol/walkthrough.ts'
import type { WalkAnswer, WalkAnswerInput, WalkStageInput } from '../packages/scene-protocol/walkthrough.ts'

const settle = () => new Promise(resolve => setImmediate(resolve))
const settleMicrotasks = async () => { for (let turn = 0; turn < 10; turn++) await Promise.resolve() }
const input = (over: Partial<WalkAnswerInput> = {}): WalkAnswerInput => ({ walkthrough: WALKTHROUGH_ID, scriptVersion: 1, stepId: 'room-joined',
  title: 'Signed in and in your room', verdict: 'pass', choice: null, note: null, device: 'xr', build: 'abc1234', ...over })

test('every step fits the tablet and names only what Kind Robots accepts', () => {
  assert.ok(WALK_STEPS.length >= 20)
  assert.equal(new Set(WALK_STEPS.map(step => step.id)).size, WALK_STEPS.length, 'step ids are unique')
  for (const step of WALK_STEPS) {
    assert.ok(step.title.length <= 44, step.id + ' title fits one tablet line')
    assert.ok(step.ask.length <= 56 && step.ask.endsWith('?'), step.id + ' asks one short question')
    const lines = wrapWalkText(step.text)
    assert.ok(lines.length <= WALK_LINES && lines.every(line => line.length <= WALK_LINE), step.id + ' text fits ' + WALK_LINES + ' lines, has ' + lines.length)
    assert.ok(step.problems.every(reason => reason.length <= 40), step.id + ' reasons fit a tablet row')
    if (step.go) assert.ok(step.go.label.length <= 18, step.id + ' stage button label fits')
    if (step.page?.panel) assert.ok((WALK_PANELS as readonly string[]).includes(step.page.panel))
    // What the walkthrough sends for this step passes the same validation Kind Robots applies.
    parseWalkAnswerInput(input({ stepId: step.id, title: step.title, verdict: 'problem', choice: step.problems[0] }))
    parseWalkStageInput({ walkthrough: WALKTHROUGH_ID, stepId: step.id, title: step.title, instruction: step.text,
      panel: step.page?.panel ?? null, mode: step.page?.mode ?? null, voice: step.page?.voice === true })
  }
  assert.ok(WALK_STEPS.some(step => step.page?.mode === 'mature'), 'a step puts Sabrina on the stage')
})

test('walkthrough data is strict in both directions', () => {
  assert.throws(() => parseWalkAnswerInput({ ...input(), extra: 1 }))
  assert.throws(() => parseWalkAnswerInput(input({ verdict: 'maybe' as never })))
  assert.throws(() => parseWalkAnswerInput(input({ stepId: 'Bad Step' })))
  assert.throws(() => parseWalkAnswerInput(input({ note: 'x'.repeat(501) })))
  assert.throws(() => parseWalkAnswerInput(input({ build: 'has space' })))
  assert.equal(parseWalkAnswerInput(input({ note: ' two\r\nlines ' })).note, 'two\nlines')
  assert.deepEqual(parseWalkStageInput({ walkthrough: WALKTHROUGH_ID, stepId: null }), { walkthrough: WALKTHROUGH_ID, stepId: null })
  assert.throws(() => parseWalkStageInput({ walkthrough: WALKTHROUGH_ID, stepId: 'a', title: 'T', instruction: 'I', panel: 'admin', mode: null, voice: false }))
  const answer = { stepId: 'room-joined', scriptVersion: 1, title: 'T', verdict: 'pass', choice: null, note: null, device: 'xr', build: 'abc', answeredAt: '2026-12-20T05:00:00.000Z' }
  assert.equal(parseWalkState({ walkthrough: WALKTHROUGH_ID, version: 1, answers: [answer], stage: null }).answers.length, 1)
  assert.throws(() => parseWalkState({ walkthrough: WALKTHROUGH_ID, version: 1, answers: [answer, answer], stage: null }), 'one newest answer per step')
  assert.throws(() => parseWalkState({ walkthrough: 'other', version: 1, answers: [], stage: null }))
  assert.deepEqual(parseWalkReport({ number: 12, url: 'https://github.com/silasfelinus/kind_robots/issues/12' }).number, 12)
  assert.throws(() => parseWalkReport({ number: 12, url: 'https://example.test/issues/12' }), 'only the Kind Robots repository')
})

function harness(saved: WalkAnswer[] = []) {
  const sent: WalkAnswerInput[] = []
  const stages: (string | null)[] = []
  const went: string[] = []
  let reports = 0
  let failing = false
  let live = true
  let clock = 1000
  const transport: WalkTransport = {
    available: () => live,
    load: async () => ({ walkthrough: WALKTHROUGH_ID, version: 1, answers: saved, stage: null }),
    answer: async answer => {
      if (failing) throw new WalkTransportError('unavailable')
      sent.push(answer)
      return { stepId: answer.stepId, scriptVersion: answer.scriptVersion, title: answer.title, verdict: answer.verdict, choice: answer.choice,
        note: answer.note, device: answer.device, build: answer.build, answeredAt: '2026-12-20T05:00:00.000Z' }
    },
    stage: async (stage: WalkStageInput) => { stages.push(stage.stepId); return null },
    report: async () => { reports++; return { number: 7, url: 'https://github.com/silasfelinus/kind_robots/issues/7' } },
  }
  const walk = new Walkthrough(transport, { build: () => 'abc1234', device: () => 'xr', go: go => went.push(go.label), now: () => clock })
  return { walk, sent, stages, went, reports: () => reports, fail(value: boolean) { failing = value }, offline(value: boolean) { live = !value }, tick(ms: number) { clock += ms } }
}

test('each press saves at once, moves on, and tells the Serendipity page the new step', async () => {
  const h = harness()
  assert.equal(h.walk.view().available, false)
  await h.walk.refresh()
  assert.equal(h.walk.view().available, true)
  assert.deepEqual(h.stages, [], 'the page is not told anything until the owner opens the walkthrough')
  h.walk.open()
  await settle()
  assert.deepEqual(h.stages, [WALK_STEPS[0]!.id])
  h.walk.activate('walk-pass')
  await settle()
  assert.deepEqual(h.sent.map(answer => [answer.stepId, answer.verdict, answer.device, answer.scriptVersion]), [[WALK_STEPS[0]!.id, 'pass', 'xr', WALK_SCRIPT_VERSION]])
  assert.equal(h.walk.view().index, 1)
  assert.deepEqual(h.stages, [WALK_STEPS[0]!.id, WALK_STEPS[1]!.id])
  h.walk.activate('walk-problem')
  assert.equal(h.walk.view().screen, 'reasons')
  h.walk.activate('walk-reason-1')
  await settle()
  assert.equal(h.sent[1]!.verdict, 'problem')
  assert.equal(h.sent[1]!.choice, WALK_STEPS[1]!.problems[1])
  assert.deepEqual(h.walk.view().counts, { pass: 1, problem: 1, skip: 0, left: WALK_STEPS.length - 2 })
  assert.deepEqual(h.walk.view().problems, [{ title: WALK_STEPS[1]!.title, choice: WALK_STEPS[1]!.problems[1] }])
  h.walk.activate('walk-back')
  h.walk.activate('walk-skip')
  await settle()
  assert.equal(h.sent.at(-1)!.verdict, 'skip', 'an answer can be changed; Kind Robots keeps both')
  assert.deepEqual(h.walk.view().counts, { pass: 1, problem: 0, skip: 1, left: WALK_STEPS.length - 2 })
})

test('set the stage resends the step and acts inside the Holodeck only where the step has something to open', async () => {
  const h = harness()
  await h.walk.refresh()
  h.walk.open()
  await settle()
  h.walk.activate('walk-go')
  await settle()
  assert.deepEqual(h.went, [], 'the first step has nothing to open')
  h.walk.activate('walk-next')
  await settle()
  h.walk.activate('walk-go')
  await settle()
  assert.deepEqual(h.went, [WALK_STEPS[1]!.go!.label])
  assert.deepEqual(h.stages, [WALK_STEPS[0]!.id, WALK_STEPS[0]!.id, WALK_STEPS[1]!.id, WALK_STEPS[1]!.id], 'an unchanged step is sent again only on request')
})

test('an answer that could not be saved stays queued and goes out on the next press', async () => {
  const h = harness()
  await h.walk.refresh()
  h.fail(true)
  h.walk.activate('walk-pass')
  await settle()
  assert.equal(h.walk.view().unsent, 1)
  assert.match(h.walk.view().message, /Not saved yet/)
  h.fail(false)
  h.walk.activate('walk-back')
  await settle()
  assert.equal(h.walk.view().unsent, 0)
  assert.equal(h.walk.view().answer?.saved, true)
  assert.equal(h.sent.length, 1)
})

test('it reopens at the first unanswered step and ignores answers to an older script', async () => {
  const answered = (stepId: string, scriptVersion = WALK_SCRIPT_VERSION): WalkAnswer => ({ stepId, scriptVersion, title: 'T', verdict: 'pass', choice: null,
    note: null, device: 'desktop', build: 'abc', answeredAt: '2026-12-20T05:00:00.000Z' })
  const h = harness([answered(WALK_STEPS[0]!.id), answered(WALK_STEPS[1]!.id), answered(WALK_STEPS[2]!.id, WALK_SCRIPT_VERSION + 1)])
  await h.walk.refresh()
  assert.equal(h.walk.view().index, 2)
  assert.equal(h.walk.view().counts.pass, 2)
  const done = harness(WALK_STEPS.map(step => answered(step.id)))
  await done.walk.refresh()
  assert.equal(done.walk.view().screen, 'results')
  done.walk.reset()
  assert.equal(done.walk.view().available, false)
  assert.equal(done.walk.view().counts.left, WALK_STEPS.length)
})

test('sending results to the agents takes two presses and never happens with nothing answered', async () => {
  const h = harness()
  await h.walk.refresh()
  h.walk.activate('walk-results')
  h.walk.activate('walk-send')
  await settle()
  assert.equal(h.reports(), 0, 'nothing answered yet')
  h.walk.activate('walk-steps')
  h.walk.activate('walk-pass')
  await settle()
  h.walk.activate('walk-results')
  h.walk.activate('walk-send')
  await settle()
  assert.equal(h.reports(), 0)
  assert.equal(h.walk.view().sendArmed, true)
  h.tick(11000)
  assert.equal(h.walk.view().sendArmed, false, 'the first press expires')
  h.walk.activate('walk-send')
  await settle()
  assert.equal(h.reports(), 0)
  h.walk.activate('walk-send')
  await settle()
  assert.equal(h.reports(), 1)
  assert.equal(h.walk.view().report?.number, 7)
})

test('an account that is not the owner never gets the walkthrough', async () => {
  const transport: WalkTransport = { available: () => true, load: async () => { throw new WalkTransportError('forbidden') },
    answer: async () => { throw Error('no write') }, stage: async () => { throw Error('no write') }, report: async () => { throw Error('no write') } }
  const walk = new Walkthrough(transport, { build: () => 'abc', device: () => 'desktop', go: () => {} })
  await walk.refresh()
  assert.equal(walk.view().status, 'denied')
  walk.activate('walk-pass')
  assert.equal(walk.view().answer, null)
})

test('the tablet offers the walkthrough only to the owner, on its own page', () => {
  const entry = [WALK_ENTRY.x + 10, WALK_ENTRY.y + 10] as const
  assert.equal(tabletActionAt('comfort', ...entry), null, 'the title is not a button for anyone else')
  assert.equal(tabletActionAt('comfort', ...entry, false, false, false, 'step'), 'walkthrough')
  const pass = WALK_BUTTONS.step['walk-pass']!
  assert.equal(tabletActionAt('walkthrough', pass.x + 5, pass.y + 5, false, false, false, 'step'), 'walk-pass')
  assert.equal(tabletActionAt('walkthrough', pass.x + 5, pass.y + 5), null)
  assert.equal(tabletActionAt('walkthrough', 40, 100, false, false, false, 'step'), 'comfort', 'the tabs still work')
  assert.equal(walkActionAt('reasons', 100, 390), 'walk-reason-3')
  assert.equal(walkActionAt('results', 500, 400), 'walk-send')
  assert.equal(walkActionAt('step', 400, 300), null, 'no action over the step text')
  assert.ok(isWalkAction('walk-reason-2') && !isWalkAction('walk-reason-4') && !isWalkAction('comfort'))
})

test('the transport talks only to the room service account route and maps a refusal', async () => {
  const calls: { url: string; body: any }[] = []
  let status = 200
  const client = new WalkthroughClient(() => ({ origin: 'https://room.test', bearer: 'a.b.1', current: () => true }), async (url, init) => {
    const body = JSON.parse(String(init?.body))
    calls.push({ url: String(url), body })
    if (status !== 200) return Response.json({ error: 'forbidden' }, { status })
    if (body.action === 'load') return Response.json({ walkthrough: WALKTHROUGH_ID, version: 1, answers: [], stage: null })
    if (body.action === 'stage') return Response.json({ stage: null })
    return Response.json({ number: 3, url: 'https://github.com/silasfelinus/kind_robots/issues/3' })
  })
  assert.deepEqual((await client.load()).answers, [])
  assert.equal(await client.stage({ walkthrough: WALKTHROUGH_ID, stepId: null }), null)
  assert.equal((await client.report(26)).number, 3)
  assert.ok(calls.every(call => call.url === 'https://room.test/account/walkthrough'))
  assert.deepEqual(calls.map(call => call.body.action), ['load', 'stage', 'report'])
  status = 403
  await assert.rejects(client.load(), (error: unknown) => error instanceof WalkTransportError && error.code === 'forbidden')
  // A page server that does not forward the path, or an older room service, is told apart from Kind Robots not answering.
  status = 404
  await assert.rejects(client.load(), (error: unknown) => error instanceof WalkTransportError && error.code === 'unavailable' && error.fault === 'route')
  status = 503
  await assert.rejects(client.load(), (error: unknown) => error instanceof WalkTransportError && error.fault === 'service')
  const page = new WalkthroughClient(() => ({ origin: 'https://room.test', bearer: 'a.b.1', current: () => true }),
    async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }))
  await assert.rejects(page.load(), (error: unknown) => error instanceof WalkTransportError && error.fault === 'route')
})

test('a load that fails says why and is tried again by itself', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let loads = 0, healthy = false
  const transport: WalkTransport = { available: () => true,
    load: async () => {
      loads++
      if (!healthy) throw new WalkTransportError('unavailable', 'route')
      return { walkthrough: WALKTHROUGH_ID, version: 1, answers: [], stage: null }
    },
    answer: async () => { throw Error('no write') }, stage: async () => null, report: async () => { throw Error('no write') } }
  const walk = new Walkthrough(transport, { build: () => 'abc', device: () => 'xr', go: () => {} })
  await walk.refresh()
  assert.deepEqual([walk.view().status, walk.view().fault, walk.view().available], ['unavailable', 'route', false])
  t.mock.timers.tick(WALK_RETRY_MS[0])
  await settleMicrotasks()
  assert.equal(loads, 2, 'the first retry ran')
  healthy = true
  t.mock.timers.tick(WALK_RETRY_MS[1])
  await settleMicrotasks()
  assert.deepEqual([loads, walk.view().status, walk.view().fault], [3, 'ready', null])
  t.mock.timers.tick(WALK_RETRY_MS[2] * 4)
  await settleMicrotasks()
  assert.equal(loads, 3, 'nothing is retried once it has loaded')

  // Leaving the room cancels a waiting retry, and the tries are bounded.
  healthy = false
  walk.reset()
  await walk.refresh()
  walk.reset()
  t.mock.timers.tick(WALK_RETRY_MS[2] * 4)
  await settleMicrotasks()
  assert.equal(loads, 4, 'no retry after a reset')
  await walk.refresh()
  for (const wait of WALK_RETRY_MS) { t.mock.timers.tick(wait); await settleMicrotasks() }
  t.mock.timers.tick(WALK_RETRY_MS[2] * 4)
  await settleMicrotasks()
  assert.equal(loads, 5 + WALK_RETRY_MS.length, 'three retries, then it waits for the next connect or press')
})

test('the Kind Robots adapter uses four fixed walkthrough routes and distrusts a mismatched receipt', async () => {
  const seen: string[] = []
  let stepId = 'room-joined'
  const adapter = kindRobotsAdapter('https://kr.example.test', async (url, init) => {
    const path = new URL(String(url)).pathname
    seen.push((init?.method ?? 'GET') + ' ' + path)
    if (path.endsWith('/answers')) {
      const body = JSON.parse(String(init?.body))
      return Response.json({ success: true, data: { stepId, scriptVersion: body.scriptVersion, title: body.title, verdict: body.verdict, choice: body.choice,
        note: body.note, device: body.device, build: body.build, answeredAt: '2026-12-20T05:00:00.000Z' } })
    }
    if (path.endsWith('/stage')) return Response.json({ success: true, data: null })
    if (path.endsWith('/report')) return Response.json({ success: true, data: { number: 5, url: 'https://github.com/silasfelinus/kind_robots/issues/5' } })
    return Response.json({ success: true, data: { walkthrough: WALKTHROUGH_ID, version: 1, answers: [], stage: null } })
  })
  assert.deepEqual((await adapter.walkthrough!('a.b.1')).answers, [])
  assert.equal((await adapter.saveWalkthroughAnswer!('a.b.1', input())).verdict, 'pass')
  assert.equal(await adapter.setWalkthroughStage!('a.b.1', { walkthrough: WALKTHROUGH_ID, stepId: null }), null)
  assert.equal((await adapter.sendWalkthroughReport!('a.b.1', 26)).number, 5)
  assert.deepEqual(seen, ['GET /api/holodeck/walkthrough', 'POST /api/holodeck/walkthrough/answers', 'PUT /api/holodeck/walkthrough/stage', 'POST /api/holodeck/walkthrough/report'])
  stepId = 'another-step'
  await assert.rejects(adapter.saveWalkthroughAnswer!('a.b.1', input()), /unavailable/)
  await assert.rejects(adapter.walkthrough!('not-a-jwt'), /forbidden/)
  await assert.rejects(adapter.saveWalkthroughAnswer!('a.b.1', { ...input(), verdict: 'maybe' as never }), /invalid/)
})
