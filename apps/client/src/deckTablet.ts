import { resourceDeck, RESOURCE_NAMES, type ResourceCard, type ResourceKind } from '../../../packages/toys/resource-decks.ts'
import { ResourceCatalog } from './resourceCatalog'
import { PUBLIC_TAROT_PATH, tarotDeckReply } from '../../../packages/toys/tarot-decks.ts'
import { DeckTable, PLAYING_DECKS, customDeck } from '../../../packages/toys/decks.ts'
import type { Card, Deck } from '../../../packages/toys/decks.ts'
import { cardPicture } from './cardArt'
import type { CardControls } from './toyDeck'
import { FRONT, tabletSurface } from './tabletFront'

type Button = (label: string, x: number, y: number, w: number, h: number, active?: boolean, disabled?: boolean, size?: number) => void
type Control = { label: string; x: number; y: number; w: number; h: number; action: () => void; active?: boolean; disabled?: boolean }
type Mode = 'hand' | 'table' | 'build' | 'choose'
const ACROSS = 12, PAGE_SIZE = ACROSS * 2
export const DECK_ENTRY = { x: 578, y: 456, w: 158, h: 46 } // Beside the existing Models shortcut.
/** Into a hand, or away again. */
export const HOLD = { x: 560, y: 200, w: 176, h: 40 }

/**
 * The tablet's Card decks page: which cards the deck has, and everything a hand can do with it, for
 * whoever has one hand, a phone or a chair. It works on the deck that is in the room (toyDeck.ts).
 */
