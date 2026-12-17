import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AvatarDraft } from '../apps/client/src/avatarDraft.ts'
import { AvatarClientError } from '../apps/client/src/avatarAccountClient.ts'
import type { AvatarAccount, AvatarUpdate, PlayerAppearance } from '../packages/scene-protocol/player-appearance.ts'

const appearance: PlayerAppearance = { body: 'default', skin: '#123456', hair: '#234567', outfit: '#345678', gloves: '#456789' }
const changed: PlayerAppearance = { ...appearance, outfit: '#abcdef' }
const account = (revision: number, value = appearance): AvatarAccount => ({ version: 1, revision, appearance: { ...value } })

test('preview edits are private and detached; cancel is local and save/reset explicit', async () => {
  const writes: AvatarUpdate[] = []
  const draft = new AvatarDraft({ available: () => true, load: async () => account(4),
    save: async update => { writes.push(update); return account(update.baseRevision + 1, update.appearance ?? appearance) } })
  assert.equal(await draft.save(), false)
  assert.equal(await draft.load(), true)
  assert.equal(draft.edit({ ...changed, extra: true }), false)
  assert.equal(draft.edit(changed), true)
  assert.equal(draft.view().dirty, true)
  draft.view().appearance!.outfit = '#000000'
  assert.equal(draft.view().appearance!.outfit, changed.outfit)
  assert.equal(draft.cancel(), true)
  assert.equal(draft.view().dirty, false)
  assert.deepEqual(writes, [])
  assert.equal(draft.edit(changed), true)
  assert.equal(await draft.save(), true)
  assert.equal(draft.view().dirty, false)
  assert.deepEqual(writes[0], { baseRevision: 4, appearance: changed })
  assert.equal(await draft.reset(), true)
  assert.deepEqual(writes[1], { baseRevision: 5, appearance: null })
  assert.deepEqual(draft.view().appearance, appearance)
})

test('conflict and uncertain writes require a fresh load before further writes', async () => {
  for (const code of ['conflict', 'unknown-write'] as const) {
    let writes = 0
    const draft = new AvatarDraft({ available: () => true, load: async () => account(8),
      save: async () => { writes++; throw new AvatarClientError(code) } })
    await draft.load()
    draft.edit(changed)
    assert.equal(await draft.save(), false)
    assert.equal(draft.view().status, 'reload-required')
    assert.equal(draft.view().canSave, false)
    assert.equal(await draft.reset(), false)
    assert.equal(writes, 1)
    assert.equal(await draft.load(), true)
    assert.equal(draft.view().status, 'editing')
    assert.equal(draft.view().dirty, false)
  }
})

test('late save completion cannot replace a new account; busy actions do not overlap', async () => {
  let release!: (value: AvatarAccount) => void
  let revision = 4
  const draft = new AvatarDraft({ available: () => true, load: async () => account(revision),
    save: async () => new Promise<AvatarAccount>(resolve => { release = resolve }) })
  await draft.load()
  draft.edit(changed)
  const pending = draft.save()
  assert.equal(draft.view().status, 'saving')
  assert.equal(await draft.load(), false)
  assert.equal(await draft.reset(), false)
  draft.clear()
  assert.equal(draft.view().appearance, null)
  revision = 20
  await draft.load()
  release(account(5, changed))
  assert.equal(await pending, false)
  assert.deepEqual(draft.view().appearance, appearance)
  assert.equal(draft.view().status, 'editing')
})

test('unavailable or forbidden accounts clear private previews and receipt mismatch blocks save', async () => {
  const denied = new AvatarDraft({ available: () => true, load: async () => account(1),
    save: async () => { throw new AvatarClientError('forbidden') } })
  await denied.load()
  denied.edit(changed)
  assert.equal(await denied.save(), false)
  assert.equal(denied.view().appearance, null)
  const mismatch = new AvatarDraft({ available: () => true, load: async () => account(1),
    save: async () => account(2) })
  await mismatch.load()
  mismatch.edit(changed)
  assert.equal(await mismatch.save(), false)
  assert.equal(mismatch.view().status, 'reload-required')
})
