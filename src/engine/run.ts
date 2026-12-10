import { CARDS, REWARD_POOL, SHADOW_CARDS, SHOP_POOL, STARTER_DECK } from '../data/cards'
import { ENEMIES } from '../data/enemies'
import { EVENTS, SUPPLY_RULES } from '../data/events'
import { ActionQueue } from './actions'
import { applyBattleAction, createBattle, STARTING_MAX_HP } from './battle'
import { availableNodes, findNode, generateMap, MAP_DEPTH } from './map'
import { randomFloat, shuffle } from './rng'
import type { CardId, MapNode, RunAction, RunCommand, RunState, SupplyId, SupplyState } from './types'

export function createRun(seed: number): RunState {
  const normalized = seed >>> 0
  return {
    seed: normalized, rng: normalized, phase: 'map', map: generateMap(normalized),
    completed: [], activeNodeId: null, hp: STARTING_MAX_HP, maxHp: STARTING_MAX_HP, gold: 8,
    deck: [...STARTER_DECK], ghosts: [{ id: 'eye', revival: 0 }], battle: null,
    supply: null, rewards: [], ending: null, lastMessage: '',
  }
}

function copyRun(state: RunState): RunState {
  return {
    ...state,
    completed: [...state.completed],
    deck: [...state.deck],
    ghosts: state.ghosts.map(ghost => ({ ...ghost })),
    supply: state.supply && {
      ...state.supply,
      offers: state.supply.offers.map(offer => ({ ...offer })),
      used: [...state.supply.used],
    },
    rewards: [...state.rewards],
  }
}

function randomCards(state: RunState, pool: readonly CardId[], count: number): CardId[] {
  const candidates = pool.filter(id => {
    const ghost = CARDS[id].requiresGhost ?? CARDS[id].revival?.id
    return !ghost || state.ghosts.some(current => current.id === ghost)
  })
  const [ordered, nextRng] = shuffle(candidates, state.rng)
  state.rng = nextRng
  return ordered.slice(0, count)
}

function openSupply(state: RunState, id: SupplyId): SupplyState {
  const pool = id === 'cache' ? SHOP_POOL.filter(card => card !== 'headless' && card !== 'balance') : SHOP_POOL
  const offers = randomCards(state, pool, 3).map(card => ({
    id: card,
    price: card === 'cleaver' ? 19 : card === 'puppet' ? 16 : card === 'bullet' ? 10 : 13,
    bought: false,
  }))
  return { id, offers, used: [] }
}

function enterNode(state: RunState, id: string): void {
  if (!availableNodes(state).includes(id)) return
  const node = findNode(state.map, id)
  if (!node) return
  state.activeNodeId = node.id
  state.lastMessage = ''
  if (node.kind === 'battle') {
    const [value, nextRng] = randomFloat(state.rng)
    state.rng = nextRng
    state.battle = createBattle({
      seed: Math.floor(value * 4294967296), enemy: node.enemy,
      hp: state.hp, maxHp: state.maxHp, ghosts: state.ghosts, deck: state.deck,
    })
    state.phase = 'battle'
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
  return [{ type: 'earnGold', amount: gold }]
}

function useSupply(state: RunState, service: Extract<RunAction, { type: 'useSupply' }>['service']): RunAction[] {
  const supply = state.supply
  if (state.phase !== 'supply' || !supply || supply.used.includes(service)) return []
  if (service === 'cache' && supply.id === 'cache') {
    supply.used.push(service)
    state.lastMessage = `已领取 ${SUPPLY_RULES.cacheGold} 黄金。`
    return [{ type: 'earnGold', amount: SUPPLY_RULES.cacheGold }]
  }
  if (service === 'rest' && supply.id === 'station') {
    supply.used.push(service)
    state.lastMessage = '已完成休整，肉体与复苏状态已更新。'
    return [
      { type: 'healRun', amount: SUPPLY_RULES.restHp },
      { type: 'revivalRun', amount: -SUPPLY_RULES.restRevival },
    ]
  }
  const curse = state.deck.indexOf('corruption')
  if (service === 'purge' && supply.id === 'station' && curse >= 0 && state.gold >= SUPPLY_RULES.purgePrice) {
    supply.used.push(service)
    state.deck.splice(curse, 1)
    state.lastMessage = '已移除 1 张灵异侵蚀。'
    return [{ type: 'earnGold', amount: -SUPPLY_RULES.purgePrice }]
  }
  return []
}

function reduceRun(state: RunState, action: RunAction): readonly RunAction[] | void {
  switch (action.type) {
    case 'enterNode':
      enterNode(state, action.id)
      return
    case 'battleAction':
      if (state.phase === 'battle' && state.battle) {
        state.battle = applyBattleAction(state.battle, action.action)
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
    case 'buyCard': {
      const offer = state.supply?.offers.find(entry => entry.id === action.id)
      if (state.phase !== 'supply' || !offer || offer.bought || state.gold < offer.price) return
      offer.bought = true
      state.lastMessage = `已购入「${CARDS[action.id].name}」。`
      return [{ type: 'earnGold', amount: -offer.price }, { type: 'addCard', id: action.id }]
    }
    case 'useSupply':
      return useSupply(state, action.service)
    case 'leaveSupply':
      if (state.phase === 'supply') return [{ type: 'completeNode' }]
      return
    case 'completeNode':
      finishNode(state)
      return
    case 'earnGold':
      state.gold += action.amount
      return
    case 'healRun':
      state.hp = Math.min(state.maxHp, state.hp + action.amount)
      return
    case 'revivalRun':
      state.ghosts.forEach(ghost => { ghost.revival = Math.max(0, Math.min(100, ghost.revival + action.amount)) })
      if (state.ghosts.some(ghost => ghost.revival >= 100)) {
        state.phase = 'ending'
        state.ending = { won: false, reason: 'revival' }
      }
      return
    case 'addCard':
      state.deck.push(action.id)
      return
    case 'bindShadow':
      if (state.ghosts.some(ghost => ghost.id === 'shadow')) return
      state.ghosts.push({ id: 'shadow', revival: 12 })
      return SHADOW_CARDS.map(id => ({ type: 'addCard', id }))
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
