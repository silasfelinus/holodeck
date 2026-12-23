// How long the instructions that stand in the room stay up: the Holodeck's own
// help card and the Infinite Gallery's board keep the same hours. Pure, so it
// can be unit tested.
/** Seconds on arriving, and when called back with a click of the left thumbstick. */
export const CARD_SECONDS = { arriving: 20, called: 60 }

export class TimedCard {
  #until = -Infinity
  get shown() { return this.#until !== -Infinity }
  show(seconds: number, now = performance.now()) { this.#until = now + seconds * 1000 }
  /** Someone is using it: at least this much longer. One that is away stays away. */
  keep(seconds: number, now = performance.now()) { if (this.shown) this.#until = Math.max(this.#until, now + seconds * 1000) }
  hide() { this.#until = -Infinity }
  /** Put it away when its time is up; true at the moment that happens. */
  expire(now = performance.now()) { if (!this.shown || now <= this.#until) return false; this.hide(); return true }
}

type Point = { x: number; y: number; z: number }
/** A place's own instructions, answering the left thumbstick there instead of the help card. */
export type PlaceCard = {
  here(): boolean
  /** In reach of someone at this spot; one left behind elsewhere is brought over by the next click instead of put away. */
  near(head: Point): boolean
  /** Bring it up in front of someone at this spot, facing this level way. */
  call(head: Point, ahead: Point): void
  hide(): void
  /** No left thumbstick to call it back with (hands instead of controllers): leave it up. */
  stay(): void
}
/** What a click of the left thumbstick does: put away whatever is up, or else bring up what belongs to this place. */
export function cardClick(help: boolean, place: { here: boolean; near: boolean }): 'hide' | 'place' | 'help' {
  return help || (place.here && place.near) ? 'hide' : place.here ? 'place' : 'help'
}
