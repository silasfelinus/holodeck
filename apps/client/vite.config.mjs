import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

// Which Holodeck commit this page is running. The dev server (the private
// deployment runs Vite under pm2) answers /holodeck-build.json from the
// checkout at request time, so a pull shows up without guessing; the value
// baked in at start says what the server itself started from.
function commit() {
  try {
    const [sha, date] = execFileSync('git', ['log', '-1', '--format=%h %cI'], { cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8', timeout: 3000 }).trim().split(' ')
    return { sha: /^[0-9a-f]{7,40}$/.test(sha ?? '') ? sha : 'unknown', date: date ?? '' }
  } catch { return { sha: 'unknown', date: '' } }
}
const started = commit()
/** @returns {import('vite').Plugin} */
function buildStamp() {
  return {
    name: 'holodeck-build-stamp',
    configureServer(server) {
      server.middlewares.use('/holodeck-build.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify({ started, checkout: commit() }))
      })
    },
  }
}

// Dev only: the room reads Kind Robots' public, credential-free 3D catalog
// (approved meshes) through this proxy so the GLB loads same-origin.
// Only the read-only catalog routes (list, original, runtime version) are forwarded; cookies are stripped.
const KR_ORIGIN = process.env.HOLODECK_KR_ORIGIN || 'https://kindrobots.org'

// Private deployment (tools/holodeck-up.mjs): serve over the host's own
// trusted certificate and accept its tailnet name. Unset in local dev and CI.
const { HOLODECK_TLS_KEY, HOLODECK_TLS_CERT, HOLODECK_CLIENT_HOST, HOLODECK_PUBLIC_HOSTS, HOLODECK_ROOM_PROXY } = process.env
const secure = HOLODECK_TLS_KEY && HOLODECK_TLS_CERT
  ? { https: { key: readFileSync(HOLODECK_TLS_KEY), cert: readFileSync(HOLODECK_TLS_CERT) } } : {}
// Extra names a reverse proxy serves this page under (holodeck-up --public-host).
const publicHosts = (HOLODECK_PUBLIC_HOSTS ?? '').split(',').map(host => host.trim().toLowerCase()).filter(Boolean)
const allowedHosts = [HOLODECK_CLIENT_HOST, ...publicHosts].filter(Boolean)

// Under a public name the page forwards room-service paths to the room service,
// so a headset off the tailnet reaches rooms and media on the same origin.
// Same-origin GETs carry no Origin header; add the page's own origin only when
// the browser says the request is same-origin, so the room service's origin
// check still refuses anything a foreign page sends.
function roomProxy(target) {
  // On the incoming request, before the outgoing one is built: over an HTTPS
  // target, proxyReq fires once headers may already be on the wire.
  const stamp = (incoming) => {
    // HTTP/2 (Traefik to an HTTPS backend) carries the name in :authority, not Host.
    const host = String(incoming.headers.host ?? incoming.headers[':authority'] ?? '').toLowerCase().replace(/:443$/, '')
    if (!incoming.headers.origin && incoming.headers['sec-fetch-site'] === 'same-origin' && publicHosts.includes(host))
      incoming.headers.origin = 'https://' + host
  }
  return {
    target, changeOrigin: true, secure: true, ws: true,
    configure: (proxy) => {
      proxy.on('start', stamp)
    },
  }
}

export default defineConfig({
  // Room service address written by tools/holodeck-up.mjs, so the join form
  // fills itself. Not a secret; empty in local dev and CI.
  define: {
    __HOLODECK_ROOM_SERVICE__: JSON.stringify(process.env.HOLODECK_ROOM_SERVICE ?? ''),
    __HOLODECK_COMMIT__: JSON.stringify(started),
    __HOLODECK_PUBLIC_HOSTS__: JSON.stringify(HOLODECK_ROOM_PROXY ? publicHosts : []),
  },
  plugins: [buildStamp()],
  server: {
    ...secure,
    ...(allowedHosts.length ? { allowedHosts } : {}),
    proxy: {
      ...(HOLODECK_ROOM_PROXY && publicHosts.length ? {
        '^/(rooms|media|socket|desktop|health)([/?].*)?$': roomProxy(HOLODECK_ROOM_PROXY),
        '^/account/(avatar|companions)$': roomProxy(HOLODECK_ROOM_PROXY),
      } : {}),
      // Holodeck's own sign-in box: forwarded to Kind Robots' login, which
      // returns the account's session. Cookies go neither way, and the page's
      // origin is not passed on, so Kind Robots sees an ordinary login.
      '^/kr-login$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: () => '/api/auth/login',
        configure: (proxy) => {
          proxy.on('start', (incoming) => {
            for (const name of ['cookie', 'authorization', 'origin', 'referer']) delete incoming.headers[name]
          })
          proxy.on('proxyRes', (response) => {
            delete response.headers['set-cookie']
          })
        },
      },
      '^/kr-mesh(/[0-9]+/(model|runtime))?$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/kr-mesh/, '/api/art/meshes'),
        configure: (proxy) => {
          proxy.on('proxyReq', (request) => {
            request.removeHeader('cookie')
            request.removeHeader('authorization')
          })
          proxy.on('proxyRes', (response) => {
            delete response.headers['set-cookie']
          })
        },
      },
    },
  },
})
