import { canUpgradeCard, cardCopy, cardDefinition } from '../src/data/cards'
import { applyBattleAction, getPlayRestriction, getRelicRestriction, parchmentChoices } from '../src/engine/battle'
import { availableNodes, findNode } from '../src/engine/map'
import { randomFloat } from '../src/engine/rng'
import { SUPPLY_RULES } from '../src/data/events'
import { availableRelics, getActiveNode } from '../src/engine/run'
import type { BattleCommand, BattleState, CardId, RunCommand, RunState } from '../src/engine/types'

type Option<T> = { move: T; value: number }

const CARD_VALUE: Partial<Record<CardId, number>> = {
  grip: 8, touch: 7, palm: 6, trace: 6, knot: 7, weave: 8, tighten: 8, release: 6,
  seal: 7, iris: 6, brace: 7, offset: 5, reserve: 6, breach: 7, detox: 3,
  headless: 9, bullet: 8, stack: 7, candle: 7, puppet: 7,
  erode: 6, cleaver: 5, gaze: 3, balance: 4, domain: 4, sneak: 4, evacuate: 4,
}

function sample<T>(options: readonly Option<T>[], seed: number, temperature = 2): [T, number] {
  if (options.length === 0) throw new Error('活动状态缺少合法动作')
  const best = Math.max(...options.map(option => option.value))
  const weights = options.map(option => Math.exp((option.value - best) / temperature))
  const [roll, nextSeed] = randomFloat(seed)
  let ticket = roll * weights.reduce((total, weight) => total + weight, 0)
  for (let index = 0; index < options.length; index += 1) {
    ticket -= weights[index]!
    if (ticket <= 0) return [options[index]!.move, nextSeed]
  }
  return [options.at(-1)!.move, nextSeed]
}

function revivalCost(state: BattleState) {
  const amounts = state.player.ghosts.map(ghost => ghost.revival)
  const burden = amounts.reduce((sum, level) => sum + level * .16 + Math.max(0, level - 52) * .45, 0)
  return amounts.length === 2 ? burden + Math.max(0, Math.abs(amounts[0]! - amounts[1]!) - 25) * .32 : burden
}

function battleMove(state: BattleState, seed: number): [BattleCommand, number] {
  if (state.parchmentPending) {
    return sample(parchmentChoices(state).map(card => ({
      move: { type: 'chooseParchment', instanceId: card.instanceId },
      value: card.id === 'bag' ? 10 : CARD_VALUE[card.id] ?? 0,
    })), seed)
  }

  const actions: BattleCommand[] = [
    ...state.hand.filter(card => !getPlayRestriction(state, card)).map((card): BattleCommand => ({
      type: 'playCard', instanceId: card.instanceId,
    })),
    ...state.relics.filter(relic => !getRelicRestriction(state, relic.id)).map((relic): BattleCommand => ({
      type: 'activateRelic', id: relic.id,
    })),
  ]
  const [explore, nextSeed] = randomFloat(seed)
  if (explore < .5) {
    return sample([...actions, { type: 'endTurn' } as const].map(move => ({ move, value: 0 })), nextSeed)
  }
  const ending = applyBattleAction(state, { type: 'endTurn' })
  const endLoss = state.player.hp - ending.player.hp
  const options: Option<BattleCommand>[] = [{
    move: { type: 'endTurn' },
    value: ending.status === 'lost' ? -22 : 0,
  }]
  for (const move of actions) {
    const after = applyBattleAction(state, move)
    if (after.status !== 'active') {
      options.push({ move, value: after.status === 'won' ? 80 : -70 })
      continue
    }
    const afterEnd = applyBattleAction(after, { type: 'endTurn' })
    const defended = endLoss - (after.player.hp - afterEnd.player.hp)
    const armed = 2.4 * (after.player.candle - state.player.candle) + 3.5 * (after.player.puppet - state.player.puppet)
    const spentPorcelain = state.relics.length > after.relics.length
    let score = .83 * (after.enemy.suppression - state.enemy.suppression)
      + 1.22 * (after.player.hp - state.player.hp) + .97 * defended
      + .85 * (after.player.ap - state.player.ap)
      + .8 * (after.hand.length - state.hand.length)
      + .74 * (after.binding - state.binding) + 1.8 * (after.seals - state.seals)
      + armed + revivalCost(state) - revivalCost(after)
      + .3 * (after.player.domainLevel - state.player.domainLevel)
      + .7 * (after.exhaustPile.length - state.exhaustPile.length)
      - 7 * Number(spentPorcelain)
    if (afterEnd.defeat === 'revival' && ending.defeat !== 'revival') score -= 15
    if (move.type === 'activateRelic') {
      if (move.id === 'wardrobe') score -= 2.4
      if (move.id === 'parchment') score += 2
      if (move.id === 'music-box') {
        const missing = state.enemy.maxSuppression - state.enemy.suppression
        score -= missing <= 16 ? 2 : missing <= 26 ? 7 : 19
      }
    }
    options.push({ move, value: score })
  }
  return sample(options, nextSeed, 1.75)
}

