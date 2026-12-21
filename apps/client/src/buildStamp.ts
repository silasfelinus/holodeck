// Which Holodeck commit is running, so a headset test can be matched to main.
// The private deployment reports both its served release and checkout.
type Release = { sha: string; date: string; releaseId?: string }
declare const __HOLODECK_COMMIT__: Release
export type BuildInfo = { sha: string; date: string; stale: boolean; note: string }

export function describeBuild(started: Release, checkout?: { sha?: unknown; date?: unknown }, bundled = false, served?: { sha?: unknown; releaseId?: unknown }): BuildInfo {
  const live = typeof checkout?.sha === 'string' && /^[0-9a-f]{7,40}$/.test(checkout.sha) ? checkout.sha : undefined
  const date = typeof checkout?.date === 'string' ? checkout.date : started.date
  if (bundled && typeof served?.sha === 'string' && /^[0-9a-f]{7,40}$/.test(served.sha)) {
    if (live && served.sha !== live)
      return { ...started, stale: true, note: 'build ' + started.sha + ' · server serving ' + served.sha + ', checkout ' + live + ' differs; rerun holodeck-up on host' }
    if (started.sha !== 'unknown' && (started.sha !== served.sha ||
      (typeof served.releaseId === 'string' && started.releaseId !== served.releaseId)))
      return { ...started, stale: true, note: 'build ' + started.sha + ' · newer client available, reload this page' }
  }
  if (!live) return { sha: started.sha, date: started.date, stale: false, note: 'build ' + started.sha }
  const stale = started.sha !== 'unknown' && live !== started.sha
  if (bundled) return { ...started, stale, note: 'build ' + started.sha + (stale ? ' · checkout ' + live + ' differs, rerun holodeck-up' : '') }
  // Dev source edits are served live, but a server started before the pull still
  // runs the old Vite config and dependency bundle until it is restarted.
  return { sha: live, date, stale, note: 'build ' + live + (stale ? ' · server started on ' + started.sha + ', rerun holodeck-up' : '') }
}

export async function loadBuild(fetcher: typeof fetch = fetch): Promise<BuildInfo> {
  const started = typeof __HOLODECK_COMMIT__ === 'object' ? __HOLODECK_COMMIT__ : { sha: 'unknown', date: '' }
  try {
    const res = await fetcher('/holodeck-build.json', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(4000) })
    if (res.ok && (res.headers.get('Content-Type') ?? '').includes('json')) {
      const info = await res.json()
      return describeBuild(started, info.checkout, info.bundled === true, info.started)
    }
  } catch {}
  return describeBuild(started)
}
