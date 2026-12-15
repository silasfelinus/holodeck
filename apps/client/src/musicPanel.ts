import { MediaPlayback } from './mediaPlayback'
import { serviceOrigin } from './roomConnection'

type Track = { id: string; library: string; name: string }
type Library = { id: string; label: string; kinds: string[] }
const id = /^[0-9a-f]{64}$/
const libraryId = /^[a-z][a-z0-9-]{0,63}$/
const MAX_QUEUE = 200
function element<T extends HTMLElement>(name: string): T {
  return document.getElementById('music-' + name) as T
}

export class MusicPanel {
  private credentials?: { origin: string; bearer: string }
  private available = false
  private generation = 0
  private browseGeneration = 0
  private pending = false
  private playback?: MediaPlayback
  private renewal?: number
  private tracks: Track[] = []
  private queue: Track[] = []
  private cursor = -1
  private revision?: string
  private offset = 0
  private nextOffset: number | null = null
  private audio = element<HTMLAudioElement>('audio')
  private libraries = element<HTMLSelectElement>('library')
  private folders = element<HTMLSelectElement>('folder')
  private query = element<HTMLInputElement>('query')
  private search = element<HTMLButtonElement>('search')
  private results = element<HTMLUListElement>('results')
  private list = element<HTMLUListElement>('queue')
  private status = element('status')
  private title = element('title')
  private previous = element<HTMLButtonElement>('previous')
  private next = element<HTMLButtonElement>('next')
  private play = element<HTMLButtonElement>('play')
  private more = element<HTMLButtonElement>('more')
  private clear = element<HTMLButtonElement>('clear')
  private shuffle = element<HTMLInputElement>('shuffle')
  private repeat = element<HTMLSelectElement>('repeat')

