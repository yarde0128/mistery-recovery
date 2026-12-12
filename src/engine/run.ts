import { CARDS, canUpgradeCard, canUseCard, cardCopy, cardDefinition, REWARD_POOL, SHOP_POOL, STARTER_DECK } from '../data/cards'
import { ENEMIES } from '../data/enemies'
import { EVENTS, SUPPLY_RULES } from '../data/events'
import { BIND_REVIVAL, GHOSTS, PUZZLES } from '../data/ghosts'
import { PORCELAIN_REVIVAL, RELIC_IDS, RELICS } from '../data/relics'
import { ActionQueue } from './actions'
import { applyBattleAction, createBattle, STARTING_MAX_HP } from './battle'
import { defeatCause, hasRelic, highestRevival } from './battle-state'
import { availableNodes, findNode, generateMap, MAP_DEPTH } from './map'
import { randomFloat, shuffle } from './rng'
import type { BattleState, CardId, MapNode, RunAction, RunCommand, RunState, SupplyId, SupplyService, SupplyState } from './types'

export function createRun(seed: number): RunState {
  const normalized = seed >>> 0
  return {
    seed: normalized, rng: normalized, phase: 'map', map: generateMap(normalized),
    completed: [], activeNodeId: null, hp: STARTING_MAX_HP, maxHp: STARTING_MAX_HP, gold: 8,
    deck: [...STARTER_DECK], ghosts: [{ id: 'eye', revival: 0 }], battle: null,
    solo: false, relics: [], porcelainShattered: false, wardrobeDebt: false,
    supply: null, rewards: [], ending: null, lastMessage: '',
  }
}

function copyRun(state: RunState): RunState {
  return {
    ...state,
    completed: [...state.completed],
    deck: [...state.deck],
    ghosts: state.ghosts.map(ghost => ({ ...ghost })),
    relics: [...state.relics],
    supply: state.supply && {
      ...state.supply,
      offers: state.supply.offers.map(offer => ({ ...offer })),
      used: [...state.supply.used],
    },
    rewards: [...state.rewards],
  }
}

function randomCards(state: RunState, pool: readonly CardId[], count: number): CardId[] {
  const candidates = pool.filter(id => canUseCard(CARDS[id], state.ghosts))
  const [ordered, nextRng] = shuffle(candidates, state.rng)
  state.rng = nextRng
  return ordered.slice(0, count)
}

function openSupply(state: RunState, id: SupplyId): SupplyState {
  const stock = id === 'cache' ? randomCards(state, SHOP_POOL, 3) : []
  const offers = stock.map(card => ({
    id: card,
    price: card === 'cleaver' ? 19 : card === 'puppet' || card === 'stack' ? 16 : card === 'bullet' ? 10 : 13,
    bought: false,
  }))
  return { id, offers, used: [], restChoice: null }
}

function syncBattleRelics(state: RunState, battle: BattleState): void {
  if (hasRelic(state.relics, 'porcelain') && !hasRelic(battle.relics, 'porcelain')) state.porcelainShattered = true
  state.relics = battle.relics
  state.wardrobeDebt = battle.wardrobeDebt
}

function enterNode(state: RunState, id: string): RunAction[] | void {
  if (!availableNodes(state).includes(id)) return
  const node = findNode(state.map, id)
  if (!node) return
  state.activeNodeId = node.id
  state.lastMessage = ''
  if (node.kind === 'battle' || node.kind === 'elite') {
    const [value, nextRng] = randomFloat(state.rng)
    state.rng = nextRng
    state.battle = createBattle({
      seed: Math.floor(value * 4294967296), enemy: node.enemy,
      hp: state.hp, maxHp: state.maxHp, ghosts: state.ghosts, deck: state.deck,
      relics: state.relics, wardrobeDebt: state.wardrobeDebt, solo: state.solo,
    })
    state.phase = 'battle'
    syncBattleRelics(state, state.battle)
    if (state.battle.status === 'lost') return [{ type: 'settleBattle' }]
  } else if (node.kind === 'event') {
    state.phase = 'event'
  } else {
    state.supply = openSupply(state, node.supply)
    state.phase = 'supply'
  }
}

function finishNode(state: RunState): void {
  if (!state.activeNodeId) return
  state.completed.push(state.activeNodeId)
  state.activeNodeId = null
  state.battle = null
  state.supply = null
  state.rewards = []
  state.phase = state.completed.length === MAP_DEPTH ? 'ending' : 'map'
  if (state.phase === 'ending') state.ending = { won: true }
}

