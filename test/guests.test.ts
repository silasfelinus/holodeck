import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { GuestDesk, LINK_MS, MOST_WRONG, guestLook } from '../apps/room-service/guests.ts'
import { CODE_LETTERS, GUEST_FLOOR, MOST_GUESTS, guestName, inviteCode, inviteLink, isGuest, parseCompany, parseCompanyCommand, readInvite, shownCode } from '../packages/scene-protocol/guests.ts'
import { parsePlayerAppearance } from '../packages/scene-protocol/player-appearance.ts'

const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc', OTHER = '23d1ce24-2894-4fb7-a527-858a63c613fc'

test('a link carries its code where no server sees it, and a match beside it', () => {
  const plain = inviteLink('https://holo.example', 'ABCDEFGH'), url = new URL(inviteLink('https://holo.example', 'ABCDEFGH', 'abcd2345'))
  assert.equal(plain, 'https://holo.example/#invite=ABCD-EFGH')
  assert.equal(url.pathname + url.search, '/?match=abcd2345')
  assert.deepEqual(readInvite(url.hash, url.search), { code: 'ABCDEFGH', match: 'abcd2345' })
  assert.deepEqual(readInvite('#invite=abcd-efgh', '?match=<script>'), { code: 'ABCDEFGH', match: null })
  for (const hash of ['', '#', '#invite=', '#invite=ABCD', '#kr-session=ABCDEFGH', '#invite=ABCD-EFG0']) assert.equal(readInvite(hash), null, hash)
  assert.equal(inviteCode(' abcd efgh '), 'ABCDEFGH'); assert.equal(inviteCode(7), null); assert.equal(shownCode('ABCDEFGH'), 'ABCD-EFGH')
})
test('a guest\'s name is a name', () => {
  assert.equal(guestName('  Sam   the\u00a0Second '), 'Sam the Second'); assert.equal(guestName('Zoë 🦄'), 'Zoë 🦄')
  for (const bad of ['', '   ', 'x'.repeat(21), 'a\u202eb', 'a\nb', 'a\u200bb', null, 5]) assert.equal(guestName(bad), null, String(bad))
})
test('who is in the room, as a page reads it', () => {
  const people = [{ id: 1, name: 'Robin', guest: false }, { id: GUEST_FLOOR + 3, name: 'Sam', guest: true }], told = { type: 'company', roomId: ROOM, people }
  assert.deepEqual(parseCompany(told), told); assert.equal('invite' in parseCompany(told), false)
  assert.deepEqual(parseCompany({ ...told, invite: null }).invite, null)
  assert.deepEqual(parseCompany({ ...told, invite: { code: 'ABCDEFGH', until: 5 } }).invite, { code: 'ABCDEFGH', until: 5 })
  assert.throws(() => parseCompany({ ...told, people: [{ id: 1, name: 'Robin', guest: true }] }), 'an account does not pass for a guest')
  assert.throws(() => parseCompany({ ...told, extra: 1 }))
  assert.deepEqual(parseCompanyCommand({ type: 'guest-out', id: GUEST_FLOOR + 3 }), { type: 'guest-out', id: GUEST_FLOOR + 3 })
  assert.throws(() => parseCompanyCommand({ type: 'guest-out', id: 2 })); assert.throws(() => parseCompanyCommand({ type: 'invite-make', room: OTHER }))
})

async function desk(run: (root: string) => Promise<void>) { const root = await mkdtemp(join(tmpdir(), 'holodeck-guests-')); try { await run(root) } finally { await rm(root, { recursive: true, force: true }) } }
test('one link a room, there after a restart, and gone when it is ended or a week old', () => desk(async root => {
  let now = 1_000_000
  const door = new GuestDesk(root, () => now), link = await door.make(ROOM, 1, 'Robin')
  assert.ok([...link.code].every(c => CODE_LETTERS.includes(c))); assert.equal(link.until, now + LINK_MS)
  assert.equal((await door.make(ROOM, 1, 'Robin')).code, link.code, 'the same one until it ends')
  const other = await door.make(OTHER, 2, 'Lee')
  const again = new GuestDesk(root, () => now)
  assert.deepEqual(await again.find(shownCode(link.code).toLowerCase()), link); assert.equal(await again.link(ROOM, 2), null, 'somebody else\'s room')
  await again.end(ROOM)
  assert.equal(await again.find(link.code), null); assert.equal((await new GuestDesk(root, () => now).find(other.code) as { host: number }).host, 2)
  assert.notEqual((await again.make(ROOM, 1, 'Robin')).code, link.code)
  now += LINK_MS
  assert.equal(await again.find(other.code), null)
}))
test('a file of links that is damaged costs the links and not the room', () => desk(async root => {
  await writeFile(join(root, 'invites.json'), '{"links":[{"code":"short"},')
  const door = new GuestDesk(root); assert.equal(await door.link(ROOM, 1), null); await door.make(ROOM, 1, 'Robin')
  assert.equal(JSON.parse(await readFile(join(root, 'invites.json'), 'utf8')).links.length, 1)
}))
test('guesses run out, for everybody, until the minute is over', () => desk(async root => {
  let now = 5_000_000
  const door = new GuestDesk(root, () => now), link = await door.make(ROOM, 1, 'Robin')
  for (let i = 0; i < MOST_WRONG; i++) assert.equal(await door.find(i % 2 ? 'ZZZZZZZZ' : 'nonsense'), null)
  assert.equal(await door.find(link.code), 'busy'); now += 60_000; assert.equal((await door.find(link.code) as { code: string }).code, link.code)
}))
test('guests: names of their own, back as themselves, a full room, and out with the link', () => desk(async root => {
  let now = 9_000_000
  const door = new GuestDesk(root, () => now), link = await door.make(ROOM, 1, 'Robin'), page = (n: number) => 'page-of-somebody-' + n
  const sam = door.enter(link, 'Sam', page(1))!, second = door.enter(link, 'Sam', page(2))!
  assert.ok(isGuest(sam.id) && Number.isSafeInteger(sam.id)); assert.deepEqual([sam.name, second.name], ['Sam', 'Sam 2'])
  assert.equal(sam.key.includes('.'), false, 'never the shape of an account\'s sign-in')
  assert.equal(door.enter(link, 'Sam', page(1)), sam, 'the same page is the same guest'); assert.equal(door.guest(sam.key), sam)
  assert.doesNotThrow(() => parsePlayerAppearance(guestLook(sam.id)))
  for (let n = 3; n <= MOST_GUESTS; n++) assert.ok(door.enter(link, 'Guest', page(n)))
  assert.equal(door.enter(link, 'Late', page(20)), null)
  now += 4 * 60_000; for (const guest of door.in(ROOM)) if (guest !== second) door.seen(guest)
  assert.ok(door.enter(link, 'Late', page(20)), 'the place of one who left'); assert.equal(door.knows(second), false)
  await door.remove(ROOM, sam.id)
  assert.equal(door.knows(sam), false); assert.equal(await door.find(link.code), null, 'or they would be back at once')
}))
