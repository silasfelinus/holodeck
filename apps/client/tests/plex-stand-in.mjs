// A pretend Plex: one server in the house and Plex's own service, as a fetch.
// It keeps places, watched counts and a Watchlist for one person and refuses
// anything a sign-in was left out of, or put into an address.
export const HOUSE = 'http://plex.house.test:32400'
export const TOKENS = { account: 'account-sign-in-0001', server: 'server-sign-in-00001' }
export const MACHINE = 'c0ffee00c0ffee00c0ffee00'
const JPEG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffdb004300' + '08'.repeat(64) + 'ffd9', 'hex')

/** `films`: { key, title, file, year?, watch?, genres?, duration? }; `episodes`: { key, show, title, file }; `shows`: { key, title, watch?, genres? } */
export function plexStandIn({ films = [], shows = [], episodes = [], collections = [], wishes = [], now = () => Date.now(), picture = JPEG, autoWatched = .9 } = {}) {
  const state = { up: true, signedIn: true, outside: true, views: new Map(), places: new Map(), at: new Map(), wishes: [...wishes], calls: [], reports: [], pins: 0, linked: true }
  const genres = [...new Set([...films, ...shows].flatMap(row => row.genres ?? []))].sort()
  const film = row => ({ ratingKey: String(row.key), type: 'movie', title: row.title, year: row.year, guid: row.watch ? 'plex://movie/' + row.watch : 'local://' + row.key, thumb: '/library/metadata/' + row.key + '/thumb/1', ...rest(row) })
  const episode = row => ({ ratingKey: String(row.key), type: 'episode', title: row.title, grandparentRatingKey: String(row.show), guid: 'plex://episode/' + '0'.repeat(24), ...rest(row) })
  const show = row => ({ ratingKey: String(row.key), type: 'show', title: row.title, year: row.year, guid: row.watch ? 'plex://show/' + row.watch : 'local://' + row.key, thumb: '/library/metadata/' + row.key + '/thumb/1' })
  const rest = row => ({ duration: (row.duration ?? 6000) * 1000, Media: [{ Part: [].concat(row.files ?? row.file).map(file => ({ file })) }],
    ...(state.places.get(String(row.key)) ? { viewOffset: Math.round(state.places.get(String(row.key)) * 1000) } : {}),
    ...(state.views.get(String(row.key)) ? { viewCount: state.views.get(String(row.key)) } : {}),
    ...(state.at.get(String(row.key)) ? { lastViewedAt: Math.floor(state.at.get(String(row.key)) / 1000) } : {}) })
  const titled = key => { const one = films.find(row => String(row.key) === key); if (one) return film(one); const other = episodes.find(row => String(row.key) === key); if (other) return episode(other); const third = shows.find(row => String(row.key) === key); return third && show(third) }
  const answer = (all, init, more = {}) => {
    const start = Number(init.headers['X-Plex-Container-Start'] ?? 0), size = Number(init.headers['X-Plex-Container-Size'] ?? all.length)
    return Response.json({ MediaContainer: { size: Math.min(size, Math.max(0, all.length - start)), totalSize: all.length, Metadata: all.slice(start, start + size), ...more } })
  }
  const seen = (key, views) => { state.views.set(key, views); state.places.delete(key); state.at.set(key, now()) }
  /** As if watched on the television. */
  const watchElsewhere = (key, seconds, at = now()) => { state.places.set(String(key), seconds); state.at.set(String(key), at) }

  /** The next answer for this path is made now and handed over only on release. */
  const held = new Map()
  const hold = path => { let release; held.set(path, new Promise(resolve => { release = resolve })); return { release } }

  const request = async (address, init = {}) => {
    const path = new URL(address).pathname, wait = held.get(path)
    held.delete(path)
    const response = await respond(address, init)
    await wait
    return response
  }
  const respond = async (address, init = {}) => {
    const url = new URL(address), headers = init.headers ?? {}, method = init.method ?? 'GET', token = headers['X-Plex-Token']
    if (Object.values(TOKENS).some(secret => address.includes(secret))) throw Error('A sign-in was put into an address')
    if (!headers['X-Plex-Client-Identifier'] && url.pathname !== '/identity') throw Error('No device named')
    state.calls.push(method + ' ' + url.hostname + url.pathname)
    const query = url.searchParams, path = url.pathname
    if (url.origin === 'https://plex.tv') {
      if (path === '/api/v2/pins' && method === 'POST') return Response.json({ id: 77, code: 'ab12', expiresIn: 900 })
      if (path === '/api/v2/pins/77') return Response.json({ id: 77, authToken: ++state.pins > 2 && state.linked ? TOKENS.account : null })
      if (path === '/api/v2/resources' && token === TOKENS.account) return Response.json([{ name: 'Living player', provides: 'player' },
        { name: 'House', provides: 'server', clientIdentifier: MACHINE, owned: true, accessToken: TOKENS.server, connections: [{ uri: 'https://192-168-7-172.' + 'a'.repeat(32) + '.plex.direct:32400', local: true, relay: false }] }])
      return new Response('', { status: 401 })
    }
    if (url.origin === 'https://discover.provider.plex.tv') {
      if (!state.outside) return new Response('', { status: 503 })
      if (token !== TOKENS.account) return new Response('', { status: 401 })
      if (path === '/library/sections/watchlist/all') return answer(state.wishes.map(row => ({ ratingKey: row.watch, guid: 'plex://' + (row.type ?? 'movie') + '/' + row.watch, type: row.type ?? 'movie', title: row.title, year: row.year, thumb: 'https://images.example.test/' + row.watch + '.jpg' })), init)
      const change = /^\/actions\/(add|remove)(?:To|From)Watchlist$/.exec(path), watch = query.get('ratingKey')
      if (change && method === 'PUT') {
        state.wishes = state.wishes.filter(row => row.watch !== watch)
        if (change[1] === 'add') { const own = [...films, ...shows].find(row => row.watch === watch); state.wishes.unshift({ watch, title: own?.title ?? watch, year: own?.year, type: shows.includes(own) ? 'show' : 'movie' }) }
        return new Response('')
      }
      return new Response('', { status: 404 })
    }
    if (url.origin !== HOUSE || !state.up) throw new TypeError('fetch failed')
    if (method !== 'GET') throw Error('The house server is only ever asked')
    if (path === '/identity') return Response.json({ MediaContainer: { machineIdentifier: MACHINE } })
    if (token !== TOKENS.server || !state.signedIn) return new Response('', { status: 401 })
    if (path === '/library/sections') return Response.json({ MediaContainer: { Directory: [{ key: '1', type: 'movie', title: 'Films' }, { key: '2', type: 'show', title: 'Shows' }, { key: '3', type: 'artist', title: 'Music' }] } })
    if (path === '/library/sections/1/all' || path === '/library/sections/2/all') {
      const type = query.get('type'), genre = query.get('genre') && genres[Number(query.get('genre')) - 100]
      let list = type === '1' && path.includes('/1/') ? films.map(film) : type === '4' && path.includes('/2/') ? episodes.map(episode) : type === '2' && path.includes('/2/') ? shows.map(show) : []
      if (genre) list = list.filter(row => [...films, ...shows].find(own => String(own.key) === row.ratingKey)?.genres?.includes(genre))
      if (query.get('sort') === 'lastViewedAt:desc') list = [...list].sort((a, b) => (b.lastViewedAt ?? 0) - (a.lastViewedAt ?? 0))
      return answer(list, init)
    }
    const section = /^\/library\/sections\/(\d)\/(collections|genre)$/.exec(path)
    if (section?.[2] === 'collections') return answer(collections.filter(row => String(row.section ?? 1) === section[1]).map(row => ({ ratingKey: String(row.key), title: row.title })), init)
    if (section) return Response.json({ MediaContainer: { Directory: genres.map((title, at) => ({ key: String(100 + at), title })) } })
    const group = /^\/library\/collections\/(\d+)\/children$/.exec(path)
    if (group) return answer((collections.find(row => String(row.key) === group[1])?.members ?? []).map(key => titled(String(key))), init)
    const one = /^\/library\/metadata\/(\d+)$/.exec(path)
    if (one) { const row = titled(one[1]); return row ? answer([row], init) : new Response('', { status: 404 }) }
    if (path === '/hubs/continueWatching/items') return answer([...state.places.keys()].sort((a, b) => state.at.get(b) - state.at.get(a)).map(titled), init)
    if (path === '/:/timeline') {
      const key = query.get('ratingKey'), seconds = Number(query.get('time')) / 1000, duration = Number(query.get('duration')) / 1000
      if (query.get('key') !== '/library/metadata/' + key || !headers['X-Plex-Session-Identifier'] || !duration) return new Response('', { status: 400 })
      state.reports.push({ key, state: query.get('state'), seconds })
      if (autoWatched && seconds >= duration * autoWatched) { if (state.places.has(key) || !state.views.get(key)) seen(key, (state.views.get(key) ?? 0) + 1) } else { state.places.set(key, seconds); state.at.set(key, now()) }
      return Response.json({ MediaContainer: { size: 0 } })
    }
    if (path === '/:/scrobble') { const key = query.get('key'); seen(key, (state.views.get(key) ?? 0) + 1); return new Response('') }
    if (path === '/photo/:/transcode') return new Response(picture, { headers: { 'Content-Type': 'image/jpeg' } })
    return new Response('', { status: 404 })
  }
  return { request, hold, state, watchElsewhere, source: { url: HOUSE, client: 'holodeck-stand-in', accounts: [{ user: 1, ...TOKENS }] } }
}
