// A small server that answers the way Audiobookshelf 3.0 does, written from
// its source: libraries, a paged list of books, books in full, covers, and a
// listener's own progress. It is a stand-in for tests, not Audiobookshelf.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

const jwt = name => [{ alg: 'HS256', typ: 'JWT' }, { keyId: randomUUID(), name, type: 'api' }].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.' + 'c2lnbmF0dXJl'

/** `books`: { path, title, author, narrator, series, cover, chapters, files: [{ name, size, duration }] }, paths below `folder`. */
export async function audiobookshelf({ folder = '/audiobooks', books, port = 0 }) {
  const users = new Map(), calls = []
  const state = { up: true, now: () => Date.now(), calls, books: books.map(book => ({ id: randomUUID(), updatedAt: 1000, ...book })) }
  const user = name => { const row = { id: randomUUID(), username: name, key: jwt(name), progress: new Map() }; users.set(row.key, row); return row }
  const duration = book => book.files.reduce((sum, file) => sum + file.duration, 0)
  const minified = book => ({ id: book.id, libraryId: 'lib-books', path: folder + '/' + book.path, relPath: book.path, isMissing: !!book.missing, isInvalid: false, mediaType: 'book', updatedAt: book.updatedAt,
    media: { metadata: { title: book.title, authorName: book.author ?? '', narratorName: book.narrator ?? '', seriesName: book.series ?? '', publishedYear: book.year ?? null },
      coverPath: book.cover ? '/metadata/items/' + book.id + '/cover.jpg' : null, numTracks: book.files.length, duration: duration(book) } })
  const expanded = book => {
    let startOffset = 0
    const audioFiles = book.files.map((file, at) => ({ index: at + 1, ino: String(at), duration: file.duration, mimeType: 'audio/mpeg',
      metadata: { filename: file.name.split('/').pop(), path: folder + '/' + (book.path ? book.path + '/' : '') + file.name, relPath: file.name, size: file.size } }))
    const row = minified(book)
    return { ...row, media: { ...row.media, libraryItemId: book.id, audioFiles, chapters: (book.chapters ?? []).map((chapter, id) => ({ id, ...chapter })),
      tracks: audioFiles.map(file => { const track = { ...file, startOffset }; startOffset += file.duration; return track }) } }
  }
  const shown = (book, row) => ({ id: row.id, libraryItemId: book.id, episodeId: null, mediaItemType: 'book', duration: row.duration, progress: row.progress, currentTime: row.currentTime,
    isFinished: row.isFinished, hideFromContinueListening: !!row.hideFromContinueListening, lastUpdate: row.lastUpdate })
  /** What another player signed in as this user would do. */
  state.listen = (who, book, patch) => {
    const length = duration(book), row = who.progress.get(book.id) ?? { id: randomUUID(), duration: length, currentTime: 0, progress: 0, isFinished: false }
    const moved = patch.currentTime !== undefined && patch.currentTime !== row.currentTime
    Object.assign(row, patch, { lastUpdate: state.now() })
    const ending = row.duration > 0 && row.duration - row.currentTime < 10
    if (!row.isFinished && ending) row.isFinished = true
    else if (row.isFinished && moved && !ending) row.isFinished = false
    who.progress.set(book.id, row)
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }
    calls.push(req.method + ' ' + url.pathname)
    if (!state.up) { res.destroy(); return }
    if (url.pathname === '/status') return send(200, { app: 'audiobookshelf', serverVersion: '3.0.1', isInit: true })
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined
    const book = state.books.find(row => url.pathname.includes(row.id))
    const who = users.get(/^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1])
    if (!who) return send(401, {})
    if (url.pathname === '/api/libraries') return send(200, { libraries: [{ id: 'lib-books', name: 'Audiobooks', mediaType: 'book', folders: [{ id: 'f', fullPath: folder, libraryId: 'lib-books' }] },
      { id: 'lib-pods', name: 'Podcasts', mediaType: 'podcast', folders: [{ id: 'p', fullPath: '/podcasts' }] }] })
    if (url.pathname === '/api/libraries/lib-books/items') {
      const limit = Number(url.searchParams.get('limit')), page = Number(url.searchParams.get('page'))
      return send(200, { results: state.books.slice(page * limit, (page + 1) * limit).map(minified), total: state.books.length, limit, page })
    }
    if (url.pathname === '/api/items/batch/get' && req.method === 'POST') return send(200, { libraryItems: state.books.filter(row => body.libraryItemIds.includes(row.id)).map(expanded) })
    if (url.pathname === '/api/me') return send(200, { id: who.id, username: who.username, mediaProgress: [...who.progress].map(([id, row]) => shown(state.books.find(book => book.id === id), row)) })
    if (book && url.pathname === '/api/items/' + book.id + '/cover') { if (!book.cover) return send(404, {}); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': book.cover.length }); return res.end(book.cover) }
    if (book && url.pathname === '/api/me/progress/' + book.id) {
      if (req.method === 'PATCH') { state.listen(who, book, body); return send(200, 'OK') }
      const row = who.progress.get(book.id)
      return row ? send(200, shown(book, row)) : send(404, 'Not Found')
    }
    send(404, 'Not Found')
  })
  await new Promise(done => server.listen(port, '127.0.0.1', done))
  return { url: 'http://127.0.0.1:' + server.address().port, state, user, close: () => { server.closeAllConnections(); return new Promise(done => server.close(done)) } }
}
