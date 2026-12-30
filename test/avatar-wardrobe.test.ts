import assert from 'node:assert/strict'
import test from 'node:test'
import { AvatarDraft } from '../apps/client/src/avatarDraft.ts'
import { AVATAR_PRESETS, AvatarWardrobe, BROWSER_AVATAR_KEY, BrowserAvatarStore } from '../apps/client/src/avatarWardrobe.ts'
import type { AvatarAccount } from '../packages/scene-protocol/player-appearance.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'

test('browser wardrobe saves validated colors, rejects stale writes, and reloads independently', async () => {
  const raw = new Map<string, string>()
  const storage = { getItem: (key: string) => raw.get(key) ?? null, setItem: (key: string, value: string) => { raw.set(key, value) } }
  const guest = new BrowserAvatarStore(() => storage)
  assert.equal((await guest.load()).revision, 0)
  const look = AVATAR_PRESETS[1].appearance
  await guest.save({ baseRevision: 0, appearance: look })
  assert.deepEqual((await new BrowserAvatarStore(() => storage).load()).appearance, look)
  assert.deepEqual([...raw.keys()], [BROWSER_AVATAR_KEY])
  await assert.rejects(guest.save({ baseRevision: 0, appearance: AVATAR_PRESETS[2].appearance }), /conflict/)
  await assert.rejects(new BrowserAvatarStore(() => undefined).save({ baseRevision: 0, appearance: look }), /invalid/)
  raw.set(BROWSER_AVATAR_KEY, 'malformed guest record')
  assert.equal((await guest.load()).revision, 0)
})

test('account and guest saves stay separate, including across a late account reply', async () => {
  const values = new Map<string, string>()
  const guest = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
  const account: AvatarAccount = { revision: 0, version: 1, appearance: { ...AVATAR_PRESETS[2].appearance } }
  let finish!: (value: AvatarAccount) => void
  let accountWrites = 0
  const wardrobe = new AvatarWardrobe(new AvatarDraft({
    available: () => true,
    load: async () => account,
    save: () => { accountWrites++; return new Promise(resolve => { finish = resolve }) },
  }), () => guest)
  await wardrobe.load()
  wardrobe.choose(1)
  assert.equal(wardrobe.wornGloves(), undefined, 'preview is not worn before a save')
  wardrobe.activate('avatar-save')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(wardrobe.current().status, 'Saved in this browser.')
  assert.equal(wardrobe.wornGloves(), AVATAR_PRESETS[1].appearance.gloves)
  assert.equal(accountWrites, 0)
  wardrobe.setMode('account')
  await wardrobe.load()
  assert.deepEqual(wardrobe.current().appearance, account.appearance)
  wardrobe.color('gloves', '#112233')
  wardrobe.activate('avatar-save')
  assert.equal(accountWrites, 1)
  wardrobe.setMode('browser')
  await wardrobe.load()
  finish({ ...account, revision: 1, appearance: { ...account.appearance, gloves: '#112233' } })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(wardrobe.current().appearance, AVATAR_PRESETS[1].appearance)
  assert.deepEqual(JSON.parse(values.get(BROWSER_AVATAR_KEY)!).appearance, AVATAR_PRESETS[1].appearance)
})

test('tablet wardrobe has separate entry, adjustment, and explicit save controls', () => {
  assert.equal(tabletActionAt('looks', 310, 468), 'avatar-wardrobe')
  assert.equal(tabletActionAt('avatar-wardrobe', 350, 222), 'avatar-color-skin')
  assert.equal(tabletActionAt('avatar-wardrobe', 600, 294), 'avatar-color-gloves')
  assert.equal(tabletActionAt('avatar-wardrobe', 600, 435), 'avatar-save')
  assert.equal(tabletActionAt('avatar-wardrobe', 310, 430), null)
})

test('head choices persist in the browser and survive palette presets; tablet routes every slot', async () => {
  const values = new Map<string, string>()
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
  const wardrobe = new AvatarWardrobe(new AvatarDraft(new BrowserAvatarStore(() => undefined)), () => storage)
  await wardrobe.load()
  wardrobe.setHead('hairstyle', 'curls')
  wardrobe.activate('avatar-head-eyes')
  wardrobe.setHead('iris', 'green')
  wardrobe.choose(2)
  assert.equal(wardrobe.current().appearance?.head?.hairstyle, 'curls')
  assert.equal(wardrobe.current().appearance?.head?.eyes, 'round')
  wardrobe.setHead('hairstyle', 'invalid')
  assert.equal(wardrobe.current().appearance?.head?.hairstyle, 'curls')
  wardrobe.activate('avatar-save')
  await new Promise(resolve => setImmediate(resolve))
  const loaded = await new BrowserAvatarStore(() => storage).load()
  assert.equal(loaded.appearance.head?.iris, 'green')
  assert.equal(tabletActionAt('avatar-wardrobe', 600, 480), 'avatar-head')
  for (const [i, slot] of ['hairstyle','eyes','brows','nose','mouth','beard','iris'].entries())
    assert.equal(tabletActionAt('avatar-head', i%2 === 0 ? 350 : 600, 225+Math.floor(i/2)*55), 'avatar-head-'+slot)
  assert.equal(tabletActionAt('avatar-head', 600, 480), 'avatar-save')
})

test('confirmed player reset uses current revision and keeps guest and account storage separate', async () => {
  const values = new Map<string, string>()
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
  const guest = new BrowserAvatarStore(() => storage)
  await guest.save({ baseRevision: 0, appearance: AVATAR_PRESETS[1].appearance })
  let account: AvatarAccount = { version: 1, revision: 9, appearance: { ...AVATAR_PRESETS[2].appearance } }
  const updates: unknown[] = []
  const wardrobe = new AvatarWardrobe(new AvatarDraft({
    available: () => true,
    load: async () => account,
    save: async update => {
      updates.push(update)
      account = { version: 1, revision: 10, appearance: { ...AVATAR_PRESETS[0].appearance } }
      return account
    },
  }), () => storage)
  await wardrobe.load()
  await wardrobe.resetPlayerLook()
  assert.equal((await guest.load()).revision, 2)
  assert.deepEqual((await guest.load()).appearance, AVATAR_PRESETS[0].appearance)
  assert.deepEqual(updates, [])
  wardrobe.setMode('account')
  await wardrobe.load()
  await wardrobe.resetPlayerLook()
  assert.deepEqual(updates, [{ baseRevision: 9, appearance: null }])
  assert.deepEqual(wardrobe.current().appearance, AVATAR_PRESETS[0].appearance)
  assert.equal(wardrobe.current().status, 'Saved look reset to defaults.')
  assert.equal((await guest.load()).revision, 2)
})
