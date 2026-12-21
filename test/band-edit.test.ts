import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editSong, songName } from '../packages/band/edit.ts'
import { defaultSong, parseSong } from '../packages/band/song.ts'
import type { DrumsPart, KeysPart, LooperPart, Song, SynthPart } from '../packages/band/song.ts'

const part = <T>(song: Song, id: string) => song.instruments.find(i => i.id === id) as T

test('programming screen actions edit the song and always leave a valid one', () => {
  let song = defaultSong()
  const apply = (...actions: string[]) => { for (const a of actions) { song = editSong(song, a); parseSong(JSON.parse(JSON.stringify(song))) } }
  apply('bpm:+5', 'bpm:+5')
  assert.equal(song.transport.bpm, 110)
  for (let i = 0; i < 50; i++) apply('bpm:+5')
  assert.equal(song.transport.bpm, 200, 'tempo stops at the top')
  apply('bpm:-1', 'swing:+', 'swing:+', 'key:-', 'mode:minor', 'prog:blues', 'meter:3')
  assert.deepEqual(song.transport, { bpm: 199, beatsPerBar: 3, swing: 0.2 })
  assert.deepEqual(song.key, { root: 11, mode: 'minor' })
  assert.equal(song.progression, 'blues')
  assert.equal(part<DrumsPart>(song, 'drums-1').steps.kick.length, 12)

  apply('cell:drums-1:snare:1', 'cell:drums-1:snare:1')
  assert.equal(part<DrumsPart>(song, 'drums-1').steps.snare[1], 0.55, 'full, then soft')
  apply('kit:drums-1:808', 'tweak:drums-1:kick:tune:+', 'tweak:drums-1:kick:level:-')
  const drums = part<DrumsPart>(song, 'drums-1')
  assert.equal(drums.kit, '808')
  assert.ok(drums.tweaks.kick.tune > 1 && drums.tweaks.kick.level < 1)
  apply('pattern:drums-1:disco')
  assert.equal(part<DrumsPart>(song, 'drums-1').pattern, 'disco')
  apply('clear:drums-1')
  assert.ok(Object.values(part<DrumsPart>(song, 'drums-1').steps).every(row => row.every(v => v === 0)))

  apply('keys-sound:keys-1:organ', 'keys-style:keys-1:arpeggio', 'octave:keys-1:+', 'octave:keys-1:+', 'octave:keys-1:+')
  assert.deepEqual([part<KeysPart>(song, 'keys-1').sound, part<KeysPart>(song, 'keys-1').style, part<KeysPart>(song, 'keys-1').octave], ['organ', 'arpeggio', 6])
  apply('synth-preset:synth-1:pad', 'patch:synth-1:cutoff:+')
  const synth = part<SynthPart>(song, 'synth-1')
  assert.equal(synth.preset, 'custom', 'an edited patch is custom')
  assert.ok(synth.patch.cutoff > 1400)
  for (let i = 0; i < 40; i++) apply('patch:synth-1:cutoff:+', 'patch:synth-1:attack:-', 'patch:synth-1:detune:+')
  assert.equal(part<SynthPart>(song, 'synth-1').patch.cutoff, 9000)

  apply('auto:keys-1', 'mute:synth-1', 'vol:uke-1:-', 'auto:mic-1')
  assert.equal(part<KeysPart>(song, 'keys-1').mode, 'live')
  assert.equal(part<SynthPart>(song, 'synth-1').muted, true)
  assert.equal(song.instruments.find(i => i.id === 'mic-1')!.mode, 'live', 'the mic has no auto')
  apply('remove:keys-1', 'add:keys', 'add:drums')
  assert.ok(song.instruments.some(i => i.id === 'drums-2'))
  apply('loop-bars:looper-1:4')
  assert.equal(part<LooperPart>(song, 'looper-1').bars, 4)
  apply('rename:3')
  assert.equal(song.name, songName(3))
  for (const nonsense of ['', 'bpm:999', 'bpm:abc', 'cell:drums-1:snare:99', 'kit:drums-1:../x', 'remove:nobody', 'zap:drums-1', 'octave:mic-1:+'])
    assert.deepEqual(editSong(song, nonsense), song, nonsense)
})

test('song names are made without a keyboard and never repeat within the word list', () => {
  const names = new Set(Array.from({ length: 144 }, (_, i) => songName(i)))
  assert.equal(names.size, 144)
  for (const name of names) assert.ok(name.length <= 40)
})
