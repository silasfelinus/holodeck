#!/usr/bin/env node
// Reads the music worlds' speed tests that were made in a headset (Conductor
// resonance-worlds t-025) from the room service's private folder, on the PC that
// keeps it: node tools/speed-results.mjs. It prints each as text and, for one that
// went all the way in a headset, the row for DEVICE_STARTS in
// packages/resonance/worldStart.ts. It only reads, and sends nothing anywhere. With
// --page it reads what the public page has of them instead, from any computer.
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WORLD_SPEED_FOLDER, bothPlayed, suggestedStart, worldSpeedReport } from '../packages/resonance/worldSpeed.ts'
import { readSpeedFolder } from '../packages/resonance/worldSpeedFiles.ts'
import { SPEED_PAGE, parseSpeedPage, startFromPage } from '../packages/resonance/worldSpeedPublic.ts'

/** The folder of the rooms: the one that is named, HOLODECK_ROOT, or the one beside the media that holodeck-up.mjs makes. */
export function roomsOf(args, env = {}) {
  const at = args.indexOf('--rooms')
  if (at >= 0 && !args[at + 1]) throw Error('--rooms needs a folder')
  return resolve(at >= 0 ? args[at + 1] : env.HOLODECK_ROOT || 'D:/holodeck-rooms')
}
/** Every test that is kept there, of every account, newest first. */
export const readResults = rooms => readSpeedFolder(join(rooms, WORLD_SPEED_FOLDER))
/** The row for DEVICE_STARTS: only from a whole test, with both sisters, in a headset that says what it is. */
export function rowOf(result) {
  const start = result.end === 'finished' && bothPlayed(result) && ['quest2', 'quest3'].includes(result.device) ? suggestedStart(result) : null
  return start && '  ' + result.device + ': ' + JSON.stringify(start) + ', // ' + result.at.slice(0, 10) + ', build ' + result.build
}
/** The same from the public page, wherever somebody is. */
export function printPage(tests) {
  const lines = tests.flatMap(t => [t.headset + ', version ' + t.version + ', asked for ' + t.asked + ' frames a second (its own rate is ' + t.own + ')', ...t.rates.map(r => '  ' + r.step.padEnd(28) + ' ' + String(r.fps).padStart(5) + ', slowest ' + r.slowest), ''])
  const rows = new Map()
  for (const t of tests) { const found = startFromPage(t); if (found && !rows.has(found.device)) rows.set(found.device, '  ' + found.device + ': ' + JSON.stringify(found.start) + ', // version ' + t.version) }
  if (!tests.length) lines.push('No headset has a speed test on this page yet.')
  if (rows.size) lines.push('For DEVICE_STARTS in packages/resonance/worldStart.ts:', ...rows.values())
  return lines.join('\n')
}
export function print({ results, unread }, all = false) {
  const lines = [], shown = all ? results : results.slice(0, 1), rows = new Map()
  for (const r of results) if (!rows.has(r.device)) { const row = rowOf(r); if (row) rows.set(r.device, row) }
  for (const r of shown) lines.push(worldSpeedReport(r), '')
  if (!results.length) lines.push('No speed test is kept here yet.')
  else if (shown.length < results.length) lines.push(results.length - shown.length + ' older: --all shows every one.')
  if (rows.size) lines.push('For DEVICE_STARTS in packages/resonance/worldStart.ts:', ...rows.values())
  if (unread) lines.push(unread + ' could not be read by this version.')
  return lines.join('\n')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  if (args.includes('--help')) console.log('node tools/speed-results.mjs [--rooms <folder>] [--all]\nnode tools/speed-results.mjs --page <https://the Holodeck\'s own address>')
  else if (args[0] === '--page') console.log(printPage(parseSpeedPage(await (await fetch(new URL(SPEED_PAGE, args[1]), { redirect: 'error', signal: AbortSignal.timeout(15_000) })).json())))
  else console.log(print(await readResults(roomsOf(args, process.env)), args.includes('--all')))
}
