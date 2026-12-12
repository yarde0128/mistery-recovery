import { CARDS, canUseCard, cardCopy, cardDefinition } from '../data/cards'
import { ENEMIES, STARVING_GROWTH_PERIOD, STARVING_RETREAT } from '../data/enemies'
import {
  BALANCE_RELIEF, BALANCE_THRESHOLD, GHOSTS, IMBALANCE_PENALTY, IMBALANCE_THRESHOLD,
} from '../data/ghosts'
import { MUSIC_BOX_TURNS, PORCELAIN_REVIVAL, RELICS } from '../data/relics'
import { ActionQueue, MAX_ACTIONS_PER_QUEUE, MAX_TRIGGER_DEPTH } from './actions'
import { defeatCause, hasRelic, highestRevival, isStunned } from './battle-state'
import { battleInterceptors } from './interceptors'
import { castBonuses, detox, lockCard, settleBinding } from './puzzles'
import { randomFloat, shuffle } from './rng'
import type {
  BattleAction, BattleState, CardInstance, DamageDefense, DeckCard, Defeat, EnemyId, EnemyPhase,
  GhostId, GhostState, Intent, RelicId, RelicState, RuleId,
} from './types'

export const AP_PER_TURN = 3
export const DRAW_PER_TURN = 5
export const STARTING_MAX_HP = 40

export { isStunned } from './battle-state'

interface BattleSetup {
  seed: number
  enemy: EnemyId
  deck: readonly DeckCard[]
  hp?: number
  maxHp?: number
  ghosts?: readonly GhostState[]
  relics?: readonly RelicState[]
  wardrobeDebt?: boolean
  solo?: boolean
}

const NO_PLAYS: BattleState['plays'] = { conspicuous: 0, supernatural: 0, count: 0, lastKind: null }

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
    locked: [...state.locked], castThisTurn: [...state.castThisTurn],
    tainted: [...state.tainted], surged: [...state.surged],
    relics: state.relics.map(relic => ({ ...relic })),
    battleLog: [...state.battleLog],
  }
}

function instantiate(state: BattleState, card: DeckCard): CardInstance {
  const instanceId = `${state.seed.toString(36)}:${state.nextCardNumber}`
  state.nextCardNumber += 1
  return { ...cardCopy(card), instanceId }
}

export function getIntent(state: Readonly<BattleState>): Intent {
  const { intents, phaseIntents } = ENEMIES[state.enemy.id]
  if (phaseIntents && state.enemy.phase) return phaseIntents[state.enemy.phase]
  const index = Math.max(0, state.turn - 1) % intents.length
  return intents[index]!
}

export function getPlayRestriction(state: Readonly<BattleState>, instance: CardInstance): string | null {
  const card = cardDefinition(instance)
  if (state.status !== 'active') return '战斗已经结束'
  if (state.parchmentPending) return '先选定人皮纸上的牌'
  if (card.cost === null) return '侵蚀牌无法主动打出'
  if (card.id === 'bag' && !isStunned(state)) return '压制未满，无法关押'
  if (state.locked.includes(instance.instanceId)) return '鬼手锁定至回合末'
  if (!canUseCard(card, state.player.ghosts)) return card.requiresPair ? '需要驾驭双鬼' : '尚未驾驭对应厉鬼'
  if (state.player.ap < card.cost) return '行动点不足'
  return null
}

function checkDefeat(state: BattleState, source: string): BattleAction[] {
  const cause = defeatCause(state.player.hp, state.player.ghosts)
  return cause ? [{ type: 'defeat', cause, source }] : []
}

export function getRelicRestriction(state: Readonly<BattleState>, id: RelicId): string | null {
  if (state.status !== 'active') return '战斗已经结束'
  const relic = state.relics.find(owned => owned.id === id)
  if (!relic) return '未持有这件遗物'
  const activation = RELICS[id].activate
  if (!activation) return '被动遗物'
  if (relic.spent) return '本场已发动'
  if (state.parchmentPending) return '先选定人皮纸上的牌'
  return activation.restriction?.(state) ?? null
}

export function parchmentChoices(state: Readonly<BattleState>): readonly CardInstance[] {
  return state.parchmentPending ? state.drawPile.slice(-3).reverse() : []
}

