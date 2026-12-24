import test from 'node:test'
import assert from 'node:assert/strict'
import { FRIENDS_BACK, FRIENDS_MENU, Friends, drawFriends } from '../apps/client/src/friends.ts'
import { DoorError, askDoor } from '../apps/client/src/guestDoor.ts'
import type { Company, CompanyCommand, RoomPerson } from '../packages/scene-protocol/guests.ts'

const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc', SAM: RoomPerson = { id: 2 ** 52 + 7, name: 'Sam', guest: true }, ME: RoomPerson = { id: 1, name: 'Robin', guest: false }
const company = (people: RoomPerson[], invite?: Company['invite']): Company => ({ type: 'company', roomId: ROOM, people, ...invite === undefined ? {} : { invite } })
function page(options: { share?: boolean; clipboard?: boolean } = {}) {
  const sent: CompanyCommand[] = [], copied: string[] = [], arrived: string[] = [], shared: string[] = []
  const state = { match: null as string | null, line: true }
  const friends = new Friends({
    send: command => { if (state.line) sent.push(command); return state.line }, origin: 'https://holodeck.example', match: () => state.match,
    copy: async text => { if (options.clipboard === false) throw Error('no'); copied.push(text) },
    share: options.share ? async url => { shared.push(url) } : null, arrived: guest => { arrived.push(guest.name) }, changed() {},
  })
  const press = (id: string) => { const b = friends.view().buttons.find(b => b.id === id)!; return friends.press(b.x + b.width / 2, b.y + b.height / 2) }
  return { friends, sent, copied, arrived, shared, state, press }
}
const INVITE = { code: 'ABCDEFGH', until: Date.UTC(2026, 11, 31, 20) }
const settled = () => new Promise(resolve => setImmediate(resolve))

