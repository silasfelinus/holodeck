// The Band Stage's one programming screen (owner direction 2026-12-21: "Add
// one interaction screen to handle the programmable bits, and show
// programming"). Pure layout: tabs, buttons with their action strings, text
// and drawn shapes, in canvas pixels. The client draws it into one texture
// and turns a pointer hit back into an action. The moving playhead is not
// drawn here: playheadRect() says where it goes, and the client moves a small
// glowing overlay there, so the texture is redrawn only when something changes.
import { autoEvents, barPosition, UKE_PATTERNS } from '../../../packages/band/auto.ts'
import { MAX_BPM, MAX_SWING, MIN_BPM, STEPS_PER_BEAT } from '../../../packages/band/clock.ts'
import { DRUM_LABELS, DRUM_PATTERNS, DRUM_PATTERN_IDS, DRUM_VOICES, KITS, KIT_IDS } from '../../../packages/band/kits.ts'
import {
  ACCORDION_STYLES, AUTO_KINDS, INSTRUMENT_KINDS, INSTRUMENT_LABELS, KEYS_SOUNDS, KEYS_STYLES, MAX_INSTRUMENTS, MAX_LOOP_LAYERS, MIC_EFFECTS, SAX_STYLES, SYNTH_PRESETS,
  SYNTH_STYLES, SYNTH_WAVES, UKE_STRUMS,
} from '../../../packages/band/song.ts'
import type { Instrument, InstrumentKind, Song, SynthPart } from '../../../packages/band/song.ts'
import { NOTE_NAMES, PROGRESSIONS, chordAtBar, keyName, progression, romanNumeral, ukeShape } from '../../../packages/band/theory.ts'

export const SCREEN = { width: 1280, height: 720 } as const

export type BandTab = 'mix' | 'songs' | 'song' | 'drums' | 'keys' | 'synth' | 'uke' | 'sax' | 'accordion' | 'mic' | 'looper'
export const BAND_TABS: { id: BandTab; label: string; kind?: InstrumentKind }[] = [
  { id: 'mix', label: 'Band' }, { id: 'songs', label: 'Save' }, { id: 'song', label: 'Song' }, { id: 'drums', label: 'Drums', kind: 'drums' },
  { id: 'keys', label: 'Keys', kind: 'keys' }, { id: 'synth', label: 'Synth', kind: 'synth' }, { id: 'uke', label: 'Ukulele', kind: 'uke' },
  { id: 'sax', label: 'Sax', kind: 'sax' }, { id: 'accordion', label: 'Accordion', kind: 'accordion' },
  { id: 'mic', label: 'Mic', kind: 'mic' }, { id: 'looper', label: 'Looper', kind: 'looper' },
]

export type ScreenButton = {
  id: string; label: string; x: number; y: number; w: number; h: number
  active?: boolean; disabled?: boolean
  /** cell: a drum-grid step, filled by `value`. */
  style?: 'cell' | 'tab' | 'go' | 'danger'
  value?: number
}
export type ScreenText = { text: string; x: number; y: number; size: number; color?: 'muted' | 'accent' | 'bright'; align?: 'left' | 'center' | 'right' }
export type ScreenShape = { x: number; y: number; w: number; h: number; color: 'note' | 'bar' | 'bar-now' | 'string' | 'dot' | 'meter' | 'track' }
export type ScreenLayout = { buttons: ScreenButton[]; texts: ScreenText[]; shapes: ScreenShape[] }

export type ScreenView = {
  tab: BandTab
  song: Song
  /** The instrument each kind's tab shows, when the song has more than one. */
  selected: Partial<Record<InstrumentKind, string>>
  playing: boolean
  metronome: boolean
  /** Bar shown when stopped, and the bar playing when playing. */
  bar: number
  drumView: 'grid' | 'sounds'
  status: string
  /** Counter for the next generated song name. */
  nameCounter: number
  /** The microphone: whether this browser has one to offer, and whether it is open. */
  mic?: { available: boolean; live: boolean }
  /** The looper that is recording or waiting for the bar line, if any. */
  recording?: { looper: string; waiting: boolean } | null
  /** The sax and accordion trainers' settings, and the best score this visit at this level. */
  /** The lead instrument in the player's hand, if any. */
  holding?: 'sax' | 'accordion' | null
  /** Songs saved on the Kind Robots account. */
  shelf?: { connected: boolean; busy: boolean; songs: { id: string; name: string; savedAt: string }[]; currentId: string | null; page: number; confirm: string | null }
  trainer?: { kind: 'sax' | 'accordion'; level: 'easy' | 'medium' | 'hard'; speed: number; loop: boolean; running: boolean; best: number | null }
}

const TAB_H = 56, TRANSPORT_Y = 646, CONTENT_Y = 72
const pct = (v: number) => Math.round(v * 100) + '%'
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ')

