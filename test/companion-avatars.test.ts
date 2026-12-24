import assert from 'node:assert/strict'
import test from 'node:test'
import { CompanionRoster } from '../apps/client/src/companionRoster.ts'
import { AvatarDraft } from '../apps/client/src/avatarDraft.ts'
import { AvatarWardrobe, COMPANION_PRESETS } from '../apps/client/src/avatarWardrobe.ts'
import { HUB_SPAWN } from '../apps/client/src/launchHubLayout.ts'
import { spaceZone } from '../apps/client/src/spaceLayout.ts'
import { WARDROBE_MIRROR } from '../apps/client/src/hubWardrobeLayout.ts'
import { COMPANION_SPOTS, companionCast } from '../apps/client/src/companionCast.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'
import { COMPANION_DEFAULTS, parseCompanionList } from '../packages/scene-protocol/companion-appearance.ts'

const look = (outfit: string) => ({ body: 'default' as const, skin: '#b08560', hair: '#1d1a24', outfit, gloves: '#2f8f8c' })
const card = (slug: 'serendipity' | 'sabrina', editable: boolean, revision = 0, outfit = '#6b3fa0') =>
  ({ slug, name: slug === 'serendipity' ? 'Serendipity' : 'Sabrina Casanova', editable, version: 1, revision, appearance: look(outfit) })

test('companion receipts are strict: Serendipity first, each sister once, real names only', () => {
  assert.equal(parseCompanionList([card('serendipity', false)]).length, 1)
  assert.equal(parseCompanionList([card('serendipity', true), card('sabrina', true)]).length, 2)
  assert.throws(() => parseCompanionList([card('sabrina', true)]))
  assert.throws(() => parseCompanionList([card('serendipity', true), card('serendipity', true)]))
  assert.throws(() => parseCompanionList([{ ...card('serendipity', true), name: 'Someone else' }]))
  assert.throws(() => parseCompanionList([{ ...card('serendipity', true), extra: 1 }]))
  assert.throws(() => parseCompanionList([]))
})

test('both sisters stand in the hall for everyone, in the look Kind Robots lists or the default', () => {
  const plain = [{ slug: 'serendipity', appearance: COMPANION_DEFAULTS.serendipity }, { slug: 'sabrina', appearance: COMPANION_DEFAULTS.sabrina }]
  assert.deepEqual(companionCast(null), plain, 'signed out')
  const family = companionCast([card('serendipity', false, 1, '#654321')])
  assert.deepEqual(family.map(c => [c.slug, c.appearance.outfit]), [['serendipity', '#654321'], ['sabrina', COMPANION_DEFAULTS.sabrina.outfit]], 'without mature she is seen, in her default look')
  const both = companionCast([card('serendipity', true, 2, '#123456'), card('sabrina', true)])
  assert.deepEqual(both.map(c => c.slug), ['serendipity', 'sabrina'])
  assert.equal(both[0]!.appearance.outfit, '#123456', 'the saved look, not the default')
})

function harness(initial: ReturnType<typeof card>[]) {
  let list = initial
  let live = true
  const writes: unknown[] = []
  const roster = new CompanionRoster(() => live ? { origin: 'https://room.test', bearer: 'a.b.1', current: () => live } : null, async (_input, init) => {
    const body = JSON.parse(String(init?.body))
    if (body.action === 'load') return Response.json({ companions: list })
    writes.push(body)
    const saved = { ...list.find(c => c.slug === body.slug)!, revision: body.update.baseRevision + 1, appearance: body.update.appearance }
    list = list.map(c => c.slug === body.slug ? saved : c)
    return Response.json(saved)
  })
  return { roster, writes, signOut() { live = false; roster.invalidate() } }
}

