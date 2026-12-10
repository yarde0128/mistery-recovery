import { CARDS } from '../data/cards'
import { ENEMIES } from '../data/enemies'
import {
  BALANCE_RELIEF, BALANCE_THRESHOLD, GHOSTS, IMBALANCE_PENALTY, IMBALANCE_THRESHOLD,
} from '../data/ghosts'
import { ActionQueue, MAX_ACTIONS_PER_QUEUE, MAX_TRIGGER_DEPTH } from './actions'
import { isStunned } from './battle-state'
import { battleInterceptors } from './interceptors'
import { shuffle } from './rng'
import type { BattleAction, BattleState, CardId, CardInstance, EnemyId, GhostState, Intent } from './types'

export const AP_PER_TURN = 3
export const DRAW_PER_TURN = 5
export const STARTING_MAX_HP = 40

export { isStunned } from './battle-state'

interface BattleSetup {
  seed: number
  enemy: EnemyId
  deck: readonly CardId[]
  hp?: number
  maxHp?: number
  ghosts?: readonly GhostState[]
}

function copyBattle(state: BattleState): BattleState {
  return {
    ...state,
    player: { ...state.player, ghosts: state.player.ghosts.map(ghost => ({ ...ghost })) },
    enemy: { ...state.enemy, rules: state.enemy.rules.map(rule => ({ ...rule })) },
    drawPile: [...state.drawPile],
    hand: [...state.hand],
    discardPile: [...state.discardPile],
    exhaustPile: [...state.exhaustPile],
    plays: { ...state.plays },
    battleLog: [...state.battleLog],
  }
}

function instantiate(state: BattleState, id: CardId): CardInstance {
  const instanceId = `${state.seed.toString(36)}:${state.nextCardNumber}`
  state.nextCardNumber += 1
  return { id, instanceId }
}

export function getIntent(state: Readonly<BattleState>): Intent {
  const intents = ENEMIES[state.enemy.id].intents
  const index = Math.max(0, state.turn - 1) % intents.length
  return intents[index]!
}

export function getPlayRestriction(state: Readonly<BattleState>, instance: CardInstance): string | null {
  const card = CARDS[instance.id]
  if (state.status !== 'active') return '战斗已经结束'
  if (card.cost === null) return '侵蚀牌无法主动打出'
  if (card.id === 'bag' && !isStunned(state)) return '压制未满，无法关押'
  const ghost = card.requiresGhost ?? card.revival?.id
  if (ghost && !state.player.ghosts.some(current => current.id === ghost)) return '尚未驾驭对应厉鬼'
  if (state.player.ap < card.cost) return '行动点不足'
  return null
}

function checkDefeat(state: BattleState): void {
  const revived = state.player.ghosts.find(ghost => ghost.revival >= 100)
  if (revived) {
    state.status = 'lost'
    state.defeat = 'revival'
    state.battleLog.push(`${GHOSTS[revived.id].name}达到 100% 复苏，驾驭失效。`)
  } else if (state.player.hp <= 0) {
    state.status = 'lost'
    state.defeat = 'injury'
    state.battleLog.push('肉体生命归零，死于灵异袭击。')
  }
}

function drawCards(state: BattleState, action: Extract<BattleAction, { type: 'draw' }>): BattleAction[] {
  let drawn = 0
  for (let index = 0; index < action.count; index += 1) {
    if (state.drawPile.length === 0) {
      const eligible = state.discardPile.filter(card => card.instanceId !== action.excludeInstanceId)
      if (eligible.length === 0) break
      state.discardPile = state.discardPile.filter(card => card.instanceId === action.excludeInstanceId)
      const [pile, nextRng] = shuffle(eligible, state.rng)
      state.drawPile = pile
      state.rng = nextRng
      state.battleLog.push('弃牌堆已洗入抽牌堆。')
    }
    const card = state.drawPile.pop()
    if (!card) break
    state.hand.push(card)
    drawn += 1
  }
  state.battleLog.push(drawn > 0 ? `抽取 ${drawn} 张牌。` : '当前没有可抽取的牌。')
  return action.extra && drawn > 0 ? [{ type: 'extraDraw' }] : []
}

