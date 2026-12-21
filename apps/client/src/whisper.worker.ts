// Whisper on the headset, in a worker so the room keeps its frame rate.
// The model is fetched once and cached by the browser; the sound itself is
// never sent anywhere.
import { WHISPER_MODULE } from './speechPhrases.ts'

export type WhisperRequest = { kind: 'load'; model: string } | { kind: 'words'; id: number; model: string; samples: Float32Array }
export type WhisperReply = { kind: 'ready' } | { kind: 'progress'; percent: number } |
  { kind: 'words'; id: number; text: string; ms: number } | { kind: 'error'; id: number }

type Recognize = (samples: Float32Array) => Promise<{ text?: string } | { text?: string }[]>
type Transformers = {
  env: { allowLocalModels: boolean }
  pipeline(task: string, model: string, options: { dtype: string; device: string; progress_callback?: (event: { status?: string; progress?: number }) => void }): Promise<Recognize>
}
const scope = globalThis as unknown as { onmessage: ((event: MessageEvent<WhisperRequest>) => void) | null; postMessage(reply: WhisperReply): void }
let loading: Promise<Recognize> | null = null
let loaded = ''

function load(model: string) {
  if (loading && loaded === model) return loading
  loaded = model
  loading = (async () => {
    const transformers = await import(/* @vite-ignore */ WHISPER_MODULE) as Transformers
    transformers.env.allowLocalModels = false
    return transformers.pipeline('automatic-speech-recognition', model, { dtype: 'q8', device: 'wasm',
      progress_callback: event => {
        if (event.status === 'progress' && typeof event.progress === 'number') scope.postMessage({ kind: 'progress', percent: Math.round(event.progress) })
      } })
  })()
  loading.catch(() => { loading = null; loaded = '' })
  return loading
}

scope.onmessage = async ({ data }) => {
  if (data.kind === 'load') {
    try { await load(data.model); scope.postMessage({ kind: 'ready' }) }
    catch { scope.postMessage({ kind: 'error', id: 0 }) }
    return
  }
  const started = performance.now()
  try {
    const output = await (await load(data.model))(data.samples)
    const first = Array.isArray(output) ? output[0] : output
    scope.postMessage({ kind: 'words', id: data.id, text: typeof first?.text === 'string' ? first.text : '', ms: Math.round(performance.now() - started) })
  } catch { scope.postMessage({ kind: 'error', id: data.id }) }
}
