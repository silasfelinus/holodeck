import { MatureMedia } from './matureMedia'
import { MediaPlayback } from './mediaPlayback'
import { serviceOrigin } from './roomConnection'
import { defaultMusicPreferences, preferenceKey, readMusicPreferences, saveMusicPreferences } from './musicPreferences'
import type { MusicPreferences } from './musicPreferences'
import { editMediaSearch } from './toolkitState'
import type { MusicTabletAction, MusicBrowseAction, MusicTabletState, MediaSearchKey } from './toolkitState'

type Track = { id: string; library: string; name: string }
type Library = { id: string; label: string; kinds: string[] }
type TrackRef = { libraryId: string; itemId: string }
type Playlist = { id: string; name: string; tracks: TrackRef[] }
type PlaylistView = { revision: number; playlists: Playlist[]; labels: Map<string, string>; hasHiddenTracks: boolean }
const playlistId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const trackKey = (ref: TrackRef) => ref.libraryId + ':' + ref.itemId
const id = /^[0-9a-f]{64}$/
const libraryId = /^[a-z][a-z0-9-]{0,63}$/
const MAX_QUEUE = 200
function musicLabel(filename: string, metadata: unknown): string {
  if (!metadata || typeof metadata !== 'object') return filename
  const row = metadata as Record<string, unknown>
  const field = (key: string) => typeof row[key] === 'string' ? row[key].slice(0, 160).trim() : ''
  return [field('title') || filename, field('artist'), field('album')].filter(Boolean).join(' · ')
}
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
  private fallbackOffered = false
  private compatibleRetry = false
  private renewal?: number
  private tracks: Track[] = []
  private candidate = 0
  private folderBusy = false
  private queue: Track[] = []
  private cursor = -1
  private revision?: string
  private offset = 0
  private nextOffset: number | null = null
  private folderRevision?: string
  private folderNext: number | null = null
  private folderParent = 'root'
  private folderTrail: { id: string; name: string }[] = []
  private folderGeneration = 0
  private preferencesKey?: string
  private preferenceRevision?: number
  private preferenceEpoch = 0
  private preferenceBusy = false
  private preferenceLoad = element<HTMLButtonElement>('preferences-load')
  private preferenceSave = element<HTMLButtonElement>('preferences-save')
  private preferenceStatus = element('preferences-status')
  private actorId?: number
  private playlistGeneration = 0
  private playlistBusy = false
  private searchDraft = ''
  private nameDraft = ''
  private playlistView?: PlaylistView
  private playlistSelect = element<HTMLSelectElement>('playlists')
  private playlistName = element<HTMLInputElement>('playlist-name')
  private playlistLoad = element<HTMLButtonElement>('playlist-load')
  private playlistRefresh = element<HTMLButtonElement>('playlist-refresh')
  private playlistSave = element<HTMLButtonElement>('playlist-save')
  private playlistReplace = element<HTMLButtonElement>('playlist-replace')
  private playlistStatus = element('playlist-status')
  private visited = new Set<number>()
  private folderOpen = element<HTMLButtonElement>('folder-open')
  private folderUp = element<HTMLButtonElement>('folder-up')
  private folderMore = element<HTMLButtonElement>('folder-more')
  private folderLabel = element('folder-label')
  private audio = element<HTMLAudioElement>('audio')
  private libraries = element<HTMLSelectElement>('library')
  private folders = element<HTMLSelectElement>('folder')
  private grouping = element<HTMLSelectElement>('grouping')
  private get groupBy(): 'artist' | 'album' | undefined {
    const value = this.grouping.value
    return value === 'artist' || value === 'album' ? value : undefined
  }
  private get allGroupsLabel() { return this.groupBy === 'artist' ? 'All artists' : 'All albums' }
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

  /** The track open here, with the grant that plays it, for the hero stage to play along to. */
  get openTrack(): { id: string; title: string; url: string } | null {
    const track = this.queue[this.cursor]
    return track && this.playback && this.audio.src ? { id: track.library + ':' + track.id, title: track.name, url: this.audio.src } : null
  }
  pausePlayback() { this.audio.pause() }

  constructor(private maturity: MatureMedia) {
    let wasEnabled = false, catalogVersion = -1
    maturity.subscribe(() => {
      const toggleChanged = wasEnabled !== maturity.enabled
      if (!toggleChanged && catalogVersion === maturity.catalogVersion) return
      wasEnabled = maturity.enabled; catalogVersion = maturity.catalogVersion
      if (!this.available || !this.credentials) return
      if (!maturity.allows(this.libraries.value)) {
        this.libraries.replaceChildren(new Option('Library', ''))
        this.resetFolders()
      }
      if (this.queue.some(track => !maturity.allows(track.library))) {
        const playing = this.queue[this.cursor]
        if (playing && !maturity.allows(playing.library)) this.stop()
        this.queue = this.queue.filter(track => maturity.allows(track.library))
        this.cursor = playing ? this.queue.indexOf(playing) : -1
        this.visited.clear(); this.renderQueue()
      }
      if (this.playlistView) this.showPlaylists(this.playlistView, this.playlistSelect.value)
      if (toggleChanged) void this.loadLibraries(true)
    })
    this.preferenceLoad.addEventListener('click', () => { void this.syncPreferences(false) })
    this.preferenceSave.addEventListener('click', () => { void this.syncPreferences(true) })
    this.playlistSelect.addEventListener('change', () => this.controls())
    this.playlistName.addEventListener('input', () => this.controls())
    this.playlistRefresh.addEventListener('click', () => { void this.refreshPlaylists(false) })
    this.playlistLoad.addEventListener('click', () => { void this.refreshPlaylists(true) })
    this.playlistSave.addEventListener('click', () => { void this.savePlaylist(false) })
    this.playlistReplace.addEventListener('click', () => { void this.savePlaylist(true) })
    this.audio.crossOrigin = 'use-credentials'
    this.audio.preload = 'none'
    this.audio.volume = 0.5
    this.libraries.addEventListener('change', () => { this.resetFolders(); void this.loadFolders(false) })
    this.folders.addEventListener('change', () => { this.controls(); void this.browse(false) })
    this.grouping.addEventListener('change', () => { this.resetFolders(); void this.loadFolders(false) })
    this.folderOpen.addEventListener('click', () => {
      const selected = this.folders.selectedOptions[0]
      if (!selected?.value) return
      this.folderTrail.push({ id: selected.value, name: selected.textContent ?? selected.value })
      this.folderParent = selected.value
      void this.loadFolders(false)
    })
    this.folderUp.addEventListener('click', () => {
      this.folderTrail.pop()
      this.folderParent = this.folderTrail.at(-1)?.id ?? 'root'
      void this.loadFolders(false)
    })
    this.folderMore.addEventListener('click', () => { void this.loadFolders(true) })
    this.audio.addEventListener('volumechange', () => this.persistPreferences())
    this.shuffle.addEventListener('change', () => { this.visited.clear(); this.persistPreferences() })
    this.repeat.addEventListener('change', () => this.persistPreferences())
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
      } else if (this.queue.length) void this.start(Math.max(0, this.cursor), this.compatibleRetry)
    })
    this.clear.addEventListener('click', () => {
      this.queue = []; this.cursor = -1; this.visited.clear(); this.stop(); this.renderQueue()
    })
    this.audio.addEventListener('ended', () => { if (this.playback) void this.advance(true) })
    this.audio.addEventListener('error', () => {
      if (this.playback) {
        const offer = this.fallbackOffered && (this.audio.error?.code === 3 || this.audio.error?.code === 4)
        this.stop()
        this.compatibleRetry = offer
        this.message(offer ? 'Codec rejected. Press Try compatible audio to convert locally.' : 'Track unavailable or unsupported by this browser')
        this.controls()
      }
    })
    for (const event of ['play', 'pause', 'ended']) this.audio.addEventListener(event, () => this.controls())
    this.controls()
  }

  // The XR tablet is a private view/controller of this same player. No
  // room commands, grants or catalog IDs cross the tablet boundary.
  snapshot(): MusicTabletState {
    const ready = this.available && !!this.credentials
    const seekable = ready && !!this.playback && !this.pending &&
      Number.isFinite(this.audio.duration) && this.audio.duration > 0
    return {
      title: ready ? this.title.textContent || 'Nothing playing' : 'Private music unavailable',
      status: ready ? this.status.textContent || 'Choose tracks in the music panel' : 'Join a private room',
      paused: !ready || this.audio.paused, muted: ready && this.audio.muted,
      compatibleRetry: ready && this.compatibleRetry,
      library: ready ? this.libraries.selectedOptions[0]?.textContent ?? '' : '',
      folder: ready ? this.folders.selectedOptions[0]?.textContent ?? '' : '',
      track: ready ? this.tracks[this.candidate]?.name ?? '' : '',
      queueCount: ready ? this.queue.length : 0,
      grouping: ready ? this.groupBy ?? 'folder' : 'folder',
      playlist: ready ? this.playlistSelect.selectedOptions[0]?.textContent ?? '' : '',
      playlistStatus: ready ? this.playlistStatus.textContent ?? '' : '',
      searchDraft: ready ? this.searchDraft : '', nameDraft: ready ? this.nameDraft : '',
      'playlist-next': ready && !this.playlistSelect.disabled,
      'playlist-refresh': ready && !this.playlistRefresh.disabled,
      'playlist-load': ready && !this.playlistLoad.disabled,
      'playlist-replace': ready && !this.playlistReplace.disabled,
      'playlist-name': ready && !this.playlistName.disabled && this.queue.length > 0 && (this.playlistView?.playlists.length ?? 20) < 20,
      'music-search-start': ready && !this.search.disabled,
      'music-grouping': ready && !this.grouping.disabled && !this.folderBusy,
      'music-library': ready && !this.folderBusy && !this.libraries.disabled && this.libraries.options.length > 1,
      'music-folder': ready && !this.folderBusy && !this.folders.disabled && this.folders.options.length > 1,
      'music-open-folder': ready && !this.folderBusy && !this.folderOpen.disabled,
      'music-up-folder': ready && !this.folderBusy && !this.folderUp.disabled,
      'music-more-folders': ready && !this.folderBusy && !this.folderMore.disabled,
      'music-track-prev': ready && this.tracks.length > 1,
      'music-track-next': ready && this.tracks.length > 1,
      'music-queue-track': ready && !!this.tracks[this.candidate] && this.queue.length < MAX_QUEUE,
      'music-start-track': ready && !this.pending && !!this.tracks[this.candidate] && this.queue.length < MAX_QUEUE,
      'music-more-tracks': ready && !this.folderBusy && !this.more.disabled,
      'music-play': ready && !this.play.disabled,
      'music-previous': ready && !this.previous.disabled,
      'music-next': ready && !this.next.disabled,
      volume: ready ? this.audio.volume : 0,
      shuffled: ready && this.shuffle.checked,
      repeat: ready ? this.currentPreferences().repeat : 'off',
      preferenceStatus: ready ? this.preferenceStatus.textContent ?? '' : 'Join a private room',
      'music-volume-down': ready && this.audio.volume > 0,
      'music-volume-up': ready && this.audio.volume < 1,
      'music-shuffle': ready, 'music-repeat': ready,
      'music-settings-load': ready && !this.preferenceLoad.disabled,
      'music-settings-save': ready && !this.preferenceSave.disabled,
      'music-mute': ready,
      'music-back': seekable && this.audio.currentTime > 0,
      'music-forward': seekable && this.audio.currentTime < this.audio.duration,
    }
  }

  activate(action: MusicTabletAction | MusicBrowseAction) {
    if (!this.snapshot()[action]) return
    if (action === 'music-volume-up' || action === 'music-volume-down') {
      const delta = action === 'music-volume-up' ? 0.1 : -0.1
      this.audio.volume = Math.max(0, Math.min(1, Math.round((this.audio.volume + delta) * 100) / 100))
      this.persistPreferences()
    } else if (action === 'music-shuffle') {
      this.shuffle.checked = !this.shuffle.checked
      this.shuffle.dispatchEvent(new Event('change'))
    } else if (action === 'music-repeat') {
      const modes = ['off', 'track', 'queue']
      this.repeat.value = modes[(modes.indexOf(this.repeat.value) + 1) % modes.length]!
      this.repeat.dispatchEvent(new Event('change'))
    } else if (action === 'music-settings-load') this.preferenceLoad.click()
    else if (action === 'music-settings-save') this.preferenceSave.click()
    else if (action === 'playlist-next') {
      const options = this.playlistSelect.options
      this.playlistSelect.selectedIndex = this.playlistSelect.selectedIndex >= options.length - 1 ? 1 : this.playlistSelect.selectedIndex + 1
      this.playlistSelect.dispatchEvent(new Event('change'))
    } else if (action === 'playlist-refresh') this.playlistRefresh.click()
    else if (action === 'playlist-load') this.playlistLoad.click()
    else if (action === 'playlist-replace') this.playlistReplace.click()
    else if (action === 'playlist-name') this.nameDraft = this.playlistName.value.slice(0, 80)
    else if (action === 'music-search-start') this.searchDraft = this.query.value.slice(0, 120)
    else if (action === 'music-play') this.play.click()
    else if (action === 'music-previous') this.previous.click()
    else if (action === 'music-next') this.next.click()
    else if (action === 'music-mute') this.audio.muted = !this.audio.muted
    else if (action === 'music-library' || action === 'music-folder' || action === 'music-grouping') {
      const select = action === 'music-library' ? this.libraries : action === 'music-grouping' ? this.grouping : this.folders
      select.selectedIndex = (select.selectedIndex + 1) % select.options.length
      select.dispatchEvent(new Event('change'))
    } else if (action === 'music-open-folder') this.folderOpen.click()
    else if (action === 'music-up-folder') this.folderUp.click()
    else if (action === 'music-more-folders') this.folderMore.click()
    else if (action === 'music-more-tracks') this.more.click()
    else if (action === 'music-track-prev' || action === 'music-track-next') {
      this.candidate = (this.candidate + (action === 'music-track-prev' ? -1 : 1) + this.tracks.length) % this.tracks.length
    } else if (action === 'music-queue-track' || action === 'music-start-track') {
      const track = this.tracks[this.candidate]
      if (!track) return
      const index = this.add(track)
      if (index >= 0 && action === 'music-start-track') void this.start(index)
    } else {
      const delta = action === 'music-back' ? -15 : 15
      this.audio.currentTime = Math.max(0, Math.min(this.audio.duration, this.audio.currentTime + delta))
    }
  }

  editText(mode: 'search' | 'name', key: MediaSearchKey) {
    if (!this.snapshot()[mode === 'name' ? 'playlist-name' : 'music-search-start']) return
    if (mode === 'name') {
      if (key === 'submit') {
        this.playlistName.value = this.nameDraft.trim()
        this.controls()
        if (!this.playlistSave.disabled) this.playlistSave.click()
      } else this.nameDraft = editMediaSearch(this.nameDraft, key, 80)
    } else if (key === 'submit') {
      this.query.value = this.searchDraft
      this.search.click()
    } else this.searchDraft = editMediaSearch(this.searchDraft, key)
  }

  private message(value: string) { this.status.textContent = value }

  private currentPreferences(): MusicPreferences {
    return { volume: this.audio.volume, muted: this.audio.muted, shuffle: this.shuffle.checked,
      repeat: this.repeat.value as MusicPreferences['repeat'] }
  }

  private persistPreferences() {
    if (!this.preferencesKey || !this.available) return
    try { saveMusicPreferences(localStorage, this.preferencesKey, {
      volume: this.audio.volume, muted: this.audio.muted, shuffle: this.shuffle.checked,
      repeat: this.repeat.value as MusicPreferences['repeat'],
    }) } catch { /* No persistent browser storage. */ }
  }

  // Explicit save avoids background writes from programmatic volume changes,
  // and a fresh read on connect preserves unsaved local settings.
  private async syncPreferences(save: boolean) {
    const credentials = this.credentials
    const actor = this.actorId
    if (!credentials || !actor || !this.available || this.preferenceBusy ||
        (save && this.preferenceRevision === undefined)) return
    const epoch = ++this.preferenceEpoch
    const before = this.currentPreferences()
    this.preferenceBusy = true; this.controls()
    try {
      const response = await fetch(credentials.origin + '/media/preferences', {
        method: save ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + credentials.bearer, ...(save ? { 'Content-Type': 'application/json' } : {}) },
        ...(save ? { body: JSON.stringify({ baseRevision: this.preferenceRevision, preferences: before }) } : {}),
        credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      })
      if (epoch !== this.preferenceEpoch || !this.available) return
      if (response.status === 409) {
        this.preferenceRevision = undefined
        this.preferenceStatus.textContent = 'Another device saved first. Load account settings before saving again.'
        return
      }
      if (!response.ok) throw Error('Account preferences unavailable')
      const data = await response.json()
      if (epoch !== this.preferenceEpoch || !this.available) return
      const value = data?.preferences
      if (data?.actorId !== actor || data.version !== 1 || !Number.isSafeInteger(data.revision) || data.revision < 0 ||
          !value || typeof value.volume !== 'number' || !Number.isFinite(value.volume) || value.volume < 0 || value.volume > 1 ||
          typeof value.muted !== 'boolean' || typeof value.shuffle !== 'boolean' ||
          !['off', 'track', 'queue'].includes(value.repeat)) throw Error('Invalid preferences')
      this.preferenceRevision = data.revision
      if (save) this.preferenceStatus.textContent = 'Account settings saved'
      else if (data.revision === 0) this.preferenceStatus.textContent = 'No account settings yet. Save your current settings.'
      else if (JSON.stringify(before) !== JSON.stringify(this.currentPreferences()))
        this.preferenceStatus.textContent = 'Local settings changed during load; load again to apply account settings.'
      else {
        this.applyPreferences(value)
        this.persistPreferences()
        this.preferenceStatus.textContent = 'Account settings loaded'
      }
    } catch {
      if (epoch === this.preferenceEpoch) {
        this.preferenceRevision = undefined
        this.preferenceStatus.textContent = 'Account settings unavailable. Local settings still work.'
      }
    } finally {
      if (epoch === this.preferenceEpoch) { this.preferenceBusy = false; this.controls() }
    }
  }

  private applyPreferences(value: MusicPreferences) {
    this.audio.volume = value.volume; this.audio.muted = value.muted
    if (this.shuffle.checked !== value.shuffle) this.visited.clear()
    this.shuffle.checked = value.shuffle; this.repeat.value = value.repeat
  }

  private resetFolders() {
    this.folderGeneration++
    this.folderBusy = false
    this.folderTrail = []; this.folderParent = 'root'; this.folderRevision = undefined; this.folderNext = null
    const label = this.groupBy ? this.allGroupsLabel : 'All folders'
    this.folderLabel.textContent = label
    this.folders.replaceChildren(new Option(label, ''))
  }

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
      this.tracks = []; this.candidate = 0; this.queue = []; this.cursor = -1; this.visited.clear()
      this.preferenceEpoch++; this.preferenceBusy = false; this.preferenceRevision = undefined
      this.preferenceStatus.textContent = 'Settings are local until connected'
      this.preferencesKey = undefined
      this.actorId = undefined
      this.playlistGeneration++
      this.playlistBusy = false; this.playlistView = undefined
      this.playlistSelect.replaceChildren(new Option('Saved playlists', ''))
      this.playlistName.value = ''; this.searchDraft = ''; this.nameDraft = ''; this.playlistStatus.textContent = 'Private playlists'
      this.applyPreferences(defaultMusicPreferences)
      this.libraries.replaceChildren(new Option('Library', ''))
      this.grouping.value = 'folder'
      this.resetFolders()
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
    this.fallbackOffered = false; this.compatibleRetry = false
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

  private async loadLibraries(visibilityOnly = false) {
    const generation = ++this.browseGeneration
    try {
      const data = await this.get('/media/libraries')
      if (generation !== this.browseGeneration || !this.available) return
      if (!Number.isSafeInteger(data.actorId) || data.actorId <= 0 || !this.credentials) throw Error('Invalid account')
      this.maturity.learn(this.credentials.origin, data.actorId, data.libraries)
      const key = preferenceKey(this.credentials.origin, data.actorId)
      let settings = { ...defaultMusicPreferences }
      try { settings = readMusicPreferences(localStorage, key) } catch { /* No persistent browser storage. */ }
      if (!visibilityOnly) {
        this.applyPreferences(settings)
        this.preferencesKey = key
        this.actorId = data.actorId
        void this.syncPreferences(false)
        void this.refreshPlaylists(false)
      }
      const rows: Library[] = Array.isArray(data.libraries) ? data.libraries.filter((row: Library) =>
        row && libraryId.test(row.id) && typeof row.label === 'string' &&
        Array.isArray(row.kinds) && row.kinds.includes('audio') && this.maturity.allows(row.id)) : []
      rows.sort((a, b) => Number(b.id === 'music') - Number(a.id === 'music'))
      const selected = this.libraries.value
      this.libraries.replaceChildren(...rows.map(row => new Option(row.label, row.id)))
      if (rows.some(row => row.id === selected)) this.libraries.value = selected
      if (!rows.length) { this.message('No authorized music libraries'); this.controls(); return }
      this.resetFolders()
      await this.loadFolders(false)
    } catch {
      if (generation === this.browseGeneration) this.message('Music library unavailable')
    }
    this.controls()
  }

  private parsePlaylists(data: any): PlaylistView {
    if (data?.actorId !== this.actorId || data.version !== 1 ||
        !Number.isSafeInteger(data.revision) || data.revision < 0 ||
        typeof data.hasHiddenTracks !== 'boolean' ||
        !Array.isArray(data.playlists) || data.playlists.length > 20 ||
        !Array.isArray(data.labels) || data.labels.length > 400) throw Error('Invalid playlists')
    const validRef = (ref: any): ref is TrackRef =>
      !!ref && typeof ref.libraryId === 'string' && libraryId.test(ref.libraryId) &&
      typeof ref.itemId === 'string' && id.test(ref.itemId)
    const labels = new Map<string, string>()
    for (const row of data.labels) {
      if (!validRef(row) || typeof (row as any).name !== 'string') throw Error('Invalid track label')
      labels.set(trackKey(row), musicLabel((row as any).name, (row as any).metadata))
    }
    const playlists: Playlist[] = []
    const seen = new Set<string>()
    let count = 0
    for (const row of data.playlists) {
      if (!row || typeof row.id !== 'string' || !playlistId.test(row.id) || seen.has(row.id) ||
          typeof row.name !== 'string' || !row.name.trim() || row.name.length > 80 ||
          !Array.isArray(row.tracks) || row.tracks.length > MAX_QUEUE ||
          !row.tracks.every((ref: unknown) => validRef(ref) && labels.has(trackKey(ref))))
        throw Error('Invalid playlist')
      seen.add(row.id); count += row.tracks.length
      if (count > 400) throw Error('Invalid playlist size')
      playlists.push({ id: row.id, name: row.name, tracks: row.tracks.map((ref: TrackRef) => ({
        libraryId: ref.libraryId, itemId: ref.itemId,
      })) })
    }
    return { revision: data.revision, playlists, labels, hasHiddenTracks: data.hasHiddenTracks }
  }

  private showPlaylists(view: PlaylistView, selected: string) {
    this.playlistView = view
    const availableLists = view.playlists.filter(row => row.tracks.every(track => this.maturity.allows(track.libraryId)))
    this.playlistSelect.replaceChildren(new Option('Saved playlists', ''),
      ...availableLists.map(row => new Option(row.name + ' (' + row.tracks.length + ')', row.id)))
    this.playlistSelect.value = availableLists.some(row => row.id === selected) ? selected : ''
    this.playlistStatus.textContent = view.hasHiddenTracks
      ? 'Some saved tracks are inaccessible. Loading is allowed; saving is disabled to preserve them.'
      : 'Private playlists · loading never starts playback'
  }

  private async refreshPlaylists(load: boolean) {
    if (!this.available || !this.actorId || this.playlistBusy) return
    const generation = ++this.playlistGeneration
    const selected = this.playlistSelect.value
    const queue = [...this.queue]
    this.playlistBusy = true; this.controls()
    try {
      const view = this.parsePlaylists(await this.get('/media/playlists'))
      if (generation !== this.playlistGeneration || !this.available) return
      this.showPlaylists(view, selected)
      if (load) {
        const list = view.playlists.find(row => row.id === selected)
        if (!list || list.tracks.some(track => !this.maturity.allows(track.libraryId))) throw Error('Playlist unavailable')
        if (queue.length !== this.queue.length || queue.some((track, i) => track !== this.queue[i])) {
          this.playlistStatus.textContent = 'Queue changed while loading; try again'
          return
        }
        this.stop(); this.cursor = -1; this.visited.clear()
        this.queue = list.tracks.map(ref => ({
          library: ref.libraryId, id: ref.itemId, name: view.labels.get(trackKey(ref))!,
        }))
        this.renderQueue()
        this.playlistStatus.textContent = 'Loaded ' + list.name + ' · press Play to listen'
      }
    } catch {
      if (generation === this.playlistGeneration) {
        this.playlistView = undefined
        this.playlistSelect.replaceChildren(new Option('Saved playlists', ''))
        this.playlistStatus.textContent = 'Playlists unavailable; refresh to retry'
      }
    } finally {
      if (generation === this.playlistGeneration) { this.playlistBusy = false; this.controls() }
    }
  }

  private async savePlaylist(replace: boolean) {
    const view = this.playlistView
    const credentials = this.credentials
    if (!view || view.hasHiddenTracks || !credentials || !this.available || this.playlistBusy || !this.queue.length) return
    const selected = view.playlists.find(row => row.id === this.playlistSelect.value)
    const name = replace ? selected?.name : this.playlistName.value.trim()
    if (!name || name.length > 80 || (!replace && view.playlists.length >= 20)) return
    const list: Playlist = {
      id: replace && selected ? selected.id : crypto.randomUUID(),
      name, tracks: this.queue.map(track => ({ libraryId: track.library, itemId: track.id })),
    }
    const playlists = replace ? view.playlists.map(row => row.id === list.id ? list : row) : [...view.playlists, list]
    if (playlists.reduce((count, row) => count + row.tracks.length, 0) > 400) {
      this.playlistStatus.textContent = 'Saved playlists can contain at most 400 tracks total'
      return
    }
    const generation = ++this.playlistGeneration
    this.playlistBusy = true; this.controls()
    try {
      const response = await fetch(credentials.origin + '/media/playlists', {
        method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseRevision: view.revision, playlists }),
        credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      })
      if (generation !== this.playlistGeneration || !this.available) return
      if (response.status === 409) {
        this.playlistView = undefined
        this.playlistStatus.textContent = 'Another device saved first. Refresh before trying again; your queue is unchanged.'
        return
      }
      if (!response.ok) throw Error('Save failed')
      const saved = this.parsePlaylists(await response.json())
      if (generation !== this.playlistGeneration || !this.available) return
      this.showPlaylists(saved, list.id)
      this.playlistName.value = ''; this.nameDraft = ''
      this.playlistStatus.textContent = 'Saved ' + name
    } catch {
      if (generation === this.playlistGeneration) {
        this.playlistView = undefined
        this.playlistStatus.textContent = 'Save not confirmed; refresh before retrying'
      }
    } finally {
      if (generation === this.playlistGeneration) { this.playlistBusy = false; this.controls() }
    }
  }

  private async loadFolders(append: boolean) {
    const generation = ++this.folderGeneration
    const library = this.libraries.value
    if (!this.available || !libraryId.test(library)) return
    const offset = append ? this.folderNext : 0
    if (offset === null) return
    this.folderNext = null
    this.folderBusy = true
    if (!append) {
      this.browseGeneration++
      this.tracks = []; this.candidate = 0; this.nextOffset = null
      this.renderResults()
      const label = this.groupBy ? this.allGroupsLabel : this.folderParent === 'root' ? 'All folders' : 'This folder'
      this.folders.replaceChildren(new Option(label, ''))
      this.folderLabel.textContent = this.groupBy ? label : this.folderTrail.map(row => row.name).join(' / ') || 'All folders'
    }
    this.controls()
    const by = this.groupBy
    const params = new URLSearchParams({ ...(by ? { by } : { parentId: this.folderParent }), limit: '100', offset: String(offset) })
    if (this.folderRevision) params.set('revision', this.folderRevision)
    try {
      const data = await this.get('/media/libraries/' + library + (by ? '/groups?' : '/folders?') + params.toString())
      if (generation !== this.folderGeneration || !this.available) return
      const rows = by ? data.groups : data.folders
      if (!id.test(data.revision) || !Array.isArray(rows) || rows.length > 100) throw Error('Invalid browse groups')
      this.folderRevision = data.revision
      for (const row of rows) {
        if (row && id.test(row.id) && typeof row.name === 'string' && row.name.length <= 323 &&
            (!by || Number.isSafeInteger(row.count) && row.count > 0)) {
          this.folders.add(new Option(by ? row.name + ' (' + row.count + ')' : row.name, row.id))
        }
      }
      this.folderNext = Number.isSafeInteger(data.nextOffset) && data.nextOffset > offset ? data.nextOffset : null
    } catch (error) {
      if (generation !== this.folderGeneration) return
      if (error instanceof Error && error.message === 'Index changed') {
        this.resetFolders()
        this.message('Library changed; reopen folders')
      } else this.message('Folder listing unavailable')
    }
    if (generation === this.folderGeneration && this.available) {
      this.folderBusy = false
      if (!append) await this.browse(false)
      this.controls()
    }
  }

  private async browse(append: boolean) {
    const generation = ++this.browseGeneration
    const library = this.libraries.value
    if (!libraryId.test(library) || !this.available) return
    if (!append) { this.tracks = []; this.candidate = 0; this.revision = undefined; this.offset = 0 }
    else if (this.nextOffset === null) return
    else this.offset = this.nextOffset
    this.nextOffset = null
    this.renderResults()
    const params = new URLSearchParams({ kind: 'audio', limit: '50', offset: String(this.offset) })
    if (this.query.value.trim()) params.set('query', this.query.value.trim())
    const folder = this.folders.value || (this.folderParent === 'root' ? '' : this.folderParent)
    if (folder && this.groupBy) {
      if (!this.folderRevision) { this.message('Refresh music groups'); return }
      params.set('groupBy', this.groupBy); params.set('groupId', folder)
      params.set('revision', this.folderRevision)
    } else if (folder) { params.set('folderId', folder); params.set('recursive', 'true') }
    if (this.revision) params.set('revision', this.revision)
    this.message('Loading music…')
    try {
      const data = await this.get('/media/libraries/' + library + '/items?' + params.toString())
      if (generation !== this.browseGeneration || !this.available) return
      if (!id.test(data.revision) || !Array.isArray(data.items)) throw new Error('Invalid response')
      this.revision = data.revision
      // Bound rendered rows; subsequent pages replace the oldest results.
      if (this.tracks.length >= 500) {
        this.tracks.splice(0, 50)
        this.candidate = Math.max(0, this.candidate - 50)
      }
      for (const row of data.items) {
        if (row && id.test(row.id) && row.kind === 'audio' && typeof row.name === 'string')
          this.tracks.push({ id: row.id, library, name: musicLabel(row.name, row.metadata) })
      }
      this.nextOffset = Number.isSafeInteger(data.nextOffset) &&
        data.nextOffset > this.offset ? data.nextOffset : null
      this.message(this.tracks.length ? 'Select a track or add it to your queue' : 'No matching tracks')
    } catch (error) {
      if (generation !== this.browseGeneration) return
      if (error instanceof Error && error.message === 'Index changed' && this.groupBy) {
        this.resetFolders()
        void this.loadFolders(false)
        return
      }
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
      const remove = document.createElement('button')
      remove.type = 'button'; remove.textContent = 'Remove'
      remove.setAttribute('aria-label', 'Remove ' + track.name)
      remove.addEventListener('click', () => {
        if (index === this.cursor) { this.stop(); this.cursor = -1 }
        else if (index < this.cursor) this.cursor--
        this.queue.splice(index, 1); this.visited.clear(); this.renderQueue()
      })
      row.append(button, remove); this.list.append(row)
    })
    this.controls()
  }

  private controls() {
    const ready = this.available && !!this.credentials
    this.libraries.disabled = this.folders.disabled = this.query.disabled = this.search.disabled = !ready || !this.libraries.value || this.folderBusy
    this.more.disabled = !ready || this.nextOffset === null
    this.grouping.disabled = !ready || !this.libraries.value || this.folderBusy
    this.folderOpen.disabled = !ready || this.folderBusy || !!this.groupBy || !this.folders.value
    this.folderUp.disabled = !ready || this.folderBusy || !!this.groupBy || this.folderTrail.length === 0
    this.folderMore.disabled = !ready || this.folderBusy || this.folderNext === null
    this.previous.disabled = !ready || this.pending || this.cursor < 0
    this.next.disabled = !ready || this.pending || this.cursor < 0
    this.clear.disabled = !ready || !this.queue.length
    this.play.disabled = !ready || this.pending || !this.queue.length
    this.preferenceLoad.disabled = !ready || !this.actorId || this.preferenceBusy
    this.preferenceSave.disabled = this.preferenceLoad.disabled || this.preferenceRevision === undefined
    const playlistReady = ready && !!this.actorId && !this.playlistBusy
    const editable = playlistReady && !!this.playlistView && !this.playlistView.hasHiddenTracks
    this.playlistRefresh.disabled = !playlistReady
    this.playlistSelect.disabled = !playlistReady || !this.playlistView?.playlists.length
    this.playlistLoad.disabled = this.playlistSelect.disabled || !this.playlistSelect.value
    this.playlistName.disabled = !editable
    this.playlistSave.disabled = !editable || !this.queue.length || !this.playlistName.value.trim() || (this.playlistView?.playlists.length ?? 20) >= 20
    this.playlistReplace.disabled = !editable || !this.queue.length || !this.playlistSelect.value
    this.play.textContent = this.compatibleRetry ? 'Try compatible audio' : this.playback && !this.audio.paused ? 'Pause' : 'Play'
  }

  private async start(index: number, compatible = false) {
    const track = this.queue[index]
    const credentials = this.credentials
    if (!track || !credentials || !this.available || !this.maturity.allows(track.library)) return
    this.stop()
    const generation = this.generation
    this.pending = true; this.cursor = index; this.visited.add(index); this.renderQueue()
    const playback = new MediaPlayback(credentials.origin, () => credentials.bearer)
    try {
      this.message(compatible ? 'Preparing compatible audio…' : 'Authorizing track…')
      const grant = await playback.open(track.library, track.id, compatible)
      if (generation !== this.generation || !this.available) { await playback.close().catch(() => {}); return }
      if (!grant.mime.startsWith('audio/') || !this.audio.canPlayType(grant.mime)) {
        await playback.close().catch(() => {})
        this.compatibleRetry = !compatible && grant.fallbackAvailable
        this.message(this.compatibleRetry ? 'Codec unsupported. Press Try compatible audio to convert locally.' : 'Audio codec unsupported by this browser')
        return
      }
      this.playback = playback
      this.fallbackOffered = !compatible && grant.fallbackAvailable
      this.title.textContent = track.name
      this.audio.src = grant.url
      this.scheduleRenewal(generation, playback, grant.expiresAt)
      this.message(compatible ? 'Compatible audio · only you can hear this' : 'Personal listening · only you can hear this')
      await this.audio.play().catch(() => {
        if (generation === this.generation) this.message('Track ready; press Play')
      })
    } catch {
      if (generation === this.generation) this.message(compatible ? 'Compatible audio unavailable; try another track' : 'Track unavailable')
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
      let choices = this.queue.map((_, i) => i).filter(i => !this.visited.has(i))
      if (!choices.length && this.repeat.value === 'queue') {
        this.visited.clear(); this.visited.add(this.cursor)
        choices = this.queue.map((_, i) => i).filter(i => i !== this.cursor)
      }
      index = choices.length ? choices[Math.floor(Math.random() * choices.length)]! : this.queue.length
    } else if (index >= this.queue.length && this.repeat.value === 'queue') index = 0
    if (index < this.queue.length) await this.start(index)
    else { this.stop(); this.message('End of queue') }
  }
}
