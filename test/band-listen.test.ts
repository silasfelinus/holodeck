import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StrumFinder, chordIn, isChord, notesIn } from '../packages/band/listen.ts'
import { pluckSamples } from '../packages/band/pluck.ts'
import { degreeChord, midiToHz, ukeShape } from '../packages/band/theory.ts'

const RATE = 48000
/** Strums of a synthesised ukulele, a little out of tune, in a noisy room. */
function played(strums: { at: number; notes: number[]; up?: boolean; loud?: number }[], seconds: number, noise = 0.004, detune = 8) {
  const out = new Float32Array(Math.round(seconds * RATE))
  let seed = 7
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 1073741824 - 1 }
  for (let i = 0; i < out.length; i++) out[i] = random() * noise
  strums.forEach((s, n) => (s.up ? [...s.notes].reverse() : s.notes).forEach((midi, string) => {
    const wave = pluckSamples(midiToHz(midi) * 2 ** (((string * 7) % 3 - 1) * detune / 1200), RATE, 1.5, 0.55, 0.55, midi + n)
    const from = Math.round((s.at + string * 0.012) * RATE)
    // A strum stops what rang before it.
    const until = strums[n + 1] ? Math.round((strums[n + 1]!.at + 0.02) * RATE) : out.length
    for (let i = 0; i < wave.length && from + i < Math.min(out.length, until); i++) out[from + i]! += wave[i]! * 0.12 * (s.loud ?? 1)
  }))
  return out
}
function hear(samples: Float32Array, piece = 1024) {
  const finder = new StrumFinder(RATE), out = []
  for (let i = 0; i < samples.length; i += piece) out.push(...finder.feed(samples.subarray(i, i + piece), Math.min(samples.length, i + piece) / RATE))
  return out
}

test('a strummed ukulele\'s chords are told apart in every key', () => {
  let right = 0, fooled = 0, all = 0
  for (let root = 0; root < 12; root++) for (const mode of ['major', 'minor'] as const) {
    const key = { root, mode }, degrees = [1, 2, 3, 4, 5, 6].map(d => degreeChord(key, d)).filter(c => (c.notes[2]! - c.notes[0]!) % 12 === 7)
    for (const chord of degrees) {
      const [strum] = hear(played([{ at: 0.3, notes: ukeShape(chord).notes }], 0.8))
      assert.ok(strum, 'heard')
      all++
      if (isChord(strum.notes, chord.notes)) right++
      const other = degrees[(degrees.indexOf(chord) + 3) % degrees.length]!
      if (isChord(strum.notes, other.notes)) fooled++
    }
  }
  assert.ok(right / all > 0.97, right + ' of ' + all)
  assert.ok(fooled / all < 0.05, fooled + ' wrong ones let through of ' + all)
})

test('every strum of a pattern is found once, when it was struck, and silence is none', () => {
  const c = ukeShape(degreeChord({ root: 0, mode: 'major' }, 1)).notes, g = ukeShape(degreeChord({ root: 0, mode: 'major' }, 5)).notes
  for (const step of [0.5, 0.3]) for (const noise of [0.0005, 0.006]) {
    const strums = Array.from({ length: 10 }, (_, i) => ({ at: 0.4 + i * step, notes: i % 4 < 2 ? c : g, up: i % 2 === 1, loud: i % 3 ? 0.6 : 1 }))
    const heard = hear(played(strums, 0.4 + 11 * step, noise))
    assert.equal(heard.length, strums.length, step + ' ' + noise + ': ' + heard.map(h => h.at.toFixed(2)))
    heard.forEach((h, i) => {
      assert.ok(Math.abs(h.at - strums[i]!.at) < 0.02, i + ' off by ' + (h.at - strums[i]!.at))
      assert.ok(isChord(h.notes, strums[i]!.notes), i + ' chord')
    })
  }
  assert.deepEqual(hear(played([], 3, 0.006)), [])
  assert.deepEqual(chordIn(notesIn(played([{ at: 0, notes: g }], 0.3).subarray(2000), RATE)), { root: 7, minor: false })
  assert.equal(isChord(new Array(12).fill(0), [0, 4, 7]), false)
})
