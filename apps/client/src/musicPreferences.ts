// Local-device preferences only: never store tokens, file names or track IDs.
export type MusicPreferences = { volume: number; muted: boolean; shuffle: boolean; repeat: 'off' | 'track' | 'queue' }
export const defaultMusicPreferences: MusicPreferences = { volume: 0.5, muted: false, shuffle: false, repeat: 'off' }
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
    }
  } catch { return { ...defaultMusicPreferences } }
}
export function saveMusicPreferences(storage: Pick<Storage, 'setItem'>, key: string, value: MusicPreferences) {
  try { storage.setItem(key, JSON.stringify({ volume: value.volume, muted: value.muted, shuffle: value.shuffle, repeat: value.repeat })) }
  catch { /* Storage may be unavailable on private devices. */ }
}
