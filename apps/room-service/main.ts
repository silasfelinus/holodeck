import { readFile } from 'node:fs/promises'
import { createRoomService } from './service.ts'
import { kindRobotsAdapter } from '../../packages/kr-adapter/index.ts'

const { HOLODECK_ROOT, HOLODECK_ORIGINS, HOLODECK_TLS_KEY, HOLODECK_TLS_CERT } = process.env
if (!HOLODECK_ROOT || !HOLODECK_ORIGINS) throw new Error('Configure private storage and trusted origins')
if (Boolean(HOLODECK_TLS_KEY) !== Boolean(HOLODECK_TLS_CERT)) throw new Error('Configure both TLS files')
const tls = HOLODECK_TLS_KEY && HOLODECK_TLS_CERT
  ? { key: await readFile(HOLODECK_TLS_KEY), cert: await readFile(HOLODECK_TLS_CERT) } : undefined
const service = createRoomService({
  root: HOLODECK_ROOT,
  origins: HOLODECK_ORIGINS.split(',').map(x => x.trim()),
  identity: kindRobotsAdapter(process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org'),
  tls,
})
await service.listen(Number(process.env.HOLODECK_PORT || 8787), process.env.HOLODECK_HOST || '127.0.0.1')
console.log('Holodeck room service listening')
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => { await service.close(); process.exit(0) })
}
