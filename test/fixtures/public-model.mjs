import { createHash } from 'node:crypto'

export function glbFixture(change = () => {}) {
  const doc = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-.5, 0, 0], max: [.5, 1, 0] }] }
  change(doc)
  const raw = JSON.stringify(doc), json = Buffer.from(raw.padEnd(Math.ceil(raw.length / 4) * 4, ' '))
  const bytes = Buffer.alloc(28 + json.length + 36)
  bytes.writeUInt32LE(0x46546c67, 0); bytes.writeUInt32LE(2, 4); bytes.writeUInt32LE(bytes.length, 8)
  bytes.writeUInt32LE(json.length, 12); bytes.writeUInt32LE(0x4e4f534a, 16); json.copy(bytes, 20)
  bytes.writeUInt32LE(36, 20 + json.length); bytes.writeUInt32LE(0x004e4942, 24 + json.length)
  ;[-.5,0,0, .5,0,0, 0,1,0].forEach((value, i) => bytes.writeFloatLE(value, 28 + json.length + i * 4))
  return bytes
}
export const modelRights = 'https://example.test/public-model-origin'
export function publicFixture(id, data, preview = {}) {
  return { id, title: id, kind: 'model', shelf: 'Public Models', visibility: 'public', maturity: 'general',
    preview: 'model', rights: modelRights, sha256: createHash('sha256').update(data).digest('hex'), ...preview }
}
