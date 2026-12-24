/** One visual language for the tablet chrome and its conversational surfaces. */
export const FRONT = {
  ink: '#f5f0e7', muted: '#b9b7c7', accent: '#fbd27d', panel: '#262638',
  border: '#45445a', quiet: '#191a27', rose: '#f3a9ad',
}

export function tabletSurface(c: CanvasRenderingContext2D, x: number, y: number,
  width: number, height: number, fill: string, outline = FRONT.border, radius = 13) {
  c.beginPath()
  c.roundRect(x + 0.5, y + 0.5, width - 1, height - 1, radius)
  c.fillStyle = fill
  c.fill()
  c.lineWidth = 1
  c.strokeStyle = outline
  c.stroke()
}

export function tabletBackdrop(c: CanvasRenderingContext2D) {
  const light = c.createLinearGradient(0, 0, 720, 512)
  light.addColorStop(0, '#27253b')
  light.addColorStop(0.42, '#171927')
  light.addColorStop(1, '#10121d')
  c.fillStyle = light
  c.fillRect(0, 0, 768, 512)
}
