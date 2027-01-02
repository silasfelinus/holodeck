import { parseStudioGallery, SOURCE_LABEL, STUDIO_GALLERIES, type StudioGallerySource } from '../../../packages/scene-protocol/studio-gallery.ts'

type Scope = { origin: string; bearer: string }
type Card = { title: string; id: string; tags: string[]; credit: string; thumbnail?: string | null; motion?: {
  duration: number; frames: number; xy: string; joints: number; viewSize: number; edges: [number, number][]
} }
const PAGE = 4
export const STUDIO_ENTRY = { x: 539, y: 156, width: 197, height: 48 }
export const STUDIO_TILE = (index: number) => ({ x: 32 + index * 178, y: 269, width: 170, height: 140 })
const SOURCE = (i: number) => ({ x: 32 + i * 178, y: 157, width: 170, height: 43 })
const KEY = (i: number) => ({ x: 32 + i * 119, y: 455, width: 109, height: 47 })
function includes({ x, y, width, height }: typeof STUDIO_ENTRY, atX: number, atY: number) {
  return atX >= x && atX < x + width && atY >= y && atY < y + height
}
export const studioEntryAt = (x: number, y: number) => includes(STUDIO_ENTRY, x, y)

export class StudioGalleryTablet {
  scope: Scope | null = null
  source: StudioGallerySource = 'poly-haven'
  page = 0
  query = ''
  draft = ''
  selected = ''
  status: 'off' | 'loading' | 'ready' | 'denied' | 'unavailable' = 'off'
  private cards: Card[] = []
  private images = new Map<string, HTMLImageElement>()
  private frames = new Map<string, string>()
  private abort?: AbortController
  private expires = 0
  private started = 0
  private redrawn = 0
  private readonly changed: () => void
  private readonly request: typeof fetch
  constructor(changed: () => void, request: typeof fetch = (...args) => fetch(...args)) { this.changed = changed; this.request = request }

