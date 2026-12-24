// Where the Band Stage's real-kit instruments and their small boards stand,
// and what each board shows. Pure data with the hit tests, unit tested;
// bandRig.ts draws it. Four buttons are all a board shows until one is
// pressed: play along, line up with the real thing, back to it, and adjust.
import { RIG_LABELS, measure, partsOf } from '../../../packages/band/rig.ts'
import type { PoseField, Rig, RigPart, RigStation, Vec3 } from '../../../packages/band/rig.ts'

export const RIG_STATIONS = ['drums', 'keys', 'uke'] as const satisfies readonly RigStation[]
/** The spot on the stage's floor where the player sits or stands, in stage-local metres; the rig's own coordinates start there. */
export const RIG_SPOT: Record<RigStation, Vec3> = { drums: [-4.9, 0, 5.5], keys: [-2.35, 0, 5.7], uke: [2.3, 0, 5.6] }
export const toStation = (station: RigStation, stage: Vec3): Vec3 => { const s = RIG_SPOT[station]; return [stage[0] - s[0], stage[1] - s[1], stage[2] - s[2]] }
/** Each board, from its station's spot: to the left, turned to face the player, clear of the instrument and of falling notes. */
export const RIG_BOARD: Record<RigStation, { at: Vec3; turn: number }> = {
  drums: { at: [-1.05, 1.32, 0.95], turn: -48 }, keys: { at: [-0.98, 1.36, 0.72], turn: -50 }, uke: { at: [-0.72, 1.32, 0.72], turn: -42 },
}
export const BOARD_PX = { width: 720, height: 540 } as const
export const BOARD_SIZE = { width: 0.72, height: 0.54 } as const

export type BoardButton = { id: string; label: string; x: number; y: number; w: number; h: number; active?: boolean; disabled?: boolean; go?: boolean }
export type BoardText = { text: string; x: number; y: number; size: number; color?: 'bright' | 'muted' | 'accent'; align?: 'left' | 'center' }
export type Board = { buttons: BoardButton[]; texts: BoardText[] }
export type BoardView = {
  station: RigStation
  rig: Rig
  mode: 'home' | 'adjust' | 'line-up' | 'play'
  /** What the − and + change while adjusting. */
  part: RigPart | 'all'
  canUndo: boolean
  /** Whether this kit has been lined up before in this headset, and whether the player can be put straight back. */
  lined: boolean
  canReturn: boolean
  /** Which touch the line-up is waiting for. */
  touch: { name: string; done: number; of: number; every: boolean; /** Pads are being found by playing round them. */ finding?: boolean } | null
  status: string
  play: PlayView | null
}
/** Playing along: what the board says about it. `gear` is how the real instrument reaches the game, when it does. */
export type PlayView = { /** Going round without points, or once for a score. */ training: boolean; level: string; /** A share of the song's tempo; 0 starts slow and builds up. */ speed: number; best: number | null; running: boolean; gear: string | null; /** Whether the game sounds it too; null where that is no question. */ sound: boolean | null; canAsk: boolean; status: string; /** The drum rhythm that is picked; null where there is only the song's own part. */ rhythm?: { name: string; song: boolean } | null }

const NAMES: Record<RigStation, string> = { drums: 'Drums', keys: 'Keyboard', uke: 'Ukulele' }
export const ROWS: readonly { field: PoseField; label: string }[] = [
  { field: 'y', label: 'Height' }, { field: 'size', label: 'Size' }, { field: 'x', label: 'Left / right' },
  { field: 'z', label: 'Near / far' }, { field: 'tilt', label: 'Tilt' }, { field: 'turn', label: 'Turn' },
]
const rowLabel = (field: PoseField, label: string, part: RigPart | 'all') => field !== 'size' ? label : part === 'all' ? 'Spread' : part === 'keys' ? 'Width' : part === 'uke' ? 'Length' : label
const value = (field: PoseField, v: number) => field === 'tilt' || field === 'turn' || field === 'lean' ? Math.round(v) + '°' : (v * 100).toFixed(0) + ' cm'

