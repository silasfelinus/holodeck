// This branch only: the Space Princess part of the tour by itself, with its pictures in the log. Never merged.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeSync } from 'node:fs'
mkdirSync('/tmp/shots', { recursive: true }); const run = spawnSync(process.execPath, ['tests/browser-smoke.mjs', '--space-princess'], { stdio: 'inherit', env: { ...process.env, HOLODECK_SCREENSHOT_DIR: '/tmp/shots' } })
for (const f of readdirSync('/tmp/shots')) { const small = '/tmp/' + f.replace('.png', '.jpg'); spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', '/tmp/shots/' + f, '-q:v', '5', small]); const b = readFileSync(small).toString('base64'); const say = s => { for (let at = 0, d = Buffer.from(s + '\n'); at < d.length;) try { at += writeSync(1, d, at) } catch (e) { if (e.code !== 'EAGAIN') throw e } }; say('PICTURE ' + f + ' ' + b.length); for (let i = 0; i < b.length; i += 4000) say('P64 ' + b.slice(i, i + 4000)); say('PICTURE-END') }
process.exitCode = run.status ?? 1
