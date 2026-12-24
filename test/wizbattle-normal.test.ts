import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newBrain, think } from '../packages/wizbattle/bots.ts'
import { Match } from '../packages/wizbattle/match.ts'

test('Normal gives a player more time and space to respond than Hard', () => {
  function fireWindow(skill: 'easy' | 'normal' | 'hard') {
    const match = new Match({ seed: 3, arena: 'undergloop', target: 5, countdown: 0, fighters: [{ name: 'Bot', kind: 'bot', skill }, { name: 'Player', kind: 'human' }] })
    const [bot, player] = match.state.fighters
    assert.ok(bot && player)
    bot.at = [2, 0, 14]; bot.yaw = Math.PI
    player.at = [2, 0, 6]; player.safeUntil = 0
    const brain = newBrain(3, bot.id), fires: number[] = []
    for (let tick = 0; tick < 180; tick++) {
      match.state.tick = tick
      if (think(match, bot, brain).fire) fires.push(tick)
    }
    assert.ok(fires.length)
    return { first: fires[0]!, count: fires.length }
  }
  const easy = fireWindow('easy'), normal = fireWindow('normal'), hard = fireWindow('hard')
  assert.ok(hard.first < normal.first && normal.first <= easy.first, JSON.stringify({ hard, normal, easy }))
  assert.ok(hard.count > normal.count && normal.count > easy.count, JSON.stringify({ hard, normal, easy }))
})
