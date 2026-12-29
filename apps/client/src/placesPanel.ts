// The page's Places list: a picture for every place, and one press to be there.
// The pictures are Kind Robots' own, through this page's proxies; until one
// comes, and where there is none, the place's own colours stand in.
import { HERE, matches, placeGroups, placePicture } from './placesList'

export function createPlacesPanel(go: (id: string) => void) {
  const panel = document.getElementById('places-panel') as HTMLDetailsElement
  const list = document.getElementById('places-list')!, find = document.getElementById('places-find') as HTMLInputElement
  const tiles = new Map<string, HTMLButtonElement>()
  const sections = placeGroups().map(group => {
    const section = document.createElement('section'), title = document.createElement('h3'), grid = document.createElement('div')
    title.textContent = group.title; grid.className = 'places__grid'
    const rows = group.places.map(place => {
      const tile = document.createElement('button'), name = document.createElement('strong'), line = document.createElement('small')
      tile.type = 'button'; tile.disabled = !!place.preview; tile.className = 'place'; tile.dataset.go = place.id; tile.style.setProperty('--place', place.color)
      name.textContent = place.name; line.textContent = place.line
      tile.append(name, line)
      tile.addEventListener('click', () => go(place.id))
      tiles.set(place.id, tile)
      return { place, tile }
    })
    grid.append(...rows.map(row => row.tile)); section.append(title, grid)
    return { group, section, rows }
  })
  list.append(...sections.map(s => s.section))
  /** Nothing is asked for until somebody opens the list. */
  let pictured = false
  const pictures = () => {
    if (pictured || !panel.open) return
    pictured = true
    for (const { rows } of sections) for (const { place, tile } of rows) {
      const source = placePicture(place)
      if (!source) continue
      const picture = document.createElement('img')
      picture.alt = ''; picture.loading = 'lazy'; picture.decoding = 'async'
      picture.addEventListener('error', () => picture.remove(), { once: true })
      picture.src = source
      tile.prepend(picture)
    }
  }
  panel.addEventListener('toggle', pictures); pictures()
  find.addEventListener('input', () => {
    const words = find.value.trim()
    for (const { group, section, rows } of sections) {
      for (const { place, tile } of rows) tile.hidden = !matches(place, group.title, words)
      section.hidden = rows.every(({ tile }) => tile.hidden)
    }
  })
  find.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return
    const first = sections.flatMap(s => s.rows).find(({ tile }) => !tile.hidden && !tile.disabled)
    if (first) go(first.place.id)
  })
  let at = ''
  return {
    /** Marks the place somebody is in. */
    here(zone: string) {
      const id = HERE[zone] ?? zone
      if (id === at) return
      tiles.get(at)?.removeAttribute('aria-current'); tiles.get(id)?.setAttribute('aria-current', 'location'); at = id
    },
  }
}
