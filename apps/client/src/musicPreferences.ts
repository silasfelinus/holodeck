// Local-device preferences only: never store tokens, file names or track IDs.
export type MusicPreferences = { volume: number; muted: boolean; shuffle: boolean; repeat: 'off' | 'track' | 'queue'
  /** Seconds one track is laid over the next, 0 for none. */
  crossfade: number
  /** Bring every track to the same loudness. */
  even: boolean }
export const CROSSFADES = [0, 2, 4, 6, 8, 12] as const
export const defaultMusicPreferences: MusicPreferences = { volume: 0.5, muted: false, shuffle: false, repeat: 'off', crossfade: 4, even: true }
export function preferenceKey(origin: string, actorId: number) {
  if (!Number.isSafeInteger(actorId) || actorId <= 0) throw Error('Invalid music account')
  return 'holodeck.music.preferences.v1:' + origin + ':' + actorId
}
export function readMusicPreferences(storage: Pick<Storage, 'getItem'>, key: string): MusicPreferences {
  try {
    const raw = JSON.parse(storage.getItem(key) ?? 'null')
    if (!raw || typeof raw !== 'object') return { ...defaultMusicPreferences }
    return {
      volume: typeof raw.volume === 'number' && Number.isFinite(raw.volume) && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : 0.5,
      muted: raw.muted === true,
      shuffle: raw.shuffle === true,
      repeat: raw.repeat === 'track' || raw.repeat === 'queue' ? raw.repeat : 'off',
      crossfade: Number.isInteger(raw.crossfade) && raw.crossfade >= 0 && raw.crossfade <= 12 ? raw.crossfade : defaultMusicPreferences.crossfade,
      even: raw.even !== false,
    }
  } catch { return { ...defaultMusicPreferences } }
}
export function saveMusicPreferences(storage: Pick<Storage, 'setItem'>, key: string, value: MusicPreferences) {
  try { storage.setItem(key, JSON.stringify({ volume: value.volume, muted: value.muted, shuffle: value.shuffle, repeat: value.repeat, crossfade: value.crossfade, even: value.even })) }
  catch { /* Storage may be unavailable on private devices. */ }
}
