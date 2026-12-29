// The Music panel on the page: finding tracks, the queue, saved playlists and
// the sound's settings. What plays, and what follows it, is the one music
// player's (musicPlayer.ts); this only shows it and works it.
import { MatureMedia } from './matureMedia'
import { serviceOrigin } from './roomConnection'
import { CROSSFADES, defaultMusicPreferences, preferenceKey, readMusicPreferences, saveMusicPreferences } from './musicPreferences'
import type { MusicPreferences } from './musicPreferences'
import type { MusicPlayer } from './musicPlayer'
import { trackDetail } from './musicQueue'
import type { Track } from './musicQueue'
import type { Together } from './together'
import { trackOf } from './mediaLibrary'
import { timeLabel } from './mediaTransport'

type Library = { id: string; label: string; kinds: string[] }
type TrackRef = { libraryId: string; itemId: string }
type Playlist = { id: string; name: string; tracks: TrackRef[] }
type PlaylistView = { revision: number; playlists: Playlist[]; labels: Map<string, Track>; hasHiddenTracks: boolean }
const playlistId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const refKey = (ref: TrackRef) => ref.libraryId + ':' + ref.itemId
const id = /^[0-9a-f]{64}$/
const libraryId = /^[a-z][a-z0-9-]{0,63}$/
/** The room service keeps this many tracks in one saved playlist. */
const MAX_SAVED = 200
type Tags = { title?: string; artist?: string; album?: string }
function tagsOf(metadata: unknown): Tags {
  const row = metadata && typeof metadata === 'object' ? metadata as Record<string, unknown> : {}
  const field = (key: string) => typeof row[key] === 'string' ? (row[key] as string).slice(0, 160).trim() || undefined : undefined
  return { title: field('title'), artist: field('artist'), album: field('album') }
}
const labelOf = (track: Track) => [track.title, trackDetail(track)].filter(Boolean).join(' · ')
/** What the library knows of a track beyond its name: its picture, and whether it is a favorite. */
export type TrackExtras = { cover(track: Track): Promise<string | undefined>; heart(track: Track): { saved: boolean; busy: boolean; toggle: () => void } | undefined }
function element<T extends HTMLElement>(name: string): T {
  return document.getElementById(name === 'panel' ? 'flat-music' : 'music-' + name) as T
}

export class MusicPanel {
  private credentials?: { origin: string; bearer: string }
  private available = false
  private browseGeneration = 0
  private tracks: Track[] = []
  private folderBusy = false
  private revision?: string
  private offset = 0
  private nextOffset: number | null = null
  private folderRevision?: string
  private folderNext: number | null = null
  private folderParent = 'root'
  private folderTrail: { id: string; name: string }[] = []
  private folderGeneration = 0
  private preferencesKey?: string
  private kept = ''
  private preferenceRevision?: number
  private preferenceEpoch = 0
  private preferenceBusy = false
  private preferenceLoad = element<HTMLButtonElement>('preferences-load')
  private preferenceSave = element<HTMLButtonElement>('preferences-save')
  private preferenceStatus = element('preferences-status')
  private actorId?: number
  private playlistGeneration = 0
  private playlistBusy = false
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
  private detail = element('detail')
  private art = element<HTMLImageElement>('art')
  private seek = element<HTMLInputElement>('seek')
  private time = element('time')
  private volume = element<HTMLInputElement>('volume')
  private mute = element<HTMLButtonElement>('mute')
  private heart = element<HTMLButtonElement>('heart')
  private crossfade = element<HTMLSelectElement>('crossfade')
  private even = element<HTMLInputElement>('even')
  private drawnQueue = ''
  private drawnTrack = ''
  private lastSaid = ''
  private previous = element<HTMLButtonElement>('previous')
  private next = element<HTMLButtonElement>('next')
  private play = element<HTMLButtonElement>('play')
  private more = element<HTMLButtonElement>('more')
  private clear = element<HTMLButtonElement>('clear')
  private shuffle = element<HTMLInputElement>('shuffle')
  private repeat = element<HTMLSelectElement>('repeat')

  extras?: TrackExtras
  /** What plays for the whole room (together.ts). */
  together?: Pick<Together, 'view' | 'press'>
  private room = element<HTMLButtonElement>('room')
  private roomLine = element('room-line')

