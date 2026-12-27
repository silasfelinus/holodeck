import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { BUSES, Dice, Offstage, PaperDesk, Shelf, db, limit, loudness, peak, weighted } from '../packages/organic-orchestra/index.ts'
import type { Orchestra } from '../packages/organic-orchestra/index.ts'
import { ACTS, Audition } from '../packages/alien-midwife/audition.ts'
import { CUES, FOLEY } from '../packages/alien-midwife/foley.ts'
import { Game } from '../packages/alien-midwife/game.ts'
import { MISHAPS } from '../packages/alien-midwife/mishaps.ts'
import { LAYERS, SCENES, lungs, wardOf } from '../packages/alien-midwife/score.ts'
import type { Act } from '../packages/alien-midwife/score.ts'
import { BOOKS, Sound } from '../packages/alien-midwife/sound.ts'
import { TOOLS } from '../packages/alien-midwife/tools.ts'
import { Surgeon, Trainee } from '../packages/alien-midwife/trainee.ts'

const shelf = new Shelf(BOOKS, { share: 0.12 }); shelf.makeAll()
const energy = (x: Float32Array) => { let e = 1e-12; for (const v of weighted(x)) e += v * v; return e / x.length }

/** A whole shift, with somebody stopping to think, as heard by nobody. */
function shift(Player: typeof Trainee | typeof Surgeon, think: number, voices = 36) {
  const desk = new PaperDesk(32000, voices), sound = new Sound(null, { shelf, desk }), game = new Game(), player = new Player(game) as Trainee, script = player.follow(), acts: { act: Act; from: number; to: number }[] = [], kids: { at: number; awake: Set<number> }[] = []
  let ended = false, wait = 1, step = game.shift.step, end = 900
  while (desk.now < end) {
    if (game.shift.step !== step && !player.frame.pointer?.down) { step = game.shift.step; wait = step === 'bonk' ? 0.2 : think }
    if (wait > 0) wait -= 1 / 60; else if (!ended && script.next().done) { ended = true; end = desk.now + 9 }
    game.update(1 / 60, player.frame); player.time += 1 / 60; player.hear(); sound.update(game, 1 / 60, player.frame.eyes, player.frame.look)
    const act = sound.ward!.act, last = acts[acts.length - 1]; if (last?.act === act) last.to = desk.now; else acts.push({ act, from: desk.now, to: desk.now }); if (act === 'outbreak') kids.push({ at: desk.now, awake: new Set(sound.ward!.awake.map(b => b.id % 6)) }); desk.now += 1 / 60
  }
  return { desk, sound, game, acts, ended, kids, long: desk.now }
}
const one = shift(Trainee, 5), two = shift(Surgeon, 1, 28)

