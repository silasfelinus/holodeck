import test from 'node:test'
import assert from 'node:assert/strict'
import { BREWING } from '../packages/alchemy-lab/brew.ts'
import { KEPT, Keeper } from '../packages/alchemy-lab/keep.ts'
import { Laboratory } from '../packages/alchemy-lab/lab.ts'
import { portablePlacement, PortableAlchemist, PORTABLE_WINDOW } from '../packages/alchemy-lab/portable.ts'
import { ELEMENTS } from '../packages/alchemy-lab/rules/catalog/index.ts'
import { freshProgress } from '../packages/alchemy-lab/rules/progress.ts'

test('portable placement samples seated or standing eye height and ignores pitch', () => {
  const seated = portablePlacement([1, 1.13, 3], [0, -.4, 1])!
  const standing = portablePlacement([1, 1.73, 3], [0, .4, 1])!
  assert.equal(seated.yaw, 0)
  assert.ok(Math.abs(seated.position[1] - .69) < 1e-9 && Math.abs(seated.position[2] - 4.06) < 1e-9)
  assert.ok(Math.abs(standing.position[1] - seated.position[1] - .60) < 1e-9)
  assert.equal(portablePlacement([0, 1.6, 0], [0, -1, 0]), null)
  assert.equal(portablePlacement([0, NaN, 0], [0, 0, 1]), null)
})

test('the box wraps through discoveries without exposing locked ingredients', () => {
  const keeper = new Keeper(null)
  const box = new PortableAlchemist(keeper)
  assert.deepEqual(box.window().slice().sort(), ['air','earth','fire','water'])
  assert.equal(box.add('steam'), false)
  assert.equal(box.scroll(1), false)
  keeper.brew('water', 'fire')
  keeper.brew('earth', 'water')
  assert.ok(box.count > PORTABLE_WINDOW)
  const first = box.window()
  assert.equal(box.scroll(-1), true)
  assert.equal(box.index, box.count - 1)
  assert.equal(box.scroll(1), true)
  assert.deepEqual(box.window(), first)
  const visible = new Set()
  for (let i = 0; i < box.count; i++) { box.window().forEach(id => visible.add(id)); box.scroll(1) }
  assert.deepEqual(visible, keeper.found)
})

test('a two-ingredient portal discovery is visible in the original Lab and shared save', async () => {
  const map = new Map<string,string>()
  const store = {getItem: (k:string) => map.get(k) ?? null, setItem: (k:string,v:string) => { map.set(k,v) }}
  let account = freshProgress()
  const keeper = new Keeper(store)
  await keeper.connect(async next => { if (next) account = next; return {actorId:13,progress:account} })
  const room = new Laboratory(keeper), box = new PortableAlchemist(room.keeper)
  assert.equal(box.add('water'), true)
  assert.equal(box.add('fire'), true)
  assert.equal(box.add('air'), false, 'a brewing mixture does not accept a third ingredient')
  assert.equal(room.known('steam'), true, 'discovery commits before the animation')
  assert.equal(box.pot.update(BREWING), 'answer')
  box.dismiss()
  await keeper.save()
  assert.ok(map.has(KEPT + '.13'))
  assert.ok(!map.has(KEPT), 'guest and account saves are still segregated')
  const reopened = new Keeper(null)
  await reopened.connect(async next => { if (next) account = next; return {actorId:13,progress:account} })
  assert.equal(new Laboratory(reopened).known('steam'), true)
  assert.equal(new PortableAlchemist(reopened).pot.now.stage, 'empty')
  keeper.disconnect(); reopened.disconnect()
})

test('even with 300 discoveries the box renders just five entries and can reach every ingredient', () => {
  const keeper = new Keeper(null)
  keeper.found = new Set(ELEMENTS.map(element => element.id))
  const box = new PortableAlchemist(keeper), reachable = new Set<string>()
  for (let i = 0; i < 300; i++) {
    const entries = box.window()
    assert.equal(entries.length, PORTABLE_WINDOW)
    entries.forEach(id => reachable.add(id))
    box.scroll(1)
  }
  assert.deepEqual(reachable,keeper.found)
  assert.equal(box.index,0)
})