/** The instrument a kind's tab is about: the selected one, else the first. */
export function shownPart(view: Pick<ScreenView, 'song' | 'selected'>, kind: InstrumentKind): Instrument | undefined {
  const parts = view.song.instruments.filter(i => i.kind === kind)
  return parts.find(p => p.id === view.selected[kind]) ?? parts[0]
}

function row(ids: readonly string[], labels: readonly string[], x: number, y: number, w: number, h: number, gap: number, active: (id: string) => boolean, action: (id: string) => string): ScreenButton[] {
  return ids.map((id, i) => ({ id: action(id), label: labels[i]!, x: x + i * (w + gap), y, w, h, active: active(id) }))
}

/** Where the drum grid, the chord lane and the previews put a step: shared by the layout and the playhead. */
const GRID = { x: 150, y: 240, cellH: 42, rowGap: 4, right: 1250 }
function gridCell(stepsInBar: number) { return (GRID.right - GRID.x) / stepsInBar }
const LANE = { x: 40, y: 440, w: 1200, h: 110 }
const ROLL = { x: 40, y: 360, w: 1200, h: 260 }

export function screenLayout(view: ScreenView): ScreenLayout {
  const buttons: ScreenButton[] = [], texts: ScreenText[] = [], shapes: ScreenShape[] = []
  const { song } = view
  const kinds = new Set(song.instruments.map(i => i.kind))
  const tabs = BAND_TABS.filter(t => !t.kind || kinds.has(t.kind))
  const tabW = (SCREEN.width - 20 - (tabs.length - 1) * 6) / tabs.length
  tabs.forEach((t, i) => buttons.push({ id: 'tab:' + t.id, label: t.label, x: 10 + i * (tabW + 6), y: 8, w: tabW, h: TAB_H - 12, active: view.tab === t.id, style: 'tab' }))
  const tab = tabs.some(t => t.id === view.tab) ? view.tab : 'mix'

  // Transport, on every tab.
  const position = barPosition(song, view.bar * song.transport.beatsPerBar * STEPS_PER_BEAT)
  const chord = chordAtBar(song.key, song.progression, position.bar)
  buttons.push({ id: view.playing ? 'stop' : 'play', label: view.playing ? 'Stop' : 'Play', x: 10, y: TRANSPORT_Y, w: 150, h: 64, style: 'go', active: view.playing })
  buttons.push({ id: 'metronome', label: 'Click', x: 170, y: TRANSPORT_Y, w: 110, h: 64, active: view.metronome })
  const bpm = song.transport.bpm
  buttons.push({ id: 'bpm:-5', label: '−5', x: 300, y: TRANSPORT_Y, w: 70, h: 64, disabled: bpm <= MIN_BPM }, { id: 'bpm:-1', label: '−1', x: 376, y: TRANSPORT_Y, w: 70, h: 64, disabled: bpm <= MIN_BPM })
  texts.push({ text: song.transport.bpm + ' bpm', x: 520, y: TRANSPORT_Y + 32, size: 34, align: 'center', color: 'bright' })
  buttons.push({ id: 'bpm:+1', label: '+1', x: 596, y: TRANSPORT_Y, w: 70, h: 64, disabled: bpm >= MAX_BPM }, { id: 'bpm:+5', label: '+5', x: 672, y: TRANSPORT_Y, w: 70, h: 64, disabled: bpm >= MAX_BPM })
  texts.push({ text: 'Bar ' + (position.bar + 1) + ' · ' + chord.name + ' · ' + keyName(song.key), x: 770, y: TRANSPORT_Y + 20, size: 26, color: 'accent' })
  texts.push({ text: view.status, x: 770, y: TRANSPORT_Y + 50, size: 20, color: 'muted' })

  const header = (kind: InstrumentKind, part: Instrument) => {
    const all = song.instruments.filter(i => i.kind === kind)
    const index = all.findIndex(p => p.id === part.id)
    texts.push({ text: INSTRUMENT_LABELS[kind] + (all.length > 1 ? ' ' + (index + 1) + ' of ' + all.length : ''), x: 30, y: CONTENT_Y + 30, size: 34, color: 'bright' })
    if (all.length > 1) buttons.push({ id: 'select:' + kind + ':' + all[(index + 1) % all.length]!.id, label: 'Next ' + INSTRUMENT_LABELS[kind].toLowerCase(), x: 420, y: CONTENT_Y + 6, w: 230, h: 48 })
    if (AUTO_KINDS.has(kind)) buttons.push({ id: 'auto:' + part.id, label: part.mode === 'auto' ? 'Auto: on' : 'Auto: off', x: 900, y: CONTENT_Y + 6, w: 170, h: 48, active: part.mode === 'auto' })
    buttons.push({ id: 'mute:' + part.id, label: part.muted ? 'Muted' : 'Mute', x: 1080, y: CONTENT_Y + 6, w: 170, h: 48, active: part.muted })
  }

  if (tab === 'mix') {
    texts.push({ text: song.name, x: 30, y: CONTENT_Y + 26, size: 30, color: 'bright' })
    texts.push({ text: 'Set each instrument to play itself or to play live; they all follow one beat.', x: 30, y: CONTENT_Y + 58, size: 20, color: 'muted' })
    song.instruments.forEach((part, i) => {
      const y = CONTENT_Y + 80 + i * 49
      texts.push({ text: INSTRUMENT_LABELS[part.kind] + ' ' + part.id.split('-')[1], x: 30, y: y + 22, size: 24, color: part.muted ? 'muted' : 'bright' })
      if (AUTO_KINDS.has(part.kind)) buttons.push({ id: 'auto:' + part.id, label: part.mode === 'auto' ? 'Auto' : 'Live', x: 250, y, w: 110, h: 42, active: part.mode === 'auto' })
      else texts.push({ text: 'Live', x: 305, y: y + 22, size: 22, color: 'muted', align: 'center' })
      buttons.push({ id: 'mute:' + part.id, label: part.muted ? 'Muted' : 'Mute', x: 370, y, w: 110, h: 42, active: part.muted })
      buttons.push({ id: 'vol:' + part.id + ':-', label: '−', x: 490, y, w: 50, h: 42, disabled: part.volume <= 0 })
      shapes.push({ x: 548, y: y + 14, w: 160, h: 14, color: 'track' }, { x: 548, y: y + 14, w: 160 * part.volume, h: 14, color: 'meter' })
      buttons.push({ id: 'vol:' + part.id + ':+', label: '+', x: 716, y, w: 50, h: 42, disabled: part.volume >= 1 })
      const tabFor = BAND_TABS.find(t => t.kind === part.kind)
      if (tabFor) buttons.push({ id: 'open:' + tabFor.id + ':' + part.id, label: 'Program', x: 776, y, w: 130, h: 42 })
      buttons.push({ id: 'remove:' + part.id, label: 'Remove', x: 916, y, w: 110, h: 42, style: 'danger' })
    })
    texts.push({ text: 'Add', x: 1150, y: CONTENT_Y + 26, size: 26, color: 'accent', align: 'center' })
    const full = song.instruments.length >= MAX_INSTRUMENTS
    INSTRUMENT_KINDS.forEach((kind, i) => buttons.push({ id: 'add:' + kind, label: INSTRUMENT_LABELS[kind], x: 1050, y: CONTENT_Y + 50 + i * 58, w: 200, h: 50, disabled: full }))
  }

  if (tab === 'songs') {
    const shelf = view.shelf ?? { connected: false, busy: false, songs: [], currentId: null, page: 0, confirm: null }
    texts.push({ text: song.name, x: 30, y: CONTENT_Y + 30, size: 34, color: 'bright' })
    texts.push({ text: shelf.connected ? (shelf.busy ? 'Talking to your account…' : 'Songs on your Kind Robots account: ' + shelf.songs.length + ' of 24.')
      : 'Sign in to Holodeck to keep songs on your account. Until then this song stays in this headset.', x: 30, y: CONTENT_Y + 68, size: 22, color: 'muted' })
    const off = !shelf.connected || shelf.busy
    const current = shelf.songs.some(s => s.id === shelf.currentId)
    buttons.push({ id: 'song-save', label: current ? 'Save' : 'Save to account', x: 30, y: CONTENT_Y + 96, w: 230, h: 56, style: 'go', disabled: off || (!current && shelf.songs.length >= 24) })
    buttons.push({ id: 'song-save-new', label: 'Save as a copy', x: 270, y: CONTENT_Y + 96, w: 230, h: 56, disabled: off || !current || shelf.songs.length >= 24 })
    buttons.push({ id: 'song-new', label: 'New song', x: 510, y: CONTENT_Y + 96, w: 200, h: 56 })
    buttons.push({ id: 'songs-refresh', label: 'Refresh', x: 720, y: CONTENT_Y + 96, w: 160, h: 56, disabled: off })
    const pages = Math.max(1, Math.ceil(shelf.songs.length / 6))
    const page = Math.min(shelf.page, pages - 1)
    buttons.push({ id: 'songs-page:-', label: '◀', x: 1010, y: CONTENT_Y + 96, w: 70, h: 56, disabled: page <= 0 })
    texts.push({ text: (page + 1) + ' / ' + pages, x: 1120, y: CONTENT_Y + 124, size: 22, align: 'center' })
    buttons.push({ id: 'songs-page:+', label: '▶', x: 1160, y: CONTENT_Y + 96, w: 70, h: 56, disabled: page >= pages - 1 })
    shelf.songs.slice(page * 6, page * 6 + 6).forEach((saved, i) => {
      const y = CONTENT_Y + 172 + i * 66
      const here = saved.id === shelf.currentId
      shapes.push({ x: 24, y: y - 4, w: 1232, h: 60, color: here ? 'bar-now' : 'bar' })
      texts.push({ text: saved.name + (here ? '  · playing now' : ''), x: 40, y: y + 18, size: 26, color: 'bright' })
      texts.push({ text: 'Saved ' + saved.savedAt.slice(0, 16).replace('T', ' ') + ' UTC', x: 40, y: y + 42, size: 18, color: 'muted' })
      buttons.push({ id: 'song-load:' + saved.id, label: 'Load', x: 880, y, w: 160, h: 52, disabled: shelf.busy })
      const confirming = shelf.confirm === saved.id
      buttons.push({ id: (confirming ? 'song-delete-yes:' : 'song-delete:') + saved.id, label: confirming ? 'Delete it?' : 'Delete', x: 1050, y, w: 190, h: 52, style: 'danger', disabled: shelf.busy })
    })
    if (shelf.connected && !shelf.songs.length && !shelf.busy) texts.push({ text: 'No saved songs yet.', x: 30, y: CONTENT_Y + 200, size: 24, color: 'muted' })
  }

  if (tab === 'song') {
    texts.push({ text: song.name, x: 30, y: CONTENT_Y + 34, size: 34, color: 'bright' })
    buttons.push({ id: 'rename:' + view.nameCounter, label: 'New name', x: 520, y: CONTENT_Y + 10, w: 170, h: 48 })
    texts.push({ text: 'Key', x: 30, y: CONTENT_Y + 104, size: 26, color: 'accent' })
    buttons.push({ id: 'key:-', label: '−', x: 110, y: CONTENT_Y + 80, w: 60, h: 48 })
    texts.push({ text: NOTE_NAMES[song.key.root]!, x: 215, y: CONTENT_Y + 104, size: 32, align: 'center', color: 'bright' })
    buttons.push({ id: 'key:+', label: '+', x: 260, y: CONTENT_Y + 80, w: 60, h: 48 })
    buttons.push(...row(['major', 'minor'], ['Major', 'Minor'], 340, CONTENT_Y + 80, 120, 48, 8, id => song.key.mode === id, id => 'mode:' + id))
    texts.push({ text: 'Time', x: 620, y: CONTENT_Y + 104, size: 26, color: 'accent' })
    buttons.push(...row(['4', '3'], ['4/4', '3/4'], 690, CONTENT_Y + 80, 90, 48, 8, id => String(song.transport.beatsPerBar) === id, id => 'meter:' + id))
    texts.push({ text: 'Swing', x: 920, y: CONTENT_Y + 104, size: 26, color: 'accent' })
    buttons.push({ id: 'swing:-', label: '−', x: 1010, y: CONTENT_Y + 80, w: 60, h: 48, disabled: song.transport.swing <= 0 })
    texts.push({ text: pct(song.transport.swing), x: 1120, y: CONTENT_Y + 104, size: 28, align: 'center', color: 'bright' })
    buttons.push({ id: 'swing:+', label: '+', x: 1170, y: CONTENT_Y + 80, w: 60, h: 48, disabled: song.transport.swing >= MAX_SWING })
    texts.push({ text: 'Progression', x: 30, y: CONTENT_Y + 174, size: 26, color: 'accent' })
    PROGRESSIONS.forEach((p, i) => buttons.push({ id: 'prog:' + p.id, label: p.label, x: 30 + (i % 5) * 244, y: CONTENT_Y + 196 + Math.floor(i / 5) * 58, w: 234, h: 50, active: song.progression === p.id }))
    // The chord lane: every bar of the progression, the playing one lit.
    const degrees = progression(song.progression).degrees
    const w = LANE.w / degrees.length
    degrees.forEach((_, bar) => {
      const c = chordAtBar(song.key, song.progression, bar)
      shapes.push({ x: LANE.x + bar * w + 3, y: LANE.y, w: w - 6, h: LANE.h, color: 'bar' })
      texts.push({ text: c.name, x: LANE.x + bar * w + w / 2, y: LANE.y + 44, size: degrees.length > 8 ? 24 : 32, align: 'center', color: 'bright' })
      texts.push({ text: romanNumeral(song.key, c.degree), x: LANE.x + bar * w + w / 2, y: LANE.y + 84, size: 22, align: 'center', color: 'muted' })
    })
  }

  if (tab === 'drums') {
    const part = shownPart(view, 'drums')
    if (part && part.kind === 'drums') {
      header('drums', part)
      buttons.push(...row(KIT_IDS, KIT_IDS.map(k => KITS[k].label), 30, CONTENT_Y + 64, 150, 44, 8, id => part.kit === id, id => 'kit:' + part.id + ':' + id))
      buttons.push({ id: 'drum-view:' + (view.drumView === 'grid' ? 'sounds' : 'grid'), label: view.drumView === 'grid' ? 'Sounds' : 'Steps', x: 830, y: CONTENT_Y + 64, w: 140, h: 44 })
      buttons.push({ id: 'clear:' + part.id, label: 'Clear', x: 980, y: CONTENT_Y + 64, w: 120, h: 44, style: 'danger' })
      if (view.drumView === 'grid') {
        const short = DRUM_PATTERN_IDS.map(id => DRUM_PATTERNS[id].label.replace('Four on the floor', 'Four floor'))
        buttons.push(...row(DRUM_PATTERN_IDS, short, 30, CONTENT_Y + 116, 146, 40, 6, id => part.pattern === id, id => 'pattern:' + part.id + ':' + id))
        const steps = part.steps.kick.length
        const cellW = gridCell(steps)
        DRUM_VOICES.forEach((voice, r) => {
          const y = GRID.y + r * (GRID.cellH + GRID.rowGap)
          texts.push({ text: DRUM_LABELS[voice], x: 30, y: y + GRID.cellH / 2, size: 20, color: 'bright' })
          part.steps[voice].forEach((value, s) => buttons.push({
            id: 'cell:' + part.id + ':' + voice + ':' + s, label: '', x: GRID.x + s * cellW + 2, y, w: cellW - 4, h: GRID.cellH,
            style: 'cell', value, active: s % STEPS_PER_BEAT === 0,
          }))
        })
      } else {
        texts.push({ text: 'Each sound: tune, length and level, on top of the kit.', x: 30, y: CONTENT_Y + 140, size: 20, color: 'muted' })
        DRUM_VOICES.forEach((voice, r) => {
          const y = CONTENT_Y + 160 + r * 50
          const t = part.tweaks[voice]
          texts.push({ text: DRUM_LABELS[voice], x: 30, y: y + 21, size: 22, color: 'bright' })
          ;([['tune', 'Tune', t.tune], ['decay', 'Length', t.decay], ['level', 'Level', t.level]] as const).forEach(([key, label, value], k) => {
            const x = 220 + k * 340
            buttons.push({ id: 'tweak:' + part.id + ':' + voice + ':' + key + ':-', label: '−', x, y, w: 56, h: 42 })
            texts.push({ text: label + ' ' + pct(value), x: x + 130, y: y + 21, size: 20, align: 'center' })
            buttons.push({ id: 'tweak:' + part.id + ':' + voice + ':' + key + ':+', label: '+', x: x + 204, y, w: 56, h: 42 })
          })
          buttons.push({ id: 'audition:' + part.id + ':' + voice, label: 'Hear', x: 1170, y, w: 76, h: 42 })
        })
      }
    }
  }

  // A small piano roll of what an auto part plays this bar: the programming, shown.
  const roll = (part: Instrument) => {
    const p = barPosition(song, view.bar * song.transport.beatsPerBar * STEPS_PER_BEAT)
    const auto = { ...part, mode: 'auto' as const, muted: false }
    const events = Array.from({ length: p.stepsInBar }, (_, s) => ({ s, list: autoEvents(song, auto, view.bar * p.stepsInBar + s) }))
    const notes = events.flatMap(e => e.list.flatMap(ev => ev.notes.map(n => ({ s: e.s, n, len: ev.length }))))
    shapes.push({ x: ROLL.x, y: ROLL.y, w: ROLL.w, h: ROLL.h, color: 'track' })
    for (let beat = 0; beat < song.transport.beatsPerBar; beat++) shapes.push({ x: ROLL.x + beat * ROLL.w / song.transport.beatsPerBar, y: ROLL.y, w: 2, h: ROLL.h, color: 'string' })
    if (!notes.length) { texts.push({ text: 'Nothing this bar', x: ROLL.x + ROLL.w / 2, y: ROLL.y + ROLL.h / 2, size: 24, color: 'muted', align: 'center' }); return }
    const low = Math.min(...notes.map(n => n.n)), high = Math.max(...notes.map(n => n.n))
    const span = Math.max(12, high - low + 1)
    const stepW = ROLL.w / p.stepsInBar, noteH = ROLL.h / span
    for (const note of notes) shapes.push({ x: ROLL.x + note.s * stepW + 1, y: ROLL.y + ROLL.h - (note.n - low + 1) * noteH, w: Math.max(6, Math.min(note.len, p.stepsInBar - note.s) * stepW - 2), h: Math.max(4, noteH - 1), color: 'note' })
    texts.push({ text: part.mode === 'auto' ? 'Playing this bar' : 'Auto is off: this is what it would play', x: ROLL.x, y: ROLL.y - 16, size: 20, color: 'muted' })
  }

  if (tab === 'keys') {
    const part = shownPart(view, 'keys')
    if (part && part.kind === 'keys') {
      header('keys', part)
      texts.push({ text: 'Sound', x: 30, y: CONTENT_Y + 90, size: 22, color: 'accent' })
      buttons.push(...row(KEYS_SOUNDS, ['Piano', 'Electric', 'Organ'], 140, CONTENT_Y + 66, 180, 48, 8, id => part.sound === id, id => 'keys-sound:' + part.id + ':' + id))
      texts.push({ text: 'Auto plays', x: 30, y: CONTENT_Y + 150, size: 22, color: 'accent' })
      buttons.push(...row(KEYS_STYLES, KEYS_STYLES.map(title), 140, CONTENT_Y + 126, 180, 48, 8, id => part.style === id, id => 'keys-style:' + part.id + ':' + id))
      buttons.push({ id: 'octave:' + part.id + ':-', label: 'Lower', x: 900, y: CONTENT_Y + 126, w: 110, h: 48, disabled: part.octave <= 2 })
      texts.push({ text: 'Octave ' + part.octave, x: 1070, y: CONTENT_Y + 150, size: 22, align: 'center' })
      buttons.push({ id: 'octave:' + part.id + ':+', label: 'Higher', x: 1130, y: CONTENT_Y + 126, w: 110, h: 48, disabled: part.octave >= 6 })
      roll(part)
    }
  }

  if (tab === 'synth') {
    const part = shownPart(view, 'synth') as SynthPart | undefined
    if (part) {
      header('synth', part)
      const presets = Object.keys(SYNTH_PRESETS) as (keyof typeof SYNTH_PRESETS)[]
      buttons.push(...row(presets, presets.map(p => SYNTH_PRESETS[p].label), 30, CONTENT_Y + 64, 170, 44, 8, id => part.preset === id, id => 'synth-preset:' + part.id + ':' + id))
      buttons.push(...row(SYNTH_WAVES, ['Saw', 'Square', 'Triangle', 'Sine'], 30, CONTENT_Y + 116, 120, 44, 8, id => part.patch.wave === id, id => 'synth-wave:' + part.id + ':' + id))
      buttons.push(...row(SYNTH_STYLES, ['Bass', 'Arp up', 'Arp down', 'Pulse', 'Pad'], 560, CONTENT_Y + 116, 116, 44, 6, id => part.style === id, id => 'synth-style:' + part.id + ':' + id))
      const params = [['cutoff', 'Filter', Math.round(part.patch.cutoff) + ' Hz'], ['resonance', 'Peak', part.patch.resonance.toFixed(1)], ['attack', 'Attack', part.patch.attack.toFixed(2) + ' s'],
        ['decay', 'Decay', part.patch.decay.toFixed(2) + ' s'], ['sustain', 'Sustain', pct(part.patch.sustain)], ['release', 'Release', part.patch.release.toFixed(2) + ' s'], ['detune', 'Width', Math.round(part.patch.detune) + ' ct']] as const
      params.forEach(([key, label, value], i) => {
        const x = 30 + (i % 4) * 305, y = CONTENT_Y + 176 + Math.floor(i / 4) * 54
        buttons.push({ id: 'patch:' + part.id + ':' + key + ':-', label: '−', x, y, w: 50, h: 44 })
        texts.push({ text: label + ' ' + value, x: x + 125, y: y + 22, size: 20, align: 'center' })
        buttons.push({ id: 'patch:' + part.id + ':' + key + ':+', label: '+', x: x + 200, y, w: 50, h: 44 })
      })
      buttons.push({ id: 'octave:' + part.id + ':-', label: 'Lower', x: 950, y: CONTENT_Y + 230, w: 110, h: 44, disabled: part.octave <= 1 }, { id: 'octave:' + part.id + ':+', label: 'Higher', x: 1130, y: CONTENT_Y + 230, w: 110, h: 44, disabled: part.octave >= 6 })
      texts.push({ text: 'Oct ' + part.octave, x: 1095, y: CONTENT_Y + 252, size: 20, align: 'center' })
      roll(part)
    }
  }

  if (tab === 'uke') {
    const part = shownPart(view, 'uke')
    if (part && part.kind === 'uke') {
      header('uke', part)
      buttons.push(...row(UKE_STRUMS, ['All down', 'Island', 'Calypso', 'Fingerpick', 'Chunk'], 30, CONTENT_Y + 66, 180, 48, 8, id => part.strum === id, id => 'uke-strum:' + part.id + ':' + id))
      texts.push({ text: 'Strum: ' + UKE_PATTERNS[part.strum].slice(0, song.transport.beatsPerBar * 2).split('').join(' '), x: 30, y: CONTENT_Y + 150, size: 26, color: 'muted' })
      // Chord charts for this bar and the next: strings top to bottom G C E A, frets left to right.
      ;[0, 1].forEach(next => {
        const c = chordAtBar(song.key, song.progression, view.bar + next)
        const shape = ukeShape(c)
        const x = 60 + next * 600, y = 300, fret = 90, gap = 52
        texts.push({ text: (next ? 'Next: ' : 'Now: ') + c.name, x, y: y - 50, size: 32, color: next ? 'muted' : 'bright' })
        for (let s = 0; s < 4; s++) shapes.push({ x, y: y + s * gap, w: fret * 5, h: 3, color: 'string' })
        for (let f = 0; f <= 5; f++) shapes.push({ x: x + f * fret, y: y - 6, w: f === 0 ? 8 : 3, h: gap * 3 + 15, color: 'string' })
        shape.frets.forEach((f, s) => {
          if (f > 0) shapes.push({ x: x + (f - 0.5) * fret - 16, y: y + s * gap - 16, w: 32, h: 32, color: 'dot' })
          texts.push({ text: 'GCEA'[s]!, x: x - 30, y: y + s * gap, size: 22, color: 'muted' })
        })
      })
    }
  }

  for (const kind of ['sax', 'accordion'] as const) {
    if (tab !== kind) continue
    const part = shownPart(view, kind)
    if (!part || (part.kind !== 'sax' && part.kind !== 'accordion')) continue
    header(kind, part)
    const styles = part.kind === 'sax' ? SAX_STYLES : ACCORDION_STYLES
    const labels = part.kind === 'sax' ? ['Melody', 'Long notes', 'Riff'] : ['Oom-pah', 'Melody', 'Chords']
    texts.push({ text: 'Auto plays', x: 30, y: CONTENT_Y + 90, size: 22, color: 'accent' })
    buttons.push(...row(styles, labels, 160, CONTENT_Y + 66, 200, 48, 8, id => part.style === id, id => kind + '-style:' + part.id + ':' + id))
    const held = view.holding === kind
    buttons.push({ id: held ? 'put-down' : 'pick-up:' + kind, label: held ? 'Put it down' : 'Pick it up', x: 900, y: CONTENT_Y + 66, w: 350, h: 48, style: 'go', active: held })
    texts.push({ text: 'Live: right stick chooses the note, trigger plays. A, or the trigger at its stand, puts it down.', x: 30, y: CONTENT_Y + 150, size: 22, color: 'muted' })
    const trainer = view.trainer && view.trainer.kind === kind ? view.trainer : { kind, level: 'easy' as const, speed: 0.75, loop: false, running: false, best: null }
    const name = kind === 'sax' ? 'Sax hero' : 'Accordion hero'
    texts.push({ text: name, x: 30, y: CONTENT_Y + 200, size: 26, color: 'accent' })
    buttons.push(...row(['easy', 'medium', 'hard'], ['Easy', 'Medium', 'Hard'], 220, CONTENT_Y + 176, 124, 48, 6, id => trainer.level === id, id => 'trainer-level:' + id))
    buttons.push(...row(['0.5', '0.75', '1'], ['50%', '75%', '100%'], 610, CONTENT_Y + 176, 96, 48, 6, id => String(trainer.speed) === id, id => 'trainer-speed:' + id))
    buttons.push({ id: 'trainer-loop', label: trainer.loop ? 'Loop: on' : 'Loop: off', x: 918, y: CONTENT_Y + 176, w: 130, h: 48, active: trainer.loop })
    buttons.push({ id: trainer.running ? 'trainer-stop' : 'trainer-start:' + kind, label: trainer.running ? 'Stop' : 'Start', x: 1058, y: CONTENT_Y + 176, w: 190, h: 48, style: 'go', active: trainer.running })
    texts.push({ text: (trainer.best !== null ? 'Best this visit: ' + trainer.best + ' · ' : '') + 'Notes slide down the board by the stand; play each as it reaches the line.', x: 30, y: CONTENT_Y + 252, size: 20, color: 'muted' })
    roll(part)
  }

  if (tab === 'mic') {
    const part = shownPart(view, 'mic')
    if (part && part.kind === 'mic') {
      header('mic', part)
      const mic = view.mic ?? { available: false, live: false }
      buttons.push({ id: 'mic-toggle', label: mic.live ? 'Microphone on' : 'Turn microphone on', x: 30, y: CONTENT_Y + 70, w: 360, h: 64, style: 'go', active: mic.live, disabled: !mic.available })
      texts.push({ text: !mic.available ? 'This browser offers no microphone here.' : mic.live ? 'Your voice comes out of the stage speakers. Nothing is recorded.' : 'The browser asks the first time. Nothing is recorded or sent.',
        x: 420, y: CONTENT_Y + 102, size: 22, color: 'muted' })
      texts.push({ text: 'Voice', x: 30, y: CONTENT_Y + 190, size: 26, color: 'accent' })
      buttons.push(...row(MIC_EFFECTS, MIC_EFFECTS.map(title), 30, CONTENT_Y + 214, 190, 64, 12, id => part.effect === id, id => 'mic-effect:' + part.id + ':' + id))
      texts.push({ text: 'Echo repeats in time with the song. Deep and Chipmunk move your voice down or up.', x: 30, y: CONTENT_Y + 320, size: 22, color: 'muted' })
    }
  }

  if (tab === 'looper') {
    const part = shownPart(view, 'looper')
    if (part && part.kind === 'looper') {
      header('looper', part)
      texts.push({ text: 'Loop length', x: 30, y: CONTENT_Y + 92, size: 24, color: 'accent' })
      buttons.push(...row(['1', '2', '4'], ['1 bar', '2 bars', '4 bars'], 200, CONTENT_Y + 68, 140, 48, 8, id => String(part.bars) === id, id => 'loop-bars:' + part.id + ':' + id))
      const rec = view.recording?.looper === part.id ? view.recording : null
      const full = part.layers.length >= MAX_LOOP_LAYERS
      buttons.push({ id: rec ? 'loop-cancel:' + part.id : 'loop-rec:' + part.id, label: rec ? (rec.waiting ? 'Waiting for the bar…' : 'Recording…') : full ? 'Four layers: clear one' : 'Record a layer',
        x: 720, y: CONTENT_Y + 64, w: 360, h: 56, style: 'go', active: !!rec, disabled: !rec && full })
      buttons.push({ id: 'loop-clear:' + part.id + ':all', label: 'Clear all', x: 1090, y: CONTENT_Y + 64, w: 160, h: 56, style: 'danger', disabled: !part.layers.length })
      texts.push({ text: 'Record starts on the next bar line and catches every instrument you play live, snapped to the beat.', x: 30, y: CONTENT_Y + 150, size: 21, color: 'muted' })
      part.layers.forEach((layer, i) => {
        const y = CONTENT_Y + 180 + i * 84
        texts.push({ text: 'Layer ' + (i + 1) + ' · ' + layer.events.length + ' notes', x: 30, y: y + 30, size: 26, color: layer.muted ? 'muted' : 'bright' })
        buttons.push({ id: 'loop-mute:' + part.id + ':' + layer.id, label: layer.muted ? 'Muted' : 'Mute', x: 420, y, w: 140, h: 56, active: layer.muted })
        buttons.push({ id: 'loop-clear:' + part.id + ':' + layer.id, label: 'Clear', x: 570, y, w: 140, h: 56, style: 'danger' })
        // The layer's notes along its loop.
        const span = part.bars * song.transport.beatsPerBar * STEPS_PER_BEAT
        shapes.push({ x: 730, y: y + 6, w: 520, h: 44, color: 'track' })
        for (const event of layer.events) shapes.push({ x: 730 + (event.step / span) * 520, y: y + 10, w: Math.max(4, (event.length / span) * 520), h: 36, color: layer.muted ? 'string' : 'note' })
      })
      if (!part.layers.length) texts.push({ text: 'No layers yet.', x: 30, y: CONTENT_Y + 220, size: 24, color: 'muted' })
    }
  }

  return { buttons, texts, shapes }
}

