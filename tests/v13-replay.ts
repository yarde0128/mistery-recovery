import { getPlayRestriction } from '../src/engine/battle'
import { findNode } from '../src/engine/map'
import { createRun } from '../src/engine/run'
import type { CardId, MapNode, RunCommand, RunState } from '../src/engine/types'

type ReplayStep = RunCommand | {
  type: 'playSlot'
  slot: number
  card: CardId
  upgraded?: boolean
}

export const REPLAY_SEED = 85

export const REPLAY_STEPS: readonly ReplayStep[] = [
  // school
  { type: 'enterNode', id: 'school' },
  { type: 'playSlot', slot: 4, card: 'sneak' },
  { type: 'playSlot', slot: 2, card: 'bullet' },
  { type: 'playSlot', slot: 1, card: 'gaze' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 6, card: 'bullet' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 6, card: 'bullet' },
  { type: 'playSlot', slot: 5, card: 'bullet' },
  { type: 'playSlot', slot: 2, card: 'gaze' },
  { type: 'playSlot', slot: 2, card: 'domain' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 6, card: 'gaze' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 1, card: 'bag' },
  { type: 'chooseReward', id: 'candle' },
  // clinic
  { type: 'enterNode', id: 'clinic' },
  { type: 'upgradeCard', index: 8 },
  { type: 'leaveSupply' },
  // shadow
  { type: 'enterNode', id: 'shadow' },
  { type: 'chooseEvent', id: 'take-rope' },
  // bus
  { type: 'enterNode', id: 'bus' },
  { type: 'chooseEvent', id: 'get-off' },
  // elite-5
  { type: 'enterNode', id: 'elite-5' },
  { type: 'playSlot', slot: 1, card: 'tighten' },
  { type: 'playSlot', slot: 4, card: 'domain' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 2, card: 'candle' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 3, card: 'sneak' },
  { type: 'playSlot', slot: 5, card: 'observe' },
  { type: 'playSlot', slot: 5, card: 'tighten' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 2, card: 'evacuate' },
  { type: 'playSlot', slot: 4, card: 'breathe' },
  { type: 'playSlot', slot: 6, card: 'knot' },
  { type: 'playSlot', slot: 4, card: 'gaze' },
  { type: 'playSlot', slot: 1, card: 'bag' },
  { type: 'skipReward' },
  // post
  { type: 'enterNode', id: 'post' },
  { type: 'chooseEvent', id: 'deliver' },
  // radio
  { type: 'enterNode', id: 'radio' },
  { type: 'playSlot', slot: 5, card: 'sneak' },
  { type: 'playSlot', slot: 2, card: 'bullet' },
  { type: 'playSlot', slot: 2, card: 'bullet', upgraded: true },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 4, card: 'weave' },
  { type: 'playSlot', slot: 1, card: 'knot' },
  { type: 'playSlot', slot: 1, card: 'gaze' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 1, card: 'bag' },
  { type: 'chooseReward', id: 'seal' },
  // vault
  { type: 'enterNode', id: 'vault' },
  { type: 'useSupply', service: 'cache' },
  { type: 'buyCard', id: 'stack' },
  { type: 'useSupply', service: 'relic' },
  { type: 'removeCard', index: 0 },
  { type: 'leaveSupply' },
  // station
  { type: 'enterNode', id: 'station' },
  { type: 'upgradeCard', index: 14 },
  { type: 'leaveSupply' },
  // gate
  { type: 'enterNode', id: 'gate' },
  { type: 'playSlot', slot: 4, card: 'candle' },
  { type: 'playSlot', slot: 4, card: 'evacuate' },
  { type: 'playSlot', slot: 3, card: 'seal', upgraded: true },
  { type: 'playSlot', slot: 1, card: 'knot' },
  { type: 'playSlot', slot: 2, card: 'domain' },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 6, card: 'bullet' },
  { type: 'playSlot', slot: 2, card: 'breathe' },
  { type: 'playSlot', slot: 5, card: 'stack' },
  { type: 'playSlot', slot: 3, card: 'weave' },
  { type: 'playSlot', slot: 2, card: 'bullet', upgraded: true },
  { type: 'battleAction', action: { type: 'activateRelic', id: 'music-box' } },
  { type: 'battleAction', action: { type: 'endTurn' } },
  { type: 'playSlot', slot: 1, card: 'bag' },
]

export function replayCommand(run: RunState, step: ReplayStep): RunCommand {
  if (!('slot' in step)) return step
  const battle = run.battle
  if (!battle) throw new Error('回放当前节点没有战斗')
  const card = battle.hand[step.slot - 1]
  if (!card || card.id !== step.card || !!card.upgraded !== !!step.upgraded) {
    throw new Error(`回放第 ${battle.turn} 回合槽位 ${step.slot} 预期为 ${step.card}`)
  }
  if (getPlayRestriction(battle, card)) throw new Error(`回放中无法打出 ${card.id}`)
  return { type: 'battleAction', action: { type: 'playCard', instanceId: card.instanceId } }
}

export function runBeforeNode(id: string, seed = 42) {
  const run = createRun(seed)
  const found = findNode(run.map, id)
  if (!found) throw new Error(`找不到测试节点 ${id}`)
  let target: MapNode = found
  while (target.layer > 1) {
    const next = target.id
    const previous = run.map.layers[target.layer - 2]?.find(node => node.next.includes(next))
    if (!previous) throw new Error(`找不到 ${next} 的前置节点`)
    run.completed.unshift(previous.id)
    target = previous
  }
  return run
}
