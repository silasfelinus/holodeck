// The colours of the Resonance Engine (Conductor resonance-worlds t-007): a
// palette for each world, chords mixed into one light, and a look for every
// song. Whether they please an eye is for a person to say; here they are
// measured: apart, in order, repeatable, and never a flash.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FLOWER_TRIANGLES, WORLD_PALETTE_LABELS, PITCHES, ResonanceEngine, SILENCE, SteadyColor, WORLD_PALETTES, WorldColor, colorGap, drawFlower, flowerMesh, hueOf, luminance,
  mixColors, noteColor, noteShape, noteSize, restColor, songNotes, songOutline, strongest, worldHue, PITCH_HUES,
} from '../packages/resonance/index.ts'
import type { PaletteId, Resonance, Rgb } from '../packages/resonance/index.ts'
import { PIECES, RATE, carefulAt, perform, play, quickAt, silence } from './fixtures/music.ts'

const palettes = Object.keys(WORLD_PALETTES) as PaletteId[]
const twelve = Array.from({ length: PITCHES }, (_, pitch) => pitch)

test('in every world the twelve notes look different, low or high, and stay in the chart\'s order', () => {
  assert.deepEqual(Object.keys(WORLD_PALETTE_LABELS), palettes)
  for (const id of palettes) {
    const palette = WORLD_PALETTES[id]
    for (const octave of [0.1, 0.5, 0.9]) for (const a of twelve) for (const b of twelve) if (a < b) {
      const gap = colorGap(noteColor(a, palette, octave), noteColor(b, palette, octave))
      assert.ok(gap > 0.05, id + ' ' + a + ' and ' + b + ' at ' + octave + ': ' + gap)
    }
    let around = 0
    for (const i of twelve) { const step = (worldHue(PITCH_HUES[(i + 1) % 12]!, palette) - worldHue(PITCH_HUES[i]!, palette) + 360) % 360; assert.ok(step > 0 && step < 180); around += step }
    assert.ok(Math.abs(around - 360) < 1e-6, 'once round')
  }
  // Each world is its own place: the same note is another colour in each.
  for (const a of palettes) for (const b of palettes) if (a < b) assert.ok(twelve.reduce((sum, i) => sum + colorGap(noteColor(i, WORLD_PALETTES[a]), noteColor(i, WORLD_PALETTES[b])), 0) / 12 > 0.05, a + ' and ' + b)
})

test('higher notes are brighter and finer, and every note has a shape of its own', () => {
  for (const id of palettes) for (const pitch of twelve) {
    const [low, middle, high] = [0, 0.5, 1].map(octave => luminance(noteColor(pitch, WORLD_PALETTES[id], octave)))
    assert.ok(low! < middle! && middle! < high!, id + ' ' + pitch)
  }
  assert.ok(noteSize(0) === 2 && noteSize(0.5) === 1 && noteSize(1) === 0.5)
  assert.equal(new Set(twelve.map(pitch => noteShape(pitch).turn)).size, 12)
  assert.equal(new Set(twelve.map(pitch => noteShape(pitch).points + String(noteShape(pitch).round))).size, 12)
  assert.deepEqual(noteShape(-1), noteShape(11))
})

test('a chord\'s colours mix into one that leans to its strongest note and does not go grey', () => {
  const palette = WORLD_PALETTES.rainbow, chord = (pitches: number[], shares: number[]) => pitches.map((pitch, i) => ({ color: noteColor(pitch, palette), share: shares[i]! }))
  for (const a of twelve) {
    const alone = mixColors(chord([a], [1]))!, fifth = mixColors(chord([a, (a + 7) % 12], [0.7, 0.3]))!
    assert.ok(colorGap(alone, noteColor(a, palette)) < 0.01, 'one note is itself')
    assert.ok(colorGap(fifth, noteColor(a, palette)) < colorGap(fifth, noteColor((a + 7) % 12, palette)), 'nearer its root')
    const triad = mixColors(chord([a, (a + 4) % 12, (a + 7) % 12], [0.5, 0.25, 0.25]))!
    assert.ok(Math.max(...triad) - Math.min(...triad) > 0.12, 'a triad on ' + a + ' keeps a colour: ' + triad.map(v => v.toFixed(2)))
  }
  assert.equal(mixColors([]), null)
  assert.equal(mixColors([{ color: [1, 0, 0], share: 0 }]), null)
  for (const hue of [0, 95, 240, 330]) assert.ok(Math.abs(hueOf(worldRgb(hue)) - hue) < 1e-6)
})
const worldRgb = (hue: number): Rgb => { const f = (n: number) => { const k = (n + hue / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)) }; return [f(5), f(3), f(1)] }

