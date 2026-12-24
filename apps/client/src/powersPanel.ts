// The Powers panel of the flat page: the tablet's Powers tab as ordinary buttons.
import { powerPicture } from './powerPictures.ts'
import { powersSignature } from './powersTablet.ts'
import type { PowersControls, PowersView } from './powersTablet.ts'
import type { Slot } from '../../../packages/superfamous/slots.ts'

export class PowersPanel {
  private drawn = ''
  private readonly body = document.createElement('div')
  private readonly how = document.createElement('p')
  private readonly go = document.createElement('button')
  constructor(private readonly root: HTMLDetailsElement, private readonly controls: PowersControls) {
    this.body.className = 'powers'
    this.how.className = 'hint'; this.how.setAttribute('role', 'status')
    this.go.type = 'button'; this.go.textContent = 'Go to Slime City'
    this.go.addEventListener('click', () => controls.go())
    root.append(this.body, this.how, this.go)
    // Pictures are only asked for once somebody looks.
    root.addEventListener('toggle', () => this.update())
  }
  /** Called while frames are drawn: cheap until something has changed. */
  update() {
    if (!this.root.open) return
    const view = this.controls.view(), key = powersSignature(view, 0)
    if (key === this.drawn) return
    this.drawn = key
    if (!this.body.childElementCount) this.build(view)
    for (const card of view.cards) {
      const button = this.body.querySelector<HTMLButtonElement>(`[data-power="${card.id}"]`)
      if (!button) continue
      button.setAttribute('aria-pressed', String(card.picked)); button.disabled = card.hidden
      button.querySelector('span')!.textContent = card.hidden ? '???' : card.name
    }
    this.how.textContent = view.works ? view.how : 'Powers work in Slime City. Your choice waits there.'
    this.go.hidden = view.works
  }
  private build(view: PowersView) {
    for (const slot of ['mobility', 'attack', 'utility', 'big'] as const satisfies readonly Slot[]) {
      const group = document.createElement('section'), title = document.createElement('h3'), row = document.createElement('div')
      title.textContent = `${view.slots[slot].name} · ${view.slots[slot].by}`
      row.className = 'powers__row'
      for (const card of view.cards.filter(card => card.slot === slot)) {
        const button = document.createElement('button'), picture = document.createElement('img'), name = document.createElement('span')
        button.type = 'button'; button.className = 'power'; button.dataset.power = card.id; button.style.setProperty('--power', card.color)
        picture.alt = ''; picture.src = powerPicture(card.id)
        picture.addEventListener('error', () => picture.remove())
        button.append(picture, name)
        button.addEventListener('click', () => { this.controls.choose(card.id); this.update() })
        row.append(button)
      }
      group.append(title, row); this.body.append(group)
    }
  }
}
