// The tablet's Media tab (Conductor resonance-worlds t-028; the owner on 2026-12-26: "I need media controls on
// the tablet, both for audio and movie or image slideshow playback … they should be a primary tab"). One page:
// what to play along the top, what is on with everything that works it, how strongly the place you are in answers
// and its screen, and at the foot the mature switch, friends and the guestbook, which had been the Menu before it.
// Pure state and layout, like the effects' pages: what is drawn and what a press hits are one list, on the
// 768 x 512 face under the tabs. creatorTablet.ts hands it what is going on and carries out what is pressed.
import type { CategoryId } from '../../../packages/media-catalog/category.ts'
import type { SurfaceRow } from './mediaBrowser.ts'
import { timeLabel } from './mediaTransport.ts'
import { FRONT, tabletSurface } from './tabletFront.ts'
import type { Point, Rect } from './tabletInput.ts'
import type { LibraryTabletAction, LibraryTabletState, MediaTabletState } from './toolkitState.ts'

/** What can be played, in the order it stands along the top; the rest of the library is under its own tab. */
export const MEDIA_SHELVES = ['music', 'movies', 'tv', 'videos', 'photos'] as const satisfies readonly CategoryId[]
export type MediaShelf = { id: CategoryId; label: string }
/** What the library offers this page: its shelves, and whether all the music can be shuffled. */
export type MediaShelves = { shelves: MediaShelf[]; shuffle: boolean }

export type MediaNow = MediaShelves & {
  lib: LibraryTabletState | undefined
  film: MediaTabletState | undefined
  /** How strongly the place answers, and its theatre screen where one can hang. */
  place: { strength: number; world: boolean; screen: boolean | null } | undefined
  /** The poster wall as this person's own big screen. */
  wall: 'none' | 'call' | 'away'
  portable?: 'none' | 'call' | 'away'
  pocket?: import('./pocketClip').PocketClipState
  friends: boolean; guestbook: boolean; browsing?: boolean; category?: CategoryId
}
export type MediaPress = LibraryTabletAction | `shelf-${CategoryId}` | 'browse-library' | 'shuffle-all' | 'media-3d' | 'subtitles' | 'slide-interval' | 'volume-down' | 'volume-up' | 'join'
  | 'seek' | 'strength' | 'strength-down' | 'strength-up' | 'screen' | 'wall' | 'friends' | 'guestbook' | 'portable' | 'pocket-choose' | 'pocket-toggle' | 'pocket-stop'
export type MediaButton = Rect & { id: MediaPress; label: string; active: boolean; disabled: boolean; size: number }
export type MediaBar = Rect & { id: 'seek' | 'strength'; value: number; label: string }
export type MediaView = {
  buttons: MediaButton[]; bars: MediaBar[]
  texts: (Point & { width: number; text: string; size: number; tone: 'plain' | 'quiet' | 'notice' })[]
  /** The cover of what is on, or a mark in its place. */
  art: (Rect & { tile: SurfaceRow | undefined; mark: string }) | null
}

const LEFT = 32, WIDE = 704, GAP = 8
/** Where the rows stand. */
export const MEDIA_ROWS = { shelves: { y: 156, height: 46 }, now: { y: 210, height: 90 }, keys: { y: 306, height: 48 }, more: { y: 360, height: 40 }, place: { y: 406, height: 40 }, foot: { y: 452, height: 38 } } as const
type RowName = keyof typeof MEDIA_ROWS
/** A row shared out by weight. */
function share(name: RowName, weights: readonly number[], x = LEFT, width = WIDE): Rect[] {
  const { y, height } = MEDIA_ROWS[name], each = (width - GAP * (weights.length - 1)) / weights.reduce((sum, w) => sum + w, 0)
  let at = x
  return weights.map(weight => { const rect = { x: Math.round(at), y, width: Math.round(at + each * weight) - Math.round(at), height }; at += each * weight + GAP; return rect })
}
const percent = (value: number) => Math.round(value * 100) + '%'

