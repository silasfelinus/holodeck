// One-shot private media startup check, run by tools/holodeck-up.mjs under pm2.
//
// Windows keeps network-share sign-ins per logon session. An SSH shell
// (Termius) has none, so a share the room service reads perfectly well looks
// missing from there. pm2 starts its apps in its own logon, so checking from
// a pm2 app answers for the session that actually serves Holodeck.
//
//   node tools/media-check.mjs <media folder> <rooms folder> <result file>
//
// Writes only { ok, error }, where error is the loader's fixed phase label.
import { rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'

const [media, rooms, result] = process.argv.slice(2)
const outcome = await loadMediaCatalog({ configPath: join(media, 'media-config.json'),
  keyPath: join(media, 'media-id.key'), roomRoot: rooms,
  tlsEnabled: true, identity: kindRobotsAdapter('https://kindrobots.org') })
  .then(() => ({ ok: true }), error => ({ ok: false, error: error.message }))
// Renamed into place, so the launcher never reads half a file.
await writeFile(result + '.tmp', JSON.stringify(outcome))
await rename(result + '.tmp', result)
process.exit(0)