function chooseParchment(state: BattleState, instanceId: string): void {
  if (!parchmentChoices(state).some(card => card.instanceId === instanceId)) return
  const index = state.drawPile.findIndex(card => card.instanceId === instanceId)
  const [card] = state.drawPile.splice(index, 1)
  if (!card) return
  state.hand.push(card)
  state.parchmentPending = false
  state.battleLog.push(`人皮纸选取「${cardDefinition(card).name}」，其余牌按原序留在堆顶。`)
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
  const card = cardDefinition(instance)
  const restriction = getPlayRestriction(state, instance)
  if (restriction || card.cost === null) {
    state.battleLog.push(`「${card.name}」：${restriction ?? '无法打出'}。`)
    return []
  }

  state.player.ap -= card.cost
  state.hand.splice(index, 1)
  const destination = card.trait === 'exhaust' ? state.exhaustPile : state.discardPile
  destination.push(instance)
  state.plays.count += 1
  state.plays.lastKind = card.kind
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

function applyRevival(state: BattleState, action: Extract<BattleAction, { type: 'changeRevival' }>): BattleAction[] {
  const results: string[] = []
  for (const change of action.changes) {
    const ghost = state.player.ghosts.find(current => current.id === change.id)
    if (!ghost) continue
    const previous = ghost.revival
    ghost.revival = Math.min(100, Math.max(0, ghost.revival + change.delta))
    results.push(`${GHOSTS[ghost.id].name} ${previous}% → ${ghost.revival}%`)
  }
  if (results.length) state.battleLog.push(`${action.source}：${results.join('，')}。`)
  return checkDefeat(state, action.source)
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
      return [...checkDefeat(state, '战斗开局'), { type: 'battleOpened' }, { type: 'startTurn' }]
    }
    case 'battleOpened':
      return
    case 'startTurn':
      state.turn += 1
      state.player.ap = AP_PER_TURN
      state.player.block = 0
      state.previousTurnLastKind = state.plays.lastKind
      state.plays = { ...NO_PLAYS }
      state.castThisTurn = []
      state.itemPlayed = false
      state.locked = []
      state.battleLog.push(`第 ${state.turn} 回合开始，行动点恢复至 ${AP_PER_TURN}。`)
      return [{ type: 'draw', count: DRAW_PER_TURN }]
    case 'playCard':
      return playCard(state, action.instanceId)
    case 'cardPlayed':
      return [{ type: 'castBonuses', card: action.card }, { type: 'resolveCard', card: action.card }]
    case 'castBonuses':
      return castBonuses(state, action.card)
    case 'resolveCard':
      return cardDefinition(action.card).effect(state).map(effect => effect.type === 'draw'
        ? { ...effect, excludeInstanceId: action.card.instanceId }
        : effect)
    case 'draw':
      return drawCards(state, action)
    case 'extraDraw':
    case 'afterEnemyIntent':
    case 'pollutionSpent':
      return
    case 'endTurn':
      state.battleLog.push(`第 ${state.turn} 回合结算。`)
      return [
        { type: 'corruptHand' }, { type: 'enemyIntent' }, { type: 'afterEnemyIntent' },
        { type: 'balanceGhosts' }, { type: 'discardHand' }, { type: 'changeDomain', delta: -1 },
        { type: 'tickMusicBox' }, { type: 'startTurn' },
      ]
    case 'corruptHand':
      return state.hand.filter(card => CARDS[card.id].pollutionRevival !== undefined)
        .map(card => ({ type: 'resolveCurse', instanceId: card.instanceId }))
    case 'resolveCurse': {
      const cardIndex = state.hand.findIndex(card => card.instanceId === action.instanceId)
      const card = state.hand[cardIndex]
      if (!card) return
      const definition = CARDS[card.id]
      const pollution = definition.pollutionRevival
      if (!pollution) return
      state.hand.splice(cardIndex, 1)
      state.exhaustPile.push(card)
      state.battleLog.push(`手中的「${definition.name}」发作，随后消耗。`)
      return [
        { type: 'increaseHighestRevival', amount: pollution.amount, source: definition.name },
        { type: 'pollutionSpent', id: pollution.id },
      ]
    }
    case 'addPollution': {
      state[action.into].push(instantiate(state, action.id))
      if (action.id === 'corruption') state.generatedCorruptions += 1
      else state.generatedAshes += 1
      const label = action.into === 'drawPile' ? '抽牌堆' : '弃牌堆'
      state.battleLog.push(`1 张「${CARDS[action.id].name}」进入${label}。`)
      return
    }
    case 'discardHand':
      state.discardPile.push(...state.hand.filter(card => CARDS[card.id].trait !== 'retain'))
      state.hand = state.hand.filter(card => CARDS[card.id].trait === 'retain')
      return
    case 'changeRevival':
      return applyRevival(state, action)
    case 'increaseHighestRevival': {
      const highest = highestRevival(state.player.ghosts)
      if (highest) {
        return [{
          type: 'changeRevival', changes: [{ id: highest.id, delta: action.amount }], source: action.source,
        }]
      }
      return
    }
    case 'randomRevival': {
      const ghosts = state.player.ghosts.filter(ghost => ghost.revival < 100)
      if (ghosts.length === 0) return
      const [roll, next] = randomFloat(state.rng)
      state.rng = next
      const ghost = ghosts[Math.floor(roll * ghosts.length)]!
      return [{ type: 'changeRevival', changes: [{ id: ghost.id, delta: action.amount }], source: action.source }]
    }
    case 'balanceGhosts':
      return balanceGhosts(state, false)
    case 'equalizeGhosts':
      return balanceGhosts(state, true)
    case 'changeBlock':
      state.player.block = Math.max(0, state.player.block + action.delta)
      if (action.delta > 0) state.battleLog.push(`获得 ${action.delta} 点常规防御。`)
      return
    case 'gainAp':
      state.player.ap += action.amount
      state.battleLog.push(`获得 ${action.amount} AP，本回合剩余 ${state.player.ap} AP。`)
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
    case 'addSeal':
      state.seals += action.amount
      state.battleLog.push(`获得 ${action.amount} 层封锁，剩余 ${state.seals} 层。`)
      return
    case 'bind':
      state.binding += action.amount
      state.battleLog.push(`积攒 ${action.amount} 点束缚，当前共 ${state.binding} 点。`)
      return
    case 'settleBinding':
      return settleBinding(state, false)
    case 'lockCard':
      return lockCard(state)
    case 'detox':
      return detox(state, action.amount)
    case 'revealRule':
      revealRule(state)
      return
    case 'triggerRule':
      revealRule(state, action)
      if (state.seals > 0) {
        state.seals -= 1
        state.battleLog.push(`封锁抵消了本次规律，剩余 ${state.seals} 层。`)
        return
      }
      return action.effects
    case 'enemyIntent': {
      if (state.binding) return [...settleBinding(state, true), { type: 'enemyIntent' }]
      if (isStunned(state)) {
        state.battleLog.push('厉鬼短暂死机，常规袭击取消。')
        return
      }
      const intent = getIntent(state)
      state.battleLog.push(`敌方意图「${intent.name}」：${intent.level} 层，${intent.damage} 伤害。`)
      return [{ type: 'attack', level: intent.level, damage: intent.damage, source: intent.name }]
    }
    case 'advanceEnemyPhase': {
      const phase = state.enemy.phase
      if (phase === undefined || phase === 4) return
      const next: EnemyPhase = phase === 1 ? 2 : phase === 2 ? 3 : 4
      state.enemy.phase = next
      state.battleLog.push(`${action.source}，饿死鬼进入第 ${next} 阶段。`)
      return
    }
    case 'attack':
      return [{ type: 'damageHp', amount: action.damage, source: action.source }]
    case 'damageHp':
      state.player.hp = Math.max(0, state.player.hp - action.amount)
      state.battleLog.push(`「${action.source}」造成 ${action.amount} 点伤害，剩余 ${state.player.hp} HP。`)
      return checkDefeat(state, action.source)
    case 'restoreHp':
      state.player.hp = Math.min(state.player.maxHp, action.amount)
      return
    case 'contain':
      if (isStunned(state)) {
        state.status = 'won'
        state.battleLog.push(`黄金封口。「${ENEMIES[state.enemy.id].name}」已关押。`)
      }
      return
    case 'defeat':
      state.status = 'lost'
      state.defeat = action.cause.reason
      if (action.cause.reason === 'revival') {
        state.battleLog.push(`${GHOSTS[action.cause.ghostId].name}达到 100% 复苏，驾驭失效。`)
      } else {
        state.player.hp = 0
        state.battleLog.push(`肉体生命归零，死于「${action.source}」。`)
      }
      return
    case 'saveWithPorcelain': {
      if (!hasRelic(state.relics, 'porcelain')) return
      state.relics = state.relics.filter(relic => relic.id !== 'porcelain')
      const cause = action.cause
      let outcome = '保留 1 HP'
      if (cause.reason === 'injury') state.player.hp = 1
      else {
        const ghost = state.player.ghosts.find(entry => entry.id === cause.ghostId)
        if (ghost) ghost.revival = PORCELAIN_REVIVAL
        outcome = `${GHOSTS[cause.ghostId].name}复苏降至 ${PORCELAIN_REVIVAL}%`
      }
      return [
        { type: 'log', text: `鬼瓷碎裂，${outcome}。`, defense: 'porcelain' },
        ...checkDefeat(state, '鬼瓷碎裂后的复苏'),
      ]
    }
    case 'activateRelic': {
      const relic = RELICS[action.id]
      if (!relic.activate || getRelicRestriction(state, action.id)) return
      return [{ type: 'spendRelic', id: action.id }, ...relic.activate.effects]
    }
    case 'spendRelic': {
      const relic = state.relics.find(owned => owned.id === action.id)
      if (!relic) return
      relic.spent = true
      state.battleLog.push(`发动遗物「${RELICS[action.id].name}」，本场已用。`)
      return
    }
    case 'peekParchment':
      state.parchmentPending = true
      state.battleLog.push('人皮纸翻开了抽牌堆顶，请选择一张。')
      return
    case 'chooseParchment':
      chooseParchment(state, action.instanceId)
      return
    case 'startMusicBox':
      state.musicBoxTurns = MUSIC_BOX_TURNS
      state.battleLog.push(`八音盒开启，余 ${MUSIC_BOX_TURNS} 回合庇护。`)
      return
    case 'tickMusicBox':
      if (state.musicBoxTurns === 0) return
      state.musicBoxTurns -= 1
      if (state.musicBoxTurns > 0) {
        state.battleLog.push(`八音盒庇护还剩 ${state.musicBoxTurns} 回合。`)
        return
      }
      state.battleLog.push('八音盒庇护归零，必死诅咒随即触发。')
      return [{ type: 'defeat', cause: { reason: 'injury' }, source: '八音盒诅咒' }]
    case 'setWardrobeDebt':
      state.wardrobeDebt = action.owed
      return
    case 'log':
      state.battleLog.push(action.text)
  }
}

