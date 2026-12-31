// Unreal vault on the tablet: lists the host's Fab vault packs and queues one
// for the existing converter (tools/unreal-vault.mjs watch, under PM2). The
// vault tool runs as a separate process so reading the large inventory report
// never stalls rooms or media. The host owns the workspace path; a client can
// only name a canonical pack id the host listed. Admin-only (service.ts).
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { VaultList, VaultPack } from '../../packages/scene-protocol/vault.ts'
import { parseVaultBatchQueueRequest, parseVaultList, vaultPackId, vaultText } from '../../packages/scene-protocol/vault.ts'
// @ts-ignore plain JavaScript operator tool, run by Node directly
import { canQueuePack, packLabel } from '../../tools/unreal-vault.mjs'

export type VaultRunner = (args: string[]) => Promise<string>
const TOOL = fileURLToPath(new URL('../../tools/unreal-vault.mjs', import.meta.url))

export function nodeVaultRunner(): VaultRunner {
  return args => new Promise((resolve, reject) => {
    execFile(process.execPath, [TOOL, ...args], { encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => error ? reject(new Error(String(stderr || error.message).trim().split('\n').pop())) : resolve(stdout))
  })
}

type Row = { id: string; name: string; root: string; accountingState: string; queued: boolean; status: string; delivered: number; reason: string | null }

/** The same labels the "unimported" command prints (tools/unreal-vault.mjs). */
export function vaultRow(row: Row, label: string, canQueue: boolean): VaultPack {
  return { id: vaultPackId(row.id), name: vaultText(row.name), label: vaultText(label), canQueue,
    queued: row.queued === true, imported: row.status === 'done', delivered: Number.isSafeInteger(row.delivered) && row.delivered > 0 ? row.delivered : 0 }
}

export class VaultShelf {
  private readonly workspace: string
  private readonly run: VaultRunner
  private cached?: { at: number; list: VaultList }
  private pending?: Promise<VaultList>

  constructor(workspace: string, run: VaultRunner = nodeVaultRunner()) {
    this.workspace = workspace
    this.run = run
  }

  /** Every pack, at most 30 seconds old; the converter's progress shows on refresh. */
  async list(fresh = false): Promise<VaultList> {
    if (!fresh && this.cached && Date.now() - this.cached.at < 30_000) return this.cached.list
    this.pending ??= this.read().finally(() => { this.pending = undefined })
    return this.pending
  }

  private async read(): Promise<VaultList> {
    const rows = JSON.parse(await this.run(['list', 'latest', this.workspace])) as Row[]
    if (!Array.isArray(rows)) throw new Error('Unexpected vault listing')
    const packs = rows.map(row => vaultRow(row, packLabel(row), canQueuePack(row)))
    const list = parseVaultList({ packs, imported: packs.filter(p => p.imported).length, queued: packs.filter(p => p.queued && !p.imported).length, total: packs.length })
    this.cached = { at: Date.now(), list }
    return list
  }

  async queueBatch(requested: string[]): Promise<VaultList> {
    const { packIds } = parseVaultBatchQueueRequest({ packIds: requested })
    // One authoritative CLI call, not N cross-process single-pack grants.
    const result = JSON.parse(await this.run(['queue-batch', 'latest', this.workspace, ...packIds])) as { accepted?: boolean }
    if (result.accepted === false) throw Object.assign(new Error('Selection cannot be queued'), { code: 'not-eligible' })
    if (result.accepted !== true) throw new Error('Unexpected vault batch receipt')
    // Do not reuse a list operation that began before the durable enqueue.
    this.cached = undefined
    await this.pending
    return this.list(true)
  }

  /** Ask the converter for one pack. The vault tool re-checks eligibility. */
  async queue(packId: string): Promise<VaultList> {
    const id = vaultPackId(packId)
    const known = (await this.list()).packs.find(pack => pack.id === id)
    if (!known || !known.canQueue) {
      if (known?.queued) return this.list(true)
      throw Object.assign(new Error('Pack cannot be queued'), { code: 'not-eligible' })
    }
    await this.run(['queue', 'latest', this.workspace, id])
    return this.list(true)
  }
}
