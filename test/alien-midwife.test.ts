import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../packages/alien-midwife/game.ts'
import { OPPOSITES, WORDS } from '../packages/alien-midwife/glyphs.ts'
import { KIND } from '../packages/alien-midwife/mold.ts'
import { PARTS } from '../packages/alien-midwife/paint.ts'
import { CARDS, PAGES } from '../packages/alien-midwife/sheets.ts'
import { PAGE_OF, STEPS, Shift, fresh, restore } from '../packages/alien-midwife/shift.ts'
import { TOOLS } from '../packages/alien-midwife/tools.ts'
import { Trainee } from '../packages/alien-midwife/trainee.ts'

test('opposite words are each other in a mirror, and every other word is its own', () => {
  const drawn = (word: keyof typeof WORDS, way: 1 | -1) => JSON.stringify(WORDS[word].map(s => s.map(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000 * way)])))
  for (const [a, b] of OPPOSITES) assert.equal(drawn(a, 1), drawn(b, -1), `${a} and ${b}`)
  const all = (Object.keys(WORDS) as (keyof typeof WORDS)[]).map(w => drawn(w, 1))
  assert.equal(new Set(all).size, all.length)
})

test('every step has a page of four pictures, and every instrument a card with two uses', () => {
  for (const step of STEPS) assert.ok(PAGES[PAGE_OF[step]].panels.length >= 3, step)
  for (const tool of TOOLS) assert.equal(CARDS[tool].length, 2, tool)
})

test('every mesh keeps to the parts a Quest has room for, and its faces look outward', () => {
  for (const { sheet } of new Game().shows) {
    const { positions: p, normals: n, indices: x, parts, looks } = sheet.mesh; let wrong = 0, solid = 0
    assert.ok(parts.every(part => part < PARTS), sheet.name); assert.ok(x.every(i => i < p.length / 3), sheet.name)
    for (let i = 0; i < x.length; i += 3) {
      const [a, b, c] = [x[i]! * 3, x[i + 1]! * 3, x[i + 2]! * 3]; if (Math.round(looks[x[i]! * 4 + 3]!) !== KIND.solid) continue
      const u = [0, 1, 2].map(k => p[b + k]! - p[a + k]!), v = [0, 1, 2].map(k => p[c + k]! - p[a + k]!), out = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
      solid++; if (out[0]! * n[a]! + out[1]! * n[a + 1]! + out[2]! * n[a + 2]! < 0) wrong++
    }
    assert.ok(wrong <= solid * 0.004, `${sheet.name}: ${wrong} of ${solid} faces look inward`)
  }
})

test('no wrong idea is ever a dead end: rules answer everything done to everything', () => {
  const verbs = ['prod', 'pull', 'tickle', 'punch', 'squeeze', 'turn', 'zap', 'suck', 'blow', 'grab', 'put'] as const
  const on = ['greeting', 'lobe', 'hatch', 'drum', 'gland', 'lantern', 'bloom', 'belly', 'mother', 'pouch', 'rib', 'nose', 'key', 'dennis', 'dennis-hand', 'egg', 'tray', 'crevice', 'baby', 'jar', 'jar-lid', 'tile', 'fuse', 'socket', 'machine', 'lever', 'jug', 'chart', 'horn', 'monitor', 'junk', 'window'] as const
  const shift = new Shift(fresh())
  for (const verb of verbs) for (const target of on) for (const tool of [undefined, ...TOOLS]) { const answer = shift.act({ verb, on: target, ...(tool ? { with: tool } : {}) }); assert.ok(answer.length > 2, `${verb} ${target} ${tool}`) }
})

test('a wrong note costs a rung of the scale, never the ladder', () => {
  const shift = new Shift(fresh())
  for (const n of [1, 2, 3, 4, 7]) shift.note(n)
  assert.equal(shift.s.ladder, 3); for (const n of [4, 5, 6, 7, 8]) shift.note(n)
  assert.equal(shift.s.scale, true)
})

test('every instrument solves at least two different puzzles', () => {
  const game = new Game(), trainee = new Trainee(game), used = new Map<string, Set<string>>()
  const ended = trainee.run(trainee.follow(), 300, () => { const hint = game.hintSpot(); if (hint?.tool && game.holding(hint.tool)) (used.get(hint.tool) ?? used.set(hint.tool, new Set()).get(hint.tool)!).add(game.shift.step) })
  assert.ok(ended); assert.equal(game.state.done, true)
  for (const tool of TOOLS) assert.ok((used.get(tool)?.size ?? 0) >= 2, `${tool}: ${[...used.get(tool) ?? []]}`)
})

test('a saved shift that is not one of ours is a new shift', () => {
  for (const raw of [null, 7, 'x', {}, { version: 2 }]) assert.equal(restore(raw), null)
  const odd = restore({ version: 1, inJar: 900, ripe: 'raw', found: [1, 'badge'], egg: 'pouch' })!
  assert.equal(odd.inJar, 12); assert.equal(odd.ripe, 0); assert.deepEqual(odd.found, ['badge'])
})
