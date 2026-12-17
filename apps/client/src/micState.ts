// Derive the local microphone indicator from actual capture tracks rather
// than controller input. An enabled track is not proof a peer received audio.
export type MicState = 'off' | 'joining' | 'muted' | 'live' | 'unavailable'
type Track = Pick<MediaStreamTrack, 'enabled' | 'muted' | 'readyState'>
export function microphoneState(joining: boolean, joined: boolean, tracks: readonly Track[]): MicState {
  if (joining) return 'joining'
  if (!joined) return 'off'
  const live = tracks.filter(track => track.readyState === 'live')
  if (!live.length) return 'unavailable'
  if (live.some(track => track.enabled && !track.muted)) return 'live'
  if (live.some(track => track.enabled && track.muted)) return 'unavailable'
  return 'muted'
}