function playCard(state: BattleState, instanceId: string): BattleAction[] {
  const index = state.hand.findIndex(card => card.instanceId === instanceId)
  const instance = state.hand[index]
  if (!instance) return []
  const card = CARDS[instance.id]
  const restriction = getPlayRestriction(state, instance)
  if (restriction || card.cost === null) {
    state.battleLog.push(`「${card.name}」：${restriction ?? '无法打出'}。`)
    return []
  }

  state.player.ap -= card.cost
  state.hand.splice(index, 1)
  const destination = card.trait === 'exhaust' ? state.exhaustPile : state.discardPile
  destination.push(instance)
  if (!card.quiet) state.plays.conspicuous += 1
  if (card.kind === 'SUPERNATURAL') state.plays.supernatural += 1
  state.battleLog.push(`打出「${card.name}」〔${card.cost} AP〕${card.trait === 'exhaust' ? '，本场消耗' : ''}。`)

  const effects: BattleAction[] = []
  if (card.revival) {
    effects.push({
      type: 'changeRevival',
      changes: [{ id: card.revival.id, delta: card.revival.amount }],
      source: card.name,
    })
  }
  effects.push({ type: 'cardPlayed', card: instance })
  return effects
}

function applyRevival(state: BattleState, action: Extract<BattleAction, { type: 'changeRevival' }>): void {
  const results: string[] = []
  for (const change of action.changes) {
    const ghost = state.player.ghosts.find(current => current.id === change.id)
    if (!ghost) continue
    const previous = ghost.revival
    ghost.revival = Math.min(100, Math.max(0, ghost.revival + change.delta))
    results.push(`${GHOSTS[ghost.id].name} ${previous}% → ${ghost.revival}%`)
  }
  if (results.length) state.battleLog.push(`${action.source}：${results.join('，')}。`)
  checkDefeat(state)
}

function balanceGhosts(state: BattleState, equalize: boolean): BattleAction[] {
  const [first, second] = state.player.ghosts
  if (!first || !second) return []
  const difference = Math.abs(first.revival - second.revival)
  if (equalize || difference <= BALANCE_THRESHOLD) {
    const average = Math.floor((first.revival + second.revival) / 2)
    const changes = [first, second].map(ghost => ({
      id: ghost.id,
      delta: equalize ? average - 5 - ghost.revival : -BALANCE_RELIEF,
    }))
    return [{ type: 'changeRevival', changes, source: equalize ? '灵异平衡' : '灵异互制' }]
  }
  if (difference >= IMBALANCE_THRESHOLD) {
    const greatest = first.revival > second.revival ? first : second
    return [{
      type: 'changeRevival', changes: [{ id: greatest.id, delta: IMBALANCE_PENALTY }], source: '拼图失衡',
    }]
  }
  return []
}

function revealRule(state: BattleState, trigger?: Extract<BattleAction, { type: 'triggerRule' }>): void {
  const rule = trigger
    ? state.enemy.rules.find(entry => entry.id === trigger.id)
    : state.enemy.rules.find(entry => !entry.revealed)
  if (!rule) {
    if (!trigger) state.battleLog.push('本次遭遇的杀人规律已全部揭示。')
    return
  }
  const definition = ENEMIES[state.enemy.id].rules.find(entry => entry.id === rule.id)
  if (!definition) return
  const wasRevealed = rule.revealed
  rule.revealed = true
  if (trigger) state.battleLog.push(`触发规律「${definition.name}」。`)
  if (!wasRevealed) state.battleLog.push(`显露「${definition.name}」：${definition.description}`)
}

