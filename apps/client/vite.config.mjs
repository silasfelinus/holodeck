import { defineConfig } from 'vite'

// Dev only: the room reads Kind Robots' public, credential-free 3D catalog
// (approved meshes) through this proxy so the GLB loads same-origin.
// Only the two read-only catalog routes are forwarded; cookies are stripped.
const KR_ORIGIN = 'https://kindrobots.org'

export default defineConfig({
  server: {
    proxy: {
      '^/kr-mesh(/[0-9]+/model)?$': {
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
