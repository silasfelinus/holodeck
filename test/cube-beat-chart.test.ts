import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeBeat, buildBeatChart } from '../packages/cube-world/beatChart.ts'
const rate = 8000
const fingerprint = 'a'.repeat(64)
function pulses(times: number[], seconds = 8) {
  const pcm = new Float32Array(rate * seconds)
  for (const ms of times) {
    const start = Math.round(ms * rate / 1000)
    for (let i = 0; i < 80 && start + i < pcm.length; i++) pcm[start + i] = (i % 2 ? -1 : 1) * 0.8
  }
  return pcm
}
test('synthetic 120 BPM pulses produce a confident deterministic safe-reach chart', () => {
  const analysis = analyzeBeat(pulses(Array.from({length: 15}, (_, i) => 250 + 500 * i)), rate)
  assert.equal(analysis.bpm, 120)
  assert.equal(analysis.offsetMs, 250)
  assert.equal(analysis.confidence, 1)
  const chart = buildBeatChart(analysis, fingerprint, 42, 'competitive')
  assert.deepEqual(chart, buildBeatChart(analysis, fingerprint, 42, 'competitive'))
  assert.notDeepEqual(chart.notes, buildBeatChart(analysis, fingerprint, 43, 'competitive').notes)
  assert.equal(chart.notes[0]!.timeMs, 250)
  assert.ok(chart.notes.every((n, i) => n.timeMs < chart.durationMs && Math.abs(n.x) <= 0.4 &&
    Math.abs(n.y) <= 0.2 && (i === 0 || n.hand !== chart.notes[i - 1]!.hand)))
  assert.ok(buildBeatChart(analysis, fingerprint, 42, 'relaxed').notes.length < chart.notes.length)
})
test('silence and insufficient onsets never invent a confident beat; manual correction is explicit', () => {
  const analysis = analyzeBeat(new Float32Array(rate * 4), rate)
  assert.equal(analysis.bpm, null)
  assert.equal(analysis.confidence, 0)
  assert.throws(() => buildBeatChart(analysis, fingerprint, 1, 'relaxed'), /Manual/)
  const chart = buildBeatChart(analysis, fingerprint, 1, 'endurance', { bpm: 100, offsetMs: 100 })
  assert.deepEqual(chart.notes.slice(0, 3).map(n => n.timeMs), [100, 700, 1300])
  assert.equal(analyzeBeat(pulses([250, 900, 2200]), rate).bpm, null)
})
test('reject invalid samples, input limits, identity and manual tempo', () => {
  const bad = new Float32Array(rate); bad[rate - 1] = NaN
  assert.throws(() => analyzeBeat(bad, rate), /sample/)
  assert.throws(() => analyzeBeat(new Float32Array(rate), 100), /bounds/)
  assert.throws(() => analyzeBeat(new Float32Array(rate * 180 + 1), rate), /bounds/)
  const analysis = analyzeBeat(new Float32Array(rate), rate)
  assert.throws(() => buildBeatChart(analysis, '../path', 1, 'relaxed', {bpm: 100, offsetMs: 0}), /identity/)
  assert.throws(() => buildBeatChart(analysis, fingerprint, 1, 'relaxed', {bpm: 200, offsetMs: 0}), /Manual/)
  assert.throws(() => buildBeatChart(analysis, fingerprint, 1, 'relaxed', {bpm: 100, offsetMs: 600}), /Manual/)
})
