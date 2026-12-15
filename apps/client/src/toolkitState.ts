// Local-only tool state. No network command or asset entitlement is implied.
export type ToolId = 'tablet'
export type Hand = 'left' | 'right'
export type SnapAngle = 15 | 30 | 45

export const TOOLS = {
  tablet: { label: 'Creator tablet' },
} as const satisfies Record<ToolId, { label: string }>

export class Toolkit {
  equipped: ToolId | null = null
  hand: Hand = 'left'
  snapAngle: SnapAngle = 30

  equip(tool: ToolId) {
    this.equipped = tool
  }

  stow() {
    this.equipped = null
  }

  toggle(tool: ToolId) {
    if (this.equipped === tool) this.stow()
    else this.equip(tool)
  }

  setHand(hand: Hand) {
    if (hand !== this.hand) this.stow()
    this.hand = hand
  }

  cycleSnap() {
    this.snapAngle = this.snapAngle === 15 ? 30 : this.snapAngle === 30 ? 45 : 15
  }
}