  constructor(private maturity: MatureMedia, private player: MusicPlayer) {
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
    this.crossfade.replaceChildren(...CROSSFADES.map(seconds => new Option(seconds ? seconds + ' s' : 'Off', String(seconds))))
    this.volume.addEventListener('input', () => player.set({ volume: this.volume.valueAsNumber, muted: false }))
    this.mute.addEventListener('click', () => player.set({ muted: !player.settings.muted }))
    this.shuffle.addEventListener('change', () => player.set({ shuffle: this.shuffle.checked }))
    this.repeat.addEventListener('change', () => player.set({ repeat: this.repeat.value as MusicPreferences['repeat'] }))
    this.crossfade.addEventListener('change', () => player.set({ crossfade: Number(this.crossfade.value) }))
    this.even.addEventListener('change', () => player.set({ even: this.even.checked }))
    this.seek.addEventListener('change', () => player.seekFraction(this.seek.valueAsNumber / 1000))
    this.heart.addEventListener('click', () => { const { track } = player.view(); if (track) this.extras?.heart(track)?.toggle() })
    this.search.addEventListener('click', () => { void this.browse(false) })
    this.query.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); void this.browse(false) }
    })
    this.more.addEventListener('click', () => { void this.browse(true) })
    this.previous.addEventListener('click', () => { void player.previous() })
    this.next.addEventListener('click', () => { void player.next() })
    this.play.addEventListener('click', () => player.toggle())
    this.room.addEventListener('click', () => { this.together?.press(); this.renderNow() })
    this.clear.addEventListener('click', () => player.clearQueue())
    player.subscribe(() => { this.persistPreferences(); this.renderNow() })
    window.setInterval(() => { if (element<HTMLDetailsElement>('panel').open) this.renderNow() }, 500)
    this.renderNow()
    this.controls()
  }

  private message(value: string) { this.status.textContent = value }

  private currentPreferences(): MusicPreferences { return { ...this.player.settings } }

  private persistPreferences() {
    if (!this.preferencesKey) return
    const now = JSON.stringify(this.player.settings)
    if (now === this.kept) return
    this.kept = now
    try { saveMusicPreferences(localStorage, this.preferencesKey, this.player.settings) } catch { /* No persistent browser storage. */ }
  }

  // Explicit save avoids background writes from programmatic volume changes,
  // and a fresh read on connect preserves unsaved local settings.
  private async syncPreferences(save: boolean, adopt = true) {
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
      const settings: MusicPreferences = { volume: value.volume, muted: value.muted, shuffle: value.shuffle, repeat: value.repeat,
        crossfade: CROSSFADES.includes(value.crossfade) ? value.crossfade : defaultMusicPreferences.crossfade, even: value.even !== false }
      this.preferenceRevision = data.revision
      if (save) this.preferenceStatus.textContent = 'Account settings saved'
      else if (data.revision === 0) this.preferenceStatus.textContent = 'No account settings yet. Save your current settings.'
      // Back after a lost connection or in another room: the sound stays as it is.
      else if (!adopt) this.preferenceStatus.textContent = 'Account settings available'
      else if (JSON.stringify(before) !== JSON.stringify(this.currentPreferences()))
        this.preferenceStatus.textContent = 'Local settings changed during load; load again to apply account settings.'
      else {
        this.player.set(settings)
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

  private resetFolders() {
    this.folderGeneration++
    this.folderBusy = false
    this.folderTrail = []; this.folderParent = 'root'; this.folderRevision = undefined; this.folderNext = null
    const label = this.groupBy ? this.allGroupsLabel : 'All folders'
    this.folderLabel.textContent = label
    this.folders.replaceChildren(new Option(label, ''))
  }

  connect(endpoint: string, bearer: string) {
    this.setAvailable(false)
    const origin = serviceOrigin(endpoint)
    if (!origin.startsWith('https:')) return
    this.credentials = { origin, bearer }
    this.player.connect(origin, bearer)
  }

  /** The lists come and go with the room's connection. The music does not: that is the player's own business. */
  setAvailable(value: boolean) {
    if (this.available === value) return
    this.available = value
    if (!value) {
      this.browseGeneration++
      this.tracks = []
      this.preferenceEpoch++; this.preferenceBusy = false; this.preferenceRevision = undefined
      this.preferenceStatus.textContent = 'Settings are local until connected'
      this.actorId = undefined
      this.playlistGeneration++
      this.playlistBusy = false; this.playlistView = undefined
      this.playlistSelect.replaceChildren(new Option('Saved playlists', ''))
      this.playlistName.value = ''; this.playlistStatus.textContent = 'Private playlists'
      this.libraries.replaceChildren(new Option('Library', ''))
      this.grouping.value = 'folder'
      this.resetFolders()
      this.query.value = ''
      this.nextOffset = null
      this.renderResults()
      this.message('Join a private room to browse music')
    } else if (this.credentials) void this.loadLibraries()
    this.renderNow()
  }

  /** Out of the room, with no other to go to yet. */
  disconnect() {
    this.setAvailable(false)
    this.credentials = undefined
  }
  /** Signed out: the next person starts with their own settings. */
  forget() {
    this.disconnect()
    this.preferencesKey = undefined; this.kept = ''
    this.player.set({ ...defaultMusicPreferences })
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
        const back = this.preferencesKey === key
        this.preferencesKey = key
        if (!back) { this.kept = JSON.stringify(settings); this.player.set(settings) }
        this.actorId = data.actorId
        this.player.welcome(data.actorId)
        void this.syncPreferences(false, !back)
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
    const labels = new Map<string, Track>()
    for (const row of data.labels) {
      if (!validRef(row) || typeof (row as any).name !== 'string') throw Error('Invalid track label')
      labels.set(refKey(row), trackOf(row.libraryId, row.itemId, (row as any).name, tagsOf((row as any).metadata)))
    }
    const playlists: Playlist[] = []
    const seen = new Set<string>()
    let count = 0
    for (const row of data.playlists) {
      if (!row || typeof row.id !== 'string' || !playlistId.test(row.id) || seen.has(row.id) ||
          typeof row.name !== 'string' || !row.name.trim() || row.name.length > 80 ||
          !Array.isArray(row.tracks) || row.tracks.length > MAX_SAVED ||
          !row.tracks.every((ref: unknown) => validRef(ref) && labels.has(refKey(ref))))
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
    const queue = [...this.player.queue.tracks]
    this.playlistBusy = true; this.controls()
    try {
      const view = this.parsePlaylists(await this.get('/media/playlists'))
      if (generation !== this.playlistGeneration || !this.available) return
      this.showPlaylists(view, selected)
      if (load) {
        const list = view.playlists.find(row => row.id === selected)
        if (!list || list.tracks.some(track => !this.maturity.allows(track.libraryId))) throw Error('Playlist unavailable')
        if (queue.length !== this.player.queue.tracks.length || queue.some((track, i) => track !== this.player.queue.tracks[i])) {
          this.playlistStatus.textContent = 'Queue changed while loading; try again'
          return
        }
        this.player.load(list.tracks.map(ref => view.labels.get(refKey(ref))!))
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
    if (this.player.queue.tracks.some(track => track.kind === 'video' || !this.player.queue.allowed(track))) return
    if (!view || view.hasHiddenTracks || !credentials || !this.available || this.playlistBusy || !this.player.queue.tracks.length) return
    const selected = view.playlists.find(row => row.id === this.playlistSelect.value)
    const name = replace ? selected?.name : this.playlistName.value.trim()
    if (!name || name.length > 80 || (!replace && view.playlists.length >= 20)) return
    const list: Playlist = {
      id: replace && selected ? selected.id : crypto.randomUUID(),
      name, tracks: this.player.queue.tracks.slice(0, MAX_SAVED).map(track => ({ libraryId: track.library, itemId: track.id })),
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
      this.playlistName.value = '';
      this.playlistStatus.textContent = 'Saved ' + name + (this.player.queue.tracks.length > MAX_SAVED ? ' · its first ' + MAX_SAVED + ' tracks' : '')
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
      this.tracks = []; this.nextOffset = null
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
    if (!append) { this.tracks = []; this.revision = undefined; this.offset = 0 }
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
      if (this.tracks.length >= 500) this.tracks.splice(0, 50)
      for (const row of data.items) {
        if (row && id.test(row.id) && row.kind === 'audio' && typeof row.name === 'string')
          this.tracks.push(trackOf(library, row.id, row.name, tagsOf(row.metadata)))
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

  private renderResults() {
    this.results.replaceChildren()
    this.tracks.forEach((track, index) => {
      const row = document.createElement('li'), name = document.createElement('span')
      name.textContent = labelOf(track)
      const button = (label: string, action: () => void) => {
        const result = document.createElement('button')
        result.type = 'button'; result.textContent = label
        result.setAttribute('aria-label', label + ' ' + track.title)
        result.addEventListener('click', action)
        return result
      }
      // What is listed around it follows, as on a record.
      row.append(name, button('Play', () => { void this.player.playAll(this.tracks, index) }),
        button('Next', () => { this.player.add(track, 'next') }), button('Queue', () => { this.player.add(track) }))
      this.results.append(row)
    })
    this.controls()
  }

  private renderQueue() {
    const { queue } = this.player
    const visible = this.player.visibleQueue
    const drawn = queue.at + '|' + visible.map(({track}) => track.id).join()
    if (drawn === this.drawnQueue) return
    this.drawnQueue = drawn
    this.list.replaceChildren(...visible.map(({track, index}) => {
      const row = document.createElement('li'), button = document.createElement('button')
      button.type = 'button'; button.textContent = (track.kind === 'video' ? 'Video: ' : 'Music: ') + labelOf(track)
      button.setAttribute('aria-current', String(index === queue.at))
      button.addEventListener('click', () => { void this.player.goTo(index) })
      const remove = document.createElement('button')
      remove.type = 'button'; remove.textContent = 'Remove'
      remove.setAttribute('aria-label', 'Remove ' + track.title)
      remove.addEventListener('click', () => this.player.remove(index))
      row.append(button, remove)
      return row
    }))
  }

  /** What is on, as the player has it. */
  renderNow() {
    const { player } = this, view = player.view(), { settings } = player, { track } = view, room = this.together?.view()
    this.room.hidden = !room?.action; this.room.textContent = room?.label ?? ''
    if (this.roomLine.textContent !== (room?.line ?? '')) this.roomLine.textContent = room?.line ?? ''
    this.renderQueue()
    this.title.textContent = track?.title ?? 'Nothing playing'
    this.detail.textContent = track ? [trackDetail(track), view.station].filter(Boolean).join(' · ') : ''
    if (player.message !== this.lastSaid) { this.lastSaid = player.message; if (player.message) this.message(player.message) }
    this.play.textContent = view.running ? 'Pause' : 'Play'
    this.seek.disabled = !view.duration || !!view.with
    if (document.activeElement !== this.seek || !view.duration) this.seek.value = String(view.duration ? 1000 * view.position / view.duration : 0)
    this.time.textContent = track ? timeLabel(view.position) + (view.duration ? ' / ' + timeLabel(view.duration) : '') : ''
    this.seek.setAttribute('aria-valuetext', this.time.textContent)
    if (document.activeElement !== this.volume) this.volume.value = String(settings.volume)
    this.mute.textContent = settings.muted ? 'Unmute' : 'Mute'
    this.mute.setAttribute('aria-pressed', String(settings.muted))
    this.shuffle.checked = settings.shuffle; this.repeat.value = settings.repeat
    this.crossfade.value = String(settings.crossfade); this.even.checked = settings.even
    const heart = track && this.extras?.heart(track)
    this.heart.hidden = !heart; this.heart.disabled = !!heart?.busy
    this.heart.textContent = heart?.saved ? '★' : '☆'
    this.heart.setAttribute('aria-pressed', String(!!heart?.saved))
    const key = track ? track.library + ':' + track.id : ''
    if (key !== this.drawnTrack) {
      this.drawnTrack = key
      this.art.hidden = true; this.art.removeAttribute('src')
      if (track) void this.extras?.cover(track).then(url => { if (url && this.drawnTrack === key) { this.art.src = url; this.art.hidden = false } })
    }
    this.controls()
  }

  private controls() {
    const ready = this.available && !!this.credentials, { tracks } = this.player.queue, view = this.player.view()
    this.libraries.disabled = this.folders.disabled = this.query.disabled = this.search.disabled = !ready || !this.libraries.value || this.folderBusy
    this.more.disabled = !ready || this.nextOffset === null
    this.grouping.disabled = !ready || !this.libraries.value || this.folderBusy
    this.folderOpen.disabled = !ready || this.folderBusy || !!this.groupBy || !this.folders.value
    this.folderUp.disabled = !ready || this.folderBusy || !!this.groupBy || this.folderTrail.length === 0
    this.folderMore.disabled = !ready || this.folderBusy || this.folderNext === null
    // Music goes on through a lost connection, so its own buttons do too.
    this.previous.disabled = !view.track || !!view.with
    this.next.disabled = !view.next || !!view.with
    this.play.disabled = !tracks.length && !view.track
    this.clear.disabled = !tracks.length || !!view.with
    this.preferenceLoad.disabled = !ready || !this.actorId || this.preferenceBusy
    this.preferenceSave.disabled = this.preferenceLoad.disabled || this.preferenceRevision === undefined
    const playlistReady = ready && !!this.actorId && !this.playlistBusy
    const editable = playlistReady && !!this.playlistView && !this.playlistView.hasHiddenTracks && this.player.queue.tracks.every(track => track.kind !== 'video' && this.player.queue.allowed(track))
    this.playlistRefresh.disabled = !playlistReady
    this.playlistSelect.disabled = !playlistReady || !this.playlistView?.playlists.length
    this.playlistLoad.disabled = this.playlistSelect.disabled || !this.playlistSelect.value
    this.playlistName.disabled = !editable
    this.playlistSave.disabled = !editable || !tracks.length || !this.playlistName.value.trim() || (this.playlistView?.playlists.length ?? 20) >= 20
    this.playlistReplace.disabled = !editable || !tracks.length || !this.playlistSelect.value
  }
}