const FPS = 72
/** The engine over some sound; `each` sees every frame. */
function listen(samples: Float32Array, seconds: number, each: (sound: Resonance, t: number) => void, { engine = new ResonanceEngine(), fps = 10, startMs = 0, piece = 'a' } = {}) {
  let sound = SILENCE
  for (let f = 0; f < seconds * fps; f++) {
    const t = f * 1000 / fps, end = Math.round(t * RATE / 1000)
    sound = engine.update({ quick: quickAt(samples, end), careful: carefulAt(samples, end), sampleRate: RATE, nowMs: startMs + t, position: t / 1000, piece })
    each(sound, t)
  }
  return sound
}

test('the voices of a world hold the notes of the chord, and rest in the world\'s own colour without music', () => {
  const samples = silence(6), color = new WorldColor('abyssal'), rest = restColor(WORLD_PALETTES.abyssal)
  for (const midi of [48, 60, 64, 67]) play(samples, midi, 0, 3)
  for (const midi of [53, 65, 69, 72]) play(samples, midi, 3, 6)
  assert.ok(colorGap(color.mix, rest) < 1e-6)
  const held: string[] = []
  listen(samples, 6, (sound, t) => {
    color.update(sound, 1000 / 20)
    if (t === 2800 || t === 5800) held.push(color.voices.map(v => v.pitch).sort((a, b) => a! - b!).join())
    if (t === 5800) {
      for (const voice of color.voices) assert.ok(colorGap(voice.color, color.note(voice.pitch!)) < 0.03)
      assert.ok(Math.abs(color.voices.reduce((sum, v) => sum + v.share, 0) - 1) < 0.05 && color.amount > 0.8)
      assert.ok(color.notes[5]! > 0.4 && color.notes[1]! < 0.1)
    }
  }, { fps: 20 })
  assert.deepEqual(held, ['0,4,7', '0,5,9'], 'C, then F')
  for (let i = 0; i < 1200; i++) color.update(SILENCE, 1000 / FPS)
  assert.ok(colorGap(color.mix, rest) < 0.02 && color.amount < 0.01 && color.look.sure < 0.01)
  // Reduced effects: the same, whatever plays.
  for (let i = 0; i < 1200; i++) color.update({ ...SILENCE, active: 1, noteSure: 1, signatureSure: 1, chroma: new Float32Array(12).fill(1), signature: new Float32Array(12).fill(1 / 12) }, 1000 / FPS, false)
  assert.ok(colorGap(color.mix, rest) < 0.02 && color.look.sure < 0.01)
})

/** Pairs of opposing changes inside each second, as WCAG 2.2 counts flashes: light by a tenth where the darker side is under 0.8, or a saturated red coming and going. */
function mostFlashes(frames: readonly Rgb[]) {
  const lin = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  const turns = (values: number[], step: number, counts: (low: number, high: number) => boolean) => {
    const out: number[] = []
    let low = 0, high = 0, way = 0
    for (let i = 1; i < values.length; i++) {
      if (values[i]! < values[low]!) low = i
      if (values[i]! > values[high]!) high = i
      if (way <= 0 && values[i]! - values[low]! >= step) { if (counts(low, i)) out.push(i); way = 1; high = i; low = i }
      else if (way >= 0 && values[high]! - values[i]! >= step) { if (counts(i, high)) out.push(i); way = -1; low = i; high = i }
      if (way > 0) low = values[i]! < values[low]! ? i : high > low ? high : low
      if (way < 0) high = values[i]! > values[high]! ? i : low > high ? low : high
    }
    return out
  }
  const light = frames.map(luminance), red = frames.map(([r, g, b]) => Math.max(0, lin(r) - lin(g) - lin(b)) * 320)
  const saturated = (i: number) => { const [r, g, b] = frames[i]!.map(lin); return r! / (r! + g! + b! + 1e-9) >= 0.8 }
  const most = (at: number[]) => Math.floor(Math.max(0, ...at.map(t => at.filter(x => x >= t && x < t + FPS).length)) / 2)
  return Math.max(most(turns(light, 0.1, low => light[low]! < 0.8)), most(turns(red, 20, (low, high) => saturated(low) || saturated(high))))
}

