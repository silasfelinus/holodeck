import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export type WizRoundReward = {
  userId: number; matchId: string; round: number; final: boolean; completedAt: number
  wonRound: boolean; champion: boolean; opponents: number; roundWins: number
}

const LIFE = 48 * 60 * 60 * 1000
const FUTURE = 5 * 60 * 1000
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const FILE = /^[0-9a-f-]{36}-[1-9][0-9]{0,4}-[1-9][0-9]{0,15}\.json$/

function valid(value: unknown): value is WizRoundReward {
  if (!value || typeof value !== 'object') return false
  const x = value as WizRoundReward
  return Number.isSafeInteger(x.userId) && x.userId > 0 && x.userId !== 10 &&
    typeof x.matchId === 'string' && ID.test(x.matchId) &&
    Number.isSafeInteger(x.round) && x.round >= 1 && x.round <= 10000 &&
    typeof x.final === 'boolean' && Number.isSafeInteger(x.completedAt) &&
    typeof x.wonRound === 'boolean' && typeof x.champion === 'boolean' &&
    Number.isSafeInteger(x.opponents) && x.opponents >= 0 && x.opponents <= 7 &&
    Number.isSafeInteger(x.roundWins) && x.roundWins >= 0 && x.roundWins <= x.round &&
    (!x.champion || (x.final && x.wonRound && [5, 10, 20].includes(x.roundWins)))
}

export function wizRewardSender(origin: string, token: string) {
  const url = new URL(origin)
  if (url.origin !== origin || url.protocol !== 'https:' || !/^[A-Za-z0-9._~+\/-]{32,256}$/.test(token))
    throw new Error('Invalid WizBattle reward service configuration')
  const endpoint = new URL('/api/slime-city/wizbattle-reward', origin)
  return async (reward: WizRoundReward) => {
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(reward),
    })
    if (!response.ok) return false
    const receipt = await response.json() as { success?: unknown; data?: { meat?: unknown; packs?: unknown } }
    const meat = receipt.data?.meat
    return receipt?.success === true && typeof meat === 'number' && Number.isInteger(meat) &&
      meat >= 0 && meat <= 31 && [0, 1].includes(receipt.data?.packs as number)
  }
}

/** Files live under the private room root, not the web root. No credentials or player input are written. */
export class WizRewardOutbox {
  private readonly dir: string
  private offset = 0
  private draining: Promise<void> | undefined
  private readonly deliver: (reward: WizRoundReward) => Promise<boolean>
  private readonly now: () => number
  constructor(root: string, deliver: (reward: WizRoundReward) => Promise<boolean>, now = Date.now) {
    this.dir = join(root, '.wiz-rewards')
    this.deliver = deliver
    this.now = now
  }
  async queue(reward: WizRoundReward): Promise<void> {
    if (!valid(reward)) throw new Error('Invalid WizBattle round reward')
    const file = join(this.dir, [reward.matchId, reward.round, reward.userId].join('-') + '.json')
    const scratch = join(this.dir, randomUUID() + '.part')
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    try {
      await writeFile(scratch, JSON.stringify(reward), { flag: 'wx', mode: 0o600 })
      await rename(scratch, file)
    } finally { await rm(scratch, { force: true }) }
  }
  flush(): Promise<void> {
    if (!this.draining) {
      this.draining = this.pass().finally(() => { this.draining = undefined })
    }
    return this.draining
  }
  private async pass() {
    const names = await readdir(this.dir).catch(error => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    })
    const pending = names.filter(name => FILE.test(name)).sort()
    if (!pending.length) { this.offset = 0; return }
    const at = this.offset % pending.length
    const limit = Math.min(pending.length, 12)
    const files = Array.from({ length: limit }, (_, i) => pending[(at + i) % pending.length]!)
    this.offset = (at + files.length) % pending.length
    // A small bounded batch; delivery failures keep their receipt for retry after restarts.
    await Promise.all(files.map(async name => {
      const file = join(this.dir, name)
      try {
        const row: unknown = JSON.parse(await readFile(file, 'utf8'))
        if (!valid(row) || row.completedAt < this.now() - LIFE || row.completedAt > this.now() + FUTURE) {
          await rm(file, { force: true }); return
        }
        if (await this.deliver(row)) await rm(file, { force: true })
      } catch { /* A transport or file failure is not a grant. Retry on the next pass. */ }
    }))
  }
}