export function randomRunCommand(state: RunState, seed: number): [RunCommand, number] {
  if (state.phase === 'battle' && state.battle) {
    const [action, next] = battleMove(state.battle, seed)
    return [{ type: 'battleAction', action }, next]
  }
  if (state.phase === 'map') {
    return sample(availableNodes(state).map(id => {
      const node = findNode(state.map, id)
      let value = 2
      if (node?.kind === 'elite') value = state.hp >= 27 ? 2 : -4
      if (node?.kind === 'supply') value = state.hp <= 26 ? 9 : 6
      if (node?.kind === 'shop') value = state.gold >= 10 ? 7 : 5
      if (node?.kind === 'event') value = node.event === 'shadow' ? 10 : 6
      return { move: { type: 'enterNode', id }, value }
    }), seed)
  }
  if (state.phase === 'event') {
    const node = getActiveNode(state)
    if (node?.kind !== 'event') throw new Error('事件节点不存在')
    if (node.event === 'shadow') {
      return sample([
        { move: { type: 'chooseEvent', id: 'take-shadow' }, value: 9 },
        { move: { type: 'chooseEvent', id: 'take-hand' }, value: 9 },
        { move: { type: 'chooseEvent', id: 'take-rope' }, value: 9 },
        { move: { type: 'chooseEvent', id: 'seal-shadow' }, value: state.hp <= 11 ? 11 : 8 },
      ], seed)
    }
    if (node.event === 'bus') {
      const canRisk = state.hp > 12 && state.ghosts.every(ghost => ghost.revival < 90)
      return sample([
        { move: { type: 'chooseEvent', id: 'stay' }, value: canRisk ? 7 : -15 },
        { move: { type: 'chooseEvent', id: 'get-off' }, value: 5 },
      ], seed)
    }
    return sample([
      { move: { type: 'chooseEvent', id: 'deliver' }, value: state.hp > 8 ? 6 : -12 },
      { move: { type: 'chooseEvent', id: 'tear' }, value: 3 },
    ], seed)
  }
  if (state.phase === 'reward') {
    const options: Option<RunCommand>[] = [{ move: { type: 'skipReward' }, value: 5 }]
    state.rewards.forEach(id => options.push({
      move: { type: 'chooseReward', id },
      value: (CARD_VALUE[id] ?? 1) - Math.max(0, state.deck.length - 13) * .65,
    }))
    return sample(options, seed)
  }
  if (state.phase === 'supply' && state.supply) {
    const supply = state.supply
    if (supply.id === 'cache') {
      if (!supply.used.includes('cache')) return [{ type: 'useSupply', service: 'cache' }, seed]
      const options: Option<RunCommand>[] = [{ move: { type: 'leaveSupply' }, value: 5 }]
      if (state.activeNodeId === 'vault' && !supply.used.includes('relic')
        && state.gold >= SUPPLY_RULES.relicPrice && availableRelics(state).length) {
        options.push({ move: { type: 'useSupply', service: 'relic' }, value: 11 })
      }
      const removeIndex = state.deck.findIndex(card => card === 'observe')
      if (state.activeNodeId === 'vault' && !supply.used.includes('remove')
        && state.gold >= SUPPLY_RULES.removePrice && removeIndex >= 0) {
        options.push({ move: { type: 'removeCard', index: removeIndex }, value: 6 })
      }
      if (!supply.offers.some(offer => offer.bought)) {
        supply.offers.filter(offer => offer.price <= state.gold).forEach(offer => options.push({
          move: { type: 'buyCard', id: offer.id }, value: CARD_VALUE[offer.id] ?? 1,
        }))
      }
      if (!supply.used.includes('purge') && state.gold >= 6 && state.deck.some(card => cardCopy(card).id === 'corruption')) {
        options.push({ move: { type: 'useSupply', service: 'purge' }, value: 12 })
      }
      return sample(options, seed)
    }
    if (supply.restChoice !== null) return [{ type: 'leaveSupply' }, seed]
    const options: Option<RunCommand>[] = [
      { move: { type: 'useSupply', service: 'bandage' }, value: Math.min(12, state.maxHp - state.hp) * .8 },
      { move: { type: 'useSupply', service: 'stabilize' }, value: Math.max(...state.ghosts.map(ghost => ghost.revival)) * .13 },
    ]
    state.deck.forEach((card, index) => {
      if (!canUpgradeCard(card)) return
      const id = cardDefinition(card).id
      const value = id === 'bullet' || id === 'headless' ? 6.5 : id === 'stack' || id === 'candle' ? 5 : 1
      options.push({ move: { type: 'upgradeCard', index }, value })
    })
    return sample(options, seed)
  }
  throw new Error(`无法推进流程 ${state.phase}`)
}
