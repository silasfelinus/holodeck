// Sparks, smoke, goo and words for the toys: WizBattle's own sheet of squares (wizFx.ts)
// with a set of words of its own, on a floor of its own. Made when the first item is.
import { DynamicTexture, TransformNode } from '@babylonjs/core'
import type { Scene, Vector3 } from '@babylonjs/core'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { WizFx } from './wizFx'

export type Rgb = [number, number, number]
const WORDS = ['BOING!', 'POP!', 'SPLAT!', 'BONK!', 'CHOMP!', 'KA-BOING!', 'REFUND!', 'SPROING!', 'PFFFT!', 'CRUNCH!', 'CRISPY!', 'DOUBLE!', 'TRIPLE!', 'RECALLED!', 'MEOW!', 'ZZZAP!'] as const
export type Word = typeof WORDS[number]
const INKS = [['#f6ff5a', '#6fd410'], ['#ffe14a', '#ff6a1f'], ['#ff8ad0', '#ff2f8f'], ['#7dfff2', '#22a8ff']] as const
export const rgb = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
type Said = { word: number; at: Vec3; size: number; born: number; turn: number }

export class ToyFx {
  readonly air: WizFx
  private readonly root: TransformNode
  private readonly words: DynamicTexture
  private readonly said: Said[] = []
  private floor = 0
  constructor(scene: Scene, still: boolean) {
    this.root = new TransformNode('toy-fx', scene)
    this.air = new WizFx(scene, this.root)
    this.air.plenty = still ? 0.4 : 0.8
    const words = this.words = new DynamicTexture('toy-words', { width: 1024, height: 1024 }, scene, true), c = words.getContext() as CanvasRenderingContext2D
    c.clearRect(0, 0, 1024, 1024); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
    WORDS.forEach((word, i) => {
      const x = (i % 2) * 512 + 256, y = Math.floor(i / 2) * 128 + 66, [top, foot] = INKS[i % 4]!
      let size = 96
      do { size -= 4; c.font = `italic 900 ${size}px "Arial Black", Impact, sans-serif` } while (c.measureText(word).width > 440 && size > 30)
      c.lineWidth = 26; c.strokeStyle = '#140a1e'; c.strokeText(word, x, y); c.lineWidth = 9; c.strokeStyle = '#ffffff'; c.strokeText(word, x, y)
      const g = c.createLinearGradient(0, y - size / 2, 0, y + size / 2); g.addColorStop(0, top); g.addColorStop(1, foot); c.fillStyle = g; c.fillText(word, x, y)
    })
    words.update(true)
    this.air.air.material.setTexture('words', words)
  }
  /** Lumps and sparks land on this floor. What is in the air when it changes is let go. */
  stand(floor: number) { if (Math.abs(floor - this.floor) < 0.5) return; this.floor = floor; this.root.position.y = floor; this.air.clear(); this.said.length = 0 }
  /** A place in the world, where the sheet is. */
  local(at: Vec3): Vec3 { return [at[0], at[1] - this.floor, at[2]] }
  word(word: Word, at: Vec3, size: number) { this.said.push({ word: WORDS.indexOf(word), at: this.local(at), size, born: this.air.now, turn: (Math.random() - 0.5) * 0.45 }); if (this.said.length > 9) this.said.shift() }
  poof(at: Vec3, tone: Rgb, size = 0.16) {
    const p = this.local(at)
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; this.air.puff([p[0] + Math.sin(a) * size, p[1] + (Math.random() - 0.4) * size, p[2] + Math.cos(a) * size], i % 2 ? [0.95, 0.9, 0.85] : tone, size * 0.75, 0.4) }
    this.air.spray('star', p, 4, tone, 1.7, size * 0.16, 0.45, null, { falls: 2, spin: 5 })
  }
  begin(seconds: number) {
    this.air.begin(seconds * this.motion)
    for (let i = this.said.length - 1; i >= 0; i--) {
      const s = this.said[i]!, age = (this.air.now - s.born) / 0.8
      if (age >= 1) { this.said.splice(i, 1); continue }
      // Slams in too big, settles, and goes.
      const slam = age < 0.12 ? 0.4 + age / 0.12 * 0.95 : age < 0.24 ? 1.35 - (age - 0.12) / 0.12 * 0.35 : 1
      this.air.draw('word', [s.at[0], s.at[1] + age * 0.35, s.at[2]], s.size * slam * (age > 0.75 ? (1 - age) * 4 : 1), [1, 1, 1], 1, null, false, s.turn, age, s.word)
    }
  }
  end(eye: Vector3, way: Vec3) { this.air.look(this.local([eye.x, eye.y, eye.z]), way); this.air.end(eye) }
  /** AR owns only transient particles/decals/captions, never held or placed toys. */
  arPolicy(opacity: number, motion: number) {
    this.motion = motion
    for (const sheet of [this.air.air, this.air.walls]) sheet.material.setFloat('effectOpacity', opacity)
  }
  clearTransient() {
    this.air.clear()
    this.air.air.send(); this.air.walls.send()
    this.said.length = 0
  }
  private motion = 1
  dispose() { this.air.dispose(); this.words.dispose(); this.root.dispose() }
}
