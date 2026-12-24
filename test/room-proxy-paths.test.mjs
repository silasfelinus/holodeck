// Under a public name (holodeck-up --public-host) the page reaches the room
// service only through the paths its own server forwards. An /account route
// left off that list works on the tailnet name and fails, with nothing shown,
// for a headset on the public one.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')

test('every account route the page or the room service names is forwarded under a public name', async () => {
  const config = await readFile(join(repo, 'apps', 'client', 'vite.config.mjs'), 'utf8')
  const forwarded = [...config.matchAll(/'(\^[^'\n]+)': roomProxy\(/g)].map(match => new RegExp(match[1]))
  assert.ok(forwarded.length >= 2, 'the proxy list was found')
  const source = join(repo, 'apps', 'client', 'src')
  const files = [...(await readdir(source)).filter(name => name.endsWith('.ts')).map(name => join(source, name)),
    join(repo, 'apps', 'room-service', 'service.ts')]
  const routes = new Set()
  for (const file of files)
    for (const match of (await readFile(file, 'utf8')).matchAll(/'(\/account\/[a-z][a-z-]*)'/g)) routes.add(match[1])
  for (const route of ['/account/avatar', '/account/companions', '/account/walkthrough'])
    assert.ok(routes.has(route), route + ' is still named in the source this test reads')
  // The Band Stage's own routes (saved songs, the layout of the real instruments and what they play), the game tables', and the games among people.
  for (const route of ['/band/songs', '/band/rig', '/band/live', '/games/ticket', '/games/play', '/wizbattle/live', '/finders-keepers/live']) routes.add(route)
  for (const route of routes)
    assert.ok(forwarded.some(pattern => pattern.test(route)), route + ' is missing from the public-name proxy in apps/client/vite.config.mjs')
})
