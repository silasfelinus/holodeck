// Everything the Band Stage hears from real instruments, whichever way they
// reach it: plugged into this device, or into a computer in the room that has
// the instruments page open. Each note comes with the moment it was struck on
// this device's own clock.
import { ClockGap, parseGearSend } from '../../../packages/band/gear.ts'
import type { GearEvent, GearHas, GearKind } from '../../../packages/band/gear.ts'
import { GearLink } from './gearLink.ts'
import { GearPorts } from './gearPorts.ts'
import { UkeEar } from './ukeEar.ts'

const NONE: GearHas = { drums: false, keys: false, uke: false }

export class GearInput {
  private far = NONE
  private page = false
  private readonly gap = new ClockGap()
  private ping: ReturnType<typeof setInterval> | undefined
  readonly ports: GearPorts
  readonly ear: UkeEar
  private readonly link: GearLink
  constructor(private readonly played: (event: GearEvent) => void, private readonly changed: () => void) {
    this.ports = new GearPorts(events => events.forEach(this.played), changed)
    this.ear = new UkeEar(({ at, velocity, notes }) => this.played({ from: 'uke', type: 'strum', at, velocity, notes }), changed, false)
    this.link = new GearLink('stage', message => this.heard(message), () => { if (this.link.state !== 'on') this.forget(); this.changed() })
    void this.ports.reopen()
  }
  connect(origin: string, bearer: string) { this.link.connect(origin, bearer) }
  disconnect() { this.link.disconnect() }
  private forget() { this.far = NONE; this.page = false; this.gap.clear(); clearInterval(this.ping); this.ping = undefined }

  private here(kind: GearKind) { return kind === 'uke' ? this.ear.state === 'open' : this.ports.has(kind) }
  /** Whether the browser can still be asked for it here. */
  canAsk(kind: GearKind) { const { state } = kind === 'uke' ? this.ear : this.ports; return !this.way(kind) && state === 'closed' }
  ask(kind: GearKind) { return kind === 'uke' ? this.ear.open() : this.ports.open() }
  /** How an instrument is reaching the stage now, if it is. */
  way(kind: GearKind): 'here' | 'computer' | null { return this.here(kind) ? 'here' : this.far[kind] ? 'computer' : null }
  /** Whether the instruments page is open somewhere, with or without this instrument. */
  get pageOpen() { return this.page }
  get signedIn() { return this.link.state === 'on' || this.link.state === 'connecting' }

  private heard(message: Record<string, unknown>) {
    if (message.type === 'there') {
      this.page = message.there === true
      if (!this.page) this.forget()
      else if (!this.ping) {
        const ask = () => this.link.send({ type: 'ping', sent: performance.now() })
        for (const wait of [0, 150, 300, 450]) setTimeout(ask, wait)
        this.ping = setInterval(ask, 4000)
      }
      this.changed()
      return
    }
    let said
    try { said = parseGearSend(message) } catch { return }
    if (said.type === 'has') { this.far = said.has; this.changed(); return }
    if (said.type === 'pong') { this.gap.add(said.sent, said.here, performance.now()); return }
    const now = performance.now()
    for (const event of said.events) {
      // An instrument plugged in on both sides is heard once.
      if (this.here(event.from)) continue
      const at = this.gap.known ? this.gap.here(event.at) : now
      this.played({ ...event, at: Math.min(now, Math.max(now - 800, at)) })
    }
  }
  dispose() { this.link.disconnect(); this.ports.close(); this.ear.close() }
}