function settleBattle(state: RunState): RunAction[] {
  const battle = state.battle
  if (!battle || battle.status === 'active') return []
  state.hp = battle.player.hp
  state.ghosts = battle.player.ghosts.map(ghost => ({ ...ghost }))
  if (battle.status === 'lost') {
    state.phase = 'ending'
    state.ending = { won: false, reason: battle.defeat ?? 'injury' }
    return []
  }
  const gold = ENEMIES[battle.enemy.id].gold
  state.lastMessage = `已关押${ENEMIES[battle.enemy.id].name}，取得 ${gold} 黄金。`
  if (state.completed.length === MAP_DEPTH - 1) {
    return [{ type: 'earnGold', amount: gold }, { type: 'completeNode' }]
  }
  state.rewards = randomCards(state, REWARD_POOL, 3)
  state.phase = 'reward'
  const effects: RunAction[] = [{ type: 'earnGold', amount: gold }]
  if (getActiveNode(state)?.kind === 'elite') effects.push({ type: 'earnRelic' })
  return effects
}

export function availableRelics(state: Readonly<RunState>) {
  return RELIC_IDS.filter(id => !hasRelic(state.relics, id) && (id !== 'porcelain' || !state.porcelainShattered))
}

export function canRemoveCard(card: RunState['deck'][number]) {
  return cardCopy(card).id !== 'bag' && cardDefinition(card).kind !== 'CORRUPTION'
}

function useSupply(state: RunState, service: SupplyService): RunAction[] {
  const supply = state.supply
  if (state.phase !== 'supply' || !supply) return []
  if (service === 'relic') {
    if (state.activeNodeId !== 'vault' || supply.used.includes('relic')
      || state.gold < SUPPLY_RULES.relicPrice || !availableRelics(state).length) return []
    supply.used.push(service)
    state.lastMessage = '库房交易完成。'
    return [{ type: 'earnGold', amount: -SUPPLY_RULES.relicPrice }, { type: 'earnRelic' }]
  }
  if (service === 'cache') {
    if (supply.id !== 'cache' || supply.used.includes(service)) return []
    supply.used.push(service)
    state.lastMessage = `已领取 ${SUPPLY_RULES.cacheGold} 黄金。`
    return [{ type: 'earnGold', amount: SUPPLY_RULES.cacheGold }]
  }
  if (service === 'purge') {
    const curse = state.deck.findIndex(card => cardCopy(card).id === 'corruption')
    if (supply.id !== 'cache' || supply.used.includes(service) || curse < 0 || state.gold < SUPPLY_RULES.purgePrice) return []
    supply.used.push(service)
    state.deck.splice(curse, 1)
    state.lastMessage = '已移除 1 张灵异侵蚀。'
    return [{ type: 'earnGold', amount: -SUPPLY_RULES.purgePrice }]
  }

  if (supply.id !== 'station' || supply.restChoice !== null) return []
  supply.restChoice = service
  if (service === 'bandage') {
    state.lastMessage = '已包扎伤口，肉体生命已恢复。'
    return [{ type: 'healRun', amount: SUPPLY_RULES.bandageHp }]
  }
  state.lastMessage = '已完成压制镇定，厉鬼复苏有所缓解。'
  return [{ type: 'revivalRun', amount: -SUPPLY_RULES.stabilizeRevival }]
}

function checkRunDefeat(state: RunState): void {
  let cause = defeatCause(state.hp, state.ghosts)
  if (!cause) return
  if (hasRelic(state.relics, 'porcelain')) {
    state.relics = state.relics.filter(relic => relic.id !== 'porcelain')
    state.porcelainShattered = true
    if (cause.reason === 'injury') {
      state.hp = 1
      state.lastMessage += '鬼瓷碎裂，保留 1 HP。'
    } else {
      const id = cause.ghostId
      const saved = state.ghosts.find(ghost => ghost.id === id)
      if (saved) saved.revival = PORCELAIN_REVIVAL
      state.lastMessage += `鬼瓷碎裂，${GHOSTS[id].name}复苏降至 ${PORCELAIN_REVIVAL}%。`
    }
    cause = defeatCause(state.hp, state.ghosts)
  }
  if (cause) {
    state.phase = 'ending'
    state.ending = { won: false, reason: cause.reason }
  }
}