function settle(
  state: BattleState, action: BattleAction,
  observe?: (action: BattleAction, state: Readonly<BattleState>) => void,
): void {
  const queue = new ActionQueue<BattleState, BattleAction>({
    reduce(draft, step) {
      const followups = reduceBattle(draft, step)
      observe?.(step, draft)
      return followups
    },
    rules: battleInterceptors(ENEMIES[state.enemy.id], state.relics),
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
      phase: enemy.phaseIntents ? 1 : undefined,
    },
    drawPile: [], hand: [], discardPile: [], exhaustPile: [],
    plays: { ...NO_PLAYS }, previousTurnLastKind: null,
    solo: setup.solo ?? false, seals: 0, binding: 0, locked: [],
    castThisTurn: [], itemPlayed: false, tainted: [], surged: [], battleLog: [],
    relics: (setup.relics ?? []).map(relic => ({ id: relic.id, spent: false })),
    wardrobeDebt: setup.wardrobeDebt ?? false, musicBoxTurns: 0, parchmentPending: false,
    generatedCorruptions: 0, generatedAshes: 0, guardTriggered: false,
  }
  settle(state, { type: 'setup', deck: setup.deck })
  return state
}

export function applyBattleAction(previous: BattleState, action: BattleAction): BattleState {
  if (previous.status !== 'active' || (previous.parchmentPending && action.type === 'endTurn')) return previous
  const next = copyBattle(previous)
  settle(next, action)
  return next
}

