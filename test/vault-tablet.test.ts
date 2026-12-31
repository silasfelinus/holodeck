import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_VAULT_BATCH, parseVaultBatchQueueRequest, parseVaultList, parseVaultQueueRequest, vaultShelf } from '../packages/scene-protocol/vault.ts'
import type { VaultPack } from '../packages/scene-protocol/vault.ts'
import { VAULT_TABLET_ENTRY, vaultRowRect, vaultTabletActionAt, isVaultTabletAction, VAULT_TABLET_BUTTONS } from '../apps/client/src/vaultLayout.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'
import { VaultClient } from '../apps/client/src/vaultClient.ts'
import { VaultShelf } from '../apps/room-service/vault.ts'

const pack = (id: string, name: string, extra: Partial<VaultPack> = {}): VaultPack =>
  ({ id: id.repeat(16).slice(0, 16), name, label: 'Not imported yet', canQueue: true, queued: false, imported: false, delivered: 0, ...extra })

test('vault messages carry only canonical ids and screen-safe text', () => {
  assert.deepEqual(parseVaultQueueRequest({ packId: '0123456789abcdef' }), { packId: '0123456789abcdef' })
  for (const bad of [{ packId: 'C:\\Fab' }, { packId: '0123456789ABCDEF' }, { packId: '0123456789abcdef', path: 'x' }, {}])
    assert.throws(() => parseVaultQueueRequest(bad))
  assert.deepEqual(parseVaultBatchQueueRequest({ packIds: ['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'] }), { packIds: ['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb'] })
  for (const invalid of [[], ['AAAAAAAAAAAAAAAA'], ['aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa'], Array.from({ length: 11 }, (_, i) => i.toString(16).padStart(16, '0')), ['../fab'], 'aaaaaaaaaaaaaaaa'])
    assert.throws(() => parseVaultBatchQueueRequest({ packIds: invalid }))
  assert.throws(() => parseVaultBatchQueueRequest({ packIds: ['aaaaaaaaaaaaaaaa'], path: 'x' }))
  const list = parseVaultList({ packs: [{ ...pack('a', 'Sax\u202e pack'), name: 'Sax\u202e pack' }], imported: 0, queued: 0, total: 1 })
  assert.equal(list.packs[0]!.name, 'Sax pack')
  assert.throws(() => parseVaultList({ packs: [{ ...pack('a', 'x'), extra: 1 }], imported: 0, queued: 0, total: 1 }))
})

test('the shelf filters not imported, queued or all, and every search word must match', () => {
  const packs = [pack('a', 'Village Pack'), pack('b', 'Musical Instruments', { queued: true }), pack('c', 'Abandoned Hospital', { imported: true, queued: true })]
  assert.deepEqual(vaultShelf(packs, 'unimported', '').map(p => p.name), ['Musical Instruments', 'Village Pack'])
  assert.deepEqual(vaultShelf(packs, 'queued', '').map(p => p.name), ['Musical Instruments'])
  assert.deepEqual(vaultShelf(packs, 'all', '').map(p => p.name), ['Abandoned Hospital', 'Musical Instruments', 'Village Pack'])
  assert.deepEqual(vaultShelf(packs, 'all', 'music INSTR').map(p => p.name), ['Musical Instruments'])
  assert.deepEqual(vaultShelf(packs, 'all', 'sax'), [])
})

test('the vault page is reached from Assets and its rows and buttons hit where they are drawn', () => {
  assert.equal(tabletActionAt('assets', VAULT_TABLET_ENTRY.x + 5, VAULT_TABLET_ENTRY.y + 5), 'vault')
  assert.equal(tabletActionAt('assets', 40, 230), 'asset-refresh')
  const row = vaultRowRect(3)
  assert.equal(tabletActionAt('vault', row.x + 10, row.y + 10), 'vault-row-3')
  for (const [action, rect] of Object.entries(VAULT_TABLET_BUTTONS)) {
    assert.equal(vaultTabletActionAt(rect.x + 2, rect.y + 2), action)
    assert.ok(isVaultTabletAction(action))
    assert.ok(rect.y + rect.height <= 512 && rect.x + rect.width <= 736)
  }
  assert.equal(tabletActionAt('vault', 600, 480), 'assets')
  assert.equal(tabletActionAt('vault', 600, 480, { vaultReview: true }), 'vault-confirm')
  assert.equal(tabletActionAt('vault', 250, 480, { vaultReview: true }), 'vault-cancel')
  assert.equal(tabletActionAt('vault', 45, 200, { vaultReview: true }), null)
  assert.equal(tabletActionAt('vault-search', 600, 170), 'vault')
  assert.equal(tabletActionAt('vault-search', 40, 215), 'search-key-a')
  for (let i = 0; i < 4; i++) assert.ok(vaultRowRect(i).y + vaultRowRect(i).height < vaultRowRect(i + 1).y)
  assert.ok(vaultRowRect(4).y + vaultRowRect(4).height < VAULT_TABLET_BUTTONS['vault-prev'].y)
})