test('the owner makes a link, copies it, turns it off, and shows a guest out', async () => {
  const { friends, sent, copied, press } = page()
  assert.equal(friends.view().state, 'away')
  friends.heard(company([ME], null))
  assert.deepEqual(friends.view().buttons.map(b => b.id), ['make'])
  press('make'); assert.deepEqual(sent, [{ type: 'invite-make' }])
  friends.heard(company([ME, SAM], INVITE))
  assert.deepEqual(copied, [], 'nothing goes on the clipboard that nobody asked for')
  assert.equal(friends.view().code, 'ABCD-EFGH')
  press('copy'); await settled()
  assert.deepEqual(copied, ['https://holodeck.example/#invite=ABCD-EFGH']); assert.match(friends.view().status, /copied/)
  press('out-' + SAM.id); press('end')
  assert.deepEqual(sent.slice(1), [{ type: 'guest-out', id: SAM.id }, { type: 'invite-end' }])
  assert.equal(friends.press(5, 5), false)
})
test('from a match the link is made and copied in one go, and leads to it', async () => {
  const { friends, sent, copied, state } = page()
  assert.equal(friends.lobby(), null)
  friends.heard(company([ME], null)); state.match = 'abcd2345'
  assert.deepEqual(friends.lobby(), { label: 'INVITE', line: '' })
  friends.inviteToMatch(); assert.deepEqual(sent, [{ type: 'invite-make' }])
  friends.heard(company([ME], INVITE)); await settled()
  assert.deepEqual(copied, ['https://holodeck.example/?match=abcd2345#invite=ABCD-EFGH'])
  assert.equal(friends.lobby()!.label, 'COPIED'); assert.match(friends.lobby()!.line, /holodeck\.example and type ABCD-EFGH/)
  friends.heard(company([ME], null)); assert.deepEqual(friends.lobby(), { label: 'INVITE', line: '' })
})
test('without a clipboard the address and the code are there to be told', async () => {
  const { friends, press, state } = page({ clipboard: false })
  friends.heard(company([ME], INVITE)); press('copy'); await settled()
  assert.match(friends.view().status, /Tell them the address and the code/)
  state.line = false; press('end'); assert.match(friends.view().status, /Try again/)
})
test('word of who has just come is for arrivals only', () => {
  const { friends, arrived } = page()
  friends.heard(company([ME, SAM], INVITE)); assert.deepEqual(arrived, [], 'they were here first')
  friends.heard(company([ME], INVITE)); friends.heard(company([ME, SAM], INVITE)); friends.heard(company([ME, SAM, { ...ME, id: 2 }], INVITE))
  assert.deepEqual(arrived, ['Sam'])
  friends.heard(null); friends.heard(company([ME, SAM], INVITE)); assert.deepEqual(arrived, ['Sam'], 'nor after the line was down')
})
test('whoever is not the owner sees who is here and nothing to press', () => {
  const { friends } = page()
  friends.heard(company([ME, SAM])); assert.equal(friends.view().state, 'guest'); assert.deepEqual(friends.view().buttons, []); assert.equal(friends.view().code, ''); assert.equal(friends.lobby(), null)
  friends.invite()
})
test('nothing on the page is under anything else, with eight guests and a device that can pass a link on', () => {
  for (const share of [false, true]) {
    const { friends } = page({ share }), eight = Array.from({ length: 8 }, (_, i) => ({ ...SAM, id: SAM.id + i, name: 'Sam ' + i })), drawn: { label: string; at: number[] }[] = [], texts: { text: string; y: number }[] = []
    friends.heard(company([ME, ...eight], INVITE))
    const c = { font: '', fillStyle: '', fillRect() {}, fillText(text: string, _x: number, y: number) { texts.push({ text, y }) } } as unknown as CanvasRenderingContext2D
    drawFriends(c, friends.view(), (label, x, y, w, h) => { drawn.push({ label, at: [x, y, w, h] }) })
    assert.equal(drawn.length, 1 + (share ? 3 : 2) + 8)
    for (const [i, { at: [x, y, w, h] }] of drawn.entries()) {
      assert.ok(x! >= 0 && y! >= 150 && x! + w! <= 768 && y! + h! <= 512, JSON.stringify(drawn[i]))
      for (const { at: [x2, y2, w2, h2] } of drawn.slice(i + 1)) assert.ok(x! + w! <= x2! || x2! + w2! <= x! || y! + h! <= y2! || y2! + h2! <= y!)
    }
    for (const guest of eight) assert.ok(texts.some(t => t.text === guest.name && t.y < 512))
  }
  // The 3D models end at 256, and the guestbook (guestbookTablet.ts) begins at 512.
  assert.ok(FRIENDS_MENU[0] >= 256 && FRIENDS_MENU[0] + FRIENDS_MENU[2] <= 512, 'the ways in from the menu are side by side')
  assert.ok(FRIENDS_BACK[0] + FRIENDS_BACK[2] <= 768)
})
test('the door: what it says, and nothing it does not mean', async () => {
  const answers = (status: number, body: unknown) => (async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://rooms.example/rooms/guest'); assert.equal(init.credentials, 'omit'); assert.ok(!url.includes('ABCD'))
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch
  const ask = (status: number, body: unknown) => askDoor('https://rooms.example', { action: 'look', code: 'ABCDEFGH' }, answers(status, body))
  assert.deepEqual(await ask(200, { host: 'Robin', here: false }), { host: 'Robin', here: false })
  const key = 'guest_' + 'a'.repeat(43)
  assert.equal((await ask(200, { host: 'Robin', here: true, roomId: ROOM, key, name: 'Sam' })).key, key)
  const why = (reason: string) => (error: unknown) => error instanceof DoorError && error.reason === reason
  await assert.rejects(ask(404, {}), why('ended')); await assert.rejects(ask(409, {}), why('full'))
  for (const [status, body] of [[503, {}], [200, {}], [200, 'x'], [200, { host: 'Robin', here: true, key: 'a.b.c', roomId: ROOM, name: 'Sam' }]] as const) await assert.rejects(ask(status, body), why('unavailable'))
})
