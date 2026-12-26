import assert from 'node:assert/strict'
import test from 'node:test'
import { Answer, BODY, Bag, Dice, MACHINE, Offstage, Orchestra, PaperDesk, Shelf, TOON, apart, chord, cook, fetchKit, idOf, lateness, leadOf, limit, loudness, db, noteOf, originOf, originsOf, peak, pitchOf, portrait, rung, snap, unpack } from '../packages/organic-orchestra/index.ts'
import type { KitFile, Layer, Recipe } from '../packages/organic-orchestra/index.ts'
import { KITCHEN } from '../packages/alien-midwife/kitchen.ts'
import { VOICES } from '../packages/alien-midwife/voices.ts'

const ALL: readonly Recipe[] = [...KITCHEN, ...BODY, ...MACHINE, ...TOON, ...VOICES]
const EDGE = (n: number) => [...new Set([0, 1, n >> 1, n - 1])].filter(t => t >= 0 && t < n)

test('the library is hundreds of sounds of every kind, each with a place it came from', () => {
  const origins = ALL.flatMap(r => Array.from({ length: r.takes }, (_, t) => originOf(r, t)))
  assert.ok(origins.length > 1000, `${origins.length} takes`); assert.equal(new Set(origins.map(o => o.id)).size, origins.length); assert.equal(new Set(origins.map(o => o.seed)).size, origins.length)
  for (const kind of ['organic', 'mechanical', 'cartoon', 'voice', 'instrument']) assert.ok(origins.filter(o => o.kind === kind).length >= 50, kind)
  for (const family of ['heart', 'bubble', 'stretch', 'drip', 'breath', 'gut', 'machine', 'baby', 'mother', 'dennis', 'smash']) assert.ok(origins.filter(o => o.family === family).length >= 20, family)
})
test('every sound is clean, even, and the same every time it is made', () => {
  for (const r of ALL) for (const t of EDGE(r.takes)) {
    const { samples: x, id } = cook(r, t); assert.ok(x.length > 200, `${id} is hardly there`); assert.ok(x.every(Number.isFinite), `${id} is not a sound`)
    assert.ok(peak(x) <= 0.93, `${id} clips at ${peak(x)}`); const l = db(loudness(x)); assert.ok(l > -19 && l < -15, `${id} is ${l.toFixed(1)} dB`); assert.ok(Math.abs(x[0]!) < 0.02 && Math.abs(x[x.length - 1]!) < 0.05, `${id} clicks`)
  }
  for (const r of ALL.filter((_, i) => i % 9 === 0)) assert.deepEqual(cook(r, r.takes - 1).samples, cook(r, r.takes - 1).samples, r.id)
})
test('what is tuned is in tune', () => {
  // Slides, squeals and thumps are tuned the way a drum is: near enough, and nobody can prove it.
  const loose = new Set(['suck', 'ooze', 'creak', 'twang', 'boing', 'grind', 'remix', 'vacuum', 'puff', 'tube-pop', 'dad-inflate', 'zap-low', 'zap-mid', 'zap-high', 'buzz-pad', 'babies-all', 'timpani', 'horn-bulb', 'gloop', 'drip', 'drop-far', 'blup', 'bonk', 'growl-long', 'encourage', 'parp'])
  let checked = 0
  for (const r of ALL.filter(r => r.tuned && !loose.has(r.id) && !/^(squeaker|burbler|clacker|accordion)-|-taunt$/.test(r.id))) for (const t of EDGE(r.takes)) { const take = cook(r, t), heard = pitchOf(take.samples, 0.12, 0.7, 24, 3000); if (heard.sure < 0.5) continue; checked++; const off = ((noteOf(heard.f) - take.note!) % 12 + 18) % 12 - 6; assert.ok(Math.abs(off) < 0.45 || Math.abs(Math.abs(off) - 5) < 0.3 && take.note! < -20, `${take.id} should be ${take.note} and is ${off.toFixed(2)} off`) }
  assert.ok(checked > 60, `${checked}`)
})
test('two takes of one thing are two different things', () => { let same = 0, pairs = 0; for (const r of ALL.filter(r => r.takes > 3)) { const p = [0, 1, 2, 3].map(t => portrait(cook(r, t).samples)); for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { pairs++; if (apart(p[i]!, p[j]!) < 0.004) same++ } } assert.ok(same / pairs < 0.02, `${same} of ${pairs} pairs are alike`) })

