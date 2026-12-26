import type { MediaPlayback } from './mediaPlayback.ts'

export const VIDEO_GEN_ORIGIN = 'https://kindrobots.org'
export const HOLODECK_HANDOFF_ORIGIN = 'https://holodeck.kindrobots.org'
export const VIDEO_GEN_MAX_BYTES = 100 * 1024 * 1024
const protocol = 'kindrobots:video-gen:v1'

export type VideoGenSelection = { library: string; item: string; kind: 'image' | 'video'; name: string }
const extension = /\.(png|jpe?g|webp|bmp|avif|mp4|mov|m4v|webm|mkv)$/i
const existing = /(?:[. _-](?:full-?|half-?|3d-?)?sbs)(?:[. _-]|$)/i
export function canSendToVideoGen(name: string, bytes?: number) {
  return extension.test(name) && !existing.test(name) &&
    (bytes === undefined || (Number.isSafeInteger(bytes) && bytes > 0 && bytes <= VIDEO_GEN_MAX_BYTES))
}

export function acceptVideoGenMessage(event: Pick<MessageEvent, 'origin' | 'source' | 'data'>, target: Window, nonce: string, actor: number, phase: 'ready' | 'accepted') {
  return event.origin === VIDEO_GEN_ORIGIN && event.source === target &&
    event.data?.protocol === protocol && event.data.nonce === nonce &&
    event.data.actor === actor && event.data.phase === phase
}

export async function boundedVideoGenBlob(response: Response, limit: number, current: () => boolean) {
  const length = response.headers.get('content-length')
  if (!response.ok || !response.body || (length && Number(length) > limit))
    throw Error('That file could not be read or is over 100 MB.')
  const reader = response.body.getReader(), chunks: Uint8Array<ArrayBuffer>[] = []
  let total = 0
  try {
    while (current()) {
      const part = await reader.read()
      if (part.done) {
        if (!total || !current()) throw Error('The file is empty or access changed.')
        return new Blob(chunks)
      }
      total += part.value.byteLength
      if (total > limit) throw Error('That file is over 100 MB. Choose a smaller copy.')
      chunks.push(new Uint8Array(part.value))
    }
    throw Error('Media access changed.')
  } finally { await reader.cancel().catch(() => {}) }
}

export function openVideoGen(source: VideoGenSelection, actor: number, access: { origin: string; bearer: string }, allowed: () => boolean, authorize: () => Promise<boolean>, say: (text: string) => void, finished: () => void) {
  if (location.origin !== HOLODECK_HANDOFF_ORIGIN || !allowed()) return
  const nonce = crypto.randomUUID()
  const popup = window.open(VIDEO_GEN_ORIGIN + '/admin/video-gen#holodeck=' + nonce, '_blank')
  if (!popup) { say('Allow pop-ups for Holodeck, then try Convert to 3D again.'); finished(); return }
  let phase: 'ready' | 'reading' | 'accepted' = 'ready'
  let ended = false
  const controller = new AbortController()
  const current = () => !ended && !popup.closed && allowed()
  function stop(message: string) {
    if (ended) return
    ended = true
    clearTimeout(timeout)
    clearInterval(watch)
    window.removeEventListener('message', messageFromVideoGen)
    window.removeEventListener('pagehide', leave)
    controller.abort()
    say(message)
    finished()
  }
  const leave = () => stop('Conversion handoff ended.')
  const watch = window.setInterval(() => { if (!current()) stop('Conversion handoff ended or access changed.') }, 400)
  const timeout = window.setTimeout(() => stop('Video Gen did not accept the file. Check that both tabs use the same admin account.'), 125_000)
  async function transfer() {
    let grant: MediaPlayback | undefined
    try {
      if (!(await authorize()) || !current()) throw Error('This needs the same signed-in admin account.')
      const { MediaPlayback } = await import('./mediaPlayback.ts')
      if (!current()) return
      grant = new MediaPlayback(access.origin, () => access.bearer)
      const file = await grant.open(source.library, source.item)
      if (!current() || !file.mime.startsWith(source.kind + '/')) throw Error('The selected media is no longer available.')
      const response = await fetch(file.url, { credentials: 'include', cache: 'no-store', redirect: 'error', signal: controller.signal })
      const original = await boundedVideoGenBlob(response, VIDEO_GEN_MAX_BYTES, current)
      if (!current()) return
      const name = source.name.split(/[\\/]/).at(-1)?.slice(0, 180) ?? ''
      if (!canSendToVideoGen(name)) throw Error('This file is not supported by Video Gen.')
      const media = new File([original], name, { type: file.mime })
      phase = 'accepted'
      popup!.postMessage({ protocol, nonce, phase: 'file', actor, media }, VIDEO_GEN_ORIGIN)
    } catch (error) {
      if (current()) stop(error instanceof Error ? error.message : 'Could not send this file to Video Gen.')
    } finally { await grant?.close().catch(() => {}) }
  }
  function messageFromVideoGen(event: MessageEvent) {
    if (!current() || phase === 'reading' || !acceptVideoGenMessage(event, popup!, nonce, actor, phase)) return
    if (phase === 'accepted') { stop('Ready in Video Gen.'); return }
    phase = 'reading'
    say('Opening this file privately in Video Gen…')
    void transfer()
  }
  window.addEventListener('message', messageFromVideoGen)
  window.addEventListener('pagehide', leave, { once: true })
}