  connect(scope: Scope | null) {
    if (scope?.origin === this.scope?.origin && scope?.bearer === this.scope?.bearer) return false
    this.close()
    this.scope = scope?.bearer ? scope : null
    this.source = 'poly-haven'
    return true
  }
  close() {
    this.abort?.abort()
    this.clear()
    this.status = 'off'
    this.query = this.draft = ''
  }
  private clear() {
    this.images.clear()
    this.frames.clear()
    this.cards = []
    this.page = 0
    this.selected = ''
    this.started = 0
    this.expires = 0
  }
  async load(source = this.source) {
    this.abort?.abort()
    this.source = source
    const scope = this.scope, abort = this.abort = new AbortController()
    this.clear()
    this.status = scope ? 'loading' : 'off'
    this.changed()
    if (!scope) return
    try {
      const response = await this.request(new URL('/account/studio-gallery', scope.origin), {
        method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + scope.bearer },
        body: JSON.stringify({ source }), signal: AbortSignal.any([abort.signal, AbortSignal.timeout(25_000)]),
      })
      if (abort.signal.aborted || this.scope !== scope) return
      if (response.status === 401 || response.status === 403) {
        this.clear()
        this.status = 'denied'
        this.changed()
        return
      }
      if (!response.ok) throw new Error('Catalog unavailable')
      const receipt = await response.json()
      if (abort.signal.aborted || this.scope !== scope) return
      if (receipt.source !== source || !Number.isSafeInteger(receipt.actorId) || receipt.actorId < 1)
        throw new Error('Invalid catalog receipt')
      const data = parseStudioGallery(source, receipt.gallery)
      this.cards = 'models' in data
        ? data.models.map(m => ({ id: m.id, title: m.title, tags: [...m.categories, ...m.tags], credit: 'CC0 · read-only model preview', thumbnail: m.thumbnail }))
        : data.libraries.flatMap(library => library.clips.map(clip => ({
          id: library.id + ':' + clip.name, title: clip.name, tags: [library.title, 'humanoid'],
          credit: library.title + ' · CC0 · humanoid · preview only',
          motion: { ...clip, joints: library.previewJoints.length, viewSize: library.viewSize, edges: library.edges },
        })))
      this.page = Math.min(this.page, this.pages - 1)
      this.status = 'ready'
      this.expires = performance.now() + 120_000
      this.changed()
    } catch {
      if (abort.signal.aborted || this.scope !== scope) return
      this.clear()
      this.status = 'unavailable'
      this.changed()
    }
  }
  private get matched() {
    const terms = this.query.toLowerCase().trim().split(/\s+/)
    return this.cards.filter(card => {
      const text = [card.title, card.id, ...card.tags].join(' ').toLowerCase()
      return terms.every(term => text.includes(term))
    })
  }
  get pages() { return Math.max(1, Math.ceil(this.matched.length / PAGE)) }
  get count() { return this.matched.length }
  get visible() { return this.matched.slice(this.page * PAGE, (this.page + 1) * PAGE) }
  get playing() { return this.started > 0 }
  setSearch(query: string) {
    this.query = query.trim().slice(0, 80)
    this.page = 0
    this.selected = ''
    this.started = 0
  }
  turn(by: 1 | -1) {
    const at = this.page + by
    if (at < 0 || at >= this.pages) return false
    this.page = at
    this.selected = ''
    this.started = 0
    return true
  }
  watch(now: number) {
    if (this.status === 'ready' && now >= this.expires) { void this.load(this.source); return false }
    if (this.playing && now - this.redrawn > 90) { this.redrawn = now; return true }
    return false
  }
  press(x: number, y: number): 'back' | 'search' | undefined {
    const source = STUDIO_GALLERIES.find((_, i) => includes(SOURCE(i), x, y))
    if (source) { if (source !== this.source) void this.load(source); return }
    const tile = this.visible.find((_, i) => includes(STUDIO_TILE(i), x, y))
    if (tile) { this.selected = tile.id; this.started = 0; return }
    if (includes(KEY(0), x, y)) return 'back'
    if (includes(KEY(1), x, y)) this.turn(-1)
    if (includes(KEY(2), x, y)) this.turn(1)
    if (includes(KEY(3), x, y)) { this.started = 0; this.draft = this.query; return 'search' }
    if (includes(KEY(4), x, y)) {
      const selected = this.visible.find(card => card.id === this.selected)
      if (selected?.motion) this.started = this.playing ? 0 : performance.now()
      else void this.load(this.source)
    }
  }
  private image(url: string) {
    let image = this.images.get(url)
    if (!image) {
      image = new Image()
      image.crossOrigin = 'anonymous'
      image.referrerPolicy = 'no-referrer'
      image.onload = () => { if (this.images.get(url) === image) this.changed() }
      this.images.set(url, image)
      image.src = url
    }
    return image.complete && image.naturalWidth > 0 ? image : null
  }
  draw(c: CanvasRenderingContext2D, button: (label: string, x: number, y: number, w: number, h: number, active?: boolean, disabled?: boolean, size?: number) => void, spot: (x: number, y: number, w: number, h: number, key?: string) => void) {
    c.textAlign = 'left'
    const text = (value: string, x: number, y: number, size: number, width = 704, color = '#d3ecfe') => {
      c.fillStyle = color; c.font = size + 'px system-ui'; c.fillText(value, x, y, width)
    }
    const paintButton = (rect: typeof STUDIO_ENTRY, name: string, active = false, disabled = false) =>
      button(name, rect.x, rect.y, rect.width, rect.height, active, disabled, 19)
    STUDIO_GALLERIES.forEach((source, i) => paintButton(SOURCE(i), SOURCE_LABEL[source], source === this.source))
    const top = this.source === 'poly-haven' ? 'Poly Haven · complete supported 3D models' :
      this.source === 'quaternius' ? 'Quaternius · licensed Standard humanoid motion previews' :
        SOURCE_LABEL[this.source] + ' · pinned source inventory'
    text(top, 32, 226, 24, 704, '#f0f8ff')
    const line = this.status === 'ready' ? this.count + ' results · Page ' + (this.page + 1) + ' of ' + this.pages :
      this.status === 'loading' ? 'Loading from Animation Studio…' : this.status === 'denied' ?
      'An authorized Studio administrator is required.' : this.status === 'unavailable' ?
        'This source is not currently available from Studio. Try reload.' : 'Sign in and join your room to browse Standard galleries.'
    text(this.query ? line + ' · ' + this.query : line, 32, 253, 19)

    const visible = this.visible
    const thumbnails = new Set(visible.map(item => item.thumbnail).filter(Boolean))
    for (const key of this.images.keys()) if (!thumbnails.has(key)) this.images.delete(key)
    for (const key of this.frames.keys()) if (!visible.some(card => card.id === key)) this.frames.delete(key)
    visible.forEach((card, index) => {
      const {x,y,width,height} = STUDIO_TILE(index), selected = card.id === this.selected
      c.fillStyle = '#264353'; c.fillRect(x,y,width,height)
      const image = card.thumbnail ? this.image(card.thumbnail) : null
      if (image) {
        const factor = Math.min(width / image.naturalWidth, 105 / image.naturalHeight)
        const w = image.naturalWidth * factor, h = image.naturalHeight * factor
        c.drawImage(image, x + (width - w) / 2, y + (105 - h) / 2, w, h)
      } else if (card.motion) {
        const motion = card.motion, data = this.frames.get(card.id) ?? atob(motion.xy)
        this.frames.set(card.id, data)
        const seconds = selected && this.playing ? (performance.now() - this.started) / 1000 : 0
        const frame = motion.duration > 0 ? Math.min(motion.frames - 1, Math.floor((seconds % motion.duration) / motion.duration * motion.frames)) : 0
        c.beginPath()
        c.strokeStyle = '#91ffe5'; c.lineWidth = 2.5
        const scale = 97 / motion.viewSize, start = frame * motion.joints * 2
        for (const [a,b] of motion.edges) {
          const px = (j: number) => x + (width - 97) / 2 + data.charCodeAt(start + j * 2) * scale
          const py = (j: number) => y + 3 + data.charCodeAt(start + j * 2 + 1) * scale
          c.moveTo(px(a),py(a)); c.lineTo(px(b),py(b))
        }
        c.stroke()
      } else text('No thumbnail', x + 15, y + 60, 17, width - 26)
      text(card.title, x+8, y+127, 18, width-16, '#ffffff')
      if (selected) { c.strokeStyle = '#65e6cf'; c.lineWidth = 3; c.strokeRect(x+1.5,y+1.5,width-3,height-3) }
      spot(x,y,width,height,'studio-tile-' + index)
    })
    const selected = visible.find(card => card.id === this.selected)
    text(selected ? selected.title + ' · ' + selected.credit : 'Preview only. Nothing is placed or imported.', 32, 435, 19)
    paintButton(KEY(0),'‹ Models'); paintButton(KEY(1),'‹ Prev',false,this.page===0)
    paintButton(KEY(2),'Next ›',false,this.page+1>=this.pages)
    paintButton(KEY(3),'Search',!!this.query,this.status!=='ready')
    paintButton(KEY(4),selected?.motion ? this.playing ? 'Stop' : 'Preview' : 'Reload',this.playing,!this.scope || this.status==='loading')
  }
}
