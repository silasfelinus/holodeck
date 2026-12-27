import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { basename, dirname, isAbsolute } from 'node:path'
import { MAX_DEPTH_PHOTO_RESULT, MAX_DEPTH_PHOTO_SOURCE, validDepthPhoto, type DepthPhotoConverter } from './depth-photo.ts'

type LocalDepthPhotoConfig = { python: string; script: string; conductorLease: string; lease: string; quarantine: string }

/** Opt-in and fail closed. The renderer, not the request handler, owns the shared lease. */
export function localDepthPhoto(config: LocalDepthPhotoConfig): DepthPhotoConverter | undefined {
  const { python, script, conductorLease, lease, quarantine } = config
  if (![python, script, conductorLease, lease, quarantine].every(isAbsolute) ||
      basename(conductorLease) !== 'gpu_lease.py' || lease === quarantine) return
  try {
    if (![python, script, conductorLease, lease].every(path => statSync(path).isFile()) ||
        !statSync(dirname(quarantine)).isDirectory()) return
  } catch { return }
  return async (source, requestSignal) => {
    if (requestSignal.aborted || !source.length || source.length > MAX_DEPTH_PHOTO_SOURCE) throw Error('unavailable')
    const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(35_000)])
    const png = await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(python, ['-BI', script, conductorLease, lease, quarantine], {
        stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, shell: false, signal, killSignal: 'SIGKILL',
      })
      let size = 0, failed = false
      const chunks: Buffer[] = []
      child.on('error', () => { failed = true })
      child.stdin.on('error', () => { failed = true; child.kill('SIGKILL') })
      child.stdout.on('data', (part: Buffer) => {
        if (failed) return
        size += part.length
        if (size > MAX_DEPTH_PHOTO_RESULT) { failed = true; child.kill('SIGKILL'); return }
        chunks.push(part)
      })
      child.on('close', code => {
        if (!signal.aborted && code === 75) reject(Error('busy'))
        else if (failed || code !== 0 || signal.aborted || !size) reject(Error('unavailable'))
        else resolve(Buffer.concat(chunks, size))
      })
      child.stdin.end(source)
    })
    if (!validDepthPhoto(png)) throw Error('unavailable')
    return png
  }
}
