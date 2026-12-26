// The public page of the music worlds' speed tests, served by the client's own server:
// worldSpeedPublic.ts says what is on it, and nothing else is read out. Without the
// folder it is an empty list.
import { SPEED_PAGE, speedPage } from '../../packages/resonance/worldSpeedPublic.ts'
import { readSpeedFolder } from '../../packages/resonance/worldSpeedFiles.ts'

/** Read again at most this often, whoever asks and however often. */
const FRESH_MS = 10_000
export function speedPageHost(folder, now = Date.now) {
  let page, until = -Infinity
  const read = async () => JSON.stringify(speedPage(folder ? (await readSpeedFolder(folder)).results : []), null, 1) + '\n'
  return async (req, res, next) => {
    if ((req.url ?? '').split('?')[0] !== SPEED_PAGE) { next(); return }
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(req.method === 'HEAD' ? undefined : body) }
    if (req.method !== 'GET' && req.method !== 'HEAD') { send(405, '{"error":"method_not_allowed"}'); return }
    if (now() >= until) { until = now() + FRESH_MS; page = read() }
    try { send(200, await page) } catch { until = -Infinity; send(503, '{"error":"unavailable"}') }
  }
}
