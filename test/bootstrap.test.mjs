import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('repository points to the single canonical roadmap', () => {
  for (const file of ['README.md', 'AGENTS.md']) {
    assert.match(read(file), /silasfelinus\/conductor\/blob\/main\/projects\/holodeck\/roadmap\.yaml/)
    assert.match(read(file), /silasfelinus\/kind_robots\/issues\/7258/)
  }
})

test('bootstrap stays private and dependency-free', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.private, true)
  assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0)
  assert.equal(Object.keys(pkg.devDependencies ?? {}).length, 0)
  for (const rule of ['.env', '.secrets/', 'runtime-data/', 'local-assets/', '*.glb', '*.gguf']) {
    assert.ok(read('.gitignore').split('\n').includes(rule), 'missing ignore rule: ' + rule)
  }
})
