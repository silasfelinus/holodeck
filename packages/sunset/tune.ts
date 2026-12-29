// "Half-Life of the Party" by The Half-Lifes: the tune the beach has of its own (Conductor
// resonance-worlds t-033). Written for it, as a score: what is played, when, how high and how
// loud. sunsetSound.ts has the guitars. With no music in the library the drummer can still be
// asked to count it in, and then the whole sunset follows it as it would any other song.
export type Voice = 'lead' | 'chop' | 'bass' | 'sax' | 'kick' | 'snare' | 'hat' | 'tom' | 'crash' | 'stick'
export type Played = { /** In beats from the count-in. */ at: number; long: number; voice: Voice; /** MIDI; 0 for a drum. */ note: number; loud: number }
export const TEMPO = 166, BEATS = 4
const STEPS: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
/** 'c#5' as MIDI. */
export const midi = (name: string) => { const sharp = name[1] === '#'; return 12 * (Number(name[sharp ? 2 : 1]) + 1) + STEPS[name[0]!]! + (sharp ? 1 : 0) }
type Bar = { lead?: string; sax?: string; chord: string; beat: 'surf' | 'fill' | 'stop' | 'toms' | 'count' }
const CHORDS: Readonly<Record<string, readonly number[]>> = { am: [57, 60, 64], g: [55, 59, 62], f: [53, 57, 60], e: [52, 56, 59], c: [52, 55, 60], d: [54, 57, 62], dm: [50, 53, 57] }
const bars = (...rows: Bar[]) => rows
// Eighths. `-` holds what sounds, `.` is a rest, `~` before a note makes it a tremolo.
const INTRO = bars({ chord: '', beat: 'count' }, { chord: 'e', lead: '~e6 - - - ~d6 - ~b5 -', beat: 'stop' }, { chord: 'e', lead: '~g#5 - - - ~f5 - ~e5 -', beat: 'toms' }, { chord: 'e', lead: 'e4 . e4 g#4 . b4 . d5', beat: 'fill' })
const RIFF = bars(
  { chord: 'am', lead: 'a4 . e5 a4 . e5 f5 e5', beat: 'surf' }, { chord: 'am', lead: 'c5 . a4 c5 . b4 a4 .', beat: 'surf' }, { chord: 'f', lead: 'a4 . f5 a4 . f5 g5 f5', beat: 'surf' }, { chord: 'e', lead: 'e5 . d5 b4 . g#4 e4 .', beat: 'fill' },
  { chord: 'am', lead: 'a4 . e5 a4 . e5 g5 a5', beat: 'surf' }, { chord: 'c', lead: 'g5 . e5 c5 . d5 e5 .', beat: 'surf' }, { chord: 'dm', lead: '~f5 - ~d5 - ~a4 - ~d5 -', beat: 'surf' }, { chord: 'e', lead: '~b4 - ~d5 - ~g#5 - - -', beat: 'fill' })
const RISE = bars(
  { chord: 'c', sax: 'e5 - - g5 - e5 - .', lead: 'c5 . . g4 . c5 . e5', beat: 'surf' }, { chord: 'g', sax: 'd5 - - b4 - d5 - .', lead: 'b4 . . g4 . b4 . d5', beat: 'surf' }, { chord: 'am', sax: 'c5 - - e5 - a5 - -', lead: 'a4 . . e4 . a4 . c5', beat: 'surf' }, { chord: 'e', sax: 'g#5 - - - e5 - . .', lead: 'g#4 . . b4 . e5 . .', beat: 'fill' },
  { chord: 'f', sax: 'f5 - - a5 - c6 - .', lead: 'a4 . . c5 . f5 . a5', beat: 'surf' }, { chord: 'c', sax: 'g5 - - e5 - c5 - .', lead: 'g4 . . c5 . e5 . g5', beat: 'surf' }, { chord: 'd', sax: 'f#5 - - a5 - d6 - -', lead: 'f#4 . . a4 . d5 . f#5', beat: 'surf' }, { chord: 'e', sax: 'e6 - - d6 - b5 - g#5', lead: '~b4 - - - ~e5 - - -', beat: 'fill' })
