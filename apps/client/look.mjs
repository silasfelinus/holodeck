// Never merged: runs the held-deck check in the browser job and writes its pictures to the log.
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
const dir = '/tmp/shots'; mkdirSync(dir, { recursive: true })
const server = spawn('npx', ['vite', 'preview', '--port', '5198', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true })
for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:5198/')).ok) break } catch {} await new Promise(r => setTimeout(r, 1000)) }
const run = (file, env) => new Promise(done => spawn('node', [file], { stdio: 'inherit', env: { ...process.env, HOLODECK_SCREENSHOT_DIR: dir, HOLODECK_DECK_TEST_ORIGIN: 'http://127.0.0.1:5198', HOLODECK_AR_TEST_ORIGIN: 'http://127.0.0.1:5198', ...env } }).on('exit', done))
const parts = (process.env.LOOK_PARTS ?? 'page,phone,vr,ar').split(','), codes = []
// Two at a time: the runner draws in software.
for (const pair of [parts.slice(0, 2), parts.slice(2)]) codes.push(...await Promise.all(pair.map(part => run('tests/held-deck-browser.mjs', { HOLODECK_DECK_PARTS: part }).then(code => [part, code]))))
codes.push(['tablet', await run('tests/deck-table-browser.mjs', {})], ['ar-magic', await run('tests/ar-magic-browser.mjs', {})])
console.log('CODES ' + JSON.stringify(codes))
for (const file of readdirSync(dir)) for (const line of readFileSync(dir + '/' + file).toString('base64').match(/.{1,3000}/g)) await new Promise(done => process.stdout.write('IMG ' + file + ' ' + line + '\n', done))
try { process.kill(-server.pid) } catch {}
process.exit(codes.some(([, code]) => code) ? 1 : 0)
