// Reads one mesh written by build.py, writes fewer triangles that use the same vertices, so
// skin weights and face shapes stay as they are. NODE_PATH or a local install gives meshoptimizer.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const [, , folder, name, target, error] = process.argv
const at = createRequire(pathToFileURL(process.cwd() + '/')).resolve('meshoptimizer')
const { MeshoptSimplifier } = await import(pathToFileURL(at))
await MeshoptSimplifier.ready
const read = (kind, type) => { const data = readFileSync(`${folder}/${name}.${kind}`); return new type(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)) }
const [faces] = MeshoptSimplifier.simplifyWithAttributes(read('faces', Uint32Array), read('points', Float32Array), 3, read('extra', Float32Array), 5,
  [0.3, 0.3, 0.3, 0.6, 0.6], read('lock', Uint8Array), Number(target) * 3, Number(error), ['LockBorder'])
writeFileSync(`${folder}/${name}.out`, new Uint8Array(faces.buffer, faces.byteOffset, faces.byteLength))
