// Synthetic, original audio fixtures (click track, silence, sweep) through the
// same spectrum a Web Audio AnalyserNode produces. Timings here are the
// model's own; real headset latency still needs measuring on a Quest 2.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLASH_LEVEL, FlashGuard, MAX_BRIGHTNESS_SWING, MAX_FLASHES_PER_SECOND, PULSE_FFT_SIZE, PULSE_MAX_DB, PULSE_MIN_DB,
  PulseAnalyser, bandLevels, guardedDrive, pulseBrightness } from '../apps/client/src/soundPulse.ts'
import { SILENT_DRIVE } from '../apps/client/src/skyModel.ts'

const RATE = 44100
const FPS = 72

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!] }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = -2 * Math.PI / size
    for (let start = 0; start < n; start += size) for (let k = 0; k < size / 2; k++) {
      const wr = Math.cos(step * k), wi = Math.sin(step * k)
      const a = start + k, b = a + size / 2
      const tr = re[b]! * wr - im[b]! * wi, ti = re[b]! * wi + im[b]! * wr
      re[b] = re[a]! - tr; im[b] = im[a]! - ti; re[a] = re[a]! + tr; im[a] = im[a]! + ti
    }
  }
}
/** Byte spectrum of the window ending at `end`, as AnalyserNode.getByteFrequencyData with no smoothing. */
function spectrumAt(samples: Float32Array, end: number) {
  const n = PULSE_FFT_SIZE
  const re = new Float64Array(n), im = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const s = samples[end - n + i] ?? 0
    const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n)
    re[i] = s * w
  }
  fft(re, im)
  const out = new Uint8Array(n / 2)
  for (let k = 0; k < n / 2; k++) {
    const magnitude = Math.hypot(re[k]!, im[k]!) / n
    const db = 20 * Math.log10(magnitude + 1e-12)
    out[k] = Math.max(0, Math.min(255, Math.round(255 * (db - PULSE_MIN_DB) / (PULSE_MAX_DB - PULSE_MIN_DB))))
  }
  return out
}
function clickTrack(seconds: number, periodMs: number, firstMs = 300) {
  const samples = new Float32Array(Math.round(seconds * RATE))
  const clicks: number[] = []
  for (let at = firstMs; at < seconds * 1000 - 50; at += periodMs) {
    clicks.push(at)
    const start = Math.round(at * RATE / 1000)
    for (let i = 0; i < RATE * 0.09 && start + i < samples.length; i++) {
      const t = i / RATE
      samples[start + i]! += 0.8 * Math.exp(-t * 40) * Math.sin(2 * Math.PI * 62 * t) + 0.15 * Math.exp(-t * 120) * Math.sin(2 * Math.PI * 1800 * t)
    }
  }
  // A quiet bed underneath, so it is not a perfect silence between clicks.
  let seed = 7
  for (let i = 0; i < samples.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; samples[i]! += ((seed / 2 ** 32) - 0.5) * 0.002 }
  return { samples, clicks }
}
function run(samples: Float32Array | null, seconds: number, offsetMs = 0, analyser = new PulseAnalyser(), startMs = 0) {
  const frames: { t: number; state: ReturnType<PulseAnalyser['update']> }[] = []
  for (let f = 0; f * 1000 / FPS < seconds * 1000; f++) {
    const t = f * 1000 / FPS
    const end = Math.round(t * RATE / 1000)
    const spectrum = samples && end >= PULSE_FFT_SIZE ? spectrumAt(samples, end) : samples ? new Uint8Array(PULSE_FFT_SIZE / 2) : null
    frames.push({ t: startMs + t, state: analyser.update({ spectrum, sampleRate: RATE, nowMs: startMs + t, position: t / 1000, offsetMs }) })
  }
  return frames
}
/** Frame times where the pulse rises through half height. */
function pulses(frames: { t: number; state: { beat: number } }[]) {
  const out: number[] = []
  for (let i = 1; i < frames.length; i++) if (frames[i]!.state.beat >= 0.5 && frames[i - 1]!.state.beat < 0.5) out.push(frames[i]!.t)
  return out
}
const nearest = (t: number, list: number[]) => list.reduce((best, x) => Math.abs(x - t) < Math.abs(best - t) ? x : best, Infinity)

test('bands follow where the sound is: a sweep moves from bass to treble', () => {
  const seconds = 6
  const samples = new Float32Array(seconds * RATE)
  let phase = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / RATE
    const hz = 40 * Math.pow(8000 / 40, t / seconds)
    phase += 2 * Math.PI * hz / RATE
    samples[i] = 0.5 * Math.sin(phase)
  }
  const early = bandLevels(spectrumAt(samples, Math.round(0.4 * RATE)), RATE)
  const middle = bandLevels(spectrumAt(samples, Math.round(3.2 * RATE)), RATE)
  const late = bandLevels(spectrumAt(samples, Math.round(5.6 * RATE)), RATE)
  assert.ok(early.bass > early.mid && early.bass > early.treble, JSON.stringify(early))
  assert.ok(middle.mid > middle.treble, JSON.stringify(middle))
  assert.ok(late.treble > late.bass, JSON.stringify(late))
  const frames = run(samples, seconds)
  const at = (s: number) => frames[Math.round(s * FPS)]!.state
  assert.ok(at(0.6).bass > at(0.6).treble)
  assert.ok(at(5.7).treble > at(5.7).bass)
  assert.ok(at(5.7).active > 0.95)
  assert.equal(pulses(frames).length <= 2, true, 'a smooth sweep is not a run of beats')
})

