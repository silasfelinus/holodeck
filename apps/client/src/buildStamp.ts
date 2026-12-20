// Which Holodeck commit is running, so a headset test can be matched to main.
// The private deployment reports both its served release and checkout.
declare const __HOLODECK_COMMIT__: { sha: string; date: string }
export type BuildInfo = { sha: string; date: string; stale: boolean; note: string }

export function describeBuild(started: { sha: string; date: string }, checkout?: { sha?: unknown; date?: unknown }, bundled = false): BuildInfo {
  const live = typeof checkout?.sha === 'string' && /^[0-9a-f]{7,40}$/.test(checkout.sha) ? checkout.sha : undefined
  const date = typeof checkout?.date === 'string' ? checkout.date : started.date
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
      return describeBuild(started, info.checkout, info.bundled === true)
    }
  } catch {}
  return describeBuild(started)
}
