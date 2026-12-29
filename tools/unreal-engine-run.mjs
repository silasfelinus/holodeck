// Runs Unreal once and waits for it. Unreal sometimes finishes a job and then
// never closes: once the job's own last file is there, it gets a short grace
// period to close by itself and is then closed, and the finished work counts.
// Only the process started here is ever closed.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TIME_LIMIT = 124

// Blocks like spawnSync. "finished" is the file the job writes last; status is
// 0 when Unreal closed normally or was closed after writing it.
export function runEngine(editor, args, { cwd, env, finished, limitMs = 120 * 60_000, graceMs = 120_000 }) {
  return spawnSync(process.execPath, [fileURLToPath(import.meta.url), finished, String(limitMs), String(graceMs), editor, ...args],
    { cwd, env, shell: false, stdio: 'inherit' })
}

function watch(finished, limitMs, graceMs, editor, args) {
  const started = Date.now()
  const child = spawn(editor, args, { stdio: 'inherit', shell: false })
  let doneAt = null, closed = null
  const timer = setInterval(() => {
    if (closed !== null) return
    const now = Date.now()
    if (doneAt === null && existsSync(finished)) doneAt = now
    if (doneAt !== null && now - doneAt >= graceMs) {
      closed = 0
      console.error('Unreal finished its work but did not close, so it was closed. The finished work is kept.')
    } else if (doneAt === null && now - started >= limitMs) {
      closed = TIME_LIMIT
      console.error('Unreal did not finish within ' + Math.round(limitMs / 60_000) + ' minutes, so it was closed.')
    }
    if (closed !== null) child.kill('SIGKILL')
  }, Math.min(1000, graceMs, limitMs))
  child.once('error', error => { clearInterval(timer); console.error('Unreal could not start:', error.message); process.exitCode = 1 })
  child.once('exit', code => {
    clearInterval(timer)
    process.exitCode = closed ?? code ?? 1
    // Unreal's own helpers let go of the project folder just after it ends.
    if (closed !== null) setTimeout(() => {}, Math.min(5000, graceMs))
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [finished, limitMs, graceMs, editor, ...args] = process.argv.slice(2)
  watch(finished, Number(limitMs), Number(graceMs), editor, args)
}