test('tablet selects across pages, reviews clear names, cancels safely and retries the same exact request', async t => {
  const packs = [
    pack('a', 'A First'), pack('b', 'B Held', { canQueue: false }), pack('c', 'C Town'),
    pack('d', 'D Tree'), pack('e', 'E Hill'), pack('f', 'F River'), pack('7', 'G Music'),
  ]
  const sent: { path: string; body: any }[] = []
  let attempts = 0
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const path = String(url).split('/').pop()!, body = JSON.parse(String(init.body))
    sent.push({ path, body })
    if (path === 'vault-queue-batch') {
      attempts += 1
      const accepted = attempts === 1 ? body.packIds.slice(0, 1) : body.packIds
      for (const id of accepted) {
        const target = packs.find(p => p.id === id)!
        target.queued = true; target.canQueue = false; target.label = 'Queued: imports when the PC is free'
      }
      if (attempts === 1) return new Response('{}', { status: 503 })
    }
    return new Response(JSON.stringify({ packs, imported: 0, queued: packs.filter(p => p.queued).length, total: packs.length }), { status: 200 })
  }) as typeof fetch
  const client = new VaultClient()
  client.configure('https://pc.example', 'room-1', 'token')
  await client.refresh()
  assert.deepEqual(sent.map(p => p.path), ['vault-list'])
  assert.equal(client.snapshot().canImport, false)
  await client.confirm()
  client.activate('vault-row-1')
  assert.equal(client.snapshot().canImport, false)
  client.activate('vault-row-0')
  client.activate('vault-next')
  client.activate('vault-row-1')
  assert.equal(client.snapshot().importLabel, 'Review 2 selected')
  client.activate('vault-import')
  assert.deepEqual(client.snapshot().review, ['A First', 'G Music'])
  client.activate('vault-cancel')
  assert.equal(client.snapshot().review, null)
  assert.equal(sent.length, 1)
  for (const key of ['key-m', 'key-u', 'key-s'] as const) client.editSearch(key)
  client.editSearch('submit')
  assert.deepEqual(client.snapshot().rows.map(r => r.name), ['G Music'])
  client.activate('vault-import')
  const pending = client.confirm()
  await client.confirm() // Repeated press cannot issue a second in-flight request.
  await pending
  assert.equal(attempts, 1)
  assert.match(client.snapshot().status, /retry the same selection/i)
  assert.deepEqual(client.snapshot().review, ['A First', 'G Music'])
  await client.confirm()
  assert.deepEqual(sent.slice(1), Array.from({ length: 2 }, () => ({ path: 'vault-queue-batch', body: { packIds: ['aaaaaaaaaaaaaaaa', '7777777777777777'] } })))
  assert.match(client.snapshot().status, /Submitted 2/)
  assert.equal(client.snapshot().review, null)
  assert.equal(client.snapshot().canImport, false)
  assert.equal(packs[1]!.queued, false)
  client.configure('https://pc.example', 'room-2', 'new-session')
  assert.equal(client.snapshot().query, '')
  assert.equal(client.snapshot().review, null)
})

test('tablet caps selections across pages and clears a private review on session change', async t => {
  const packs = Array.from({ length: MAX_VAULT_BATCH + 1 }, (_, i) =>
    ({ ...pack('0', 'Pack ' + String(i).padStart(2, '0')), id: i.toString(16).padStart(16, '0') }))
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ packs, imported: 0, queued: 0, total: packs.length })))
  const client = new VaultClient()
  client.configure('https://pc.example', 'room-1', 'owner')
  await client.refresh()
  for (let index = 0; index < packs.length; index++) {
    if (index && index % 5 === 0) client.activate('vault-next')
    client.activate(('vault-row-' + index % 5) as 'vault-row-0')
  }
  assert.equal(client.snapshot().importLabel, 'Review 10 selected')
  assert.match(client.snapshot().status, /up to 10/)
  client.activate('vault-import')
  assert.equal(client.snapshot().review?.length, MAX_VAULT_BATCH)
  client.clear()
  assert.equal(client.snapshot().review, null)
  assert.equal(client.snapshot().canImport, false)
})

test('the host shelf runs the vault tool with "latest" and labels rows the way the command does', async () => {
  const calls: string[][] = []
  const shelf = new VaultShelf('/srv/work', async args => {
    calls.push(args)
    return JSON.stringify([
      { id: 'aaaaaaaaaaaaaaaa', name: 'Village Pack-0a', root: 'fab', accountingState: 'needs-unreal', queued: false, status: 'blocked-dependencies', delivered: 0, reason: 'x' },
      { id: 'bbbbbbbbbbbbbbbb', name: 'Walls', root: 'fab', accountingState: 'portable-ready', queued: false, status: 'not-unreal', delivered: 0, reason: null },
      { id: 'cccccccccccccccc', name: 'Kitten', root: 'fab', accountingState: 'needs-unreal', queued: false, status: 'held', delivered: 0, reason: 'held-license' },
    ])
  })
  const list = await shelf.list()
  assert.deepEqual(calls, [['list', 'latest', '/srv/work']])
  assert.deepEqual(list.packs.map(p => [p.label, p.canQueue]), [
    ['Blocked: needs Unreal engine pieces', true], ['Already portable (no Unreal step)', false], ['Held: no licence record in the ledger', false]])
  await shelf.list()
  assert.equal(calls.length, 1, 'a second look within 30 s reuses the listing')
  await assert.rejects(shelf.queue('dddddddddddddddd'), /cannot be queued/)
})
