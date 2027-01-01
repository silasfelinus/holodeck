// The bridge without a headset: a mouse, a finger or a few keys aim, and the captain's head
// leans the way they point. It only listens to an element and says where somebody looks and
// points and what they hold down; whoever owns the page draws.
import { EYES, buttonAt, deskHit } from './plan.ts'
import type { ButtonId, V3 } from './plan.ts'

export type Seen = { look: V3; way: V3; fire: boolean; charge: boolean; shield: boolean; over: ButtonId | null; press: ButtonId | null }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), TURN: Record<string, readonly [number, number]> = { KeyA: [-1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, 1], KeyS: [0, -1], ArrowUp: [0, 1], ArrowDown: [0, -1] }
/** How far the head turns with somebody who points at the edge of the picture, in radians. */
const LEAN = { side: 0.34, up: 0.2 } as const, REST = -0.17

export class Flat {
  awake = false; fov = 1.1; yaw = 0; pitch = REST
  /** Looking round at the crew. */
  back = false
  /** How far up out of the chair, to see over it. */
  rise = 0
  /** Which way is ahead, for now: toward whatever matters most. */
  bias = 0; lift = 0; private toward = 0; private raised = 0
  /** The page's own buttons, held down by a finger. */
  readonly held = { charge: false, shield: false }
  private x = 0; private y = 0; private down = new Set<number>(); private keys = new Set<string>(); private click = false; private onDesk = false; private fresh = false; private aspect = 1
  /** Where a stick or the arrows have pushed the aim. */
  private width = 1; private height = 1
  private readonly undo: (() => void)[] = []; private readonly el: HTMLElement
  constructor(el: HTMLElement) {
    this.el = el
    const on = <K extends keyof HTMLElementEventMap>(type: K, act: (e: HTMLElementEventMap[K]) => void, target: EventTarget = el) => { const heard = (e: Event) => { if (this.awake) act(e as HTMLElementEventMap[K]) }; target.addEventListener(type, heard); this.undo.push(() => target.removeEventListener(type, heard)) }
    on('pointermove', e => { if (e.pointerType === 'mouse' || this.down.size) this.at(e) })
    on('pointerdown', e => { this.at(e); this.down.add(e.button); if (e.button === 0) { this.click = this.fresh = true; this.onDesk = false } try { el.setPointerCapture(e.pointerId) } catch { /* it has gone already */ } })
    on('pointerup', e => { this.at(e); this.down.delete(e.button) }); on('pointercancel', () => this.down.clear()); on('contextmenu', e => e.preventDefault())
    on('keydown', e => {
      const from = e.target as HTMLElement | null; if (e.ctrlKey || e.metaKey || e.altKey || from && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(from.tagName) || from?.isContentEditable) return
      if (e.code === 'KeyB') { if (!e.repeat) this.back = !this.back } else if (/^(Key[CX]|Space|Enter)$/.test(e.code) || TURN[e.code]) { this.keys.add(e.code); if (TURN[e.code] || e.code === 'Space') e.preventDefault(); if (e.code === 'Enter' && !e.repeat) this.enter = true }
    }, window)
    on('keyup', e => { this.keys.delete(e.code) }, window); on('blur', () => { this.keys.clear(); this.down.clear() }, window)
  }
  private enter = false
  private at(e: PointerEvent) { const r = this.el.getBoundingClientRect(); this.x = clamp((e.clientX - r.left) / (r.width || 1) * 2 - 1, -1, 1); this.y = clamp(1 - (e.clientY - r.top) / (r.height || 1) * 2, -1, 1) }
  /** A stick moves the aim: so many radians to the right, and down. */
  turn(yaw: number, tilt: number) { this.x = clamp(this.x + yaw * 0.9, -1, 1); this.y = clamp(this.y - tilt * 1.3, -1, 1) }
  /** Straight ahead again, with nothing held. */
  home() { this.x = this.y = 0; this.back = false; this.yaw = this.rise = this.toward = this.bias = this.raised = this.lift = 0; this.pitch = REST; this.rest() }
  rest() { this.down.clear(); this.keys.clear(); this.held.charge = this.held.shield = this.click = this.fresh = this.enter = false }
  get look(): V3 { return [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)] }
  /** The way that a point of the picture is, from the eyes. */
  private ray(): V3 { const t = Math.tan(this.fov / 2), a = this.x * t * this.aspect, b = this.y * t, [sy, cy, sp, cp] = [Math.sin(this.yaw), Math.cos(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch)], v: V3 = [sy * cp + cy * a - sy * sp * b, sp + cp * b, cy * cp - sy * a - cy * sp * b], l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }
  step(dt: number): Seen {
    const r = this.el.getBoundingClientRect(); this.width = r.width || 1; this.height = r.height || 1; this.aspect = this.width / this.height
    this.fov = clamp(2 * Math.atan(0.93 / clamp(this.aspect, 0.5, 1.45)), 1.13, 1.75) + this.rise * 0.3
    for (const code of this.keys) { const t = TURN[code]; if (t) { this.x = clamp(this.x + t[0] * dt * 1.5, -1, 1); this.y = clamp(this.y + t[1] * dt * 1.5, -1, 1) } }
    const k = 1 - Math.exp(-dt * (this.back || Math.abs(this.yaw) > 1 ? 5 : 7)); this.yaw += ((this.back ? Math.PI + this.x * 0.5 : this.toward + this.x * LEAN.side) - this.yaw) * k; this.pitch += (REST + this.raised + (this.back ? -0.05 : 0) + this.y * LEAN.up - this.pitch) * k
    this.toward += (this.bias - this.toward) * Math.min(1, dt * 1.2); this.raised += (this.lift - this.raised) * Math.min(1, dt * 1.2); this.rise += ((this.back ? 1 : 0) - this.rise) * k
    const way = this.ray(), over = this.back ? null : buttonAt(deskHit(EYES, way)), key = (...codes: string[]) => codes.some(c => this.keys.has(c)); let press: ButtonId | null = null
    // A press that begins on a button is the button's, for as long as it lasts.
    if (this.click) { this.click = false; if (over) { press = over; this.onDesk = true } } if (this.enter) { this.enter = false; press = 'go' }
    const left = this.down.has(0) && !this.onDesk || this.fresh && !this.onDesk; this.fresh = false
    const free = !this.back; return { look: this.look, way, over, press, fire: free && (left || key('Space')), charge: free && (this.down.has(2) || this.held.charge || key('KeyC')), shield: this.held.shield || key('KeyX') }
  }
  dispose() { for (const off of this.undo) off(); this.undo.length = 0 }
}
