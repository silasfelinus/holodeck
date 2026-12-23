import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Guestbooks } from '../apps/room-service/guestbook.ts'

const hall = '13d1ce24-2894-4fb7-a527-858a63c613fc'
const other = '23d1ce24-2894-4fb7-a527-858a63c613fc'
test('guestbook persists, separates rooms and hubs, bounds pages, and controls removals', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hub-books-'))
  try {
    const books = new Guestbooks(root)
    const entry = await books.sign(hall, 'holodeck', 1, ' <img src=x> ', 10000)
    await assert.rejects(books.sign(hall, 'holodeck', 1, 'Repeat', 10001), /Wait/)
    await assert.rejects(books.sign(hall, 'holodeck', 2, '\u202Edisguised', 10001), /Invalid/)
    await assert.rejects(books.page(hall, '../other'), /Unknown/)
    const afterRestart = new Guestbooks(root)
    assert.deepEqual((await afterRestart.page(hall, 'holodeck')).entries, [{ ...entry, text: '<img src=x>' }])
    assert.deepEqual((await afterRestart.page(hall, 'superfamous')).entries, [])
    assert.deepEqual((await afterRestart.page(other, 'holodeck')).entries, [])
    for (let i = 1; i <= 42; i++) await books.sign(hall, 'holodeck', 2, 'note ' + i, 10000 + i * 10001)
    const page = await books.page(hall, 'holodeck')
    assert.equal(page.entries.length, 40)
    assert.deepEqual((await books.page(hall, 'holodeck', page.before)).entries.map(row => row.text), ['<img src=x>', 'note 1', 'note 2'])
    await assert.rejects(books.remove(hall, 'holodeck', 2, false, entry.id), /unavailable/)
    await books.remove(hall, 'holodeck', 1, false, entry.id)
    assert.equal((await afterRestart.page(hall, 'holodeck', page.before)).entries.some(row => row.id === entry.id), false)
    await books.remove(hall, 'holodeck', 1, true, page.entries.at(-1)!.id)
    assert.equal((await books.page(hall, 'holodeck')).entries.at(-1)?.text, 'note 41')
  } finally { await rm(root, { recursive: true, force: true }) }
})
