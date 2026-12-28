// One run at a time on this PC, by a folder that names the process that holds it.
// An ambiguous owner is never broken; a known dead local process can be reclaimed.
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

function check(ok, message) { if (!ok) throw Error(message) }
function processAlive(pid) {
  try { process.kill(pid, 0); return true }
  catch (error) { if (error.code === 'ESRCH') return false; return true }
}
/** Runs `run` holding <folder>/<name>; throws "<what> already running" while another process holds it. */
export function withRunLock(folder, name, what, run, isAlive = processAlive) {
  const lock = join(realpathSync(resolve(folder)), name)
  const owner = join(lock, 'owner.json')
  const recovery = join(lock, 'recovery')
  try { mkdirSync(lock) } catch (error) {
    if (error.code !== 'EEXIST') throw error
    check(lstatSync(lock).isDirectory() && realpathSync(lock) === lock, 'Invalid run lock: ' + name)
    let previous
    try { previous = JSON.parse(readFileSync(owner, 'utf8')) } catch { throw Error('Run lock ownership unknown: ' + name) }
    check(Number.isSafeInteger(previous.pid) && previous.pid > 0 && !isAlive(previous.pid), what + ' already running')
    try { mkdirSync(recovery) } catch { throw Error('Run lock recovery already in progress: ' + name) }
    try {
      const current = JSON.parse(readFileSync(owner, 'utf8'))
      check(current.pid === previous.pid && current.token === previous.token && !isAlive(current.pid), 'Run lock owner changed: ' + name)
      unlinkSync(owner)
    } finally { rmdirSync(recovery) }
    rmdirSync(lock)
    // Competing recovery/start attempts still have to acquire this directory.
    mkdirSync(lock)
  }
  const token = randomUUID()
  try {
    writeFileSync(owner, JSON.stringify({ pid: process.pid, token }), { flag: 'wx' })
    return run()
  } finally {
    if (existsSync(owner)) {
      const current = JSON.parse(readFileSync(owner, 'utf8'))
      if (current.token === token) { unlinkSync(owner); rmdirSync(lock) }
    } else { rmdirSync(lock) }
  }
}
