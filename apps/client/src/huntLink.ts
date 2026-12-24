// This page's line to Finders Keepers on the room service
// (apps/room-service/hunt-hall.ts): the hunts that are open, the one this visitor
// shares, and the records. Calling and signing in is liveLink.ts.
import { HUNT_RULES, parseHuntTell } from '../../../packages/finders-keepers/wire.ts'
import type { HuntRefusal, HuntSend, HuntTell, TableCard, TableView } from '../../../packages/finders-keepers/wire.ts'
import { LiveLink } from './liveLink'

type Told<T extends HuntTell['type']> = Extract<HuntTell, { type: T }>
export class HuntLink extends LiveLink<HuntSend, HuntTell> {
  tables: TableCard[] = []
  table: TableView | null = null
  refusal: HuntRefusal | null = null
  /** Anything a board would show has changed. */
  onNews: () => void = () => {}
  /** Let in, for the first time or again. */
  onUp: () => void = () => {}
  /** At a table now, or what is known of it has changed. */
  onTable: (table: TableView) => void = () => {}
  onGone: () => void = () => {}
  onState: (told: Told<'state'>) => void = () => {}
  onDid: (told: Told<'did'>) => void = () => {}
  onThem: (told: Told<'them'>) => void = () => {}
  onFiled: (told: Told<'filed'>['filed']) => void = () => {}
  onRecords: (told: Told<'records'>) => void = () => {}
  private seated = false
  constructor() { super({ path: '/finders-keepers/live', rules: HUNT_RULES, key: 'holodeck.finders-keepers.page' }) }
  protected parse(value: unknown) { return parseHuntTell(value) }
  protected calls() { this.seated = false }
  protected gone() { this.tables = []; this.refusal = null; this.stood(); this.onNews() }
  private stood() { if (!this.table) return; this.table = null; this.onGone() }
  protected hear(message: HuntTell) {
    switch (message.type) {
      case 'did': this.onDid(message); return
      case 'them': this.onThem(message); return
      case 'state': this.onState(message); return
      case 'records': this.onRecords(message); return
      case 'filed': this.onFiled(message.filed); return
      case 'no': this.refusal = message.why; if (message.why === 'unfiled') this.onFiled(null); break
      case 'table': this.seated = !!message.table; this.refusal = null; if (message.table) { this.table = message.table; this.onTable(message.table) } else this.stood(); break
      case 'hall': {
        // The first word of every call. What is about this page's own hunt, if it still has one, comes before it.
        const fresh = this.up()
        if (fresh && !this.seated) this.stood()
        this.tables = message.tables
        if (fresh) this.onUp()
      }
    }
    this.onNews()
  }
}
