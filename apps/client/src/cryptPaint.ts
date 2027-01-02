// The gate of the Velvet Crypt in the old hall: its little stage between the drapes, a microphone that
// waits, and the name in lights. Drawn here, so that it never waits for a picture to arrive.
type C = CanvasRenderingContext2D
const INK = '#1a0c26', GOLD = '#e0ac4b', CREAM = '#ffe9c0', SERIF = 'Georgia, "Times New Roman", serif'

export function paintCryptGate(c: C, W: number, H: number, band: number, detail: string) {
  const mid = W / 2, s = W / 768, lost = (i: number) => { const v = Math.sin(i * 91.7 + 11.3) * 43758.5; return v - Math.floor(v) }
  const line = (wide: number, color: string) => { c.lineWidth = wide * s; c.strokeStyle = color; c.stroke() }
  // Velvet, with flecks of paint in it.
  c.fillStyle = '#3a1450'; c.fillRect(0, 0, W, H)
  for (let i = 0; i < 90; i++) { c.globalAlpha = 0.16; c.beginPath(); c.ellipse(lost(i) * W, band + lost(i + 200) * H, 90 * s * lost(i + 400), 50 * s * lost(i + 600), lost(i + 800) * 3, 0, 7); c.fillStyle = i % 2 ? '#7a2f94' : '#210a33'; c.fill() }
  c.globalAlpha = 1
  for (let i = 0; i < 60; i++) { c.save(); c.translate(lost(i + 31) * W, band + lost(i + 77) * (H - band) * 0.8); c.rotate(lost(i + 5) * 3); c.fillStyle = ['#c9a2ec', '#e27ad0', '#8f7be8'][i % 3]!; c.fillRect(-7 * s, -3 * s, 14 * s, 6 * s); c.restore() }
  const foot = H - 190 * s, half = 262 * s, spring = band + (foot - band) * 0.46, top = band + 56 * s
  const arch = (k: number) => { c.beginPath(); c.moveTo(mid - half * k, foot); c.lineTo(mid - half * k, spring); c.quadraticCurveTo(mid - half * k, top + 90 * s * (2 - k), mid, top - (k - 1) * 260 * s); c.quadraticCurveTo(mid + half * k, top + 90 * s * (2 - k), mid + half * k, spring); c.lineTo(mid + half * k, foot); c.closePath() }
  // The gold curtain.
  c.save(); arch(1); c.clip()
  for (let i = 0; i < 26; i++) { const g = c.createLinearGradient(mid - half + i * half / 13, 0, mid - half + (i + 1) * half / 13, 0); g.addColorStop(0, '#7a4a12'); g.addColorStop(0.5, '#ffd66b'); g.addColorStop(1, '#8a5616'); c.fillStyle = g; c.fillRect(mid - half + i * half / 13, band, half / 13 + 1, H) }
  for (let i = 0; i < 420; i++) { c.fillStyle = i % 3 ? '#fff0b8' : '#5e360b'; c.globalAlpha = 0.5; c.beginPath(); c.arc(mid - half + lost(i) * half * 2, band + lost(i + 900) * (foot - band), 3.4 * s, 0, 7); c.fill() }
  c.globalAlpha = 1
  const glow = c.createRadialGradient(mid, foot - 190 * s, 20 * s, mid, foot - 190 * s, 330 * s); glow.addColorStop(0, '#fff2c899'); glow.addColorStop(1, '#2a0c3a88'); c.fillStyle = glow; c.fillRect(0, band, W, H)
  // Drapes, gathered by a cord.
  for (const k of [-1, 1]) for (let i = 5; i >= 0; i--) {
    const out = (x: number) => mid + k * (half + 20 * s - x * s), w = 34 * (i + 1)
    c.beginPath(); c.moveTo(out(-40), top - 60 * s); c.lineTo(out(w + 34), top - 30 * s); c.bezierCurveTo(out(w + 20), spring + 20 * s, out(w * 0.3 + 30), foot - 190 * s, out(w * 0.28 + 24), foot - 168 * s); c.bezierCurveTo(out(w * 0.3 + 30), foot - 120 * s, out(w * 0.5 + 40), foot - 60 * s, out(w * 0.5 + 44), foot); c.lineTo(out(-40), foot); c.closePath()
    c.fillStyle = i % 2 ? '#8b2d9e' : '#611a78'; c.fill(); line(3, '#2d0b40')
  }
  c.restore()
  // The arch itself, in blocks.
  arch(1); line(50, INK); arch(1); line(42, '#8d8497'); c.save(); c.setLineDash([64 * s, 7 * s]); arch(1); line(34, '#aea3ae'); c.restore(); arch(0.93); line(8, GOLD)
  // The stage, its lights, and the microphone.
  c.beginPath(); c.ellipse(mid, foot + 70 * s, half * 1.28, 92 * s, 0, 0, 7); c.fillStyle = '#4a1660'; c.fill(); line(8, INK)
  c.beginPath(); c.ellipse(mid, foot + 18 * s, half * 1.28, 82 * s, 0, 0, 7); c.fillStyle = '#b23c9c'; c.fill(); line(14, GOLD)
  const pool = c.createRadialGradient(mid, foot + 14 * s, 10 * s, mid, foot + 14 * s, 190 * s); pool.addColorStop(0, '#ffe7c8cc'); pool.addColorStop(1, '#ffe7c800'); c.save(); c.beginPath(); c.ellipse(mid, foot + 18 * s, half * 1.2, 74 * s, 0, 0, 7); c.clip(); c.fillStyle = pool; c.fillRect(0, foot - 120 * s, W, 260 * s); c.restore()
  for (let i = 0; i < 13; i++) { const a = Math.PI * (i + 0.5) / 13; c.beginPath(); c.arc(mid - Math.cos(a) * half * 1.28, foot + 24 * s + Math.sin(a) * 82 * s, 9 * s, 0, 7); c.fillStyle = CREAM; c.fill(); line(3, '#a8742a') }
  c.beginPath(); c.ellipse(mid, foot + 14 * s, 62 * s, 17 * s, 0, 0, 7); c.fillStyle = '#c9c6d6'; c.fill(); line(6, INK)
  c.beginPath(); c.moveTo(mid, foot + 8 * s); c.lineTo(mid, foot - 330 * s); line(20, INK); line(11, '#d8d5e6')
  c.save(); c.translate(mid, foot - 372 * s); c.rotate(-0.34); c.beginPath(); c.roundRect(-36 * s, -62 * s, 72 * s, 112 * s, 34 * s); c.fillStyle = '#c9c6d6'; c.fill(); line(8, INK); for (const y of [-34, -14, 6, 26]) { c.beginPath(); c.moveTo(-30 * s, y * s); c.lineTo(30 * s, y * s); line(6, '#5b5470') } c.restore()
  // The floor in front of it: old checks.
  for (let i = -6; i < 6; i++) { c.beginPath(); c.moveTo(mid + i * 74 * s, foot + 150 * s); c.lineTo(mid + (i + 1) * 74 * s, foot + 150 * s); c.lineTo(mid + (i + 1) * 104 * s, H); c.lineTo(mid + i * 104 * s, H); c.closePath(); c.fillStyle = i % 2 ? '#1f1729' : '#e6d3b4'; if (foot + 150 * s < H) c.fill() }
  c.beginPath(); c.ellipse(mid, foot + 70 * s, half * 1.28, 92 * s, 0, 0.35, Math.PI - 0.35); line(10, GOLD)
  // Its name, over the beam.
  c.fillStyle = INK; c.fillRect(0, 0, W, band); c.textAlign = 'center'; c.textBaseline = 'middle'
  c.font = `700 ${band * 0.42}px ${SERIF}`; c.lineJoin = 'round'; c.lineWidth = band * 0.07; c.strokeStyle = '#ff5cc8'; c.strokeText('Velvet Crypt', mid, band * 0.38, W * 0.9); c.fillStyle = '#fff0fb'; c.fillText('Velvet Crypt', mid, band * 0.38, W * 0.9)
  c.font = `700 ${band * 0.19}px ${SERIF}`; c.fillStyle = CREAM; c.fillText(detail, mid, band * 0.77, W * 0.92)
}
