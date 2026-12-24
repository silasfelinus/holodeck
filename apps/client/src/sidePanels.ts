// The tablet's pages that are made of page and not of paint: signing in, lists,
// players, anything that is typed in (owner direction 2026-12-23: "all those options
// we see should be on the tablet controls"). One at a time lies under the tablet's
// tabs. Its heading, or any tab, puts it away again.
export type SheetHooks = {
  /** Which page lies on the tablet's face now, or none. */
  covered(by: string | null): void
}
export function createSidePanels(hooks: SheetHooks) {
  const sheets = document.getElementById('sheets')!
  const panels = [...sheets.querySelectorAll<HTMLDetailsElement>(':scope > details')]
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-panel]')]
  const find = (id: string) => panels.find(panel => panel.id === id)!
  let covered: string | null = null
  const tell = () => { const now = panels.find(panel => panel.open)?.id ?? null; if (now !== covered) hooks.covered(covered = now) }
  const show = (panel: HTMLDetailsElement | null) => { for (const other of panels) if (other !== panel) other.open = false; if (panel) panel.open = true; tell() }
  // One that opens by itself, as a gallery screen's does, puts away the one before it too.
  for (const panel of panels) panel.addEventListener('toggle', () => {
    if (panel.open) for (const other of panels) if (other !== panel) other.open = false
    tell()
  })
  for (const button of buttons) button.addEventListener('click', () => show(find(button.dataset.panel!)))
  const more = find('more-panel')
  more.addEventListener('toggle', () => {
    // The list has only what there is just now.
    if (more.open) for (const button of buttons) button.hidden = find(button.dataset.panel!).hidden
  })
  sheets.addEventListener('keydown', event => { if (event.key === 'Escape' && covered) { event.stopPropagation(); show(null) } })
  // Whatever else is on the list has a window of its own.
  more.addEventListener('click', event => { const button = (event.target as HTMLElement).closest('button'); if (button && !button.dataset.panel) show(null) })
  return {
    /** Which page lies on the tablet, if one does. */
    get covered() { return covered },
    /** Asked for by name it is told again: it may be open on a tablet that was put away with it. */
    show(id: string) { show(find(id)); hooks.covered(covered) },
    toggle(id: string) { const panel = find(id); show(panel.open ? null : panel) },
    close: () => show(null),
  }
}
