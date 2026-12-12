import { CARDS, cardDefinition } from '../data/cards'
import { GHOSTS, PUZZLES, ROPE_BACKLASH, revivalStage } from '../data/ghosts'
import type { BattleAction, BattleState, CardInstance } from './types'

// The card's revival cost and any reactions to playing it have already resolved.
export function castBonuses(state: BattleState, instance: CardInstance): BattleAction[] {
  const card = cardDefinition(instance)
  if (card.kind === 'GOLD_ITEM' && state.solo && !state.itemPlayed) {
    state.itemPlayed = true
    return [{ type: 'log', text: '独行：本回合首张道具额外压制 6 点。' }, { type: 'suppress', amount: 6 }]
  }
  if (card.kind !== 'SUPERNATURAL') return []
  const id = card.revival?.id ?? card.requiresGhost
  const ghost = state.player.ghosts.find(entry => entry.id === id)
  if (!id || !ghost) return []

  const actions: BattleAction[] = []
  const stage = revivalStage(ghost.revival)
  const label = GHOSTS[id].name + '·' + stage.name
  if (stage.bonus) {
    actions.push({ type: 'log', text: `${label}：额外压制 ${stage.bonus} 点。` }, { type: 'suppress', amount: stage.bonus })
  }
  if (stage.min >= 50 && !state.tainted.includes(id)) {
    state.tainted.push(id)
    actions.push({ type: 'addPollution', id: 'corruption', into: 'discardPile' })
  }
  if (stage.min >= 70) actions.push({ type: 'damageHp', amount: 2, source: label + '反噬' })
  if (stage.min === 90 && !state.surged.includes(id)) {
    state.surged.push(id)
    actions.push({ type: 'log', text: label + '首次发动，额外压制 12 点并获得 1 AP。' },
      { type: 'suppress', amount: 12 }, { type: 'gainAp', amount: 1 })
  }
  if (!state.castThisTurn.includes(id)) {
    state.castThisTurn.push(id)
    const partner = state.castThisTurn.find(other => other !== 'eye')
    if (partner && state.castThisTurn.includes('eye')) {
      const puzzle = PUZZLES[partner]
      actions.push({ type: 'log', text: `灵异拼图「${puzzle.name}」：${puzzle.bonus}。` })
      actions.push(puzzle.effect)
    }
  }
  return actions
}

export function settleBinding(state: BattleState, automatic: boolean): BattleAction[] {
  const amount = state.binding
  if (!amount) return []
  state.binding = 0
  const actions: BattleAction[] = [
    { type: 'log', text: `鬼绳收紧，${amount} 点束缚转为压制。` },
    { type: 'suppress', amount },
  ]
  if (automatic && !state.player.block && !state.player.domainLevel) {
    actions.push({ type: 'changeRevival', source: '鬼绳反噬', changes: [{ id: 'rope', delta: ROPE_BACKLASH }] })
  }
  return actions
}

export function lockCard(state: BattleState) {
  const target = state.hand.find(card =>
    card.id !== 'bag' && CARDS[card.id].kind !== 'CORRUPTION' && !state.locked.includes(card.instanceId))
  if (target) {
    state.locked.push(target.instanceId)
    state.battleLog.push(`鬼手锁住「${cardDefinition(target).name}」，本回合无法打出。`)
  }
}

export function detox(state: BattleState, amount: number): BattleAction[] {
  const pollution = state.hand.filter(card => CARDS[card.id].kind === 'CORRUPTION')
  state.hand = state.hand.filter(card => CARDS[card.id].kind !== 'CORRUPTION')
  state.exhaustPile.push(...pollution)
  return pollution.flatMap<BattleAction>(card => [
    { type: 'suppress', amount },
    { type: 'pollutionSpent', id: CARDS[card.id].pollutionRevival!.id },
  ])
}