function reduceBattle(state: BattleState, action: BattleAction): readonly BattleAction[] | void {
  switch (action.type) {
    case 'setup': {
      const deck = action.deck.map(id => instantiate(state, id))
      const [pile, nextRng] = shuffle(deck, state.rng)
      state.drawPile = pile
      state.rng = nextRng
      state.battleLog.push(`遭遇「${ENEMIES[state.enemy.id].name}」。`)
      checkDefeat(state)
      return [{ type: 'startTurn' }]
    }
    case 'startTurn':
      state.turn += 1
      state.player.ap = AP_PER_TURN
      state.player.block = 0
      state.plays = { conspicuous: 0, supernatural: 0 }
      state.battleLog.push(`第 ${state.turn} 回合开始，行动点恢复至 ${AP_PER_TURN}。`)
      return [{ type: 'draw', count: DRAW_PER_TURN }]
    case 'playCard':
      return playCard(state, action.instanceId)
    case 'cardPlayed':
      return [{ type: 'resolveCard', card: action.card }]
    case 'resolveCard':
      return CARDS[action.card.id].effect(state).map(effect => effect.type === 'draw'
        ? { ...effect, excludeInstanceId: action.card.instanceId }
        : effect)
    case 'draw':
      return drawCards(state, action)
    case 'extraDraw':
    case 'afterEnemyIntent':
      return
    case 'endTurn':
      state.battleLog.push(`第 ${state.turn} 回合结算。`)
      return [
        { type: 'corruptHand' }, { type: 'enemyIntent' }, { type: 'afterEnemyIntent' },
        { type: 'balanceGhosts' }, { type: 'discardHand' }, { type: 'changeDomain', delta: -1 },
        { type: 'startTurn' },
      ]
    case 'corruptHand':
      return state.hand.filter(card => card.id === 'corruption')
        .map(card => ({ type: 'resolveCurse', instanceId: card.instanceId }))
    case 'resolveCurse': {
      const cardIndex = state.hand.findIndex(card => card.instanceId === action.instanceId)
      const card = state.hand[cardIndex]
      if (card?.id !== 'corruption') return
      state.hand.splice(cardIndex, 1)
      state.exhaustPile.push(card)
      state.battleLog.push('手中的「灵异侵蚀」发作，随后消耗。')
      return [{ type: 'increaseHighestRevival', amount: 6, source: '灵异侵蚀' }]
    }
    case 'addCorruption':
      state.discardPile.push(instantiate(state, 'corruption'))
      state.generatedCorruptions += 1
      state.battleLog.push('1 张「灵异侵蚀」进入弃牌堆。')
      return
    case 'discardHand':
      state.discardPile.push(...state.hand.filter(card => CARDS[card.id].trait !== 'retain'))
      state.hand = state.hand.filter(card => CARDS[card.id].trait === 'retain')
      return
    case 'changeRevival':
      applyRevival(state, action)
      return
    case 'increaseHighestRevival': {
      const highest = state.player.ghosts.reduce<GhostState | undefined>(
        (best, ghost) => !best || ghost.revival > best.revival ? ghost : best, undefined,
      )
      if (highest) {
        return [{
          type: 'changeRevival', changes: [{ id: highest.id, delta: action.amount }], source: action.source,
        }]
      }
      return
    }
    case 'balanceGhosts':
      return balanceGhosts(state, false)
    case 'equalizeGhosts':
      return balanceGhosts(state, true)
    case 'changeBlock':
      state.player.block = Math.max(0, state.player.block + action.delta)
      if (action.delta > 0) state.battleLog.push(`获得 ${action.delta} 点常规防御。`)
      return
    case 'changeDomain': {
      const previous = state.player.domainLevel
      state.player.domainLevel = Math.max(0, previous + action.delta)
      if (previous !== state.player.domainLevel) state.battleLog.push(`鬼域层数 ${previous} → ${state.player.domainLevel}。`)
      return
    }
    case 'adjustProtection':
      state.player[action.protection] = Math.max(0, state.player[action.protection] + action.delta)
      if (action.delta > 0) {
        const name = action.protection === 'candle' ? '烛火庇护' : '替死娃娃'
        state.battleLog.push(`获得 ${action.delta} 层「${name}」。`)
      }
      return
    case 'suppress': {
      const previous = state.enemy.suppression
      state.enemy.suppression = Math.min(state.enemy.maxSuppression, Math.max(0, previous + action.amount))
      if (previous !== state.enemy.suppression) {
        state.battleLog.push(`压制 ${previous} → ${state.enemy.suppression} / ${state.enemy.maxSuppression}。`)
        if (isStunned(state)) state.battleLog.push('厉鬼短暂死机，黄金裹尸袋可完成关押。')
      }
      return
    }
    case 'revealRule':
      revealRule(state)
      return
    case 'triggerRule':
      revealRule(state, action)
      return action.effects
    case 'enemyIntent': {
      if (isStunned(state)) {
        state.battleLog.push('厉鬼短暂死机，常规袭击取消。')
        return
      }
      const intent = getIntent(state)
      state.battleLog.push(`敌方意图「${intent.name}」：${intent.level} 层，${intent.damage} 伤害。`)
      return [{ type: 'attack', level: intent.level, damage: intent.damage, source: intent.name }]
    }
    case 'attack':
      return [{ type: 'damageHp', amount: action.damage, source: action.source }]
    case 'damageHp':
      state.player.hp = Math.max(0, state.player.hp - action.amount)
      state.battleLog.push(`「${action.source}」造成 ${action.amount} 点伤害，剩余 ${state.player.hp} HP。`)
      checkDefeat(state)
      return
    case 'restoreHp':
      state.player.hp = Math.min(state.player.maxHp, action.amount)
      return
    case 'contain':
      if (isStunned(state)) {
        state.status = 'won'
        state.battleLog.push(`黄金封口。「${ENEMIES[state.enemy.id].name}」已关押。`)
      }
      return
    case 'log':
      state.battleLog.push(action.text)
  }
}

