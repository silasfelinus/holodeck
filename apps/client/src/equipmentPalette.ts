import { nexusStyleKits, parseStyleKit } from '../../../packages/scene-protocol/style-kit.ts'
import type { StyleKit } from '../../../packages/scene-protocol/style-kit.ts'

export type EquipmentPalette = StyleKit['palette']
// Only locally registered, validated palette data. This intentionally cannot
// resolve assets, change geometry, apply an outfit, or activate a manifestation.
export class EquipmentPaletteChoice {
  readonly #kits: StyleKit[]
  #selected: number
  constructor(kits: readonly unknown[] = nexusStyleKits()) {
    this.#kits = kits.map(parseStyleKit)
    if (!this.#kits.length || new Set(this.#kits.map(k => k.id)).size !== this.#kits.length)
      throw Error('Expected unique local equipment kits')
    this.#selected = Math.max(0, this.#kits.findIndex(k => k.id === 'kind-robots-nexus'))
  }
  get choices() {
    return this.#kits.map(k => ({ id: k.id, label: k.slots.tablet.label }))
  }
  get current() {
    const k = this.#kits[this.#selected]!
    return { id: k.id, label: k.slots.tablet.label, palette: { ...k.palette } }
  }
  select(id: unknown) {
    const index = this.#kits.findIndex(k => k.id === id)
    if (index >= 0) this.#selected = index
  }
  cycle() { this.#selected = (this.#selected + 1) % this.#kits.length }
}