export function mediaView(now: MediaNow): MediaView {
  const { lib, film, place } = now, view: MediaView = { buttons: [], bars: [], texts: [], art: null }
  type Key = readonly [id: MediaPress, label: string, weight: number, more?: { active?: boolean; disabled?: boolean; size?: number }]
  const row = (name: RowName, keys: readonly Key[], x?: number, width?: number) => {
    const rects = share(name, keys.map(([, , weight]) => weight), x, width)
    keys.forEach(([id, label, , more], i) => view.buttons.push({ ...rects[i]!, id, label, active: false, disabled: false, size: name === 'keys' ? 25 : name === 'shelves' ? 23 : 19, ...more }))
  }
  const text = (words: string, x: number, y: number, width: number, size: number, tone: 'plain' | 'quiet' | 'notice' = 'plain') => { view.texts.push({ text: words, x, y, width, size, tone }) }

  // The dedicated picker uses the catalog below but never replaces main playback.
  if (now.browsing && now.pocket === 'choose') {
    text('Choose a video for the Pocket screen.', LEFT, 188, 480, 21, 'notice')
    row('shelves', [['pocket-choose', 'Cancel pick', 1]], 530, 206)
    return view
  }

  // What to play.
  if (now.shelves.length || lib?.available) row('shelves', [
    ...now.shelves.map(({ id, label }): Key => [`shelf-${id}`, label, 1, { active: now.browsing && id === now.category }]),
    ['browse-library', 'Browse all', 1.15, { active: now.browsing && !now.category }],
  ])
  else text(lib?.available ? 'Looking for your music, films and photos…' : 'Join a private room for your own music, films and photos.', LEFT, 186, WIDE, 22, 'notice')

  if (now.browsing) return view

  // What is on.
  const on = lib?.transport, music = on?.music, { y } = MEDIA_ROWS.now
  if (!lib?.playing) {
    text('Nothing is playing', LEFT, y + 34, now.shuffle ? 440 : WIDE, 28)
    text(!now.shelves.length ? '' : place?.world && place.screen !== null ? 'Films and pictures open the theatre screen here.' : 'Choose a category above.', LEFT, y + 66, now.shuffle ? 440 : WIDE, 19, 'quiet')
    if (now.shuffle) view.buttons.push({ x: 492, y: y + 12, width: 244, height: 60, id: 'shuffle-all', label: 'Shuffle my music', active: true, disabled: false, size: 23 })
  } else {
    const slides = on?.slides, words = { x: 132, width: 604 }
    view.art = { x: LEFT, y: y + 4, width: 86, height: 82, tile: music?.tile, mark: on?.kind === 'image' ? '▣' : on?.kind === 'video' ? '▶' : '♪' }
    text(music?.title ?? (lib.title || lib.playing), words.x, y + 26, words.width, 25)
    const passed = on?.duration ? timeLabel(on.position) + ' / ' + timeLabel(on.duration) : ''
    if (on?.duration) view.bars.push({ x: words.x, y: y + 34, width: words.width, height: 32, id: 'seek', value: Math.min(1, on.position / on.duration), label: '' })
    const convertNote = lib.depth?.available && lib.depth.note
    text(convertNote || (music ? [passed, music.detail] : slides ? [`${slides.at + 1} of ${slides.count}`, on.running ? `a new one every ${slides.seconds} seconds` : 'standing still'] : [lib.detail || passed]).filter(Boolean).join(' · '), words.x, y + (on?.duration ? 86 : 58), words.width, 19, convertNote ? 'notice' : 'quiet')
    const by = on?.queueClip ? ['Previous', 'Next'] : on?.kind === 'video' ? ['−15 s', '+15 s'] : on?.book ? ['−30 s', '+30 s'] : on?.comic ? ['◂ Page', 'Page ▸'] : ['◂◂ Back', 'Next ▸▸']
    row('keys', [['lib-previous', by[0]!, 1, { disabled: !on?.previous }], ['lib-toggle', on?.running ? 'Pause' : 'Play', 1.4, { active: !!on?.running, disabled: !on?.toggle }],
      ['lib-next', by[1]!, 1, { disabled: !on?.next }], ['lib-stop', lib.room && !lib.roomHost ? 'Leave' : 'Stop', 0.9],
      ...(lib.depth?.available ? [['lib-live-depth', lib.depth.pending ? 'Cancel 3D' : lib.depth.active ? 'Back to 2D' : 'Play in 3D', 1.3, { active: lib.depth.active }]] satisfies Key[] : [])])
  }

  // And what else that can do.
  const volume = (level: number, ids: readonly [MediaPress, MediaPress]): Key[] => [[ids[0], 'Vol −', 0.8, { disabled: level <= 0 }], [ids[1], 'Vol + ' + percent(level), 1.1, { disabled: level >= 1 }]]
  const beside = lib?.beside
  if (film?.join) row('more', [['join', 'Watch with the room', 1, { active: true }]])
  else if (music) row('more', [['lib-shuffle', 'Shuffle', 1, { active: music.shuffle }], ['lib-repeat', music.repeat === 'track' ? 'Repeat 1' : 'Repeat', 1, { active: music.repeat !== 'off' }],
    ['lib-favorite', music.saved ? '★' : '☆', 0.6, { active: !!music.saved, disabled: music.saved === undefined, size: 25 }], ['lib-queue', 'Queue ' + music.queued, 1.1], ...volume(music.muted ? 0 : music.volume, ['lib-quieter', 'lib-louder'])])
  else if (lib?.playing && on?.kind === 'video') row('more', [...(lib.queueCount ? [['lib-queue', 'Queue ' + lib.queueCount, 1]] satisfies Key[] : []), ['media-3d', '3D and 360° ▸', 1.3], ['subtitles', film?.subtitles ? 'Subtitles: ' + film.subtitleLabel : 'No subtitles', 1.5, { disabled: !film?.subtitles }], ...(film?.volume != null ? volume(film.volume, ['volume-down', 'volume-up']) : [])])
  else if (lib?.playing && on?.kind === 'image' && (on.slides || beside || now.shuffle)) row('more', [...(on.slides ? [['slide-interval', `${beside || now.shuffle ? 'Every' : 'A new picture every'} ${on.slides.seconds} s ▸`, 1, { disabled: !film?.['slide-interval'] }]] satisfies Key[] : []),
    // Pictures leave the ears free.
    ...(beside ? [['lib-beside-toggle', (beside.running ? 'Pause  ♪ ' : 'Play  ♪ ') + beside.title, 2.2, { active: beside.running, size: 17 }], ['lib-beside-next', 'Next ♪', 0.8], ...volume(beside.volume, ['lib-quieter', 'lib-louder'])] satisfies Key[]
      : now.shuffle ? [['shuffle-all', 'Shuffle my music with it', 2]] satisfies Key[] : [])])
  else if (film?.enable) row('more', [['join', 'Start the room’s film', 1, { active: true }]])

  if (!now.browsing && lib?.queueCount && !music && on?.kind !== 'video' && !view.buttons.some(button => button.id === 'lib-queue')) {
    const more = view.buttons.some(button => button.y === MEDIA_ROWS.more.y)
    if (!more) row('more', [['lib-queue', 'Queue ' + lib.queueCount, 1]])
  }

  // The place you are in.
  if (place) {
    const third = place.screen !== null || now.wall !== 'none'
    const [bar, screen] = share('place', third ? [2.5, 1] : [1]) as [Rect, Rect]
    const button = (id: MediaPress, label: string, rect: Rect, active = false, disabled = false, size = 19) => { view.buttons.push({ ...rect, id, label, active, disabled, size }) }
    button('strength-down', '−', { ...bar, width: 48 }, false, place.strength <= 0, 28)
    view.bars.push({ ...bar, x: bar.x + 52, width: bar.width - 104, id: 'strength', value: place.strength, label: (place.world ? 'Effects  ' : 'Sky effects  ') + percent(place.strength) })
    button('strength-up', '+', { ...bar, x: bar.x + bar.width - 48, width: 48 }, false, place.strength >= 1, 28)
    if (place.screen !== null) button('screen', 'Screen: ' + (place.screen ? 'on' : 'off'), screen, place.screen)
    else if (third) button('wall', now.wall === 'away' ? 'Screen away' : 'Screen here', screen, now.wall === 'away')
  }

  const foot: Key[] = []
  if (now.portable && now.portable !== 'none') foot.push(['portable', now.portable === 'away' ? 'Pocket screen away' : 'Pocket screen', 1.4, { active: now.portable === 'away' }])
  if (now.pocket === 'select' || now.pocket === 'choose')
    foot.push(['pocket-choose', now.pocket === 'choose' ? 'Cancel clip pick' : 'Choose pocket clip', 1.65, { active: now.pocket === 'choose' }])
  else if (now.pocket === 'opening') foot.push(['pocket-stop', 'Cancel clip', 1.5])
  else if (now.pocket === 'paused' || now.pocket === 'playing') foot.push(
    ['pocket-toggle', now.pocket === 'paused' ? 'Play clip' : 'Pause clip', 1.1], ['pocket-stop', 'Stop clip', 1])
  if (lib?.matureAvailable) foot.push(['lib-mature', lib.matureEnabled ? 'Mature: on' : 'Mature: off', 1, { active: lib.matureEnabled }], ['lib-pin', lib.pinLocked ? 'Remove PIN' : 'Set PIN', 1])
  if (now.friends) foot.push(['friends', 'Friends ▸', 1])
  if (now.guestbook) foot.push(['guestbook', 'Guestbook ▸', 1])
  if (foot.length) row('foot', foot)
  return view
}

