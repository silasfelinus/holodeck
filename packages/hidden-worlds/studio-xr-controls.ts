/** Read XR Standard controls only. No head/body locomotion and no ordinary gamepad guessing. */
type Pad = { readonly mapping: string; readonly axes: readonly number[]; readonly buttons: readonly { readonly pressed: boolean }[] }
type Hand = { readonly handedness: string; readonly targetRayMode: string; readonly gamepad?: Pad }
const neutral = { x: 0, z: 0, jump: false, jumpEdge: false, slide: false, crouch: false, use: false, useHeld: false, reset: false, exit: false }
const dead = (value = 0) => !Number.isFinite(value) || Math.abs(value) <= .18 ? 0 : Math.min(1, Math.max(-1, value))

/** Adopt held buttons silently at entry/reconnection; tracking loss cannot trigger an action. */
export class StudioXRControls {
  private previous: typeof neutral | undefined
  private hands: readonly (Hand | undefined)[] = []
  sample(sources: readonly Hand[], tracked: boolean) {
    const read = (hand: string) => sources.find(s => s.handedness === hand && s.targetRayMode === 'tracked-pointer' && s.gamepad?.mapping === 'xr-standard')
    const left = tracked ? read('left') : undefined, right = tracked ? read('right') : undefined
    if (!left && !right) { this.previous = undefined; this.hands = []; return { ...neutral, controllers: 0 } }
    const stick = (right ?? left)?.gamepad?.axes, vertical = dead(stick?.[3])
    const pressed = (hand: Hand | undefined, index: number) => hand?.gamepad?.buttons[index]?.pressed === true
    const input = {
      ...neutral, x: dead(stick?.[2]), z: vertical ? -vertical : 0,
      jump: pressed(right ?? left, 0) || pressed(right, 4),
      slide: pressed(right ?? left, 1), crouch: !!right && pressed(left, 1),
      use: (!!right && pressed(left, 0)) || pressed(right ?? left, 5),
      useHeld: (!!right && pressed(left, 0)) || pressed(right ?? left, 5), reset: pressed(left, 4), exit: !!right && pressed(left, 5),
    }
    const previous = left === this.hands[0] && right === this.hands[1] ? this.previous : undefined
    if (!previous) this.jumpReleased = !input.jump
    else if (!input.jump) this.jumpReleased = true
    this.previous = input
    this.hands = [left, right]
    const edge = (key: 'jump' | 'use' | 'reset' | 'exit') => !!previous && input[key] && !previous[key]
    return {
      ...input, jump: !!previous && input.jump && (!previous.jump || this.jumpReleased),
      jumpEdge: edge('jump'), use: edge('use'), reset: edge('reset'), exit: edge('exit'),
      controllers: Number(!!left) + Number(!!right),
    }
  }
  private jumpReleased = false
}
