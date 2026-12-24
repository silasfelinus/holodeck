import { Game } from '../../../packages/alien-midwife/game.ts'
import { Flat } from '../../../packages/alien-midwife/flat.ts'
import { Painter } from '../../../packages/alien-midwife/gl.ts'
import { Trainee } from '../../../packages/alien-midwife/trainee.ts'
const w = window as unknown as { shiftTo: (t: number) => string }
const canvas = document.querySelector('canvas')!, painter = new Painter(canvas)
painter.scale = 1
w.shiftTo = until => {
  const game = new Game(), t = new Trainee(game); let end = ''
  try { t.run(t.follow(), 900, () => { if (t.time >= until) throw new Error('there') }) } catch (e) { end = String(e) }
  const f = t.frame, before = performance.now(); painter.draw(game.shows, game.air, f.eyes, f.look, 1.12, 0.016)
  const gl = canvas.getContext('webgl2')!, p = new Uint8Array(4); gl.readPixels(400, 225, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p)
  return end + ' ' + game.shift.step + ' error ' + gl.getError() + ' ' + p.join() + ' ' + Math.round(performance.now() - before) + 'ms'
}
void Flat
