import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { parseUp, tailnetIdentity, ecosystem, pickLocation, roomDraft } from '../tools/holodeck-up.mjs'
import { parseDraft } from '../packages/scene-protocol/index.ts'

test('up arguments need an absolute media folder and distinct ports', () => {
  assert.throws(() => parseUp([]), /--media/)
  assert.throws(() => parseUp(['--media', '/m', '--port', '5173']), /different ports/)
  const options = parseUp(['room', '--media', join('/srv', 'holodeck-media')])
  assert.deepEqual([options.command, options.rooms, options.port], ['room', join('/srv', 'holodeck-rooms'), 8787])
})

test('tailnet identity comes only from a signed-in ts.net name and IPv4 address', () => {
  assert.deepEqual(tailnetIdentity({ Self: { DNSName: 'Silas-PC.tail1234.ts.net.', TailscaleIPs: ['fd7a::1', '100.70.1.2'] } }), { name: 'silas-pc.tail1234.ts.net', ip: '100.70.1.2' })
  assert.throws(() => tailnetIdentity({ Self: { DNSName: '', TailscaleIPs: [] } }), /Tailscale/)
  assert.throws(() => tailnetIdentity({ Self: { DNSName: 'evil.example.com.', TailscaleIPs: ['100.1.1.1'] } }), /Tailscale/)
})

test('pm2 file binds both apps to the tailnet address on one HTTPS host', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-up-'))
  try {
    const file = join(scratch, 'holodeck.config.cjs')
    await writeFile(file, ecosystem({ node: 'C:\\node\\node.exe', name: 'pc.tail1.ts.net', ip: '100.70.1.2', port: 8787, clientPort: 5173,
      rooms: 'D:\\holodeck-rooms', media: 'D:\\holodeck-media', key: 'D:\\k', cert: 'D:\\c' }))
    const { apps } = createRequire(import.meta.url)(file)
    const [room, client] = apps
    assert.deepEqual([room.name, room.env.HOLODECK_HOST, room.env.HOLODECK_ORIGINS, room.env.HOLODECK_ROOT, room.interpreter],
      ['holodeck-room', '100.70.1.2', 'https://pc.tail1.ts.net:5173', 'D:\\holodeck-rooms', 'C:\\node\\node.exe'])
    assert.deepEqual(client.args, ['--host', '100.70.1.2', '--port', '5173', '--strictPort'])
    assert.equal(client.env.HOLODECK_CLIENT_HOST, 'pc.tail1.ts.net')
    assert.match(client.env.HOLODECK_ROOM_SERVICE, /^https:\/\/pc\.tail1\.ts\.net:\d+$/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('room draft is accepted by the scene protocol and anchors to a usable location', () => {
  const rows = [{ id: 3, dreamType: 'LOCATION', isActive: true, isMature: true }, { id: 4, dreamType: 'STORY', isActive: true, isMature: false },
    { id: 9, dreamType: 'LOCATION', isActive: true, isMature: false }]
  assert.equal(pickLocation(rows).id, 9)
  assert.equal(pickLocation([]), undefined)
  const draft = roomDraft('0b7a6c1e-1111-4222-8333-444455556666', 9, 1, [1, 1279])
  assert.deepEqual(draft.access, { ownerId: 1, editors: [], viewers: [1279] })
  assert.equal(parseDraft(draft).locationId, 9)
})

test('a pasted session token is found inside quotes and paste markers', async () => {
  const { sessionToken } = await import('../tools/holodeck-up.mjs')
  const jwt = 'eyJhbGciOiJI.eyJpZCI6MTIzfQ.c2lnbmF0dXJl_-9'
  assert.equal(sessionToken('[200~"' + jwt + '"[201~'), jwt)
  assert.equal(sessionToken('undefined'), null)
  assert.equal(sessionToken(''), null)
})