export class DeckTablet {
  /** The cards on their own, until there is a room to hold them in. */
  #own = new DeckTable()
  #room: CardControls | undefined
  #page = 0
  #mode: Mode = 'hand'
  #selected = new Set<string>()
  #pool = PLAYING_DECKS.flatMap(deck => deck.cards)
  #resources: ResourceCard[] = []
  #browse = false
  #kind: ResourceKind = 'character'
  #catalogPage = 0
  #filter: string | undefined
  #volume = 0
  #message = ''
  #request = 0
  #catalog: ResourceCatalog
  constructor(private readonly changed = () => {}) {
    this.#catalog = new ResourceCatalog(() => {
      this.#request++
      this.#resources = []
      this.#browse = false
      if (this.table.deck.id.startsWith('resource:')) this.#deal(PLAYING_DECKS[0]!)
      this.changed()
    })
  }
  resourceScope(scope: { origin: string; bearer: string } | null) { this.#catalog.connect(scope) }
  #deal(deck: Deck) { if (this.#room) this.#room.deal(deck); else this.table.deal(deck); this.#mode = 'hand'; this.#page = 0 }
  #validateActive(kind: ResourceKind, cards: readonly ResourceCard[]) {
    const active = this.table.deck
    if (!active.id.startsWith('resource:' + kind + ':')) return
    const [, , taxonomy, volume] = active.id.split(':')
    const fresh = resourceDeck(cards, kind, taxonomy === 'all' ? undefined : taxonomy, Number(volume) - 1)
    if (!fresh || JSON.stringify(fresh.cards) !== JSON.stringify(active.cards)) this.#deal(PLAYING_DECKS[0]!)
  }
  #load(kind: ResourceKind) {
    this.#kind = kind
    this.#filter = undefined
    this.#volume = this.#catalogPage = 0
    this.#resources = []
    this.#message = 'Loading your available cards…'
    const request = ++this.#request
    void this.#catalog.load(kind).then(cards => {
      if (request !== this.#request || !cards) return
      this.#validateActive(kind, cards)
      this.#resources = cards
      this.#message = cards.length ? '' : 'No available cards'
      this.changed()
    }).catch(() => {
      if (request !== this.#request) return
      this.#validateActive(kind, [])
      this.#message = 'Catalog unavailable. Choose the source to retry.'
      this.changed()
    })
  }
  #resourceControls(): Control[] {
    const button = (label: string, x: number, y: number, action: () => void, active = false, disabled = false): Control =>
      ({ label, x, y, w: 169, h: 40, action, active, disabled })
    const taxonomies = [...new Set(this.#resources.map(card => card.resource.taxonomy).filter((name): name is string => !!name))]
    const choices = [undefined, ...taxonomies]
    const selection = resourceDeck(this.#resources, this.#kind, this.#filter, this.#volume)
    const sourceButton = (kind: ResourceKind, x: number, y: number) => button(RESOURCE_NAMES[kind], x, y, () => this.#load(kind), this.#kind === kind)
    return [
      button('‹ Card decks', 32, 154, () => { this.#browse = false; this.#resources = []; this.#request++ }),
      sourceButton('character', 210, 154),
      sourceButton('facet', 388, 154),
      sourceButton('bot', 566, 154),
      sourceButton('dream-location', 32, 201),
      sourceButton('scenario', 210, 201),
      ...(this.#kind === 'facet' && this.#resources.length ? choices.slice(this.#catalogPage * 12, (this.#catalogPage + 1) * 12).map((taxonomy, i) =>
        button(taxonomy?.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) ?? 'All Facets', 32 + (i % 4) * 178, 276 + Math.floor(i / 4) * 43,
          () => { this.#filter = taxonomy; this.#volume = 0 }, this.#filter === taxonomy)) : []),
      ...(this.#kind === 'facet' && choices.length > 12 ? [
        button('‹ Types', 32, 409, () => { this.#catalogPage-- }, false, this.#catalogPage === 0),
        button('Types ›', 210, 409, () => { this.#catalogPage++ }, false, (this.#catalogPage + 1) * 12 >= choices.length),
      ] : []),
      button('‹ Volume', 32, 458, () => { this.#volume-- }, false, this.#volume === 0),
      button('Volume ›', 210, 458, () => { this.#volume++ }, false, !resourceDeck(this.#resources, this.#kind, this.#filter, this.#volume + 1)),
      button('Use this deck', 565, 458, () => {
        if (!selection) return
        this.#deal(selection)
        this.#browse = false
        this.#resources = []
      }, false, !selection),
    ]
  }
  #tarot: Deck[] = []
  #tarotOrigin?: () => string
  #checking = false
  #next = 0
  #origin = ''
  #note = ''
  setTarotOrigin(origin:()=>string) { this.#tarotOrigin=origin }
  #change(decks:Deck[]) {
    const current=this.table.deck, previous=JSON.stringify(this.#tarot), next=JSON.stringify(decks)
    this.#tarot=decks
    if(previous!==next && current.id.startsWith('tarot:')){
      const match=decks.find(deck=>deck.id===current.id)
      if(!match || JSON.stringify(match)!==JSON.stringify(current))this.#deal(PLAYING_DECKS[0]!)
    }
  }
  tick(now:number) {
    if(this.#mode!=='choose' && !this.table.deck.id.startsWith('tarot:'))return
    let origin=''
    try { origin=this.#tarotOrigin?.()??'' } catch { /* no valid room origin */ }
    if(origin!==this.#origin){this.#origin=origin;this.#next=0;this.#change([])}
    if(!origin || this.#checking || now<this.#next)return
    this.#checking=true;this.#next=now+15000
    void fetch(origin+PUBLIC_TAROT_PATH,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)})
      .then(async response => {
        if(!response.ok)throw Error('Unavailable')
        const decks=tarotDeckReply(await response.json())
        if(origin!==this.#origin)return
        this.#change(decks)
        this.#note=decks.length?'Public Kind Tarot · unillustrated cards':'No current public Tarot decks'
      }).catch(()=>{if(origin===this.#origin){this.#change([]);this.#note='Tarot is unavailable right now'}}).finally(()=>{this.#checking=false})
  }
  get table() { return this.#room?.table ?? this.#own }
  connect(room: CardControls | undefined) { this.#room = room }
  /** Everything that the page shows of the deck, which the room can change as well. */
  signature() { const { table } = this, room = this.#room; return [table.deals, table.left, table.hand.length, table.table.length, room?.where, room?.faceUp, room?.hasRoomTable, this.#browse, this.#kind, this.#resources.length, this.#message, this.#catalogPage, this.#filter, this.#volume, this.#mode, this.#note, this.#checking, ...this.#tarot.map(d => d.id)].join() }

  #showing(): readonly Card[] { return this.#mode === 'build' ? this.#pool : this.#mode === 'hand' ? this.table.hand : this.table.table }
  #last(showing: readonly Card[]) { return Math.max(0, Math.ceil(showing.length / PAGE_SIZE) - 1) }
  #controls(back: () => void): Control[] {
    if (this.#browse) return this.#resourceControls()
    const table = this.table, room = this.#room, custom = customDeck(this.#pool, this.#selected), showing = this.#showing(), max = this.#last(showing), building = this.#mode === 'build'
    this.#page = Math.min(this.#page, max)
    const mode = (m: Mode) => { this.#mode = m; this.#page = 0 }
    const deal = (deck: Deck) => this.#deal(deck)
    if(this.#mode==='choose')return [
      {label:'‹ Card decks',x:32,y:154,w:150,h:42,action:()=>mode('hand')},
      ...(this.#checking?[]:this.#tarot).map((deck,i)=>({label:deck.name,x:32,y:250+i*59,w:704,h:48,action:()=>deal(deck)})),
    ]
    return [
      { label: '‹ Assets', x: 32, y: 154, w: 120, h: 42, action: back },
      { label: 'Classic', x: 160, y: 154, w: 130, h: 42, action: () => deal(PLAYING_DECKS[0]!), active: !building && table.deck.id === 'classic' },
      { label: 'Kind Robots', x: 298, y: 154, w: 150, h: 42, action: () => deal(PLAYING_DECKS[1]!), active: !building && table.deck.id === 'robots' },
      { label: building ? 'Use selected' : 'Build a deck', x: 456, y: 154, w: 170, h: 42, active: building || table.deck.id === 'custom', disabled: building && !custom, action: () => { if (!building) mode('build'); else if (custom) deal(custom) } },
      ...(!building && this.#catalog.available ? [{ label: 'Resources', x: 170, y: 200, w: 124, h: 40, action: () => {
        this.#browse = true
        this.#load(this.#kind)
      } }] : []),
      ...(building ? [
        { label: 'Cancel', x: 634, y: 154, w: 102, h: 42, action: () => mode('hand') },
        ...showing.slice(this.#page * PAGE_SIZE, (this.#page + 1) * PAGE_SIZE).map((card, i) => ({ label: '', ...this.#cardRect(i), action: () => { if (!this.#selected.delete(card.id)) this.#selected.add(card.id) } })),
      ] : [
        { label: 'Reset', x: 634, y: 154, w: 102, h: 42, action: () => deal(table.deck) },
        ...(room ? [{ label: room.where === 'away' ? 'Hold the deck' : room.where === 'lying' ? 'Pick it up' : 'Put it away', ...HOLD, active: room.where === 'left' || room.where === 'right', action: () => room.hold() }] : []),
        ...([
          ['Draw random', () => { table.draw(); mode('hand'); this.#page = this.#last(table.hand) }, table.left === 0],
          ['Take all', () => { table.takeAll(); mode('hand') }, table.left === 0],
          ['Lay all out', () => { table.layOut(); mode('table') }, !table.left && !table.hand.length],
          ['Hand (' + table.hand.length + ')', () => mode('hand'), false],
          ['Table (' + table.table.length + ')', () => mode('table'), false],
        ] as [string, () => void, boolean][]).map(([label, action, disabled], i) => ({ label, action, disabled, x: 32 + i * 142, y: 244, w: 136, h: 42, active: i === (this.#mode === 'hand' ? 3 : 4) })),
        { label: 'Tarot…', x: 32, y: 200, w: 110, h: 40, action: () => { this.#note='Checking the current public decks…';this.#next=0;mode('choose');this.tick(performance.now()) } },
        ...(room?.hasRoomTable ? [{ label: 'Lay nine · 3 × 3', x: 401, y: 200, w: 151, h: 40, disabled: room.where==='away' || table.left<9 || table.table.length>0, action: () => {room.layNine?.(); mode('table')} }] : []),
        { label: 'Shuffle', x: 250, y: 458, w: 116, h: 42, disabled: table.left < 2, action: () => room ? room.shuffle() : table.shuffle() },
        ...(room ? [{ label: room.faceUp ? 'Deals face up' : 'Deals face down', x: 374, y: 458, w: 176, h: 42, active: room.faceUp, action: () => { room.faceUp = !room.faceUp } }] : []),
      ]),
      { label: '‹ Previous', x: 32, y: 458, w: 124, h: 42, disabled: this.#page === 0, action: () => { this.#page-- } },
      { label: 'Next ›', x: 612, y: 458, w: 124, h: 42, disabled: this.#page >= max, action: () => { this.#page++ } },
    ]
  }

  #cardRect(i: number) { return { x: 32 + (i % ACROSS) * 59, y: 293 + Math.floor(i / ACROSS) * 81, w: 55, h: 76 } }

  draw(c: CanvasRenderingContext2D, button: Button) {
    const controls = this.#controls(() => {}), showing = this.#showing(), building = this.#mode === 'build', { table } = this
    for (const item of controls) if (item.label) button(item.label, item.x, item.y, item.w, item.h, item.active, item.disabled, 19)
    c.fillStyle = FRONT.ink; c.font = 'bold 21px system-ui'
    if (this.#browse) {
      c.fillText(this.#message || (resourceDeck(this.#resources, this.#kind, this.#filter, this.#volume)?.name ?? 'Choose a source'), 32, 265, 704)
      return
    }
    if(this.#mode==='choose'){c.fillText(this.#note || 'Checking the current public decks…',32,226,704);return}
    if (!building && this.#catalog.available && this.#room?.hasRoomTable) c.fillText(table.left + ' left', 304, 226, 89)
    else c.fillText(building ? this.#selected.size + ' selected • choose cards, then Use selected' : table.deck.name + '  /  ' + table.left + ' in the deck', building ? 32 : this.#catalog.available ? 304 : 151, 226, building ? 704 : this.#catalog.available ? 246 : this.#room?.hasRoomTable ? 240 : 400)
    for (const [i, card] of showing.slice(this.#page * PAGE_SIZE, (this.#page + 1) * PAGE_SIZE).entries()) {
      const { x, y, w, h } = this.#cardRect(i), chosen = building && this.#selected.has(card.id)
      c.save(); c.beginPath(); c.roundRect(x, y, w, h, 5); c.clip(); c.drawImage(cardPicture(card), x, y, w, h)
      if (building && !chosen) { c.fillStyle = 'rgba(10, 16, 24, 0.42)'; c.fillRect(x, y, w, h) }
      c.restore()
      if (chosen) { c.strokeStyle = '#65e6cf'; c.lineWidth = 4; c.beginPath(); c.roundRect(x, y, w, h, 5); c.stroke() }
    }
    if (!showing.length) {
      tabletSurface(c, 32, 293, 704, 157, 'rgba(20, 30, 42, 0.45)', '#56708a', 12)
      c.fillStyle = '#ffffff'; c.font = '18px system-ui'
      c.fillText(this.#mode === 'hand' ? 'Your hand is empty. Draw one or take the rest.' : 'No cards on the table yet.', 52, 337, 660)
      if (this.#room) c.fillText(this.#room.where === 'away' ? 'Hold the deck to play with the cards where you are.' : 'What you do with the cards in your hands shows here as well.', 52, 367, 660)
    }
    c.fillStyle = FRONT.ink; c.font = '18px system-ui'
    c.fillText('Page ' + (this.#page + 1) + '/' + (this.#last(showing) + 1), 164, 485, 80)
  }

  /** What can be pressed beside the buttons. */
  cells() { return this.#mode === 'build' ? this.#showing().slice(this.#page * PAGE_SIZE, (this.#page + 1) * PAGE_SIZE).map((card, i) => { const { x, y, w, h } = this.#cardRect(i); return { x, y, width: w, height: h, key: 'card-' + card.id } }) : [] }

  press(x: number, y: number, back: () => void) {
    const hit = this.#controls(back).find(b => !b.disabled && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
    if (!hit) return false
    hit.action()
    return true
  }
}
