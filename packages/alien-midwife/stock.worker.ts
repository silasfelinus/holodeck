// Models the whole ward away from the page. Nothing is fetched and nothing is sent.
import { makeAll } from './stock.ts'

const scope = globalThis as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }
makeAll((name, mesh, buffers) => scope.postMessage({ name, mesh }, buffers))
