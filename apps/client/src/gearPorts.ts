// The instruments plugged into this device, through the browser's Web MIDI.
// Used twice: by the Band Stage itself, where the browser on the headset or
// the computer can hear them, and by the instruments page (gear.ts) that
// passes them on. Listens only: nothing is ever sent to an instrument.
import { kindOfPort, readMidi } from '../../../packages/band/gear.ts'
import type { GearEvent, GearHas } from '../../../packages/band/gear.ts'

export type PortState = 'unavailable' | 'closed' | 'asking' | 'refused' | 'open'

export class GearPorts {
  state: PortState = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator && window.isSecureContext ? 'closed' : 'unavailable'
  names: { name: string; kind: 'drums' | 'keys' }[] = []
  private access: MIDIAccess | null = null
  constructor(private readonly played: (events: GearEvent[]) => void, private readonly changed: () => void) {}
  get has(): GearHas { return { drums: this.names.some(n => n.kind === 'drums'), keys: this.names.some(n => n.kind === 'keys') } }

  /** Opens without a question if this browser has said yes before. */
  async reopen() {
    if (this.state !== 'closed') return
    try {
      const answer = await navigator.permissions.query({ name: 'midi' as PermissionName })
      if (answer.state === 'granted') await this.open()
    } catch { /* a browser that can't say is asked when the player presses the button */ }
  }
  /** Asks the browser, which asks the player the first time. */
  async open() {
    if (this.state === 'unavailable' || this.state === 'open' || this.state === 'asking') return
    this.state = 'asking'; this.changed()
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false })
      this.state = 'open'
      this.access.onstatechange = () => this.listen()
      this.listen()
    } catch { this.state = 'refused'; this.changed() }
  }
  private listen() {
    this.names = []
    for (const input of this.access?.inputs.values() ?? []) {
      const kind = kindOfPort(input.name ?? '', input.manufacturer ?? '')
      if (!kind || input.state === 'disconnected') { input.onmidimessage = null; continue }
      this.names.push({ name: input.name ?? 'Instrument', kind })
      input.onmidimessage = event => {
        const played = event.data && readMidi(event.data, kind, event.timeStamp || performance.now())
        if (played) this.played([played])
      }
    }
    this.changed()
  }
  close() {
    for (const input of this.access?.inputs.values() ?? []) input.onmidimessage = null
    if (this.access) this.access.onstatechange = null
    this.access = null
    this.names = []
    if (this.state !== 'unavailable') this.state = 'closed'
  }
}
