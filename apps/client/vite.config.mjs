import { debbieGameAsset } from './debbie-game-asset.mjs'
import { guestMediaHost } from './guest-media-host.mjs'
import { speedPageHost } from './speed-page.mjs'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

// The built client records its source commit. The checkout can move ahead
// before the existing PM2 process is restarted on a freshly built client.
function commit() {
  try {
    const [sha, date] = execFileSync('git', ['log', '-1', '--format=%h %cI'], { cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8', timeout: 3000 }).trim().split(' ')
    return { sha: /^[0-9a-f]{7,40}$/.test(sha ?? '') ? sha : 'unknown', date: date ?? '' }
  } catch { return { sha: 'unknown', date: '' } }
}
const started = { ...commit(), releaseId: randomUUID() }
function stampRoute(stack, release, bundled = false) {
  stack.use('/holodeck-build.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify({ started: release, checkout: commit(), bundled }))
  })
}

/** @returns {import('vite').Plugin} */
function buildStamp() {
  return {
    name: 'holodeck-build-stamp',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'holodeck-release.json', source: JSON.stringify(started) })
    },
    configureServer(server) {
      stampRoute(server.middlewares, started)
    },
    configurePreviewServer(server) {
      const release = JSON.parse(readFileSync(resolve(server.config.root, server.config.build.outDir, 'holodeck-release.json'), 'utf8'))
      stampRoute(server.middlewares, release, true)
    },
  }
}

// The room reads Kind Robots' public, credential-free 3D catalog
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
  // The Holodeck itself, and the small page for the computer real instruments are plugged into.
  build: { rollupOptions: { input: { index: fileURLToPath(new URL('./index.html', import.meta.url)), gear: fileURLToPath(new URL('./gear.html', import.meta.url)), plumber: fileURLToPath(new URL('./plumber.html', import.meta.url)) } } },
  plugins: [buildStamp(), debbieGameAsset(), {
    name: 'holodeck-guest-media',
    configureServer(server) { server.middlewares.use(guestMediaHost(process.env.HOLODECK_GUEST_MEDIA_DIR)) },
    configurePreviewServer(server) { server.middlewares.use(guestMediaHost(process.env.HOLODECK_GUEST_MEDIA_DIR)) },
  }, {
    name: 'holodeck-speed-page',
    configureServer(server) { server.middlewares.use(speedPageHost(process.env.HOLODECK_SPEED_TESTS_DIR)) },
    configurePreviewServer(server) { server.middlewares.use(speedPageHost(process.env.HOLODECK_SPEED_TESTS_DIR)) },
  }],
  server: {
    ...secure,
    // The page server answers no cross-origin preflight itself: the room
    // service behind the proxy decides which pages may read media.
    cors: false,
    ...(allowedHosts.length ? { allowedHosts } : {}),
    proxy: {
      ...(HOLODECK_ROOM_PROXY && publicHosts.length ? {
        '^/(rooms|media|socket|desktop|health|band|games|wizbattle|finders-keepers)([/?].*)?$': roomProxy(HOLODECK_ROOM_PROXY),
        // Every /account route the page calls belongs here (test/room-proxy-paths.test.mjs checks):
        // one left out works on the tailnet name and silently fails under the public one.
        '^/account/(avatar|companions|companion-chat|messages|walkthrough|effect-profiles|world-speed-tests|alchemy-lab|resource-cards|studio-gallery)$': roomProxy(HOLODECK_ROOM_PROXY),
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
      // The orchestra and the voices of Triangle Hero: Nam Edition. They are kept with
      // Kind Robots' other audio: on its media share, or as delivered with the app.
      '^/kr-sound/(share|app)/(voices/)?[a-z0-9-]+-[0-9a-f]{8}\\.mp3$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-sound/share/', '/images/audio/kind-band/nam/').replace('/kr-sound/app/', '/kind-band/nam/'),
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
      // The sets of Triangle Hero: Nam Edition, as delivered with Kind Robots.
      // Each file is checked against its digest before it is used.
      '^/kr-set/[a-z0-9-]+\\.(glb|webp|json)(\\?.*)?$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-set/', '/kind-band/nam/set/'),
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
      // Rooms made in Blender (tools/*-set) and recordings, as delivered with Kind Robots; checked the same way.
      '^/kr-room/[a-z0-9-]+/[a-z0-9-]+\\.(glb|webp|json|mp3)(\\?.*)?$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-room/', '/holodeck/sets/'),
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
      // The town's shop fronts and billboards: each game's own pictures and title, wherever Kind Robots keeps them. Only pictures, and only from its public folders.
      '^/kr-play/([a-z0-9-]+/){1,5}[a-z0-9-]+\\.webp$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-play/', '/'),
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
      // Who you write to on the tablet's Messages tab: the public picture Kind Robots names for them, wherever it keeps it.
      '^/kr-face/(api/art/images/[0-9]+/file|([A-Za-z0-9_-]+/){1,6}[A-Za-z0-9_.-]+\\.(webp|png|jpe?g))$': {
        target: KR_ORIGIN,
        changeOrigin: true,
        secure: true,
        // An artwork's own address answers with where its file is.
        followRedirects: true,
        rewrite: (path) => path.replace('/kr-face/', '/'),
        configure: (proxy) => {
          // On the incoming request: one that follows redirects has sent its own headers before proxyReq fires.
          proxy.on('start', (incoming) => {
            for (const name of ['cookie', 'authorization', 'origin', 'referer']) delete incoming.headers[name]
          })
          proxy.on('proxyRes', (response) => {
            delete response.headers['set-cookie']
          })
        },
      },
      // A picture of each superpower (powerPictures.ts), kept on Kind Robots' media host.
      '^/kr-power/[a-z]+\\.webp$': {
        target: 'https://media.acrocatranch.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-power/', '/images/holodeck/powers/'),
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
      // And of the places that have none on the site (placesList.ts), beside them.
      '^/kr-place/[a-z-]+\\.webp$': {
        target: 'https://media.acrocatranch.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-place/', '/images/holodeck/places/'),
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
      // And of the items on its Assets tab (toyTablet.ts).
      '^/kr-item/[a-z-]+\\.webp$': {
        target: 'https://media.acrocatranch.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/kr-item/', '/images/holodeck/items/'),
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
