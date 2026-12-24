import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AvatarDraft } from '../apps/client/src/avatarDraft.ts'
import { AvatarWardrobe, isAvatarAction } from '../apps/client/src/avatarWardrobe.ts'
import { CompanionRoster } from '../apps/client/src/companionRoster.ts'
import { lazyRoomSet } from '../apps/client/src/roomSet.ts'
import { EYESHADOW, layOver, studioFor } from '../apps/client/src/sisterStudio.ts'
import { MAKEOVER_ROW, shapeSpot, tabletActionAt } from '../apps/client/src/toolkitState.ts'
import { COMPANION_DEFAULTS } from '../packages/scene-protocol/companion-appearance.ts'
import { DEFAULT_HEAD_FEATURES, HEAD_FEATURES } from '../packages/scene-protocol/head-features.ts'
import { COMPANION_MAKEOVERS, MAKEUPS, parseMakeover, SHAPE_SLIDERS } from '../packages/scene-protocol/makeover.ts'
import { parsePlayerAppearance } from '../packages/scene-protocol/player-appearance.ts'

const read = (name: string) => JSON.parse(readFileSync(new URL('../tools/sisters-set/' + name, import.meta.url), 'utf8'))
const makeover = COMPANION_MAKEOVERS.sabrina

test('a makeover is optional, exact and bounded', () => {
  assert.deepEqual(parsePlayerAppearance({ ...COMPANION_DEFAULTS.sabrina, makeover }).makeover, makeover)
  assert.equal('makeover' in parsePlayerAppearance(COMPANION_DEFAULTS.sabrina), false)
  for (const wrong of [
    null, { ...makeover, makeup: 'https://example.test/a.png' }, { ...makeover, tattoo: 1 }, { ...makeover, extra: true },
    { ...makeover, shape: { ...makeover.shape, bust: 11 } }, { ...makeover, shape: { ...makeover.shape, bust: .5 } }, { ...makeover, shape: { bust: 1 } },
  ]) assert.throws(() => parseMakeover(wrong))
})