const BREAK = bars({ chord: '', lead: '~e4 - - - - - - -', beat: 'toms' }, { chord: '', lead: '~g#4 - - - ~b4 - - -', beat: 'toms' }, { chord: '', lead: '~d5 - - - ~f5 - - -', beat: 'toms' }, { chord: 'e', lead: '~g#5 - ~b5 - ~d6 - ~e6 -', beat: 'fill' })
const LAST = bars({ chord: 'am', lead: '~a5 - - - ~e5 - ~c5 -', sax: 'e5 - - - c5 - a4 -', beat: 'surf' }, { chord: 'f', lead: '~f5 - - - ~c5 - ~a4 -', sax: 'a5 - - - f5 - c5 -', beat: 'surf' }, { chord: 'e', lead: '~e5 - ~g#5 - ~b5 - ~d6 -', sax: 'b4 - d5 - e5 - g#5 -', beat: 'toms' }, { chord: 'am', lead: 'a5 - . . a4 . a4 .', sax: 'a5 - - - . . . .', beat: 'stop' })
export const SONG: readonly Bar[] = [...INTRO, ...RIFF, ...RISE, ...RIFF, ...BREAK, ...RISE, ...LAST]
/** From here round again, once they have been counted in. */
export const AGAIN = INTRO.length * BEATS
export const LENGTH = SONG.length * BEATS
export const seconds = (beats: number) => beats * 60 / TEMPO

function sung(line: string, voice: Voice, from: number, out: Played[]) {
  const steps = line.split(' '); let last: Played | null = null, shakes = false
  steps.forEach((s, i) => { const at = from + i / 2; if (s === '-') { if (last) last.long += 0.5; return } if (last && shakes) shake(last, out); last = null; if (s === '.') return; shakes = s[0] === '~'; last = { at, long: 0.5, voice, note: midi(shakes ? s.slice(1) : s), loud: i % 4 ? 0.82 : 1 }; if (!shakes) out.push(last) })
  if (last && shakes) shake(last, out)
}
/** Picked as fast as a hand goes: four to a beat. */
function shake(n: Played, out: Played[]) { const many = Math.round(n.long * 4); for (let i = 0; i < many; i++) out.push({ ...n, at: n.at + i / 4, long: 0.27, loud: (i % 2 ? 0.72 : 0.9) + 0.1 * i / many }) }
/** All of it, in order. */
export function score(): Played[] {
  const out: Played[] = [], hit = (at: number, voice: Voice, loud = 1, note = 0, long = 0.25) => out.push({ at, long, voice, note, loud })
  SONG.forEach((bar, n) => {
    const at = n * BEATS, chord = CHORDS[bar.chord]
    if (bar.lead) sung(bar.lead, 'lead', at, out); if (bar.sax) sung(bar.sax, 'sax', at, out)
    if (bar.beat === 'count') { for (let i = 0; i < 4; i++) hit(at + i, 'stick', i ? 0.8 : 1); return }
    if (chord) {
      const root = chord[0]! - 24 + (chord[0]! < 53 ? 12 : 0)
      if (bar.beat === 'stop') { hit(at, 'crash', 1); hit(at, 'kick', 1); hit(at, 'bass', 1, root, 1.5); for (const c of chord) hit(at, 'chop', 0.9, c, 1.2) }
      else { [0, 1, 1.5, 2, 3, 3.5].forEach((b, i) => hit(at + b, 'bass', i ? 0.8 : 1, root + (i === 2 ? 12 : i === 4 ? 7 : 0), 0.45)); for (const b of [0.5, 1.5, 2.5, 3.5]) for (const c of chord) hit(at + b, 'chop', 0.55, c + 12, 0.16) }
    }
    if (bar.beat === 'surf' || bar.beat === 'fill') {
      // Kick, and two on the snare before the turn: what every wave in the world sounds like.
      if (n % 8 === 4 % 8 || n === 4) hit(at, 'crash', 0.8)
      hit(at, 'kick'); hit(at + 2, 'kick'); hit(at + 2.5, 'kick', 0.8); if (bar.beat === 'surf') { hit(at + 1, 'snare'); hit(at + 1.5, 'snare', 0.7); hit(at + 3, 'snare') } else { hit(at + 1, 'snare'); for (let i = 0; i < 8; i++) hit(at + 2 + i / 4, i < 3 ? 'snare' : 'tom', 0.6 + i * 0.05, 57 - i * 2) }
      for (let i = 0; i < 8; i++) hit(at + i / 2, 'hat', i % 2 ? 0.5 : 0.8)
    }
    if (bar.beat === 'toms') for (let i = 0; i < 16; i++) { hit(at + i / 4, 'tom', [1, 0.55, 0.6, 0.9][i % 4]!, [45, 45, 50, 53][Math.floor(i / 4 + n) % 4]!); if (i % 4 === 0) hit(at + i / 4, 'kick', 0.9) }
  })
  return out.sort((a, b) => a.at - b.at)
}