/** The action under a canvas point, if any; disabled buttons answer nothing. */
export function screenActionAt(layout: ScreenLayout, x: number, y: number): string | undefined {
  for (let i = layout.buttons.length - 1; i >= 0; i--) {
    const b = layout.buttons[i]!
    if (!b.disabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id
  }
  return undefined
}

/** Where the glowing playhead sits for a step on the current tab, or null where the tab has no time line. */
export function playheadRect(view: Pick<ScreenView, 'tab' | 'song' | 'selected' | 'drumView'>, step: number): { x: number; y: number; w: number; h: number } | null {
  const p = barPosition(view.song, step)
  if (view.tab === 'drums' && view.drumView === 'grid') {
    const part = shownPart(view, 'drums')
    if (!part || part.kind !== 'drums') return null
    const w = gridCell(part.steps.kick.length)
    return { x: GRID.x + (p.inBar % part.steps.kick.length) * w, y: GRID.y - 6, w, h: DRUM_VOICES.length * (GRID.cellH + GRID.rowGap) + 6 }
  }
  if (view.tab === 'song') {
    const bars = progression(view.song.progression).degrees.length
    const w = LANE.w / bars
    return { x: LANE.x + (p.bar % bars) * w, y: LANE.y - 6, w, h: LANE.h + 12 }
  }
  if (view.tab === 'looper') {
    const part = shownPart(view, 'looper')
    if (!part || part.kind !== 'looper') return null
    const span = part.bars * p.stepsInBar
    // Across the layers' lanes: where the loop is in its pass.
    return { x: 730 + ((step % span) / span) * 520, y: 72 + 180, w: Math.max(4, 520 / span), h: Math.max(60, part.layers.length * 84) }
  }
  if (view.tab === 'keys' || view.tab === 'synth' || view.tab === 'sax' || view.tab === 'accordion') {
    const w = ROLL.w / p.stepsInBar
    return { x: ROLL.x + p.inBar * w, y: ROLL.y, w: Math.max(4, w), h: ROLL.h }
  }
  return null
}
