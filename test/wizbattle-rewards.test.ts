import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { WizRewardOutbox, wizRewardSender, type WizRoundReward } from '../apps/room-service/wiz-rewards.ts'

test('queued rewards survive restart, deduplicate the same round, and retry without minting extra rewards', async () => {
  const root = await mkdtemp(join(tmpdir(), 'wiz-reward-test-'))
  const now = Date.now(), reward = {
    userId: 20, matchId: randomUUID(), round: 1, final: false, completedAt: now,
    wonRound: false, champion: false, opponents: 2, roundWins: 0,
  }
  const sent: WizRoundReward[] = []
  try {
    const first = new WizRewardOutbox(root, async () => false, () => now)
    await first.queue(reward)
    await first.queue(reward)
    await first.queue({...reward, round: 2, completedAt: now - 49 * 60 * 60 * 1000})
    await first.flush()
    const restarted = new WizRewardOutbox(root, async row => { sent.push(row); return true }, () => now)
    await restarted.flush()
    await restarted.flush()
    assert.deepEqual(sent, [reward])
    await assert.rejects(restarted.queue({...reward, userId: 10}), /Invalid/)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('reward posting refuses plaintext, redirects by HTTP design, and short credentials are not armed', () => {
  assert.throws(() => wizRewardSender('http://kindrobots.test', 'A'.repeat(32)), /Invalid/)
  assert.throws(() => wizRewardSender('https://kindrobots.test/arbitrary', 'A'.repeat(32)), /Invalid/)
  assert.throws(() => wizRewardSender('https://kindrobots.test', 'short'), /Invalid/)
  assert.equal(typeof wizRewardSender('https://kindrobots.test', 'A'.repeat(32)), 'function')
})