test('no colour of a world can flash, whatever is played', () => {
  // The measure itself: red and cyan five times a second is five flashes.
  assert.ok(mostFlashes(Array.from({ length: FPS * 3 }, (_, i) => Math.floor(i / FPS * 10) % 2 ? [1, 0, 0] : [0, 1, 1])) >= 4)
  let seed = 5
  const random = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32 }
  for (const id of palettes) for (const every of [1, 4, 7, 12, 25]) {
    const color = new WorldColor(id), seen: Rgb[][] = Array.from({ length: 7 }, () => [])
    const sound = { ...SILENCE, active: 1, calm: 0, chroma: new Float32Array(12), signature: new Float32Array(12) }
    for (let i = 0; i < FPS * 8; i++) {
      // Other notes, another song and another height as often as every frame.
      if (i % every === 0) {
        sound.chroma.fill(0); sound.signature.fill(0)
        for (let n = 0; n < 3; n++) { sound.chroma[Math.floor(random() * 12)] = 0.4 + 0.6 * random(); sound.signature[Math.floor(random() * 12)] = random() }
        sound.noteSure = random() < 0.2 ? 0 : 1; sound.signatureSure = random(); sound.height = random()
      }
      color.update(sound, 1000 / FPS)
      ;[color.mix, ...color.voices.map(v => v.color), ...color.look.colors].forEach((rgb, k) => seen[k]!.push([...rgb]))
    }
    for (const frames of seen) assert.ok(mostFlashes(frames) <= 3, id + ' every ' + every + ': ' + mostFlashes(frames))
  }
  // A colour told to go back and forth on every frame.
  const steady = new SteadyColor([1, 0, 0]), frames: Rgb[] = []
  for (let i = 0; i < FPS * 6; i++) frames.push([...steady.update(i % 2 ? [1, 0, 0] : [0, 1, 1], 1000 / FPS, 60)])
  assert.ok(mostFlashes(frames) <= 3)
})

test('a trill does not make one note\'s own light flicker', () => {
  const color = new WorldColor(), sound = { ...SILENCE, active: 1, noteSure: 1, chroma: new Float32Array(12) }, light: Rgb[] = []
  for (let i = 0; i < FPS * 6; i++) {
    const on = Math.floor(i / FPS * 14) % 2
    sound.chroma[0] = on; sound.chroma[2] = 1 - on
    color.update(sound, 1000 / FPS)
    if (i > FPS) light.push([color.notes[0]!, color.notes[0]!, color.notes[0]!])
  }
  assert.ok(mostFlashes(light) <= 3, 'flashes: ' + mostFlashes(light))
})

test('fifteen pieces each have a look of their own, the same whenever they are played', () => {
  const seconds = 24
  const hear = (id: string, volume: number, fps: number) => {
    let look = new Float32Array(12)
    const engine = new ResonanceEngine()
    look = listen(perform(id, seconds, 0, volume).samples, seconds, () => {}, { engine, fps, piece: id }).signature.slice()
    const most = look[strongest(look)!]!
    return look.map(v => v / most)
  }
  const apart = (a: Float32Array, b: Float32Array) => Math.hypot(...a.map((v, i) => v - b[i]!))
  const looks = PIECES.map(({ id }) => hear(id, 1, 9))
  assert.ok(looks.length >= 10)
  let nearest = Infinity
  for (let a = 0; a < looks.length; a++) for (let b = 0; b < a; b++) nearest = Math.min(nearest, apart(looks[a]!, looks[b]!))
  // Played again at a third of the volume and another frame rate.
  for (const at of [1, 3, 5, 8, 9, 13]) {
    const again = hear(PIECES[at]!.id, 0.3, 11)
    assert.ok(apart(again, looks[at]!) < nearest / 2, PIECES[at]!.title + ': ' + apart(again, looks[at]!) + ' beside ' + nearest)
  }
  assert.ok(nearest > 0.3, 'the two most alike: ' + nearest)
})