test('every hairstyle and makeup on offer has something to show for it', () => {
  const wigs = read('wigs.json'), looks = read('looks.json')
  for (const hairstyle of HEAD_FEATURES.hairstyle) {
    const { wig } = studioFor('sabrina', { ...COMPANION_DEFAULTS.sabrina, head: { ...DEFAULT_HEAD_FEATURES, hairstyle } })
    if (hairstyle === 'bald' || hairstyle === 'buzz') assert.equal(wig, null)
    else assert.ok(wigs[wig!], hairstyle)
  }
  assert.deepEqual(Object.keys(wigs).filter(name => !(HEAD_FEATURES.hairstyle as readonly string[]).includes(name)), [])
  for (const makeup of MAKEUPS) if (makeup !== 'signature' && makeup !== 'none') {
    assert.ok(looks[makeup], makeup)
    assert.match(EYESHADOW[makeup], /^#[0-9a-f]{6}$/)
  }
})

test('outside hair says where it came from and that it may be passed on', () => {
  for (const [name, wig] of Object.entries(read('wigs.json') as Record<string, { from: string; by?: string; licence?: string }>))
    if (wig.from.startsWith('http')) assert.ok(wig.licence === 'CC0' && wig.by, name)
})

test('each sister wears her own hair, ink and freckles until told otherwise', () => {
  const serendipity = studioFor('serendipity', COMPANION_DEFAULTS.serendipity), sabrina = studioFor('sabrina', COMPANION_DEFAULTS.sabrina)
  assert.deepEqual([serendipity.wig, sabrina.wig], ['wave', 'bouffant'])
  assert.deepEqual(serendipity.over, { face: ['serendipity-makeup-signature.webp'], tattoo: [] })
  assert.deepEqual(sabrina.over, { face: ['sabrina-freckles.webp', 'sabrina-makeup-signature.webp'], tattoo: ['sabrina-tattoo.webp'] })
  const bare = studioFor('sabrina', { ...COMPANION_DEFAULTS.sabrina, makeover: { ...makeover, shape: { ...makeover.shape, height: 10, arms: -5 }, makeup: 'none', freckles: false, tattoo: false } })
  assert.deepEqual([bare.over, bare.eyeshadow, bare.shape.arms], [{ face: [], tattoo: [] }, null, -.5])
  assert.ok(bare.size > 1 && !('height' in bare.shape))
})

test('a clear picture changes only the pixels it covers', () => {
  const pixels = Uint8Array.of(100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255)
  layOver(pixels, Uint8Array.of(200, 0, 0, 0, 200, 0, 0, 255, 200, 200, 200, 51))
  assert.deepEqual([...pixels], [100, 100, 100, 255, 200, 0, 0, 255, 120, 120, 120, 255])
})

test('the tablet page reaches every slider, the hair both ways and each extra', () => {
  SHAPE_SLIDERS.forEach((slider, i) => {
    const { x, y } = shapeSpot(i)
    assert.equal(tabletActionAt('avatar-makeover', x + 10, y + 10), `avatar-shape-${slider}-less`)
    assert.equal(tabletActionAt('avatar-makeover', x + 300, y + 10), `avatar-shape-${slider}-more`)
  })
  for (const [i, { action, x, width }] of MAKEOVER_ROW.entries()) {
    assert.equal(tabletActionAt('avatar-makeover', x + width / 2, 390), action)
    assert.ok(isAvatarAction(action))
    assert.ok(x + width <= (MAKEOVER_ROW[i + 1]?.x ?? 736), 'buttons do not overlap')
  }
})

test('a family account makes a sister over, tries it on, and saves it', async () => {
  const card = { slug: 'serendipity', name: 'Serendipity', editable: true, version: 1, revision: 0, appearance: COMPANION_DEFAULTS.serendipity }
  const writes: { slug: string; update: { baseRevision: number; appearance: unknown } }[] = []
  const roster = new CompanionRoster(() => ({ origin: 'https://room.test', bearer: 'a.b.1', current: () => true }), async (_input, init) => {
    const body = JSON.parse(String(init?.body))
    if (body.action === 'load') return Response.json({ companions: [card] })
    writes.push(body)
    return Response.json({ ...card, revision: 1, appearance: body.update.appearance })
  })
  const mine = { version: 1 as const, revision: 0, appearance: COMPANION_DEFAULTS.serendipity }
  const wardrobe = new AvatarWardrobe(new AvatarDraft({ available: () => true, load: async () => mine, save: async () => { throw Error('not hers') } }), () => undefined, roster)
  wardrobe.setMode('account')
  await roster.refresh()
  assert.equal(wardrobe.makeover(), null, 'your own room body has no sliders')
  wardrobe.setSubject('serendipity')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(wardrobe.trying().size, 0)
  wardrobe.activate('avatar-shape-hips-more')
  wardrobe.setShape('height', 99)
  wardrobe.activate('avatar-hair-back')
  wardrobe.activate('avatar-extra-freckles')
  wardrobe.setMakeup('neon')
  wardrobe.setMakeup('nonsense')
  const tried = wardrobe.trying().get('serendipity')
  assert.deepEqual([tried?.makeover?.shape.hips, tried?.makeover?.shape.height, tried?.makeover?.makeup, tried?.makeover?.freckles], [2, 10, 'neon', true])
  assert.equal(tried?.head?.hairstyle, HEAD_FEATURES.hairstyle.at(-1), 'back from the first style is the last')
  wardrobe.activate('avatar-save')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(writes.map(w => [w.slug, w.update.baseRevision, w.update.appearance]), [['serendipity', 0, tried]])
  assert.equal(wardrobe.trying().size, 0)
})

test('a large set fetches each file once, when asked, and never one that fails its check', async () => {
  const bytes = new TextEncoder().encode('hair')
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('')
  const asked: string[] = []
  const file = lazyRoomSet('sister-studio', async input => {
    const name = new URL(String(input)).pathname.split('/').pop()!
    asked.push(name)
    if (name === 'manifest.json') return Response.json({ version: 1, sets: { 'sister-studio': [{ file: 'a.glb', bytes: 4, sha256 }, { file: 'b.glb', bytes: 4, sha256: '0'.repeat(64) }] } })
    return new Response(bytes)
  })
  const [first, again] = await Promise.all([file('a.glb'), file('a.glb')])
  assert.equal(first?.byteLength, 4)
  assert.equal(first, again)
  assert.deepEqual(asked, ['manifest.json', 'a.glb'])
  assert.equal(await file('b.glb'), null)
  assert.equal(await file('unlisted.glb'), null)
  assert.equal(asked.includes('unlisted.glb'), false)
})
