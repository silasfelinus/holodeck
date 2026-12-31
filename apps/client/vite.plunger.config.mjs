// An opt-in local rehearsal; deliberately absent from the ordinary Holodeck build.
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const fromHere = path => fileURLToPath(new URL(path, import.meta.url))
export default defineConfig({
  root: fromHere('./'),
  publicDir: false,
  build: { outDir: fromHere('./.cache/plunger-rehearsal'),
    rollupOptions: { input: fromHere('./plunger.html') } },
  server: { host: '127.0.0.1', fs: { allow: [fromHere('../../')] } },
  preview: { host: '127.0.0.1' },
})