const small = () => { const s = new Shelf([BODY, MACHINE, TOON], { share: 0.1 }); s.makeAll(); return s }
const shelf = small()
const ear = { at: [0, 1.6, 0] as [number, number, number], ahead: [0, 0, 1] as [number, number, number] }
const run = <S>(o: Orchestra<S>, desk: PaperDesk, state: S, seconds: number, each?: () => void) => { for (const end = desk.now + seconds; desk.now < end; desk.now += 1 / 60) { each?.(); o.update(state, ear, 1 / 60) } }

test('a bag deals everything before anything twice', () => { const b = new Bag(new Dice(3)); let last = -1; for (let r = 0; r < 20; r++) { const got = new Set<number>(); for (let i = 0; i < 5; i++) { const n = b.draw(5); assert.notEqual(n, last); last = n; got.add(n) } assert.equal(got.size >= 4, true) } })
test('chords and scales', () => { assert.equal(snap(1, chord(0)), 0); assert.equal(snap(6, chord(0)), 7); assert.deepEqual([0, 1, 2, 3].map(i => rung(chord(0), 0, i)), [0, 4, 7, 12]); assert.equal(rung(chord(9, 'min'), -5, 0), -3) })
test('the score keeps time, and what waits for the beat lands on one', () => {
  const desk = new PaperDesk(), at: number[] = [], layer: Layer<null> = { id: 'pulse', want: () => 1, in: 0.01, step: (m, play) => { if (m.k % 4 === 0) { at.push(m.at); play('lub') } } }, o = new Orchestra<null>(shelf, desk, { layers: [layer], direct: () => ({ name: 'x', tempo: 120, heat: 1, chords: [chord(0)] }) })
  run(o, desk, null, 6); for (let i = 6; i < at.length; i++) assert.ok(Math.abs(at[i]! - at[i - 1]! - 0.5) < 0.004, `${at[i]! - at[i - 1]!}`)
  const m = o.moment('beat'); assert.ok(m >= desk.now && m < desk.now + 0.52); assert.ok(at.some(a => Math.abs((m - a) / 0.5 - Math.round((m - a) / 0.5)) < 0.02))
  assert.equal(o.moment('now'), desk.now)
})
test('a hush is a hush, and the music comes back by itself', () => {
  const desk = new PaperDesk(), layer: Layer<null> = { id: 'l', want: () => 1, in: 0.01, step: (_, play) => play('drip') }, o = new Orchestra<null>(shelf, desk, { layers: [layer], direct: () => ({ name: 'x', tempo: 120, heat: 1, chords: [chord(0)] }) })
  run(o, desk, null, 3); const from = desk.now; o.hush(1.5); run(o, desk, null, 4); assert.equal(desk.heard.filter(v => v.at > from + 0.2 && v.at < from + 1.5).length, 0); assert.ok(desk.heard.some(v => v.at > from + 1.6 && v.at < from + 2.4))
  const { left } = desk.mix(from + 0.5, from + 1.4); assert.ok(peak(left) < 0.01, `${peak(left)}`)
})
test('there are only so many seats, and the important ones are never turned away', () => { const desk = new PaperDesk(32000, 12), o = new Orchestra(shelf, desk); for (let i = 0; i < 40; i++) o.play('growl-long', { bus: 'score' }); assert.ok(o.play('ding', { bus: 'clue', note: 4 })); assert.equal(desk.seats.worst, 12); assert.ok(desk.seats.turned >= 28) })
test('left is left, far is quiet, behind and inside are dull', () => {
  const desk = new PaperDesk(), o = new Orchestra(shelf, desk); o.update(undefined, ear, 0.01); const one = (at: [number, number, number], how = {}) => { o.play('lid', { at, ...how }); return desk.heard[desk.heard.length - 1]! }
  const right = one([1, 1.6, 0]), left = one([-1, 1.6, 0]), near = one([0, 1.6, 1]), far = one([0, 1.6, 6]), behind = one([0, 1.6, -1]), inside = one([0, 1.6, 1], { inside: 0.8 }), off = one([0, 1.6, 3], { off: true })
  assert.ok(right.pan > 0.5 && left.pan < -0.5); assert.ok(far.gain < near.gain * 0.6); assert.ok(behind.dull < near.dull); assert.ok(inside.dull < 1500); assert.ok(off.dull < 3500 && off.wet > near.wet + 0.4)
})
test('offstage, one thing at a time, in time, and it stays off stage', () => { const desk = new PaperDesk(), o = new Orchestra<null>(shelf, desk, { layers: [], direct: () => ({ name: 'x', tempo: 120, heat: 1, chords: [chord(0)] }) }), s = new Offstage(o as unknown as Orchestra<never>, [{ id: 'a', tags: ['t'], size: 0.2, beats: [['plate', 0], ['plate', 4]] }, { id: 'b', tags: ['t'], size: 0.9, beats: [['pans', 0]] }], new Dice(1)); o.update(null, ear, 0.01); assert.equal(s.tell('t', [2, 1, 0], { most: 0.5 }), 'a'); assert.equal(s.tell('t', [2, 1, 0]), null); const [p, q] = desk.heard; assert.ok(Math.abs(q!.at - p!.at - 4 * o.sixteenth) < 0.02); assert.ok(p!.dull < 4000) })
test('it answers what it is played, once whoever it was has finished', () => { const a = new Answer(new Dice(5)); [4, 7, 12].forEach((n, i) => a.hear(n, i * 0.4)); assert.equal(a.reply(1, 0.18), null); const r = a.reply(2.2, 0.18)!; assert.ok(r.notes.length >= 3); assert.ok(r.notes.every((n, i) => !i || n.steps > r.notes[i - 1]!.steps)); assert.equal(a.reply(9, 0.18), null) })
test('nothing gets past the stopper', () => { const n = 32000, l = new Float32Array(n), r = new Float32Array(n); for (let i = 0; i < n; i++) l[i] = r[i] = 2.5 * Math.sin(i * 0.05) * (i > 9000 && i < 20000 ? 1 : 0.1); limit(l, r, 32000); assert.ok(peak(l) <= 0.941, `${peak(l)}`) })
test('an old headset keeps a third of it, and still has every sound there is', () => { const s = new Shelf([KITCHEN, BODY, MACHINE, TOON, VOICES], { share: 0.35 }), all = new Shelf([KITCHEN, BODY, MACHINE, TOON, VOICES]); assert.ok(s.list().length < all.list().length * 0.55); for (const r of ALL) assert.ok(s.takesOf(r.id).length >= 1); assert.ok(s.list().includes(idOf('lub', 0))) })

