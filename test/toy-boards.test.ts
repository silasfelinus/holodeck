import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ToyBoards } from '../apps/room-service/toyScores.ts'

const room = '13d1ce24-2894-4fb7-a527-858a63c613fc', other = '23d1ce24-2894-4fb7-a527-858a63c613fc', run = (n: number) => `33d1ce24-2894-4fb7-a527-${String(n).padStart(12, '0')}`
test('a room keeps the ten best with every item, under letters only', async () => {
  const root = await mkdtemp(join(tmpdir(), 'toy-boards-'))
  try {
    const boards = new ToyBoards(root)
    assert.deepEqual((await boards.read(room)).superball, [])
    for (let i = 1; i <= 12; i++) await boards.add(room, i, 'superball', run(i), { who: 'AAA', score: i * 100, wave: i }, 1e6)
    const { superball, cat } = await new ToyBoards(root).read(room)
    assert.equal(superball.length, 10); assert.deepEqual(superball[0], { who: 'AAA', score: 1200, wave: 12 }, 'and nothing about whose it is')
    assert.deepEqual(cat, []); assert.deepEqual((await boards.read(other)).superball, [])
    // Other letters for the same game, and no second game in the same breath.
    const again = await boards.add(room, 12, 'superball', run(12), { who: 'KAT', score: 1200, wave: 12 }, 1e6 + 500)
    assert.deepEqual(again.superball.slice(0, 2).map(row => row.who), ['KAT', 'AAA']); assert.equal(again.superball.length, 10)
    await assert.rejects(boards.add(room, 12, 'cat', run(99), { who: 'KAT', score: 5, wave: 1 }, 1e6 + 900), /Wait/)
    // Somebody else's game is not theirs to rename.
    const theirs = await boards.add(room, 11, 'superball', run(12), { who: 'BAD', score: 1, wave: 1 }, 2e6)
    assert.equal(theirs.superball[0]!.who, 'KAT')
    for (const [item, id, row] of [['sword', run(1), { who: 'AAA', score: 1, wave: 1 }], ['cat', 'no', { who: 'AAA', score: 1, wave: 1 }], ['cat', run(1), { who: '<b>', score: 1, wave: 1 }], ['cat', run(1), { who: 'AAA', score: 1e12, wave: 1 }], ['cat', run(1), null]]) await assert.rejects(boards.add(room, 50, item, id, row, 3e6), /Invalid/)
    await assert.rejects(boards.read('../elsewhere'))
    const file = join(root, room, 'toy-scores.json')
    assert.equal(JSON.parse(await readFile(file, 'utf8')).version, 1)
    await writeFile(file, '{"version":1,"boards":{"superball":[{"who":"AAA"}]}}'); await assert.rejects(boards.read(room), /Invalid/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