interface IncomingIntentPreview {
  damage: number
  blocked: number
  defense: 'inactive' | 'stunned' | DamageDefense | null
}

function simulateSettlement(state: BattleState, action: BattleAction) {
  const after = copyBattle(state)
  const knownRules = new Set<RuleId>()
  const peaks = new Map(state.player.ghosts.map(ghost => [ghost.id, ghost.revival]))
  const defenses: DamageDefense[] = []
  settle(after, action, (step, draft) => {
    if (step.type === 'triggerRule' && state.enemy.rules.some(rule => rule.id === step.id && rule.revealed)) {
      knownRules.add(step.id)
    }
    if (step.type === 'changeRevival') {
      draft.player.ghosts.forEach(ghost => {
        if (ghost.revival > (peaks.get(ghost.id) ?? 0)) peaks.set(ghost.id, ghost.revival)
      })
    }
    if (step.type === 'log' && step.defense) defenses.push(step.defense)
  })
  return {
    after, knownRules: [...knownRules], peaks, defense: defenses.at(-1) ?? null,
    hpLoss: Math.max(0, state.player.hp - after.player.hp),
    porcelainShatters: hasRelic(state.relics, 'porcelain') && !hasRelic(after.relics, 'porcelain'),
  }
}

export function previewIncomingIntent(state: BattleState): IncomingIntentPreview {
  if (state.status !== 'active') return { damage: 0, blocked: 0, defense: 'inactive' }
  if (isStunned(state) && !state.binding) return { damage: 0, blocked: 0, defense: 'stunned' }

  const { after, defense, hpLoss } = simulateSettlement(state, { type: 'enemyIntent' })
  return { damage: hpLoss, blocked: state.player.block - after.player.block, defense: isStunned(after) ? 'stunned' : defense }
}