/** Lines of at most `room` characters, broken between words. */
export function wrapWords(text: string, room: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= room) lines[lines.length - 1] = last + ' ' + word
    else lines.push(word)
  }
  return lines
}

export function boardLayout(view: BoardView): Board {
  const buttons: BoardButton[] = [], texts: BoardText[] = []
  const { width: W, height: H } = BOARD_PX
  const say = (text: string, y: number, size = 24, color: BoardText['color'] = 'muted', room = 54) =>
    wrapWords(text, room).forEach((line, i) => texts.push({ text: line, x: 30, y: y + i * (size + 8), size, color }))
  if (view.mode === 'adjust') {
    const all = view.part === 'all', one = partsOf(view.station).length === 1
    texts.push({ text: all ? 'The whole kit' : RIG_LABELS[view.part as RigPart], x: 30, y: 42, size: 38, color: 'bright' })
    say(all ? 'Point at a part and hold the trigger to move it by hand.' : measure(view.part as RigPart, view.rig.parts[view.part as RigPart]), 84, 24, 'accent')
    if (!one) buttons.push({ id: 'part:all', label: 'Whole kit', x: 510, y: 18, w: 180, h: 52, active: all })
    ROWS.forEach(({ field, label }, i) => {
      const x = 30 + (i % 2) * 336, y = 124 + Math.floor(i / 2) * 104
      texts.push({ text: rowLabel(field, label, view.part), x: x + 162, y: y + 10, size: 22, color: 'muted', align: 'center' })
      buttons.push({ id: 'nudge:' + field + ':-', label: '−', x, y: y + 28, w: 92, h: 60 }, { id: 'nudge:' + field + ':+', label: '+', x: x + 232, y: y + 28, w: 92, h: 60 })
      if (!all) texts.push({ text: value(field, view.rig.parts[view.part as RigPart][field]), x: x + 162, y: y + 58, size: 28, color: 'bright', align: 'center' })
    })
    buttons.push({ id: 'undo', label: 'Undo', x: 30, y: H - 84, w: 150, h: 62, disabled: !view.canUndo })
    buttons.push({ id: 'reset', label: 'Put back', x: 196, y: H - 84, w: 190, h: 62 })
    buttons.push({ id: 'done', label: 'Done', x: W - 210, y: H - 84, w: 180, h: 62, go: true })
    return { buttons, texts }
  }
  if (view.mode === 'line-up' && view.touch) {
    const { name, done, of, every, finding } = view.touch
    if (finding) {
      texts.push({ text: 'Found ' + done + ' of ' + of, x: 30, y: 42, size: 28, color: 'accent' })
      texts.push({ text: 'Play your real kit', x: 30, y: 96, size: 50, color: 'bright' })
      say(view.status, 156, 26, 'muted', 50)
      buttons.push({ id: 'touch', label: 'Touch each pad instead', x: 30, y: H - 84, w: 310, h: 62 })
      buttons.push({ id: 'that-is-all', label: 'That\'s all of it', x: 354, y: H - 84, w: 184, h: 62, disabled: done < 3 })
      buttons.push({ id: 'cancel', label: 'Stop', x: W - 168, y: H - 84, w: 138, h: 62 })
      return { buttons, texts }
    }
    texts.push({ text: 'Touch ' + (done + 1) + ' of ' + of, x: 30, y: 42, size: 28, color: 'accent' })
    texts.push({ text: name, x: 30, y: 96, size: 50, color: 'bright' })
    say(view.status, 156, 26, 'muted', 50)
    if (view.station === 'drums' && !every) buttons.push({ id: 'trace', label: 'Trace every pad', x: 30, y: H - 84, w: 260, h: 62 })
    buttons.push({ id: 'back', label: 'Last one again', x: 306, y: H - 84, w: 230, h: 62, disabled: !done })
    buttons.push({ id: 'cancel', label: 'Stop', x: W - 168, y: H - 84, w: 138, h: 62 })
    return { buttons, texts }
  }
  if (view.mode === 'play' && view.play) {
    const p = view.play
    texts.push({ text: 'Play along', x: 30, y: 42, size: 38, color: 'bright' })
    if (p.best !== null) texts.push({ text: 'Best ' + p.best, x: 260, y: 44, size: 26, color: 'accent' })
    buttons.push({ id: 'done', label: 'Close', x: W - 168, y: 18, w: 138, h: 56 })
    const choices = [['play-mode', 'Mode: ' + (p.training ? 'Training' : 'Score')], ['play-speed', 'Speed: ' + (p.speed ? Math.round(p.speed * 100) + '%' : 'builds up')], ['play-level', 'Level: ' + p.level]] as const
    const shown = choices.filter(([id]) => id !== 'play-level' || !p.rhythm || p.rhythm.song), wide = shown.length < 3 ? 324 : 212
    shown.forEach(([id, label], i) => buttons.push({ id, label, x: 30 + i * (wide + 12), y: 96, w: wide, h: 62, disabled: p.running, active: i === 0 }))
    // The drums have a row more, to pick what to play.
    const y = p.rhythm ? 70 : 0
    if (p.rhythm) {
      buttons.push({ id: 'play-prev', label: '‹', x: 30, y: 172, w: 80, h: 58, disabled: p.running }, { id: 'play-next', label: '›', x: 610, y: 172, w: 80, h: 58, disabled: p.running })
      texts.push({ text: p.rhythm.name, x: 360, y: 202, size: 34, color: 'bright', align: 'center' })
    }
    if (p.gear) {
      say(p.gear, 190 + y, 24, 'accent', 34)
      if (p.sound !== null) buttons.push({ id: 'play-sound', label: 'Game sound: ' + (p.sound ? 'on' : 'off'), x: 440, y: 172 + y, w: 250, h: 58, active: p.sound })
    } else if (p.canAsk) {
      say(view.station === 'uke' ? 'Play your real ukulele to it?' : 'No cable needed. Is one plugged in?', 200 + y, 24, 'accent', 34)
      buttons.push({ id: 'play-gear', label: 'Listen to it', x: 440, y: 172 + y, w: 250, h: 58 })
    } else if (p.sound !== null) {
      say('The headset follows your hands.', 200 + y, 24, 'accent', 34)
      buttons.push({ id: 'play-sound', label: 'Game sound: ' + (p.sound ? 'on' : 'off'), x: 440, y: 172 + y, w: 250, h: 58, active: p.sound })
    }
    say(p.status, 262 + y, p.rhythm ? 24 : 26)
    buttons.push({ id: p.running ? 'play-stop' : 'play-start', label: p.running ? 'Stop' : p.training ? 'Start training' : 'Start for a score', x: 30, y: H - 92, w: 660, h: 70, go: !p.running })
    return { buttons, texts }
  }
  texts.push({ text: NAMES[view.station], x: 30, y: 42, size: 38, color: 'bright' })
  buttons.push({ id: 'play', label: 'Play along', x: 30, y: H - 248, w: 660, h: 66, go: true })
  if (view.station === 'uke') {
    buttons.push({ id: 'capo:-', label: '−', x: 300, y: 18, w: 80, h: 56, disabled: view.rig.capo <= 0 }, { id: 'capo:+', label: '+', x: 610, y: 18, w: 80, h: 56, disabled: view.rig.capo >= 7 })
    texts.push({ text: view.rig.capo ? 'Capo on fret ' + view.rig.capo : 'No capo', x: 495, y: 46, size: 26, color: 'bright', align: 'center' })
  } else {
    buttons.push({ id: 'line-up', label: view.lined ? 'Line up again' : 'Line up with the real one', x: 30, y: H - 168, w: 420, h: 66 })
    buttons.push({ id: 'return', label: 'Back to my spot', x: 466, y: H - 168, w: 224, h: 66, disabled: !view.canReturn })
  }
  buttons.push({ id: 'adjust', label: 'Adjust the layout', x: 30, y: H - 88, w: 420, h: 66 })
  say(view.status, 104, 26)
  return { buttons, texts }
}

export function boardActionAt(board: Board, x: number, y: number): string | undefined {
  return board.buttons.find(b => !b.disabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.id
}
