import { cinemaImageRect } from './cinemaLayout.ts'
import { eyeAspect, eyeRect, isImmersive } from './stereoVideo.ts'
import type { CinemaFrame } from './cinemaScreen.ts'

export const POCKET_WIDTH = 384
export const POCKET_HEIGHT = 216
export type PortableStatus = 'none' | 'call' | 'away'

/** Only borrows an existing compositor frame. No player or grant is opened. */
export function portablePicture(frame: Pick<CinemaFrame, 'width' | 'height' | 'fit' | 'zoom' | 'stereo'>) {
  const { width, height, stereo } = frame
  if (isImmersive(stereo) || ![width, height].every(value => Number.isFinite(value) && value > 0)) return
  const eye = stereo && eyeRect(stereo.layout, 'left', stereo.swap)
  const source = eye ? {
    x: width * eye.u0, y: height * (1 - Math.max(eye.v0, eye.v1)),
    width: width * Math.abs(eye.u1 - eye.u0), height: height * Math.abs(eye.v1 - eye.v0),
  } : { x: 0, y: 0, width, height }
  const aspect = stereo ? eyeAspect(width, height, stereo.layout) : width / height
  const target = cinemaImageRect(aspect * height, height, POCKET_WIDTH, POCKET_HEIGHT, frame.fit, frame.zoom)
  return target ? { source, target, stereoFallback: !!stereo && stereo.layout !== 'mono' } : undefined
}

export class PortableMediaMount {
  private scope?: string
  private opened = false
  get status(): PortableStatus { return !this.scope ? 'none' : this.opened ? 'away' : 'call' }
  update(scope?: string) {
    if (scope === this.scope) return false
    this.scope = scope
    this.opened = false
    return true
  }
  open() { if (!this.scope) return false; this.opened = true; return true }
  close() { this.opened = false }
}