export interface PlayPreview {
  suppression: number
  seals: number
  binding: number
  lockedCard?: CardInstance['id']
  newPollution: number
  hpLoss: number
  defense: DamageDefense | null
  defeat: Defeat | null
  knownRules: readonly RuleId[]
  porcelainShatters: boolean
  revival: readonly { ghostId: GhostId; initial: number; peak: number; final: number }[]
}

export function previewCardPlay(state: BattleState, instance: CardInstance): PlayPreview | null {
  if (getPlayRestriction(state, instance) || !state.hand.some(card => card.instanceId === instance.instanceId)) return null
  const { after, knownRules, peaks, defense, hpLoss, porcelainShatters } =
    simulateSettlement(state, { type: 'playCard', instanceId: instance.instanceId })
  const revival = state.player.ghosts.flatMap(ghost => {
    const peak = peaks.get(ghost.id) ?? ghost.revival
    const final = after.player.ghosts.find(entry => entry.id === ghost.id)?.revival ?? ghost.revival
    return peak > ghost.revival ? [{ ghostId: ghost.id, initial: ghost.revival, peak, final }] : []
  })
  return {
    hpLoss, defense, defeat: after.defeat, knownRules, porcelainShatters, revival,
    suppression: after.enemy.suppression - state.enemy.suppression,
    seals: after.seals - state.seals, binding: after.binding - state.binding,
    newPollution: after.generatedCorruptions - state.generatedCorruptions,
    lockedCard: after.hand.find(card => after.locked.includes(card.instanceId) && !state.locked.includes(card.instanceId))?.id,
  }
}

export function previewTurnEnd(state: BattleState) {
  if (state.status !== 'active' || state.parchmentPending) return null
  const { after, knownRules, hpLoss, porcelainShatters } = simulateSettlement(state, { type: 'endTurn' })
  return { phase: after.enemy.phase, hpLoss, defeat: after.defeat, knownRules, porcelainShatters }
}

export function getEnemyPhaseDetails(state: Readonly<BattleState>) {
  const phase = state.enemy.phase
  if (phase === undefined) return null
  return {
    phase,
    roundsUntilGrowth: phase < 4 ? STARVING_GROWTH_PERIOD - (Math.max(0, state.turn - 1) % STARVING_GROWTH_PERIOD) : null,
    retreat: phase === 4 ? STARVING_RETREAT : 0,
  }
}
