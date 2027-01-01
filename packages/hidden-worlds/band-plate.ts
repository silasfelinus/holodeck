export type BandPhase = 'silent' | 'cough' | 'lure' | 'follow' | 'on' | 'off'
export const BASIL_START = 0
export const BAND_LEFT = .69
export const BAND_RIGHT = .93
export class BandPlate {
  time = 0
  foot = BASIL_START
  private active = false
  private knocked = false
  start() { this.reset(); this.active = true }
  reset() { this.time = 0; this.foot = BASIL_START; this.active = false; this.knocked = false }
  knockOff() { if (this.phase === 'on') { this.knocked = true; this.foot = .46 } }
  step(dt:number) {
    if (!this.active || this.knocked || !Number.isFinite(dt)) return
    this.time = Math.min(3, this.time + Math.min(.1, Math.max(0,dt)))
    this.foot = Math.min(.81, Math.max(0,this.time-1.4)*.60)
  }
  get phase():BandPhase {
    if (!this.active) return 'silent'
    if (this.knocked) return 'off'
    if (this.foot>=BAND_LEFT && this.foot<=BAND_RIGHT) return 'on'
    if (this.time<.6) return 'silent'
    if (this.time<.94) return 'cough'
    if (this.time<1.4) return 'lure'
    return 'follow'
  }
}
