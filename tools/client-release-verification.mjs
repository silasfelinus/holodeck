// Verify the exact generated client release, not just a listening room service.
const validSha = value => typeof value === 'string' && /^[0-9a-f]{7,40}$/.test(value)
const validId = value => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value)

export function validateRelease(release) {
  if (!validSha(release?.sha) || !validId(release?.releaseId))
    throw new Error('Client build has no valid Git commit or release ID; the running client was not restarted')
  return release
}

export async function probeClientRelease(client, expected, fetcher = fetch) {
  try {
    const res = await fetcher(client + '/holodeck-build.json', {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return { ok: false, note: 'HTTP ' + res.status }
    const info = await res.json()
    const running = validSha(info?.started?.sha) ? info.started.sha : 'unknown'
    const checkout = validSha(info?.checkout?.sha) ? info.checkout.sha : 'unknown'
    const note = 'expected ' + expected.sha + ', running ' + running + ', checkout ' + checkout
    const ok = info?.bundled === true && info.started?.releaseId === expected.releaseId &&
      running === expected.sha && checkout === expected.sha
    return { ok, note: note + (info?.started?.releaseId !== expected.releaseId ? ' (different release ID)' : '') }
  } catch {
    return { ok: false, note: 'client build endpoint unavailable or invalid' }
  }
}

export async function waitForClientRelease(client, expected, {
  probe = probeClientRelease, attempts = 30, pause = () => new Promise(done => setTimeout(done, 2000)),
} = {}) {
  let result = { ok: false, note: 'client not checked' }
  for (let attempt = 0; attempt < attempts; attempt++) {
    result = await probe(client, expected)
    if (result.ok) return result
    if (attempt + 1 < attempts) await pause()
  }
  return result
}