const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
/** What is there, and how far along where it is a bar. A key that is out of use answers with nothing to do. */
export function mediaAt(view: MediaView, x: number, y: number): { id: MediaPress; along: number } | 'off' | null {
  const button = view.buttons.find(b => inside(b, x, y))
  if (button) return button.disabled ? 'off' : { id: button.id, along: 0 }
  const bar = view.bars.find(b => inside(b, x, y))
  if (!bar) return null
  const along = (x - bar.x) / bar.width
  // How strong goes to the nearest twentieth, with the ends easy to reach; a place in a film is wherever it was pressed.
  return { id: bar.id, along: bar.id === 'seek' ? along : Math.round(Math.max(0, Math.min(1, (x - bar.x - 8) / (bar.width - 16))) * 20) / 20 }
}

type C = CanvasRenderingContext2D
export function drawMedia(c: C, view: MediaView, cover: (tile: SurfaceRow, width: number) => ImageBitmap | undefined, picture: (c: C, picture: ImageBitmap, rect: Rect, contain: boolean) => void) {
  c.save()
  for (const { x, y, width, height, value, id, label } of view.bars) {
    const line = id === 'seek' ? 10 : height, top = y + (height - line) / 2
    c.beginPath(); c.roundRect(x, top, width, line, id === 'seek' ? 5 : 9); c.fillStyle = id === 'seek' ? '#3a3a52' : FRONT.quiet; c.fill()
    c.save(); c.clip(); c.fillStyle = id === 'seek' ? FRONT.accent : '#6b4a2c'; c.fillRect(x, top, width * value, line); c.restore()
    if (id === 'seek') { c.beginPath(); c.arc(x + width * value, y + height / 2, 11, 0, Math.PI * 2); c.fillStyle = FRONT.accent; c.fill() }
    else { c.strokeStyle = FRONT.border; c.lineWidth = 1; c.stroke(); c.fillStyle = FRONT.ink; c.font = 'bold 19px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x + width / 2, y + height / 2 + 1, width - 16) }
  }
  c.textAlign = 'center'; c.textBaseline = 'middle'
  for (const { x, y, width, height, label, active, disabled, size } of view.buttons) {
    tabletSurface(c, x, y, width, height, disabled ? FRONT.quiet : active ? '#4a392c' : FRONT.panel, active && !disabled ? FRONT.accent : FRONT.border, 11)
    c.fillStyle = disabled ? '#77768a' : FRONT.ink; c.font = `bold ${size}px sans-serif`
    c.fillText(label, x + width / 2, y + height / 2 + 1, width - 14)
  }
  if (view.art) {
    const { tile, mark, ...rect } = view.art, found = tile && cover(tile, rect.width * 2)
    c.save(); c.beginPath(); c.roundRect(rect.x, rect.y, rect.width, rect.height, 9); c.clip()
    c.fillStyle = `hsl(${tile?.hue ?? 250} 30% 26%)`; c.fillRect(rect.x, rect.y, rect.width, rect.height)
    if (found) picture(c, found, rect, false)
    else { c.fillStyle = '#ffffffb0'; c.font = '44px sans-serif'; c.fillText(mark, rect.x + rect.width / 2, rect.y + rect.height / 2 + 2) }
    c.restore()
  }
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'
  for (const { text, x, y, width, size, tone } of view.texts) {
    c.fillStyle = tone === 'plain' ? '#ffffff' : tone === 'notice' ? FRONT.accent : FRONT.muted
    c.font = `${tone === 'plain' ? 'bold ' : ''}${size}px sans-serif`
    c.fillText(fit(c, text, width), x, y, width)
  }
  c.restore()
}
function fit(c: C, text: string, width: number) {
  if (c.measureText(text).width <= width) return text
  let end = text.length
  while (end > 1 && c.measureText(text.slice(0, end).trimEnd() + '…').width > width) end--
  return text.slice(0, end).trimEnd() + '…'
}