function reduceRun(state: RunState, action: RunAction): readonly RunAction[] | void {
  switch (action.type) {
    case 'enterNode':
      return enterNode(state, action.id)
    case 'battleAction':
      if (state.phase === 'battle' && state.battle) {
        state.battle = applyBattleAction(state.battle, action.action)
        syncBattleRelics(state, state.battle)
        if (state.battle.status !== 'active') return [{ type: 'settleBattle' }]
      }
      return
    case 'settleBattle':
      return settleBattle(state)
    case 'chooseEvent': {
      const node = findNode(state.map, state.activeNodeId)
      if (state.phase !== 'event' || node?.kind !== 'event') return
      const choice = EVENTS[node.event].choices.find(entry => entry.id === action.id)
      if (!choice) return
      state.lastMessage = `已选择「${choice.title}」。`
      return [...choice.effects, { type: 'completeNode' }]
    }
    case 'chooseReward':
      if (state.phase !== 'reward' || !state.rewards.includes(action.id)) return
      state.lastMessage += `「${CARDS[action.id].name}」已加入牌组。`
      return [{ type: 'addCard', id: action.id }, { type: 'completeNode' }]
    case 'skipReward':
      if (state.phase !== 'reward') return
      state.lastMessage += '已跳过卡牌奖励。'
      return [{ type: 'completeNode' }]
    case 'buyCard': {
      const offer = state.supply?.offers.find(entry => entry.id === action.id)
      if (state.phase !== 'supply' || !offer || offer.bought || state.gold < offer.price) return
      offer.bought = true
      state.lastMessage = `已购入「${CARDS[action.id].name}」。`
      return [{ type: 'earnGold', amount: -offer.price }, { type: 'addCard', id: action.id }]
    }
    case 'useSupply':
      return useSupply(state, action.service)
    case 'removeCard': {
      const card = state.deck[action.index]
      if (state.phase !== 'supply' || state.activeNodeId !== 'vault' || !state.supply
        || state.supply.used.includes('remove') || state.gold < SUPPLY_RULES.removePrice
        || !card || !canRemoveCard(card)) return
      state.supply.used.push('remove')
      state.deck.splice(action.index, 1)
      state.lastMessage = `已从牌组移除「${cardDefinition(card).name}」。`
      return [{ type: 'earnGold', amount: -SUPPLY_RULES.removePrice }]
    }
    case 'upgradeCard': {
      const card = state.deck[action.index]
      if (state.phase !== 'supply' || state.supply?.id !== 'station' || state.supply.restChoice !== null
        || !card || !canUpgradeCard(card)) return
      const upgraded = { id: cardCopy(card).id, upgraded: true }
      state.deck[action.index] = upgraded
      state.supply.restChoice = 'upgrade'
      state.lastMessage = `已补全拼图，「${cardDefinition(upgraded).name}」已纳入牌组。`
      return
    }
    case 'leaveSupply':
      if (state.phase === 'supply') return [{ type: 'completeNode' }]
      return
    case 'completeNode':
      finishNode(state)
      return
    case 'earnGold':
      state.gold += action.amount
      return
    case 'earnRelic': {
      const candidates = availableRelics(state)
      if (candidates.length === 0) return
      const [roll, next] = randomFloat(state.rng)
      state.rng = next
      const id = candidates[Math.floor(roll * candidates.length)]!
      state.relics = [...state.relics, { id, spent: false }]
      state.lastMessage += `获得遗物「${RELICS[id].name}」。`
      return
    }
    case 'healRun':
      state.hp = Math.min(state.maxHp, state.hp + action.amount)
      return
    case 'damageRun':
      state.hp = Math.max(0, state.hp - action.amount)
      checkRunDefeat(state)
      return
    case 'revivalRun':
      state.ghosts.forEach(ghost => { ghost.revival = Math.max(0, Math.min(100, ghost.revival + action.amount)) })
      checkRunDefeat(state)
      return
    case 'highestRevivalRun': {
      const highest = highestRevival(state.ghosts)
      if (!highest) return
      highest.revival = Math.min(100, Math.max(0, highest.revival + action.amount))
      checkRunDefeat(state)
      return
    }
    case 'addCard':
      state.deck.push(action.id)
      return
    case 'goSolo':
      if (state.ghosts.length !== 1 || state.solo) return
      state.solo = true
      return [{ type: 'addCard', id: 'seal' }]
    case 'bindGhost':
      if (state.ghosts.length !== 1 || state.solo) return
      state.ghosts.push({ id: action.id, revival: BIND_REVIVAL })
      state.lastMessage += `解锁「${PUZZLES[action.id].name}」，已加入 3 张专属牌。`
      return PUZZLES[action.id].cards.map(id => ({ type: 'addCard', id }))
  }
}

const runQueue = new ActionQueue<RunState, RunAction>({
  reduce: reduceRun,
  isTerminal: state => state.phase === 'ending',
  onLimit(state) {
    state.lastMessage = '流程动作超过安全上限，剩余动作已中止。'
  },
})

export function applyRunCommand(previous: RunState, action: RunCommand): RunState {
  if (previous.phase === 'ending') return previous
  const next = copyRun(previous)
  runQueue.execute(next, [action])
  return next
}

export function getActiveNode(state: Readonly<RunState>): MapNode | undefined {
  return findNode(state.map, state.activeNodeId)
}
