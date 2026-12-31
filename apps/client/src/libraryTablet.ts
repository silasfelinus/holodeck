// The Library in your hand: large pictures that scroll as far as the shelf
// goes. Pull them with the trigger, flick, use the pointing hand's thumbstick,
// or slide along the strip on the right. It shows and opens what the browser
// on the page has open (mediaBrowser.ts); this file only lays it out, draws it
// and follows the hand.
import type { LibraryTabletControls, LibraryTabletState } from './toolkitState'
import { LibrarySurface } from './librarySurface'
import { drawPicture, drawRibbon, drawStrip, drawerOf, fitText, roundBox, wrapText } from './libraryTileDraw'
import { timeLabel } from './mediaTransport'
import { LIBRARY_BOOK, libraryBookAt, LIBRARY_MODEL, LIBRARY_PICTURE, LIBRARY_STYLE, LIBRARY_VIEW, libraryBar, libraryBarAt, libraryModelAt, listCorner, onListCorner, onQueueCorner, onRemoveCorner, queueCorner, removeCorner } from './libraryTabletLayout'
import type { LibraryBarAction } from './libraryTabletLayout'
import type { Spot } from './tabletInput'

type Ctx = CanvasRenderingContext2D
const FACE = 'system-ui, sans-serif'
const TEXT = 20

export type LibraryTabletFace = { returning: boolean; live: boolean; screen: 'none' | 'call' | 'away' }

export class LibraryTablet {
  readonly surface = new LibrarySurface(LIBRARY_VIEW, LIBRARY_STYLE)
  #controls?: LibraryTabletControls
  #lit = -1
  #flash?: { tile: number; until: number }
  #drawn = ''
  #checked = -Infinity
  #stepped = 0
  #dirty = true
  #drawnAt = -Infinity