  constructor() {
    this.audio.crossOrigin = 'use-credentials'
    this.audio.preload = 'none'
    this.audio.volume = 0.5
    this.libraries.addEventListener('change', () => { void this.loadFolders() })
    this.folders.addEventListener('change', () => { void this.browse(false) })
    this.search.addEventListener('click', () => { void this.browse(false) })
    this.query.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); void this.browse(false) }
    })
    this.more.addEventListener('click', () => { void this.browse(true) })
    this.previous.addEventListener('click', () => {
      if (this.audio.currentTime > 3) this.audio.currentTime = 0
      else if (this.cursor > 0) void this.start(this.cursor - 1)
    })
    this.next.addEventListener('click', () => { void this.advance(false) })
    this.play.addEventListener('click', () => {
      if (this.playback) {
        if (this.audio.paused) void this.audio.play().catch(() => this.message('Press Play in the audio controls'))
        else this.audio.pause()
      } else if (this.queue.length) void this.start(Math.max(0, this.cursor))
    })
    this.clear.addEventListener('click', () => {
      this.queue = []; this.cursor = -1; this.stop(); this.renderQueue()
    })
    this.audio.addEventListener('ended', () => { if (this.playback) void this.advance(true) })
    this.audio.addEventListener('error', () => {
      if (this.playback) { this.stop(); this.message('Track unavailable or unsupported by this browser') }
    })
    for (const event of ['play', 'pause', 'ended']) this.audio.addEventListener(event, () => this.controls())
    this.controls()
  }

  private message(value: string) { this.status.textContent = value }

  connect(endpoint: string, bearer: string) {
    this.disconnect()
    const origin = serviceOrigin(endpoint)
    if (!origin.startsWith('https:')) return
    this.credentials = { origin, bearer }
  }

  setAvailable(value: boolean) {
    if (this.available === value) return
    this.available = value
    if (!value) {
      this.stop()
      this.browseGeneration++
      this.tracks = []; this.queue = []; this.cursor = -1
      this.libraries.replaceChildren(new Option('Library', ''))
      this.folders.replaceChildren(new Option('All folders', ''))
      this.query.value = ''
      this.nextOffset = null
      this.renderResults(); this.renderQueue()
      this.message('Join a private room to browse music')
    } else if (this.credentials) void this.loadLibraries()
    this.controls()
  }

  disconnect() {
    this.setAvailable(false)
    this.stop()
    this.credentials = undefined
  }

  private stop() {
    this.generation++
    this.pending = false
    window.clearTimeout(this.renewal)
    const playback = this.playback
    this.playback = undefined
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    if (playback) void playback.close().catch(() => {})
    this.title.textContent = 'Nothing playing'
    this.controls()
  }

  private async get(path: string) {
    const credentials = this.credentials
    if (!credentials || !this.available) throw new Error('Music unavailable')
    const response = await fetch(credentials.origin + path, {
      headers: { Authorization: 'Bearer ' + credentials.bearer },
      credentials: 'omit', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    })
    if (response.status === 409) throw new Error('Index changed')
    if (!response.ok) throw new Error('Music unavailable')
    return response.json()
  }

  private async loadLibraries() {
    const generation = ++this.browseGeneration
    try {
      const data = await this.get('/media/libraries')
      if (generation !== this.browseGeneration || !this.available) return
      const rows: Library[] = Array.isArray(data.libraries) ? data.libraries.filter((row: Library) =>
        row && libraryId.test(row.id) && typeof row.label === 'string' &&
        Array.isArray(row.kinds) && row.kinds.includes('audio')) : []
      rows.sort((a, b) => Number(b.id === 'music') - Number(a.id === 'music'))
      this.libraries.replaceChildren(...rows.map(row => new Option(row.label, row.id)))
      if (!rows.length) { this.message('No authorized music libraries'); this.controls(); return }
      await this.loadFolders()
    } catch {
      if (generation === this.browseGeneration) this.message('Music library unavailable')
    }
    this.controls()
  }

  private async loadFolders() {
    const generation = ++this.browseGeneration
    this.folders.replaceChildren(new Option('All folders', ''))
    const library = this.libraries.value
    try {
      const data = await this.get('/media/libraries/' + library + '/folders?limit=100')
      if (generation !== this.browseGeneration || !this.available) return
      for (const row of Array.isArray(data.folders) ? data.folders : []) {
        if (row && id.test(row.id) && typeof row.name === 'string') this.folders.add(new Option(row.name, row.id))
      }
    } catch { /* All-folders search remains available. */ }
    if (generation === this.browseGeneration && this.available) await this.browse(false)
  }

  private async browse(append: boolean) {
    const generation = ++this.browseGeneration
    const library = this.libraries.value
    if (!libraryId.test(library) || !this.available) return
    if (!append) { this.tracks = []; this.revision = undefined; this.offset = 0 }
    else if (this.nextOffset === null) return
    else this.offset = this.nextOffset
    this.nextOffset = null
    this.renderResults()
    const params = new URLSearchParams({ kind: 'audio', limit: '50', offset: String(this.offset) })
    if (this.query.value.trim()) params.set('query', this.query.value.trim())
    if (this.folders.value) { params.set('folderId', this.folders.value); params.set('recursive', 'true') }
    if (this.revision) params.set('revision', this.revision)
    this.message('Loading music…')
    try {
      const data = await this.get('/media/libraries/' + library + '/items?' + params.toString())
      if (generation !== this.browseGeneration || !this.available) return
      if (!id.test(data.revision) || !Array.isArray(data.items)) throw new Error('Invalid response')
      this.revision = data.revision
      for (const row of data.items) {
        if (row && id.test(row.id) && row.kind === 'audio' && typeof row.name === 'string')
          this.tracks.push({ id: row.id, library, name: row.name })
      }
      this.nextOffset = this.tracks.length < 500 && Number.isSafeInteger(data.nextOffset) &&
        data.nextOffset > this.offset ? data.nextOffset : null
      this.message(this.tracks.length ? 'Select a track or add it to your queue' : 'No matching tracks')
    } catch (error) {
      if (generation !== this.browseGeneration) return
      this.message(error instanceof Error && error.message === 'Index changed'
        ? 'Library changed; search again' : 'Music library unavailable')
    }
    this.renderResults()
  }

  private add(track: Track) {
    if (this.queue.length >= MAX_QUEUE) { this.message('Queue is full'); return -1 }
    this.queue.push(track)
    this.renderQueue()
    return this.queue.length - 1
  }

  private renderResults() {
    this.results.replaceChildren()
    for (const track of this.tracks) {
      const row = document.createElement('li')
      const name = document.createElement('span')
      name.textContent = track.name
      const button = (label: string, action: () => void) => {
        const result = document.createElement('button')
        result.type = 'button'; result.textContent = label
        result.setAttribute('aria-label', label + ' ' + track.name)
        result.addEventListener('click', action)
        return result
      }
      row.append(name, button('Play', () => { const i = this.add(track); if (i >= 0) void this.start(i) }),
        button('Queue', () => { this.add(track) }))
      this.results.append(row)
    }
    this.controls()
  }

  private renderQueue() {
    this.list.replaceChildren()
    this.queue.forEach((track, index) => {
      const row = document.createElement('li')
      const button = document.createElement('button')
      button.type = 'button'; button.textContent = track.name
      button.setAttribute('aria-current', String(index === this.cursor))
      button.addEventListener('click', () => { void this.start(index) })
      row.append(button); this.list.append(row)
    })
    this.controls()
  }

  private controls() {
    const ready = this.available && !!this.credentials
    this.libraries.disabled = this.folders.disabled = this.query.disabled = this.search.disabled = !ready || !this.libraries.value
    this.more.disabled = !ready || this.nextOffset === null
    this.previous.disabled = !ready || this.pending || this.cursor < 0
    this.next.disabled = !ready || this.pending || this.cursor < 0
    this.clear.disabled = !ready || !this.queue.length
    this.play.disabled = !ready || this.pending || !this.queue.length
    this.play.textContent = this.playback && !this.audio.paused ? 'Pause' : 'Play'
  }

  private async start(index: number) {
    const track = this.queue[index]
    const credentials = this.credentials
    if (!track || !credentials || !this.available) return
    this.stop()
    const generation = this.generation
    this.pending = true; this.cursor = index; this.renderQueue()
    const playback = new MediaPlayback(credentials.origin, () => credentials.bearer)
    try {
      this.message('Authorizing track…')
      const grant = await playback.open(track.library, track.id)
      if (generation !== this.generation || !this.available) { await playback.close().catch(() => {}); return }
      if (!grant.mime.startsWith('audio/') || !this.audio.canPlayType(grant.mime)) {
        await playback.close().catch(() => {})
        this.message('Audio codec unsupported by this browser')
        return
      }
      this.playback = playback
      this.title.textContent = track.name
      this.audio.src = grant.url
      this.scheduleRenewal(generation, playback, grant.expiresAt)
      this.message('Personal listening · only you can hear this')
      await this.audio.play().catch(() => {
        if (generation === this.generation) this.message('Track ready; press Play')
      })
    } catch {
      if (generation === this.generation) this.message('Track unavailable')
    } finally {
      if (generation === this.generation) { this.pending = false; this.controls() }
    }
  }

  private scheduleRenewal(generation: number, playback: MediaPlayback, expiresAt: number) {
    this.renewal = window.setTimeout(async () => {
      if (generation !== this.generation) return
      try {
        const next = await playback.renew()
        if (generation === this.generation) this.scheduleRenewal(generation, playback, next)
      } catch {
        if (generation === this.generation) { this.stop(); this.message('Playback access expired') }
      }
    }, Math.max(1000, expiresAt - Date.now() - 60_000))
  }

  private async advance(ended: boolean) {
    if (ended && this.repeat.value === 'track' && this.playback) {
      this.audio.currentTime = 0
      await this.audio.play().catch(() => this.message('Press Play'))
      return
    }
    let index = this.cursor + 1
    if (this.shuffle.checked && this.queue.length > 1) {
      const choices = this.queue.map((_, i) => i).filter(i => i !== this.cursor)
      index = choices[Math.floor(Math.random() * choices.length)]!
    } else if (index >= this.queue.length && this.repeat.value === 'queue') index = 0
    if (index < this.queue.length) await this.start(index)
    else { this.stop(); this.message('End of queue') }
  }
}
