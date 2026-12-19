// The configured FFmpeg really produces the desktop stream: a synthetic
// picture through the same capture, encode and demux path as a monitor.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ffmpegDesktopSource } from '../apps/room-service/desktop-stream.ts'
import type { DesktopStreamConfig, DesktopUnit } from '../apps/room-service/desktop-stream.ts'
const binary = process.env.HOLODECK_TEST_FFMPEG

for (const [mode, codec] of [['test', /^avc1\.[0-9a-f]{6}$/], ['test-vp8', /^vp8$/]] as const) {
  test('synthetic desktop capture streams ' + mode + ' pictures with a configuration first and regular key frames', { skip: !binary, timeout: 30000 }, async () => {
    const source = ffmpegDesktopSource(binary!, { mode, quality: { fps: 30, height: 360, kbps: 1000 }, log() {} })
    const configs: DesktopStreamConfig[] = [], units: DesktopUnit[] = []
    let configuredFirst = false
    await new Promise<void>((resolve, reject) => {
      const capture = source.start({ x: 0, y: 0, width: 1280, height: 720, primary: true }, {
        config: config => { configs.push(config); configuredFirst = units.length === 0 },
        unit: unit => { units.push(unit); if (units.length === 75) { capture.stop(); resolve() } },
        ended: failed => reject(Error('capture ended early, failed=' + failed)),
      })
    })
    assert.equal(configs.length, 1)
    assert.equal(configuredFirst, true)
    assert.match(configs[0]!.codec, codec)
    if (mode === 'test') assert.ok(configs[0]!.description && configs[0]!.description[0] === 1, 'AVC configuration record')
    assert.equal(units[0]!.key, true)
    // One key frame a second at 30 pictures a second.
    assert.deepEqual(units.map((unit, index) => unit.key ? index : -1).filter(index => index >= 0), [0, 30, 60])
    assert.ok(units.every((unit, index) => unit.data.length > 0 && (index === 0 || unit.timestamp >= units[index - 1]!.timestamp)))
    assert.ok(units[74]!.timestamp - units[0]!.timestamp > 2300 && units[74]!.timestamp - units[0]!.timestamp < 2700, 'timestamps are milliseconds')
  })
}
