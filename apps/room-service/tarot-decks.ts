/** Fixed anonymous endpoint; no session, asset URL, or arbitrary path reaches Kind Robots. */
export function tarotReader(origin: string, read = fetch) {
  const url = new URL('/api/tarot/reader', origin)
  return async (): Promise<unknown> => {
    const response = await read(url, {credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)})
    if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('application/json')) throw new Error('Catalog unavailable')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let body = '', count = 0
    try {
      for (;;) {
        const part = await reader.read()
        if (part.done) break
        if ((count += part.value.length) > 128 * 1024) throw new Error('Catalog too large')
        body += decoder.decode(part.value, {stream:true})
      }
      return JSON.parse(body + decoder.decode())
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
  }
}