test('silence makes no pulses, and the sky eases back to calm when the sound stops', () => {
  const quiet = run(new Float32Array(4 * RATE), 4)
  assert.equal(pulses(quiet).length, 0)
  assert.ok(quiet.every(f => f.state.active < 0.05 && f.state.beat === 0))
  const { samples } = clickTrack(4, 500)
  const analyser = new PulseAnalyser()
  const playing = run(samples, 4, 0, analyser)
  assert.ok(playing.at(-1)!.state.active > 0.9)
  const stopped = run(null, 5, 0, analyser, 4000)
  const after = (s: number) => stopped[Math.round(s * FPS)]!.state
  assert.ok(after(0.5).active < playing.at(-1)!.state.active, 'eases, does not snap')
  assert.ok(after(0.5).active > 0.4)
  assert.ok(after(4.9).active < 0.05)
  assert.ok(after(4.9).bass < 0.01 && after(4.9).beat < 0.05)
})

test('a click track gives one pulse per click, on time, and finds the tempo', () => {
  const { samples, clicks } = clickTrack(10, 500)
  const frames = run(samples, 10)
  const seen = pulses(frames)
  const steady = seen.filter(t => t > 3000)
  const expected = clicks.filter(t => t > 3000 && t < 9900)
  assert.ok(Math.abs(steady.length - expected.length) <= 1, steady.length + ' pulses for ' + expected.length + ' clicks')
  const errors = steady.map(t => t - nearest(t, clicks))
  assert.ok(errors.every(e => Math.abs(e) < 35), 'within 35 ms of each click in the model: ' + JSON.stringify(errors.map(Math.round)))
  assert.equal(frames.at(-1)!.state.locked, true)
  assert.ok(Math.abs(frames.at(-1)!.state.bpm! - 120) < 2, String(frames.at(-1)!.state.bpm))
  // The first pulses follow detection, before any tempo is known.
  const first = seen.filter(t => t < 2000)
  assert.ok(first.length >= 2 && first.every(t => t - nearest(t, clicks) >= 0 && t - nearest(t, clicks) < 45))
})

test('the manual beat offset moves pulses later, and earlier once the tempo is steady', () => {
  const { samples, clicks } = clickTrack(10, 500)
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const error = (offset: number) => mean(pulses(run(samples, 10, offset)).filter(t => t > 4000).map(t => t - nearest(t, clicks)))
  const base = error(0)
  assert.ok(Math.abs(error(80) - base - 80) < 20, 'later by about 80 ms')
  assert.ok(Math.abs(error(-60) - base + 60) < 20, 'earlier by about 60 ms, by prediction')
})

test('a hard limit of three full-field flashes a second, whatever the music', () => {
  // Eight clicks a second, far faster than the limit.
  const { samples } = clickTrack(6, 125)
  const frames = run(samples, 6)
  const guard = new FlashGuard()
  const guarded = frames.map(f => ({ t: f.t, beat: guard.limit(f.state.beat, f.t) }))
  const rises = (list: { t: number; beat: number }[]) => list.filter((f, i) => i && f.beat >= FLASH_LEVEL && list[i - 1]!.beat < FLASH_LEVEL).map(f => f.t)
  const raw = rises(frames.map(f => ({ t: f.t, beat: f.state.beat })))
  const kept = rises(guarded)
  const worst = (times: number[]) => Math.max(0, ...times.map(t => times.filter(x => x >= t && x < t + 1000).length))
  assert.ok(worst(raw) > MAX_FLASHES_PER_SECOND, 'the fixture really is too fast: ' + worst(raw))
  assert.ok(worst(kept) <= MAX_FLASHES_PER_SECOND, 'flashes in one second: ' + worst(kept))
  // Directly: a beat every 100 ms for three seconds.
  const direct = new FlashGuard()
  let count = 0, above = false
  const times: number[] = []
  for (let t = 0; t < 3000; t += 10) {
    const value = direct.limit((t % 100) < 30 ? 1 : 0, t)
    if (value >= FLASH_LEVEL && !above) { count++; times.push(t) }
    above = value >= FLASH_LEVEL
  }
  assert.ok(worst(times) <= MAX_FLASHES_PER_SECOND && count >= 6)
})

test('brightness swing is capped at every intensity', () => {
  const full = { ...SILENT_DRIVE, beat: 1, energy: 1, active: 1 }
  for (const intensity of [0, 0.25, 0.5, 1, 7, Number.NaN]) {
    const glow = pulseBrightness(full, intensity)
    assert.ok(glow >= 1 && glow <= 1 + MAX_BRIGHTNESS_SWING + 1e-9, intensity + ' -> ' + glow)
  }
  assert.equal(pulseBrightness(full, 0), 1)
  assert.equal(pulseBrightness(SILENT_DRIVE, 1), 1)
  assert.ok(MAX_BRIGHTNESS_SWING <= 0.2)
})

test('a sky that does not react gets no sound at all', () => {
  const { samples } = clickTrack(3, 500)
  const state = run(samples, 3).at(-1)!.state
  const drive = guardedDrive(state, new FlashGuard(), 3000, false)
  assert.deepEqual({ ...drive, position: 0 }, SILENT_DRIVE)
  assert.equal(drive.position, state.position, 'the shared playback position still sets the sky')
  const reacting = guardedDrive(state, new FlashGuard(), 3000, true)
  assert.ok(reacting.active > 0.9)
})