function settle(state: BattleState, action: BattleAction): void {
  const queue = new ActionQueue<BattleState, BattleAction>({
    reduce: reduceBattle,
    rules: battleInterceptors(ENEMIES[state.enemy.id]),
    isTerminal: draft => draft.status !== 'active',
    onLimit(draft, limit) {
      draft.guardTriggered = true
      const detail = limit === 'depth' ? `触发深度 ${MAX_TRIGGER_DEPTH}` : `动作数量 ${MAX_ACTIONS_PER_QUEUE}`
      draft.battleLog.push(`队列保护：达到${detail}上限，剩余动作已安全中止。`)
    },
  })
  queue.execute(state, [action])
}

export function createBattle(setup: BattleSetup): BattleState {
  const enemy = ENEMIES[setup.enemy]
  const seed = setup.seed >>> 0
  const maxHp = setup.maxHp ?? STARTING_MAX_HP
  const state: BattleState = {
    seed, rng: seed, nextCardNumber: 1, turn: 0, status: 'active', defeat: null,
    player: {
      maxHp, hp: Math.min(maxHp, setup.hp ?? maxHp), ap: 0, block: 0, domainLevel: 0,
      ghosts: (setup.ghosts ?? [{ id: 'eye', revival: 0 }]).map(ghost => ({ ...ghost })),
      candle: 0, puppet: 0,
    },
    enemy: {
      id: enemy.id, suppression: 0, maxSuppression: enemy.maxSuppression,
      rules: enemy.rules.map(rule => ({ id: rule.id, revealed: false })),
    },
    drawPile: [], hand: [], discardPile: [], exhaustPile: [],
    plays: { conspicuous: 0, supernatural: 0 }, battleLog: [],
    generatedCorruptions: 0, guardTriggered: false,
  }
  settle(state, { type: 'setup', deck: setup.deck })
  return state
}

export function applyBattleAction(previous: BattleState, action: BattleAction): BattleState {
  if (previous.status !== 'active') return previous
  const next = copyBattle(previous)
  settle(next, action)
  return next
}

interface IncomingIntentPreview {
  damage: number
  blocked: number
  defense: 'inactive' | 'stunned' | 'domain' | 'candle' | 'puppet' | null
}

export function previewIncomingIntent(state: BattleState): IncomingIntentPreview {
  if (state.status !== 'active') return { damage: 0, blocked: 0, defense: 'inactive' }
  if (isStunned(state)) return { damage: 0, blocked: 0, defense: 'stunned' }

  const before = state.player
  const { player: after } = applyBattleAction(state, { type: 'enemyIntent' })
  const blocked = before.block - after.block
  if (after.candle < before.candle) return { damage: 0, blocked, defense: 'candle' }
  if (after.puppet < before.puppet) {
    return { damage: Math.max(0, before.hp - after.hp), blocked, defense: 'puppet' }
  }
  if (blocked === 0 && after.hp === before.hp) return { damage: 0, blocked, defense: 'domain' }
  return { damage: getIntent(state).damage - blocked, blocked, defense: null }
}
