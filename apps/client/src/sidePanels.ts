// The page's panels stand beside the picture (below it on a narrow screen), never on
// it (owner direction 2026-12-23). A button in the top bar or its More menu opens
// one and puts the last one away; the panel's own heading closes it again.
const NARROW = '(max-width: 760px), (orientation: portrait) and (max-width: 900px)'

export function createSidePanels() {
  const side = document.getElementById('side')!, menu = document.getElementById('more-menu') as HTMLDetailsElement
  const panels = [...side.querySelectorAll<HTMLDetailsElement>(':scope > details')]
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-panel]')]
  const buttonOf = (panel: HTMLElement) => buttons.find(button => button.dataset.panel === panel.id)
  const show = (panel: HTMLDetailsElement, open: boolean) => {
    if (open) for (const other of panels) if (other !== panel) other.open = false
    panel.open = open
    if (open) panel.scrollIntoView({ block: 'nearest' })
  }
  let newest = 0
  for (const panel of panels) panel.addEventListener('toggle', () => {
    buttonOf(panel)?.setAttribute('aria-expanded', String(panel.open))
    // One the picture opened by itself, as a gallery screen does, comes on top of any other, under the tablet.
    if (panel.open) panel.style.order = String(--newest)
  })
  for (const button of buttons) {
    const panel = document.getElementById(button.dataset.panel!) as HTMLDetailsElement
    button.setAttribute('aria-controls', panel.id); button.setAttribute('aria-expanded', String(panel.open))
    button.addEventListener('click', () => show(panel, !panel.open))
  }
  // The menu lists only what there is just now, and folds after a choice, a press elsewhere or Escape.
  menu.addEventListener('toggle', () => {
    if (menu.open) for (const button of menu.querySelectorAll<HTMLButtonElement>('[data-panel]')) button.hidden = document.getElementById(button.dataset.panel!)!.hidden
  })
  menu.addEventListener('click', event => { if ((event.target as HTMLElement).closest('button')) menu.open = false })
  document.addEventListener('pointerdown', event => { if (menu.open && !menu.contains(event.target as Node)) menu.open = false })
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary')?.focus() } })
  return {
    /** Where there is room beside the picture, the places to go stand open under the tablet from the start. */
    begin() { if (!matchMedia(NARROW).matches && !panels.some(panel => panel.open)) (document.getElementById('places-panel') as HTMLDetailsElement).open = true },
    /** After a jump: on a narrow screen the list makes way for the picture. */
    makeWay() { if (matchMedia(NARROW).matches) for (const panel of panels) panel.open = false },
  }
}
