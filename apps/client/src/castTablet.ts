// The tablet's Characters page: who was sent over from Animator Studio, and who of them stands in this room.
import type { BuiltCharacter, CastCommand, CastSpot } from '../../../packages/scene-protocol/built-character.ts'
import { MAX_CAST, parseBuiltReference } from '../../../packages/scene-protocol/built-character.ts'
import type { Snapshot } from '../../../packages/scene-protocol/index.ts'

type Button = (label: string, x: number, y: number, w: number, h: number, active?: boolean, disabled?: boolean) => void
type Key = { label: string; x: number; y: number; w: number; h: number; run(): void; disabled?: boolean; active?: boolean }
export type CastControls = { list(): Promise<BuiltCharacter[]>; send(command: Exclude<CastCommand, { action: 'list' }>): Promise<void>; spot(): CastSpot | undefined }
const ROWS = 4, ROW = 52

export class CastTablet {
  private characters: BuiltCharacter[] = []
  private here: { objectId: string; id: string }[] = []
  private chosen = 0
  private first = 0
  private busy = false
  private status = ''
  private visits = 0
  private redraw = () => {}
  private readonly controls: CastControls
  constructor(controls: CastControls) { this.controls = controls }
  connect(redraw: () => void) { this.redraw = redraw }

  /** Who stands in the room, as the room itself has it. */
  room(snapshot: Snapshot | null) {
    this.here = (snapshot?.scene.objects ?? []).flatMap(o => { const built = parseBuiltReference(o.asset); return built ? [{ objectId: o.id, id: built.id }] : [] })
    this.redraw()
  }
  async open() {
    const visit = ++this.visits
    this.busy = true; this.status = 'Looking for your characters…'; this.redraw()
    try {
      const found = await this.controls.list()
      if (visit !== this.visits) return
      this.characters = found
      this.chosen = Math.min(this.chosen, Math.max(0, found.length - 1))
      this.status = ''
    } catch { if (visit === this.visits) this.status = 'Your characters could not be read. Try again.' }
    finally { if (visit === this.visits) { this.busy = false; this.redraw() } }
  }

  private get character() { return this.characters[this.chosen] }
  private get standing() { return this.here.find(({ id }) => id === this.character?.id) }
  private async ask(command: Exclude<CastCommand, { action: 'list' }>, said: string, failed: string) {
    this.busy = true; this.status = said; this.redraw()
    try { await this.controls.send(command); this.status = '' } catch { this.status = failed }
    finally { this.busy = false; this.redraw() }
  }
  private bring() {
    const character = this.character, spot = this.controls.spot()
    if (!character) return
    if (!spot) { this.status = 'Look straight ahead and try again.'; return }
    const { standing } = this
    void this.ask(standing ? { action: 'move', objectId: standing.objectId, spot } : { action: 'place', id: character.id, spot },
      character.name + ' is on the way…', 'That did not work. Try again in a moment.')
  }
  private sendOff() {
    if (this.standing) void this.ask({ action: 'remove', objectId: this.standing.objectId }, this.character!.name + ' is leaving…', 'That did not work. Try again in a moment.')
  }
  private scroll(by: number) { this.first = Math.max(0, Math.min(this.characters.length - ROWS, this.first + by)) }

  private keys(): Key[] {
    const key = (label: string, x: number, y: number, w: number, h: number, run: () => void, disabled = false, active = false): Key => ({ label, x, y, w, h, run, disabled, active })
    const full = !this.standing && this.here.length >= MAX_CAST
    return [
      ...this.characters.slice(this.first, this.first + ROWS).map(({ id, name }, i) =>
        key(name + (this.here.some(one => one.id === id) ? '  · here' : ''), 32, 192 + i * ROW, 620, ROW - 6, () => { this.chosen = this.first + i }, false, this.first + i === this.chosen)),
      ...(this.characters.length > ROWS ? [key('▲', 664, 192, 72, 2 * ROW - 6, () => this.scroll(-ROWS), this.first === 0),
        key('▼', 664, 192 + 2 * ROW, 72, 2 * ROW - 6, () => this.scroll(ROWS), this.first + ROWS >= this.characters.length)] : []),
      key(this.standing ? 'Come here' : 'Place here', 272, 435, 224, 42, () => this.bring(), this.busy || !this.character || full),
      key('Send away', 512, 435, 224, 42, () => this.sendOff(), this.busy || !this.standing),
    ]
  }
  press(x: number, y: number) {
    const key = this.keys().find(k => x >= k.x && y >= k.y && x < k.x + k.w && y < k.y + k.h)
    if (!key || key.disabled) return false
    key.run(); this.redraw()
    return true
  }
  draw(context: Pick<CanvasRenderingContext2D, 'font' | 'fillStyle' | 'fillText'>, button: Button) {
    context.fillStyle = '#a6c5d8'; context.font = '24px sans-serif'
    const count = this.here.length, full = count >= MAX_CAST
    context.fillText(this.status || (this.characters.length ? (full ? `${count} here, as many as a headset can draw` : 'Everyone in this room sees them') : 'Your characters'), 32, 180, 704)
    if (!this.characters.length && !this.busy && !this.status) {
      context.fillStyle = '#ffffff'
      for (const [i, line] of ['Nobody has been sent over yet.', 'In Animator Studio, build a character, open Saved,', 'and press Send to Holodeck.'].entries()) context.fillText(line, 32, 240 + i * 36, 704)
    }
    for (const key of this.keys()) button(key.label, key.x, key.y, key.w, key.h, key.active, key.disabled)
  }
}
