import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { MAX_DEPTH_PHOTO_RESULT, MAX_DEPTH_PHOTO_SOURCE, validDepthPhoto, type DepthPhotoConverter } from './depth-photo.ts'

type DepthPhotoLease = { signal: AbortSignal; release: () => void }
type AdmitDepthPhoto = (signal: AbortSignal) => Promise<DepthPhotoLease | undefined>

/** Trusted local configuration only; hold admission until the child exits. */
export function localDepthPhoto(python: string, script: string, admit: AdmitDepthPhoto): DepthPhotoConverter {
  if (!isAbsolute(python) || !isAbsolute(script)) throw Error('Expected configured local depth helper')
  return async (source, requestSignal) => {
    if (requestSignal.aborted || !source.length || source.length > MAX_DEPTH_PHOTO_SOURCE) throw Error('unavailable')
    const lease = await admit(requestSignal)
    if (!lease) throw Error('busy')
    const signal = AbortSignal.any([requestSignal, lease.signal, AbortSignal.timeout(25_000)])
    try {
      if (signal.aborted) throw Error('unavailable')
      const png = await new Promise<Buffer>((resolve, reject) => {
        const child = spawn(python, ['-I', script], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
          shell: false, signal, killSignal: 'SIGKILL' })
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
          if (failed || code !== 0 || signal.aborted || !size) reject(Error('unavailable'))
          else resolve(Buffer.concat(chunks, size))
        })
        child.stdin.end(source)
      })
      if (!validDepthPhoto(png)) throw Error('unavailable')
      return png
    } finally { lease.release() }
  }
}
