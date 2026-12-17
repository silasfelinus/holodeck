// Independently implemented from the pinned CC0 protocol, section 1.
// This is strict JSON framing only, not envelope, signature or fold validation.
import { SceneError } from '../scene-protocol/index.ts'

export type LogJson = null | boolean | number | string | LogJson[] | { [key: string]: LogJson }

const MAX_LINE = 1024 * 1024
const MAX_DEPTH = 64
const invalid = (): never => { throw new SceneError('invalid', 'Invalid Eidoverse log JSON') }

function unicode(value: string) {
  for (const char of value) {
    const n = char.codePointAt(0)!
    if ((n >= 0xd800 && n <= 0xdfff) || (n >= 0xfdd0 && n <= 0xfdef) ||
        (n & 0xffff) >= 0xfffe) invalid()
  }
  return value
}

export function parseLogLine(bytes: Uint8Array): LogJson {
  if (bytes.length === 0 || bytes.length > MAX_LINE) invalid()
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch { return invalid() }
  // The caller passes one framed line, without LF. A trailing CR is permitted.
  if (source.includes('\n')) invalid()
  let i = 0
  const numberToken = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
  const space = () => {
    while (source[i] === ' ' || source[i] === '\t' || source[i] === '\r') i++
  }
  function string(): string {
    const start = i++
    while (i < source.length) {
      const ch = source[i++]
      if (ch === '"') {
        let decoded: string
        try { decoded = JSON.parse(source.slice(start, i)) }
        catch { return invalid() }
        return unicode(decoded)
      }
      if (ch === '\\') i++
      else if (ch.charCodeAt(0) < 32) invalid()
    }
    return invalid()
  }
  function value(depth: number): LogJson {
    space()
    const ch = source[i]
    if (ch === '"') return string()
    if (ch === '{' || ch === '[') {
      if (depth > MAX_DEPTH) invalid()
      i++
      space()
      if (ch === '{') {
        const obj: Record<string, LogJson> = Object.create(null)
        if (source[i] === '}') { i++; return obj }
        for (;;) {
          space()
          if (source[i] !== '"') invalid()
          const k = string()
          if (Object.hasOwn(obj, k)) invalid()
          space()
          if (source[i++] !== ':') invalid()
          obj[k] = value(depth + 1)
          space()
          const next = source[i++]
          if (next === '}') return obj
          if (next !== ',') invalid()
        }
      }
      const arr: LogJson[] = []
      if (source[i] === ']') { i++; return arr }
      for (;;) {
        arr.push(value(depth + 1))
        space()
        const next = source[i++]
        if (next === ']') return arr
        if (next !== ',') invalid()
      }
    }
    for (const [token, literal] of [['true', true], ['false', false], ['null', null]] as const) {
      if (source.startsWith(token, i)) { i += token.length; return literal }
    }
    numberToken.lastIndex = i
    const match = numberToken.exec(source)
    if (!match) return invalid()
    const token = match[0]
    i += token.length
    const n = Number(token)
    if (!Number.isFinite(n) || Object.is(n, -0)) invalid()
    // Exact binary64 integer lexemes are allowed even beyond MAX_SAFE_INTEGER.
    // Finite conversion above bounds the length of an integer token before BigInt.
    if (!/[.eE]/.test(token) && BigInt(n) !== BigInt(token)) invalid()
    return n
  }
  const result = value(1)
  space()
  if (i !== source.length) invalid()
  return result
}
