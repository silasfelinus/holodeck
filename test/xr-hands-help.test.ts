import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handCurl } from '../apps/client/src/handPose.ts'
import { helpLines } from '../apps/client/src/xrHelpLines.ts'
import { describeBuild } from '../apps/client/src/buildStamp.ts'

test('in the sea the card says how one swims and what hands do, and is no longer than elsewhere', () => {
  const base = { build: 'b', stale: false, room: null, walk: 'left' as const, controllers: { left: true, right: true }, teleport: { left: false, right: true } }, said = (more: object) => helpLines({ ...base, ...more }).map(l => l.text)
  const sea = said({ sea: true }), bare = said({ sea: true, bare: true })
  assert.match(sea.join('\n'), /Hold A: swim up/); assert.match(sea.join('\n'), /Left stick: swim the way you look/); assert.match(sea.join('\n'), /seashell for music/)
  assert.match(sea.join('\n'), /Double tap L3 or R3: tablet in that hand/)
  assert.doesNotMatch(bare.join('\n'), /Hold A|Trigger|B or Y/); assert.match(bare.join('\n'), /left hand: swim/)
  assert.ok(sea.length <= said({}).length && bare.length <= said({ bare: true }).length + 1); for (const line of [...sea, ...bare]) assert.ok(line.length <= 88, line)
})
test('fingers rest slightly bent and curl with trigger and squeeze', () => {
  const rest = handCurl(undefined)
  assert.ok(rest.index > 0 && rest.index < 0.3 && rest.grip === rest.index)
  const fist = handCurl([{ value: 1 }, { value: 1 }, undefined, { touched: true }])
  assert.ok(fist.index > 1.2 && fist.grip > 1.2 && fist.thumb > 0.5)
  const half = handCurl([{ value: 0.5 }, { pressed: true }])
  assert.ok(half.index > rest.index && half.index < fist.index)
  assert.equal(half.grip, fist.grip, 'a pressed squeeze with no value counts as full')
  assert.equal(handCurl([{ value: Number.NaN }]).index, rest.index)
  assert.equal(handCurl([{ value: 7 }]).index, fist.index, 'values are clamped')
})

test('help card names the controls, the room and what is running', () => {
  const lines = helpLines({ build: 'build abc1234', stale: true, room: null, controllers: { left: true, right: false }, teleport: { left: true, right: false } })
  const text = lines.map(l => l.text).join('\n')
  assert.match(text, /Double tap L3 or R3: the tablet, in that hand/)
  assert.match(text, /Hold B or Y: talk/)
  assert.match(text, /Grip: take the tablet across, turn a comic by its edge/)
  assert.match(text, /Left X: play or pause · twice: next/)
  assert.match(text, /teleport/)
  assert.match(text, /Looks > Station/)
  assert.match(text, /Not in a room yet/)
  assert.match(text, /controllers L yes R no · teleport L yes R no/)
  assert.equal(lines.at(-1)?.tone, 'warn')
  // The card is 640 pixels high, and draws a title in 70, a line in 46 and small print in 40, from 70 down.
  assert.ok(lines.slice(0, -1).reduce((y, l) => y + (l.tone === 'title' ? 70 : l.tone === 'body' ? 46 : 40), 70) <= 630)
  assert.match(helpLines({ build: 'b', stale: false, room: 'Holodeck Media', controllers: { left: true, right: true }, teleport: { left: true, right: true } }).map(l => l.text).join(' '), /Room: Holodeck Media/)
})

test('build stamp spots a server that has not restarted since the pull', () => {
  const started = { sha: 'aaaaaaa', date: '2026-12-19T01:00:00Z' }
  assert.deepEqual(describeBuild(started), { sha: 'aaaaaaa', date: started.date, stale: false, note: 'build aaaaaaa' })
  assert.equal(describeBuild(started, { sha: 'aaaaaaa', date: started.date }).stale, false)
  const moved = describeBuild(started, { sha: 'bbbbbbb', date: '2026-12-19T04:00:00Z' })
  assert.equal(moved.stale, true)
  assert.match(moved.note, /build bbbbbbb · server started on aaaaaaa, rerun holodeck-up/)
  const bundled = describeBuild(started, { sha: 'bbbbbbb' }, true)
  assert.equal(bundled.sha, started.sha)
  assert.equal(bundled.stale, true)
  assert.equal(describeBuild(started, { sha: '<script>' }).sha, 'aaaaaaa', 'only a commit hash is shown')
})

test('Slime City help names each controller role and never shows the X media prompt', () => {
  const text = helpLines({ build: 'test', stale: false, room: null, powers: true, controllers: { left: true, right: true }, teleport: { left: false, right: false } }).map(l => l.text).join('\n')
  for (const phrase of ['Double tap L3 or R3', 'Right trigger: attack', 'left trigger: utility', 'X: powers menu', 'tap B: big power', 'grip: movement power']) assert.ok(text.includes(phrase), phrase)
  assert.doesNotMatch(text, /play or pause/)
})
