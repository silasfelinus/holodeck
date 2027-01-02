// This branch only: the Space Princess part of the tour by itself, with its pictures in the log. Never merged.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
mkdirSync('/tmp/shots', { recursive: true }); const run = spawnSync(process.execPath, ['tests/browser-smoke.mjs', '--space-princess'], { stdio: 'inherit', env: { ...process.env, HOLODECK_SCREENSHOT_DIR: '/tmp/shots' } })
for (const f of readdirSync('/tmp/shots')) { const small = '/tmp/' + f.replace('.png', '.jpg'); spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', '/tmp/shots/' + f, '-q:v', '5', small]); const b = readFileSync(small).toString('base64'); console.log('PICTURE ' + f + ' ' + b.length); for (let i = 0; i < b.length; i += 4000) console.log('P64 ' + b.slice(i, i + 4000)); console.log('PICTURE-END') }
process.exit(run.status ?? 1)