test('nothing the ward can say goes unanswered', () => {
  const said = new Set<string>(), read = (file: string) => readFileSync(new URL(`../packages/alien-midwife/${file}.ts`, import.meta.url), 'utf8'), game = read('game'), brood = read('brood'), rules = read('shift')
  for (const text of [game, brood]) for (const m of text.matchAll(/say\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) for (const n of (m[1]!.split(/, (?=[a-z[{])/)[0] ?? '').matchAll(/'([a-z]+(?:-[a-z]+)*)'/g)) said.add(n[1]!)
  // What the rules answer with, less the places and the tools they are asked about.
  const act = rules.slice(rules.indexOf('  /** Time goes by'), rules.indexOf('/** A saved shift')); for (const m of act.matchAll(/(?:return|push\(|[?:]|\?\?) ?'([a-z]+(?:-[a-z]+)*)'/g)) said.add(m[1]!)
  for (const not of ['jar', 'jug', 'egg', 'machine', 'mother', 'hatch', 'dennis', 'none', 'left', 'right', 'hand', 'nothing', 'musical', 'giggly', 'rowdy', 'sweet', 'tool', 'loose', 'caught', 'mouse']) said.delete(not)
  for (const step of ['hello', 'open', 'drain', 'wake', 'hold', 'scale', 'brood', 'cradle', 'tune', 'twist', 'tickle', 'punch', 'thief', 'call', 'mallet', 'gather', 'heart', 'spark', 'load', 'levers', 'key', 'pour', 'burp', 'party']) if (!FOLEY[step]) said.delete(step)
  for (const t of TOOLS) said.add('take-' + t); const missing = [...said].filter(n => !FOLEY[n]); assert.deepEqual(missing, []); assert.ok(said.size > 170, `${said.size}`)
  for (const r of [one, two]) { assert.deepEqual([...r.sound.unheard], []); assert.equal(r.sound.orchestra.missed, 0, [...r.sound.orchestra.wanting].join()) }
})
test('every cue, mishap and layer plays something there is a recipe for', () => {
  const game = new Game(), desk = new PaperDesk(32000, 500), sound = new Sound(null, { shelf, desk }), eyes: [number, number, number] = [0, 1.6, 0]
  for (const what of CUES) for (const [much, who] of [[0.3, 1], [1, 8]] as const) { const before = desk.heard.length; desk.now += 5; game.heard.push({ what, at: [0.5, 1, 0.8], much, note: 4, who }); sound.update(game, 1 / 60, eyes, [0, 0, 1]); if (!['nothing', 'junk'].includes(what)) assert.ok(desk.heard.slice(before).some(v => v.bus !== 'score'), `${what} is silent`) }
  const off = new Offstage(sound.orchestra as unknown as Orchestra<never>, MISHAPS, new Dice(2)); for (const g of MISHAPS) for (const [id] of g.beats) assert.ok(shelf.recipes.has(id), `${g.id} wants ${id}`); for (const tag of ['hide', 'riot', 'corridor', 'deep']) for (let i = 0; i < 12; i++) assert.ok(off.tell(tag, [2, 1, 0], { over: true }))
  assert.equal(sound.orchestra.missed, 0, [...sound.orchestra.wanting].join())
})
test('the score goes through all of its scenes, and each one is as busy as it ought to be', () => {
  assert.ok(one.ended && two.ended)
  const order: Act[] = ['orientation', 'examination', 'ladder', 'incubation', 'cradle', 'hatching', 'thief', 'calling', 'outbreak', 'lullaby', 'plumbing', 'loading', 'blending', 'blessing', 'bloat', 'discharge']
  for (const r of [one, two]) { let i = -1; for (const a of order) { const at = r.acts.findIndex((x, k) => k > i && x.act === a); assert.ok(at > i, `${a} after ${r.acts[i]?.act}`); i = at } }
  const busy = (a: Act) => { const of = one.acts.filter(x => x.act === a && x.to - x.from > 1), long = of.reduce((s, x) => s + x.to - x.from, 0); return one.desk.heard.filter(v => v.bus === 'score' && of.some(x => v.at >= x.from && v.at < x.to)).length / long }
  const b = Object.fromEntries(order.map(a => [a, busy(a)])) as Record<Act, number>, told = JSON.stringify(b)
  assert.ok(b.orientation < b.examination, told); assert.ok(b.examination < b.hatching, told); assert.ok(b.hatching < b.outbreak, told); assert.ok(b.lullaby < b.outbreak * 0.5, told); assert.ok(b.plumbing < b.blending, told); assert.ok(b.bloat < b.orientation, told)
  for (const [act, scene] of Object.entries(SCENES)) { const s = scene(wardOf(new Game(), 0, false)); assert.ok(s.tempo > 50 && s.tempo < 210 && s.chords.length, act) } assert.equal(new Set(LAYERS.map(l => l.id)).size, LAYERS.length)
})
test('knock one out, and its part goes with it', () => {
  const parts = one.desk.heard.filter(v => v.why.startsWith('baby ') && v.bus === 'score'), names = ['squeaker', 'burbler', 'honker', 'clacker', 'whistler', 'accordion']; assert.ok(new Set(parts.map(v => v.why)).size === 6)
  for (const r of [one, two]) for (const v of r.desk.heard) { if (!v.why.startsWith('baby ') || v.bus !== 'score') continue; const i = names.indexOf(v.why.slice(5)), now = r.kids.filter(k => Math.abs(k.at - v.at) < 0.6); if (now.length) assert.ok(now.some(k => k.awake.has(i)), `${v.why} at ${v.at.toFixed(1)}, asleep`) }
})
test('one look and everybody stops', () => {
  const g = new Game(), desk = new PaperDesk(), s = new Sound(null, { shelf, desk }), eyes: [number, number, number] = [0, 1.6, 0], go = (t: number) => { for (const end = desk.now + t; desk.now < end; desk.now += 1 / 60) s.update(g, 1 / 60, eyes, [0, 0, 1]) }
  go(8); const from = desk.now; g.heard.push({ what: 'mother-glares', at: [0, 1.2, 1], much: 1 }); go(6); assert.equal(desk.heard.filter(v => v.bus === 'score' && v.at > from + 0.2 && v.at < from + 2.2).length, 0); assert.ok(desk.heard.some(v => v.bus === 'score' && v.at > from + 2.3))
})
test('it is loud enough, never too loud, and never one sound over and over', () => {
  for (const r of [one, two]) {
    const most = r === one ? 36 : 28; assert.ok(r.desk.seats.worst <= most); assert.ok(r.desk.seats.turned < r.desk.heard.length * 0.08, `${r.desk.seats.turned} of ${r.desk.heard.length} turned away`); for (const v of r.desk.heard) { assert.ok(Number.isFinite(v.at + v.rate + v.gain + v.pan + v.dull + v.wet), v.why); assert.ok(v.rate > 0.3 && v.rate < 3.2, `${v.take.id} at ${v.rate.toFixed(2)} for ${v.why}`) }
    const seen = new Map<string, { id: string; at: number }>(); let same = 0, all = 0; for (const v of r.desk.heard) { if (v.take.note !== null || shelf.takesOf(v.take.recipe).length < 2) continue; const l = seen.get(v.take.recipe); all++; if (l && l.id === v.take.id && v.at - l.at < 2) same++; seen.set(v.take.recipe, { id: v.take.id, at: v.at }) } assert.ok(same / all < 0.02, `${same} of ${all}`)
  }
  for (const a of one.acts.filter(x => x.to - x.from > 6 && x.act !== 'bloat')) { const from = a.from + 1, to = Math.min(a.to, from + 8), { left, right } = one.desk.mix(from, to), raw = limit(left, right, 32000), l = 10 * Math.log10(energy(left)); assert.ok(peak(left) < 0.95 && raw < 5, `${a.act} ${raw}`); assert.ok(l > -31 && l < -9, `${a.act} is ${l.toFixed(1)} dB`); void loudness; void db }
})
test('the music leans back for a voice or a crash, and comes forward again', () => {
  const g = new Game(), desk = new PaperDesk(), s = new Sound(null, { shelf, desk }), eyes: [number, number, number] = [0, 1.6, 0], go = (t: number) => { for (const end = desk.now + t; desk.now < end; desk.now += 1 / 60) s.update(g, 1 / 60, eyes, [0, 0, 1]) }, score = () => desk.levels.filter(l => l.bus === 'score').at(-1)?.to ?? 1
  go(6); g.heard.push({ what: 'mother-coos', at: [0, 1.6, 0.8], much: 1 }); go(0.2); assert.ok(score() > 0.4 && score() < 0.8, `${score()}`); go(4); assert.equal(score(), 1)
  for (const a of one.acts.filter(x => x.act === 'outbreak' && x.to - x.from > 6)) { const of = (bus: string) => 10 * Math.log10(energy(one.desk.mix(a.from, a.to, v => v.bus === bus).left)); assert.ok(of('toon') > of('score') - 9, `crashes ${of('toon').toFixed(1)} under music ${of('score').toFixed(1)}`) }
})
test('a puzzle that is a tune can always be heard', () => {
  assert.deepEqual([...BUSES].slice(0, 1), ['clue']); const notes = one.desk.heard.filter(v => v.take.recipe === 'reso'), bad: string[] = []; assert.ok(notes.length >= 14)
  for (const v of notes) { const a = one.desk.mix(v.at + 0.03, v.at + 0.36, x => x.bus === 'clue').left, b = one.desk.mix(v.at + 0.03, v.at + 0.36, x => x.bus !== 'clue').left, over = 10 * Math.log10(energy(a) / energy(b)); if (over < 3) bad.push(`${v.at.toFixed(1)}: ${over.toFixed(1)}`) } assert.deepEqual(bad, [])
})
test('any scene, layer, event or take can be heard by itself', () => {
  const desk = new PaperDesk(), a = new Audition(null, { shelf, desk }), go = (t: number) => { for (const end = desk.now + t; desk.now < end; desk.now += 1 / 60) a.update(1 / 60) }
  for (const act of ACTS) { a.setting = { act, far: 0.6, awake: act === 'outbreak' ? 9 : 0, asleep: act === 'lullaby' ? 5 : 0, bustle: 0.5 }; const from = desk.heard.length; a.start(); go(7); a.stop(); assert.ok(desk.heard.length > from, act) }
  a.setting = { ...a.setting, act: 'examination', awake: 0 }; a.sound.orchestra.solo = 'breathing'; a.start(); go(4); const from = desk.heard.length; go(5); assert.deepEqual([...new Set(desk.heard.slice(from).filter(v => v.bus === 'score').map(v => v.why))], ['breathing'])
  a.cue('baby-smash', 1, 4); a.mishap('piano'); assert.ok(a.take('bonk', 3, { halves: 2, much: 0.5 })); assert.equal(a.sound.shelf.versions('bonk')[3]!.id, 'bonk.4'); assert.equal(a.sound.orchestra.missed, 0)
})

test('they breathe in turns, her first, and the bodies do as the music says', () => {
  const g = new Game(), w = wardOf(g, 9, false), much = (bar: number) => { let mum = 0, dad = 0; for (let p = 0; p < 1; p += 0.02) { const l = lungs(w, bar + p); mum = Math.max(mum, l.mumPuff); dad = Math.max(dad, l.dadPuff) } return [mum, dad] as const }
  for (const act of ['orientation', 'examination', 'outbreak', 'bloat'] as Act[]) for (let b = 0; b < 4; b += 0.05) { const l = lungs({ ...w, act }, b); for (const v of [l.mum, l.dad]) assert.ok(v >= -0.6 && v <= 1.01, `${act} ${v}`) }
  assert.ok(much(0)[0] > 0.3 && much(0)[1] === 0, 'she calls'); assert.ok(much(1)[1] > 0.3 && much(1)[0] === 0, 'Dennis answers')
  const desk = new PaperDesk(32000, 36), s = new Sound(null, { shelf, desk }), frame = new Trainee(g).frame; for (let i = 0; i < 400; i++) { g.update(1 / 60, frame); s.update(g, 1 / 60, frame.eyes, frame.look); desk.now += 1 / 60 }
  assert.ok(g.breath && g.breath.bars! > 1, 'nobody told the game'); assert.ok(g.mother.lung !== 0 || g.dennis.lung !== 0)
})
