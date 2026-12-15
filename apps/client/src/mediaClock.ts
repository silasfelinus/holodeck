// Estimate server time from low-latency round trips on a monotonic client
// clock. Do not use the browser wall clock for advancing playback.
export class MediaClock {
  #samples: { offset: number; rtt: number }[] = []
  sample(sent: number, received: number, serverAt: number) {
    const rtt = received - sent
    if (![sent, received, serverAt].every(Number.isFinite) || rtt < 0 || rtt > 5000 || serverAt <= 0) return
    this.#samples.push({ offset: serverAt - (sent + received) / 2, rtt })
    if (this.#samples.length > 8) this.#samples.shift()
  }
  now(monotonic: number) {
    const best = this.#samples.reduce<{ offset: number; rtt: number } | undefined>(
      (best, sample) => !best || sample.rtt < best.rtt ? sample : best, undefined)
    return best ? monotonic + best.offset : undefined
  }
  clear() { this.#samples = [] }
}
export function correction(actual: number, target: number, playing: boolean) {
  const drift = target - actual
  if (!Number.isFinite(drift)) return { seek: false, rate: 1 }
  if (Math.abs(drift) > (playing ? 0.75 : 0.1)) return { seek: true, rate: 1 }
  return { seek: false, rate: playing && Math.abs(drift) > 0.12 ? (drift > 0 ? 1.04 : 0.96) : 1 }
}
