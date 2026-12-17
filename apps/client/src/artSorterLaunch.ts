// Canonical private gallery handoff; no credentials, arbitrary URL, iframe or
// duplicated archive logic. Authorization must be fresh after XR exit.
export const ART_SORTER_DESTINATION = 'https://kindrobots.org/butterfly-gallery'
type LaunchResult = 'launched' | 'denied' | 'stale' | 'xr-exit-failed' | 'failed'
type LaunchActions = {
  authorize: () => Promise<boolean>
  exitXR: () => Promise<boolean>
  current: () => boolean
  disconnect: () => void
  navigate: () => void
}
export async function authorizeSorterLaunch(actions: LaunchActions): Promise<LaunchResult> {
  try {
    if (!actions.current()) return 'stale'
    const allowed = await actions.authorize()
    if (!actions.current()) return 'stale'
    if (!allowed) return 'denied'
    let exited = false
    try { exited = await actions.exitXR() } catch { /* no navigation */ }
    if (!actions.current()) return 'stale'
    if (!exited) return 'xr-exit-failed'
    const stillAllowed = await actions.authorize()
    if (!actions.current()) return 'stale'
    if (!stillAllowed) return 'denied'
    actions.disconnect()
    actions.navigate()
    return 'launched'
  } catch { return 'failed' }
}
