import { MEDIA_CUE_LANES } from '../../../packages/scene-protocol/media.ts'
import type { MediaCueName, MediaCueLane } from '../../../packages/scene-protocol/media.ts'
import type { RareDirector } from '../../../packages/resonance/rare.ts'
import type { SharedMediaPanel } from './sharedMediaPanel'

/** Wires an existing director to the authorized room clock, not to a streamed analysis feed. */
export function connectSharedWonders(director: RareDirector, panel: SharedMediaPanel, lane: Exclude<MediaCueLane, 'section'>, follows: (kind: 'audio' | 'video') => boolean) {
  if (director.room) return
  director.room = () => {
    const state = panel.soundscape()
    if (!state || !follows(state.kind)) return null
    const cue = state.cue(lane)
    return {
      author: state.author, playing: state.playing,
      cue: cue && { id: cue.name, key: state.session + ':' + cue.serial,
        seed: (cue.serial * 2654435761 >>> 0) / 0x100000000, age: state.position - cue.position },
      send: id => Object.hasOwn(MEDIA_CUE_LANES, id) && MEDIA_CUE_LANES[id as MediaCueName] === lane && panel.soundscapeCue(id as MediaCueName),
    }
  }
}
