import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SLIME, SLIME_DRIPS, SLIME_PICTURES, SLIME_SEAT, SLIME_TABLE, curtainOpen, dripAt, inSlimeCity, slimeSolids } from '../apps/client/src/slimeCityLayout.ts'
import { fetchRoomSet } from '../apps/client/src/roomSet.ts'
import { createHash } from 'node:crypto'

const blocked = (x: number, z: number, grow = 0.32) => slimeSolids().find(({ size, position }) => Math.abs(x - position[0]) < size[0] / 2 + grow && Math.abs(z - position[2]) < size[2] / 2 + grow)

test('someone can walk in, round the table and up to the sewer', () => {
  const [seatX, , seatZ] = SLIME_SEAT
  for (let z = -0.4; z <= seatZ; z += 0.05) assert.equal(blocked(seatX, z), undefined, 'in the way at ' + z.toFixed(2))
  for (const side of [-1, 1]) for (let z = seatZ; z <= 8.2; z += 0.1) assert.equal(blocked(side * 1.6, z), undefined, 'beside the table at ' + z.toFixed(2))
  for (let x = -1.6; x <= 1.6; x += 0.1) assert.equal(blocked(x, 7.6), undefined, 'by the rail at ' + x.toFixed(2))
})

test('nobody walks out through a wall or over the rail', () => {
  const { half, depth, door } = SLIME
  for (let z = 0.2; z < depth; z += 0.2) for (const s of [-1, 1]) assert.ok(blocked(s * (half + 0.1), z, 0), 'side wall at ' + z)
  for (let x = -half; x <= half; x += 0.2) {
    assert.ok(blocked(x, depth + 0.05, 0), 'sewer side at ' + x)
    if (Math.abs(x) > door.half + 0.05) assert.ok(blocked(x, 0, 0), 'hall side at ' + x)
  }
})

test('the game lies within reach of a standing player, leaning toward them', () => {
  const [, y, z] = SLIME_TABLE.position, high = SLIME_TABLE.width / 1.6, lean = SLIME.table.tilt
  const front = [y - high / 2 * Math.sin(lean), z - high / 2 * Math.cos(lean)]
  assert.ok(front[0]! > 0.65 && y + high / 2 * Math.sin(lean) < 1.35, 'between waist and chest')
  assert.ok(front[1]! - SLIME_SEAT[2] > 0.2 && front[1]! - SLIME_SEAT[2] < 0.8)
  assert.ok(lean > 0.3 && lean < 1)
})

test('the curtain opens for someone at the door, stays while they are near and hangs behind them', () => {
  const settle = (at: [number, number, number], from: number) => { let open = from; for (let i = 0; i < 200; i++) open = curtainOpen(at, open, 0.02); return open }
  assert.equal(settle([0, 1.65, -8], 0), 0, 'the middle of the hall')
  assert.equal(settle([0, 1.65, -3], 0), 1)
  assert.equal(settle([0, 1.65, -3.9], 0), 0, 'no flutter at the edge')
  assert.equal(settle([0, 1.65, -3.9], 1), 1)
  assert.equal(settle([0, 1.65, 6], 1), 0, 'deep inside, so the hall need not be drawn')
  const step = curtainOpen([0, 1.65, -1], 0, 0.02)
  assert.ok(step > 0 && step < 0.1, 'it takes its time')
  assert.equal(inSlimeCity([0, 1.65, 3]), true)
  assert.equal(inSlimeCity([0, 1.65, -1]), false)
})

test('every drip hangs, falls without a jump and lands in its puddle', () => {
  for (const drip of SLIME_DRIPS) {
    let last = dripAt(drip, 0), landings = 0
    for (let t = 0; t < 30; t += 1 / 72) {
      const now = dripAt(drip, t)
      assert.ok(now.y >= drip.floor - 0.001 && now.y <= drip.at[1])
      if (now.falling && last.falling) assert.ok(last.y >= now.y && last.y - now.y < 0.2)
      if (last.falling && !now.falling) { landings++; assert.ok(now.landed < 0.02 && now.swell === 0) }
      last = now
    }
    assert.ok(landings >= 3 && landings < 20)
  }
  assert.ok(SLIME_DRIPS.filter(d => d.puddle >= 0).length >= 10)
})

test('pictures lie on their sheet', () => {
  const { width, height, sign, city, poster } = SLIME_PICTURES
  for (const [x, y, w, h] of [sign, city, ...SLIME.posters.map((_, i) => poster(i))]) assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height)
})

test('a room set comes from Kind Robots, or from its public repository, or not at all', async () => {
  const data = new TextEncoder().encode('goo'), file = { file: 'slime-room.json', bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), core: true }
  const book = JSON.stringify({ version: 1, sets: { 'slime-city': [file] } }), asked: string[] = []
  const serve = (from: string, body = data) => (async (url: string) => {
    asked.push(String(url))
    if (!String(url).startsWith(from)) return new Response('', { status: 404 })
    return new Response(String(url).endsWith('manifest.json') ? book : body)
  }) as typeof fetch
  assert.equal((await fetchRoomSet('slime-city', serve('/kr-room/')))?.size, 1)
  assert.ok(asked.every(url => url.startsWith('/kr-room/slime-city/')), 'the site has it: nothing else is asked')
  assert.equal((await fetchRoomSet('slime-city', serve('https://raw.githubusercontent.com/silasfelinus/kind_robots/main/public/holodeck/sets/')))?.size, 1)
  assert.equal(await fetchRoomSet('slime-city', serve('/kr-room/', new TextEncoder().encode('ooze'))), null, 'other bytes are refused')
  assert.equal(await fetchRoomSet('../secrets', serve('')), null)
})
