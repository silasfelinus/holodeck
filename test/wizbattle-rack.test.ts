import assert from 'node:assert/strict'
import test from 'node:test'
import { CUBE_STAGE, CUBE_WING, WIZ_RETURN, labDoorLocal, labDoorPoint, spaceZone, wizGatePoint } from '../apps/client/src/spaceLayout.ts'
import { WizPadReader, stepTo } from '../apps/client/src/wizPad.ts'
import { NOTE, RACK, TABS, onSheet, rackAt, rackButtons, saysOf, sheets } from '../apps/client/src/wizRack.ts'
import type { Page, RackView } from '../apps/client/src/wizRack.ts'
import { SHELVES, STARTERS, codeOf, everything } from '../packages/wizbattle/builds.ts'
import { COMBOS, MUTATIONS } from '../packages/wizbattle/mutations.ts'

const view = (more: Partial<RackView> = {}): RackView => ({ page: 'combos', sheet: 0, taken: [], undo: false, manner: 'still', tough: false, found: [], kept: Array(SHELVES).fill(null), offer: [], typed: '', taught: false, learning: false, ...more })
const everyPage: Page[] = [...TABS, 'code', 'three']
const views = everyPage.flatMap(page => Array.from({ length: sheets(page) }, (_, sheet) => [[], everything()].map(taken => view({ page, sheet, taken, offer: MUTATIONS.slice(0, 3).map(m => m.id), kept: Array.from({ length: SHELVES }, (_, i) => i % 2 ? null : codeOf(['multiball'])) }))).flat())

test('whatever is added to the lists hangs on the rack by itself: every mutation, every combination, every build', () => {
  const ids = new Set(views.flatMap(v => rackButtons(v).map(b => b.id)))
  for (const m of MUTATIONS) assert.ok(ids.has('grow:' + m.id) && ids.has('lose:' + m.id), m.name)
  for (const c of COMBOS) assert.ok(ids.has('combo:' + c.id), c.name)
  STARTERS.forEach((s, i) => assert.ok(ids.has('load:' + i), s.name))
})

test('its buttons stay on the board and off one another, each says what it does, and each can be come to without a mouse', () => {
  for (const v of views) {
    const all = rackButtons(v)
    for (const b of all) {
      const name = v.page + ' ' + b.id
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= RACK.width && b.y + b.h <= RACK.height && b.w >= 60 && b.h >= 60, name)
      assert.equal(rackAt(v, b.x + b.w / 2, b.y + b.h / 2)?.id, b.id, name)
      for (const o of all) if (o !== b) assert.ok(b.x + b.w <= o.x + 0.01 || o.x + o.w <= b.x + 0.01 || b.y + b.h <= o.y + 0.01 || o.y + o.h <= b.y + 0.01, name + ' lies on ' + o.id)
      // Tabs, letters, words on the board itself say it already; the rest has a line under the rack.
      if (!/^(tab|key|erase|use)\b/.test(b.id)) assert.ok(saysOf(v, b.id).title.length > 1 && !saysOf(v, b.id).title.includes('undefined'), name)
    }
    const seen = new Set([all[0]!.id]), next = [all[0]!.id]
    for (let id = next.pop(); id; id = next.pop()) for (const way of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const to = stepTo(all, id, way); if (to && !seen.has(to)) { seen.add(to); next.push(to) } }
    assert.deepEqual(all.filter(b => !seen.has(b.id)).map(b => b.id), [], v.page + ' by arrow')
    assert.ok(NOTE.width === RACK.width)
  }
})

test('more of one kind than a page holds goes on a second sheet, and none is left out', () => {
  for (const page of TABS) { const all = Array.from({ length: sheets(page) }, (_, sheet) => onSheet({ page, sheet })).flat(); assert.equal(new Set(all).size, all.length); for (let sheet = 0; sheet < sheets(page); sheet++) assert.ok(onSheet({ page, sheet }).length <= 20) }
})

test('the Laboratory\'s own door stands in the studio too: between its walls, clear of the targets, the other gate and the way back', () => {
  const inside = (at: readonly number[]) => spaceZone([at[0]!, 1.65, at[2]!]) === 'cube-world'
  for (const [x, z] of [[-1.66, -0.2], [1.66, -0.2], [-1.66, 0.75], [1.66, 0.75]] as const) { const at = labDoorPoint([x, 0, z]); assert.ok(at[0] > CUBE_WING.minX && at[0] < CUBE_WING.maxX && at[2] > CUBE_WING.minZ && at[2] < CUBE_WING.maxZ, 'corner ' + at) }
  const stage = ([x, , z]: readonly number[]) => { const dx = x! - CUBE_STAGE.pad[0], dz = z! - CUBE_STAGE.pad[2], s = Math.sin(CUBE_STAGE.yaw), c = Math.cos(CUBE_STAGE.yaw); return [c * dx - s * dz, s * dx + c * dz] }
  for (const corner of [-1.66, 1.66]) { const [x, z] = stage(labDoorPoint([corner, 0, -0.2])); assert.ok(Math.atan2(-x!, z!) > Math.atan2(1.7, 4.6), 'it stands in the way of a target') }
  const mouth = labDoorPoint([0.3, 1.65, -0.2]), local = labDoorLocal(mouth), other = wizGatePoint([0, 0, 0])
  assert.ok(Math.abs(local[0] - 0.3) < 0.01 && Math.abs(local[2] + 0.2) < 0.01 && inside(mouth))
  assert.ok(Math.hypot(mouth[0] - other[0], mouth[2] - other[2]) > 5)
  assert.ok(labDoorLocal(WIZ_RETURN.position)[2] < -1.2, 'coming out does not lead straight in')
})

test('a controller calls the rack by its Back button, once for each press', () => {
  const reader = new WizPadReader(), pad = (down: number[]) => ({ index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) })
  assert.deepEqual([[8], [8], [], [8]].map(down => reader.read([pad(down)])!.back), [true, false, false, true])
})