  connect(controls: LibraryTabletControls) { this.#controls = controls; this.#dirty = true }

  /** Each frame: glide, and say when the page needs drawing. */
  update(now: number) {
    const controls = this.#controls
    if (!controls) return false
    const seconds = (now - this.#stepped) / 1000
    this.#stepped = now
    if (this.surface.sync(controls.tiles())) this.#dirty = true
    if (this.surface.step(seconds)) this.#dirty = true
    if (this.#flash && now > this.#flash.until) { this.#flash = undefined; this.#dirty = true }
    // Words and pictures that arrived, a few times a second.
    if (now - this.#checked > 200) {
      this.#checked = now
      if (this.#drawn !== this.#signature(controls.tabletSnapshot())) this.#dirty = true
    }
    // Half the headset's rate at most: smooth to the eye and leaves the room its frame time.
    return this.#dirty && now - this.#drawnAt > 24
  }
  #signature(state: LibraryTabletState) { return JSON.stringify([state, this.#controls?.pictures.arrived]) }

  /** Point at the page without pressing; undefined when pointing away. */
  point(x?: number, y?: number) {
    const state = this.#controls?.tabletSnapshot()
    const lit = state?.model || state?.book || x === undefined || y === undefined || this.surface.pulling ? -1 : this.surface.hit(x, y)
    if (lit !== this.#lit) { this.#lit = lit; this.#dirty = true }
  }
  press(x: number, y: number, now: number) { const state = this.#controls?.tabletSnapshot(); if (LIBRARY_VIEW.y <= y && !state?.model && !state?.book) { this.surface.press(x, y, now); this.#dirty = true } }
  move(x: number, y: number, now: number) { if (this.surface.move(x, y, now)) { this.#lit = -1; this.#dirty = true } }
  wheel(distance: number) { this.surface.wheel(distance); this.#dirty = true }
  stick(tilt: number, seconds: number) { if (this.surface.stick(tilt, seconds)) this.#dirty = true }

  /** The trigger let go (or a plain click at x, y). What is left for the tablet itself to do, if anything. */
  release(x: number, y: number, now: number, returning: boolean): LibraryBarAction | 'pressed' | null {
    const controls = this.#controls
    this.#dirty = true
    if (!controls) return null
    const state = controls.tabletSnapshot()
    if (this.surface.held) {
      const pressed = this.surface.release(now)
      if (!pressed) return null
      const row = this.surface.source.at(pressed.tile)
      if (!row) return null
      if (row.listed && onListCorner(this.surface.rect(pressed.tile), pressed.x, pressed.y)) { if (!row.listed.busy) row.listed.toggle(); return 'pressed' }
      if (row.queue && onQueueCorner(this.surface.rect(pressed.tile), pressed.x, pressed.y, this.surface.source.layout !== 'tracks')) { row.queue(); return 'pressed' }
      if (row.favorite && onRemoveCorner(this.surface.rect(pressed.tile), pressed.x, pressed.y)) { if (!row.favorite.busy) row.favorite.toggle(); return 'pressed' }
      if (row.remove && onRemoveCorner(this.surface.rect(pressed.tile), pressed.x, pressed.y)) { row.remove(); return 'pressed' }
      this.#flash = { tile: pressed.tile, until: now + 250 }
      ;(row.select ?? row.open)()
      return 'pressed'
    }
    const bar = libraryBarAt(x, y, returning, state.up || !!state.model || !!state.book)
    if (bar === 'back') { controls.tabletActivate(state.model ? 'lib-model-back' : state.book ? 'lib-book-back' : 'lib-up'); return 'pressed' }
    if (bar) return bar
    const model = state.model && libraryModelAt(x, y, !!state.model.clip, !!state.model.dance, !!state.model.studio)
    if (model) { controls.tabletActivate(model); return 'pressed' }
    const book = state.book && !state.model ? libraryBookAt(x, y) : null
    if (typeof book === 'number') { controls.seekFraction(book); return 'pressed' }
    if (book) { controls.tabletActivate(book); return 'pressed' }
    return null
  }
  cancel() { this.surface.cancel(); this.point() }

  /** What can be pressed here, for a highlight a thumbstick moves. The tiles go a row past what shows, so it can walk on. */
  spots(returning: boolean, screen: LibraryTabletFace['screen']): Spot[] {
    const state = this.#controls?.tabletSnapshot(), out: Spot[] = []
    for (const { action, rect } of libraryBar(returning, !!state?.up || !!state?.model || !!state?.book)) if (action !== 'screen' || screen !== 'none') out.push({ ...rect, key: 'bar-' + action })
    if (state?.model) {
      out.push({ ...(state.model.studio ? LIBRARY_MODEL.studioPlace : LIBRARY_MODEL.place), key: 'place' })
      if (state.model.shown) out.push({ ...(state.model.studio ? LIBRARY_MODEL.studioRemove : LIBRARY_MODEL.remove), key: 'remove' })
      if (state.model.studio && !state.model.studio.pending) out.push({ ...LIBRARY_MODEL.studio, key: 'studio' })
      if (state.model.clip) out.push({ ...LIBRARY_MODEL.clip, key: 'clip' })
      if (state.model.dance) out.push({ ...LIBRARY_MODEL.dance, key: 'dance' })
    } else if (state?.book) {
      for (const [action, rect] of LIBRARY_BOOK.buttons) if (state.book.chapters || !/chapter/.test(action)) out.push({ ...rect, key: action })
    } else if (state?.available && this.surface.grid.total) {
      const { first, last } = this.surface.near(1)
      for (let index = first; index <= last; index++) out.push({ ...this.surface.rect(index), key: 'tile-' + index })
    }
    return out
  }
  /** Scrolls just far enough that a tile shows whole. */
  reveal({ y, height }: { y: number; height: number }) {
    const edge = LIBRARY_STYLE.pad, above = y - LIBRARY_VIEW.y - edge, below = y + height + edge - LIBRARY_VIEW.y - LIBRARY_VIEW.height
    if (above < 0 || below > 0) this.wheel(above < 0 ? above : Math.min(above, below))
  }

  draw(ctx: Ctx, face: LibraryTabletFace, now: number) {
    const controls = this.#controls, state = controls?.tabletSnapshot()
    this.#dirty = false
    this.#drawnAt = now
    if (state) this.#drawn = this.#signature(state)
    ctx.save()
    ctx.fillStyle = '#0c1b2a'; ctx.fillRect(0, 207, 768, 305)
    if (state?.model) this.#drawModel(ctx, state.model)
    else if (state?.book) this.#drawBook(ctx, state.book)
    else if (controls && state?.available) this.#drawGallery(ctx, controls, state, now)
    else this.#say(ctx, 'Join a private room to open the library')
    this.#drawBar(ctx, state, face)
    if (face.live) {
      roundBox(ctx, { x: 12, y: 472, width: 112, height: 30 }, 15); ctx.fillStyle = '#5b1d18e6'; ctx.fill()
      ctx.fillStyle = '#ffb1a8'; ctx.font = '700 18px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('● Mic live', 68, 488)
    }
    ctx.restore()
  }

  #say(ctx: Ctx, text: string) {
    ctx.fillStyle = '#b9d3e2'; ctx.font = '600 27px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    wrapText(ctx, text, 620, 4).forEach((line, i) => ctx.fillText(line, 384, 314 + i * 38))
  }

  #drawGallery(ctx: Ctx, controls: LibraryTabletControls, state: LibraryTabletState, now: number) {
    const { surface } = this
    surface.sync(controls.tiles())
    if (!surface.grid.total) { this.#say(ctx, state.status || 'Nothing here yet'); return }
    ctx.save()
    ctx.beginPath(); ctx.rect(LIBRARY_VIEW.x, LIBRARY_VIEW.y, LIBRARY_VIEW.width, LIBRARY_VIEW.height); ctx.clip()
    const { scene } = surface.source, behind = scene && controls.pictures.get(scene, LIBRARY_VIEW.width)
    if (behind) {
      drawPicture(ctx, behind, LIBRARY_VIEW, false)
      ctx.fillStyle = '#0c1b2a8c'; ctx.fillRect(LIBRARY_VIEW.x, LIBRARY_VIEW.y, LIBRARY_VIEW.width, LIBRARY_VIEW.height)
    }
    const { first, last } = surface.near()
    const draw = drawerOf(surface.source.layout)
    const width = surface.grid.tile > LIBRARY_PICTURE.small ? LIBRARY_PICTURE.large : LIBRARY_PICTURE.small
    for (let index = first; index <= last; index++) {
      const row = surface.source.at(index)
      const rect = surface.rect(index)
      const picture = row && controls.pictures.get(row, width, () => { const seen = surface.near(); return index >= seen.first && index <= seen.last && surface.source.at(index)?.key === row.key })
      draw(ctx, row, picture, rect, { text: TEXT, radius: 10, corners: true, lit: index === this.#lit || (this.#flash?.tile === index && now < this.#flash.until) })
      if (row?.listed) {
        const corner = listCorner(rect)
        roundBox(ctx, { x: corner.x + 6, y: corner.y + 6, width: 38, height: 38 }, 19); ctx.fillStyle = '#0c1b2acc'; ctx.fill()
        drawRibbon(ctx, corner.x + 25, corner.y + 25, 20, row.listed.saved, row.listed.busy ? '#a3a9aa' : '#ffd287')
      }
      if (row?.queue) {
        const corner = queueCorner(rect, surface.source.layout !== 'tracks')
        roundBox(ctx, { x: corner.x + 6, y: corner.y + 6, width: 38, height: 38 }, 19); ctx.fillStyle = '#0c1b2acc'; ctx.fill()
        ctx.fillStyle = '#ffd287'; ctx.font = '700 32px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', corner.x + 25, corner.y + 26)
      }
      if (row?.remove || row?.favorite) {
        const corner = removeCorner(rect)
        roundBox(ctx, { x: corner.x + 6, y: corner.y + 6, width: 38, height: 38 }, 19); ctx.fillStyle = '#0c1b2acc'; ctx.fill()
        ctx.fillStyle = row.favorite?.busy ? '#a3a9aa' : '#ffd287'; ctx.font = '700 28px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(row.favorite ? row.favorite.saved ? '★' : '☆' : '×', corner.x + 25, corner.y + 26)
      }
    }
    drawStrip(ctx, surface, 15)
    if (surface.jumping && surface.letter) {
      roundBox(ctx, { x: 324, y: 210, width: 120, height: 120 }, 24); ctx.fillStyle = '#0c1b2ae0'; ctx.fill()
      ctx.fillStyle = '#ffd98a'; ctx.font = '800 76px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(surface.letter, 384, 274)
    }
    ctx.restore()
  }

  #drawModel(ctx: Ctx, model: NonNullable<LibraryTabletState['model']>) {
    const { picture: box, text, place, remove, clip, dance } = LIBRARY_MODEL
    roundBox(ctx, box, 14); ctx.fillStyle = '#24384a'; ctx.fill()
    const picture = model.tile && this.#controls?.pictures.get(model.tile, box.width)
    ctx.textBaseline = 'middle'
    if (picture) drawPicture(ctx, picture, box, true)
    else { ctx.fillStyle = '#a6c5d8'; ctx.font = '500 24px ' + FACE; ctx.textAlign = 'center'; ctx.fillText(model.drawing ? 'Drawing its picture…' : 'No picture yet', box.x + box.width / 2, box.y + box.height / 2) }
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'; ctx.font = '700 28px ' + FACE
    let y: number = text.y + 14
    for (const line of wrapText(ctx, model.label, text.width, 1)) { ctx.fillText(line, text.x, y); y += 36 }
    ctx.fillStyle = '#a6c5d8'; ctx.font = '500 20px ' + FACE
    for (const line of model.lines.slice(0, 2).map(line => fitText(ctx, line, model.dance ? dance.x - text.x - 10 : text.width))) { ctx.fillText(line, text.x, y); y += 27 }
    ctx.fillStyle = '#ffd287'
    for (const line of wrapText(ctx, model.status || (model.shown ? 'In front of you. Only you can see it.' : 'Only you will see it.'), model.dance ? dance.x - text.x - 10 : text.width, 1)) { ctx.fillText(line, text.x, y + 6); y += 26 }
    this.#button(ctx, model.studio ? model.shown ? 'Move here' : 'Place here' : model.localPreview ? model.shown ? 'Rotate preview' : 'Preview locally' : model.shown ? 'Move in front of me' : 'Place in front of me', model.studio ? LIBRARY_MODEL.studioPlace : place, true, model.drawing)
    this.#button(ctx, model.localPreview ? 'Close preview' : 'Remove', model.studio ? LIBRARY_MODEL.studioRemove : remove, false, !model.shown)
    if (model.studio) this.#button(ctx, model.studio.pending ? 'Checking…' : model.studio.ready ? 'Open Studio' : 'Add to Studio', LIBRARY_MODEL.studio, true, model.studio.pending)
    if (model.clip) this.#button(ctx, fitText(ctx, 'Next move · ' + model.clip, clip.width - 30), clip, false)
    if (model.dance) this.#button(ctx, model.dance.active ? 'Stop dancing' : 'Dance', dance, true)
  }

  #drawBook(ctx: Ctx, book: NonNullable<LibraryTabletState['book']>) {
    const { picture: box, text, line, times, buttons } = LIBRARY_BOOK
    const picture = book.tile && this.#controls?.pictures.get(book.tile, box.width)
    ctx.save(); roundBox(ctx, box, 14); ctx.clip()
    ctx.fillStyle = 'hsl(' + (book.tile?.hue ?? 210) + ' 45% 26%)'; ctx.fillRect(box.x, box.y, box.width, box.height)
    if (picture) drawPicture(ctx, picture, box, false)
    ctx.restore()
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'; ctx.font = '700 29px ' + FACE
    let y: number = text.y + 16
    for (const row of wrapText(ctx, book.title, text.width, 1)) { ctx.fillText(row, text.x, y); y += 26 }
    ctx.fillStyle = '#a6c5d8'; ctx.font = '500 20px ' + FACE
    for (const row of [[book.facts, book.series].filter(Boolean).join(' / ')].filter(Boolean)) { ctx.fillText(fitText(ctx, row, text.width), text.x, y); y += 27 }
    ctx.fillStyle = '#ffd287'; ctx.font = '700 22px ' + FACE
    ctx.fillText(fitText(ctx, [book.count, book.chapter].filter(Boolean).join(' · '), text.width), text.x, 334)
    ctx.fillStyle = '#a6c5d8'; ctx.font = '500 17px ' + FACE
    ctx.fillText(fitText(ctx, book.note, text.width - 128), text.x, 348)
    const middle = line.y + line.height / 2, along = book.duration ? Math.min(1, book.position / book.duration) * line.width : 0
    ctx.fillStyle = '#28465a'; roundBox(ctx, { x: line.x, y: middle - 7, width: line.width, height: 14 }, 7); ctx.fill()
    ctx.fillStyle = '#65e6cf'; roundBox(ctx, { x: line.x, y: middle - 7, width: Math.max(14, along), height: 14 }, 7); ctx.fill()
    ctx.beginPath(); ctx.arc(line.x + Math.max(7, Math.min(line.width - 7, along)), middle, 14, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffffff'; ctx.font = '600 20px ' + FACE
    ctx.fillText(timeLabel(book.position), line.x, times)
    ctx.textAlign = 'right'; ctx.fillText(book.duration ? timeLabel(book.duration) : '', line.x + line.width, times)
    const labels: Record<string, string> = { 'lib-book-chapter-previous': '‹ Chapter', 'lib-previous': '−30 s', 'lib-toggle': book.running ? 'Pause' : 'Play', 'lib-next': '+30 s', 'lib-book-chapter-next': 'Chapter ›',
      'lib-book-chapters': 'Chapters', 'lib-book-speed': 'Speed ' + book.speed, 'lib-stop': 'Stop' }
    for (const [action, rect] of buttons) this.#button(ctx, labels[action]!, rect, action === 'lib-toggle', /chapter/.test(action) && !book.chapters)
  }

  #button(ctx: Ctx, label: string, rect: { x: number; y: number; width: number; height: number }, active = false, disabled = false) {
    roundBox(ctx, rect, 10); ctx.fillStyle = disabled ? '#22313d' : active ? '#23796f' : '#28566a'; ctx.fill()
    ctx.fillStyle = disabled ? '#8094a0' : '#ffffff'; ctx.font = '700 23px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(fitText(ctx, label, rect.width - 16), rect.x + rect.width / 2, rect.y + rect.height / 2 + 1)
  }

  #drawBar(ctx: Ctx, state: LibraryTabletState | undefined, face: LibraryTabletFace) {
    ctx.fillStyle = '#102438'; ctx.fillRect(0, 207, 768, LIBRARY_VIEW.y - 207)
    const bar = libraryBar(face.returning, !!state?.up || !!state?.model || !!state?.book)
    for (const { action, rect } of bar) {
      if (action === 'screen' && face.screen === 'none') continue
      this.#button(ctx, action === 'back' ? '‹ Back' : action === 'return' ? '← Back to Holodeck' : action === 'screen' ? (face.screen === 'away' ? 'Put away' : 'Big screen')
        : 'Player', rect, action === 'return')
    }
    const left = 116
    const room = (bar.find(row => row.rect.x > 12)?.rect.x ?? 756) - left - 12
    const under = state?.model || state?.book ? '' : state?.path || state?.notice || state?.status || ''
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'; ctx.font = '700 25px ' + FACE
    ctx.fillText(fitText(ctx, state?.book && !state.model ? 'Audiobook' : state?.library ?? 'Library', room), left, under ? 223 : 235)
    if (under) { ctx.fillStyle = '#a6c5d8'; ctx.font = '500 17px ' + FACE; ctx.fillText(fitText(ctx, under, room), left, 248) }
  }
}