test('a piece heard before opens in its own colours', () => {
  const engine = new ResonanceEngine(), one = perform('ode', 8).samples, two = perform('saints', 4).samples
  const first = listen(one, 8, () => {}, { engine, piece: 'one' }), look = first.signature.slice(), sure = first.signatureSure
  assert.ok(sure > 0.3)
  const other = listen(two, 4, () => {}, { engine, piece: 'two', startMs: 8000 })
  assert.ok(other.signature[6]! < 0.05, 'nothing of the first is left in the second')
  const back = listen(one, 0.4, () => {}, { engine, piece: 'one', startMs: 12000 })
  assert.ok(back.signatureSure >= sure * 0.95 && back.signature.every((v, i) => Math.abs(v - look[i]!) < 0.05))
})

test('two notes nearly as strong do not change places all the time', () => {
  const look = new Float32Array(12); look[0] = 0.3; look[7] = 0.31; look[4] = 0.1
  assert.deepEqual(songNotes(look), [7, 0, 4])
  assert.deepEqual(songNotes(look, [0, 7, 4]), [0, 7, 4], 'held')
  look[7] = 0.45
  assert.deepEqual(songNotes(look, [0, 7, 4]), [7, 0, 4])
  assert.deepEqual(songNotes(new Float32Array(12)), [null, null, null])
  const one = new Float32Array(12); one[5] = 1
  assert.deepEqual(songNotes(one), [5, 5, 5], 'a song of one note')
})

test('the flower shows the song by its outline and the chord by its bright petals', () => {
  const petals = new Float32Array(12); petals[0] = 1; petals[7] = 0.6
  assert.equal(songOutline({ petals, sure: 0 }, 77), 1, 'a plain ring until the song is known')
  assert.ok(songOutline({ petals, sure: 1 }, 0) > songOutline({ petals, sure: 1 }, 210) && songOutline({ petals, sure: 1 }, 210) > songOutline({ petals, sure: 1 }, 100) + 0.2)
  assert.ok(Math.abs(songOutline({ petals, sure: 1 }, 359.99) - songOutline({ petals, sure: 1 }, 0)) < 1e-3)
  const color = new WorldColor(), sound = { ...SILENCE, active: 1, noteSure: 1, signatureSure: 1, chroma: new Float32Array(12), signature: petals }
  sound.chroma[7] = 1
  for (let i = 0; i < 600; i++) color.update(sound, 1000 / FPS)
  const mesh = flowerMesh()
  drawFlower(mesh, color)
  assert.equal(mesh.indices.length / 3, FLOWER_TRIANGLES)
  assert.ok(mesh.positions.every(Number.isFinite) && mesh.colors.every(v => v >= 0 && v <= 1) && Math.max(...mesh.indices) < mesh.positions.length / 3)
  let far = 0, bright = 0
  for (let i = 1; i < mesh.positions.length / 3; i += 2) {
    const reach = (k: number) => Math.hypot(mesh.positions[k * 3]!, mesh.positions[k * 3 + 2]!)
    if (reach(i) > reach(far)) far = i
    if (mesh.colors[i * 4 + 3]! > mesh.colors[bright * 4 + 3]! + 1e-6) bright = i
  }
  const hour = (i: number) => Math.round(((Math.atan2(mesh.positions[i * 3]!, mesh.positions[i * 3 + 2]!) * 6 / Math.PI) + 12) % 12) % 12
  assert.equal(hour(far), 0, 'the longest petal is C')
  assert.equal(hour(bright), 7, 'the brightest is G')
})