test('owner dresses a sister in the maker; the saved look is what the room shows', async () => {
  const { roster, writes } = harness([card('serendipity', true), card('sabrina', true)])
  const player = new AvatarDraft({ available: () => true, load: async () => ({ version: 1, revision: 0, appearance: look('#000000') }), save: async () => { throw Error('no player write') } })
  const wardrobe = new AvatarWardrobe(player, () => undefined, roster)
  wardrobe.setMode('account')
  assert.deepEqual(wardrobe.subjects(), ['me'], 'no sisters until Kind Robots lists them')
  await roster.refresh()
  assert.deepEqual(wardrobe.subjects(), ['me', 'serendipity', 'sabrina'])
  wardrobe.setSubject('sabrina')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(wardrobe.current().ready, true)
  wardrobe.choose(2)
  assert.deepEqual(wardrobe.current().appearance, COMPANION_PRESETS.sabrina[2]!.appearance)
  assert.deepEqual(companionCast(roster.companions())[1]!.appearance, look('#6b3fa0'), 'unsaved preview is not shown in the room')
  wardrobe.activate('avatar-save')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(writes.length, 1)
  assert.match(wardrobe.current().status, /Saved Sabrina Casanova's look/)
  assert.deepEqual(companionCast(roster.companions())[1]!.appearance, COMPANION_PRESETS.sabrina[2]!.appearance)
  wardrobe.activate('avatar-subject')
  assert.equal(wardrobe.current().subject, 'me')
})

test('family accounts cannot dress the sisters; both still stand there, signed out too', async () => {
  const { roster, signOut } = harness([card('serendipity', false)])
  const wardrobe = new AvatarWardrobe(new AvatarDraft({ available: () => true, load: async () => ({ version: 1, revision: 0, appearance: look('#000000') }), save: async () => { throw Error() } }), () => undefined, roster)
  wardrobe.setMode('account')
  await roster.refresh()
  assert.deepEqual(wardrobe.subjects(), ['me'])
  wardrobe.setSubject('serendipity')
  assert.equal(wardrobe.current().subject, 'me')
  assert.equal(roster.transport('serendipity').available(), false)
  assert.deepEqual(companionCast(roster.companions()).map(c => c.slug), ['serendipity', 'sabrina'])
  signOut()
  assert.equal(roster.companions(), null)
  assert.deepEqual(companionCast(roster.companions()).map(c => c.slug), ['serendipity', 'sabrina'])
})

test('a sister Kind Robots stops listing leaves the maker at once', async () => {
  const h = harness([card('serendipity', true), card('sabrina', true)])
  const wardrobe = new AvatarWardrobe(new AvatarDraft({ available: () => true, load: async () => ({ version: 1, revision: 0, appearance: look('#000000') }), save: async () => { throw Error() } }), () => undefined, h.roster)
  wardrobe.setMode('account')
  await h.roster.refresh()
  wardrobe.setSubject('sabrina')
  h.signOut()
  assert.equal(wardrobe.current().subject, 'me')
})

test('tablet switches whose look is open without moving the existing controls', () => {
  assert.equal(tabletActionAt('avatar-wardrobe', 100, 470), 'avatar-subject')
  assert.equal(tabletActionAt('avatar-wardrobe', 100, 420), 'avatar-preset')
  assert.equal(tabletActionAt('avatar-wardrobe', 600, 435), 'avatar-save')
})

test('sister geometry slots survive palette changes, save, and undo independently', async () => {
  const { roster, writes } = harness([card('serendipity', true), card('sabrina', true)])
  const player = new AvatarDraft({ available: () => true, load: async () => ({ version: 1, revision: 0, appearance: look('#000000') }), save: async () => { throw Error('no player write') } })
  const wardrobe = new AvatarWardrobe(player, () => undefined, roster)
  wardrobe.setMode('account')
  await roster.refresh()
  wardrobe.setSubject('sabrina')
  await new Promise(resolve => setImmediate(resolve))
  wardrobe.cyclePiece('top')
  wardrobe.cyclePiece('headwear')
  const pieces = { top: 'tunic', bottom: 'trousers', footwear: 'shoes', headwear: 'beret' }
  assert.deepEqual(wardrobe.current().appearance?.pieces, pieces)
  wardrobe.choose(2)
  assert.deepEqual(wardrobe.current().appearance?.pieces, pieces)
  wardrobe.activate('avatar-save')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(writes.length, 1)
  assert.deepEqual(companionCast(roster.companions())[1]!.appearance.pieces, pieces)
  wardrobe.cyclePiece('bottom')
  wardrobe.activate('avatar-cancel')
  assert.deepEqual(wardrobe.current().appearance?.pieces, pieces)
  // Your own look wears the same costume pieces, independently of hers.
  assert.equal(wardrobe.myLook(), null)
  wardrobe.loadMine()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(wardrobe.myLook()?.outfit, '#000000')
  assert.equal(wardrobe.current().subject, 'sabrina')
  wardrobe.setSubject('me')
  wardrobe.cyclePiece('top')
  assert.deepEqual(wardrobe.myLook()?.pieces, { top: 'tunic', bottom: 'trousers', footwear: 'shoes', headwear: 'none' })
  assert.deepEqual(wardrobe.current().appearance?.pieces, wardrobe.myLook()?.pieces)
  assert.deepEqual(companionCast(roster.companions())[1]!.appearance.pieces, pieces)
})

test('dressing mirror and both companion figures are in sight of the launch hub arrival, not the media room', () => {
  const [x, , z] = HUB_SPAWN.position
  for (const spot of [WARDROBE_MIRROR.position, ...Object.values(COMPANION_SPOTS)]) {
    assert.equal(spaceZone(spot), 'hub')
    assert.ok(spot[2] > z && spot[2] - z < 6)
    assert.ok(Math.abs(spot[0] - x) < spot[2] - z)
  }
  assert.ok(WARDROBE_MIRROR.position[0] + WARDROBE_MIRROR.width / 2 < COMPANION_SPOTS.serendipity[0])
})