test('a kit is only used whole, and is cut where the list says', async () => {
  const bytes = new Uint8Array([1, 2, 3, 4]), sha256 = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex')
  const list = (over = {}): KitFile => ({ version: 1, file: 'k.mp3', bytes: 4, sha256, click: 0.1, rate: 1000, takes: [{ recipe: 'pan', take: 0, note: 3, at: 200, long: 50, src: ['7'] }], sources: { 7: { title: 'Lid', by: 'someone', license: 'CC0 1.0' } }, ...over }), asked: string[] = []
  const serve = (books: Record<string, KitFile>) => (async (url: string) => { asked.push(url); const at = url.slice(0, url.lastIndexOf('/')), book = books[at]; return !book ? new Response('', { status: 404 }) : url.endsWith('.json') ? Response.json(book) : new Response(bytes) }) as typeof fetch
  assert.ok(await fetchKit(['/a', '/b'], serve({ '/b': list() })), 'the second place will do'); assert.ok(asked.includes('/b/k.mp3'))
  assert.equal(await fetchKit(['/a'], serve({ '/a': list({ sha256: '0'.repeat(64) }) })), null, 'other bytes are refused'); assert.equal(await fetchKit(['/a'], serve({ '/a': list({ file: '../k.mp3' }) })), null, 'so is another place')
  const long = new Float32Array(400).fill(0.01); long[130] = 0.9; assert.equal(lateness(long, 0.1, 1000), 30); assert.equal(lateness(new Float32Array(400), 0.1, 1000), 0)
  const kit = list(), [take] = unpack(kit, long, 1000); assert.equal(take!.samples.length, 50); assert.equal(take!.note, 3); const slow = Float32Array.from({ length: 1000 }, (_, i) => Math.min(1, i / 80) * Math.sin(i)), quick = slow.map((_, i) => Math.sin(i)); assert.ok(leadOf(slow, 1000) > 0.02 && leadOf(slow, 1000) < 0.09); assert.equal(leadOf(quick, 1000), 0)
  assert.match(originsOf(kit)[0]!.from ?? '', /Lid.*someone.*CC0/)
})
