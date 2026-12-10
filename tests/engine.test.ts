import { describe, expect, it } from 'vitest'
import { CARDS, STARTER_DECK } from '../src/data/cards'
import { ActionQueue, MAX_ACTIONS_PER_QUEUE, MAX_TRIGGER_DEPTH } from '../src/engine/actions'
import { applyBattleAction, createBattle, getPlayRestriction, previewIncomingIntent } from '../src/engine/battle'
import { availableNodes, generateMap } from '../src/engine/map'
import { randomFloat, seedFromText, shuffle } from '../src/engine/rng'
import { applyRunCommand, createRun } from '../src/engine/run'
import type { BattleAction, BattleState, CardId, GhostState, RunCommand, RunState } from '../src/engine/types'

function duel(deck: readonly CardId[], enemy: BattleState['enemy']['id'] = 'knock', ghosts?: GhostState[], hp?: number) {
  return createBattle({ deck, seed: 2026, enemy, ghosts, hp })
}

function play(state: BattleState, id: CardId) {
  const card = state.hand.find(entry => entry.id === id)
  if (!card) throw new Error(`预期手中有 ${id}`)
  return applyBattleAction(state, { type: 'playCard', instanceId: card.instanceId })
}

function end(state: BattleState) {
  return applyBattleAction(state, { type: 'endTurn' })
}

function hasLog(state: BattleState, text: string) {
  return state.battleLog.some(line => line.includes(text))
}

const SCHOOL_MOVES = [
  'bullet', 'evacuate', 'end', 'bullet', 'observe', 'sneak', 'end',
  'bullet', 'bullet', 'end', 'bullet', 'bag',
] as const

function fight(run: RunState, moves: readonly (CardId | 'end')[]): RunState {
  return moves.reduce((state, move) => {
    if (move === 'end') return applyRunCommand(state, { type: 'battleAction', action: { type: 'endTurn' } })
    const battle = state.battle
    const card = battle?.hand.find(entry => entry.id === move)
    if (!battle || !card) throw new Error(`回放无法打出 ${move}`)
    expect(getPlayRestriction(battle, card)).toBeNull()
    return applyRunCommand(state, { type: 'battleAction', action: { type: 'playCard', instanceId: card.instanceId } })
  }, run)
}

describe('确定性与动作队列', () => {
  it('从 32 位 seed 产生可重放随机序列与非破坏性洗牌', () => {
    expect(randomFloat(0)[0]).toBe(0.26642920868471265)
    expect(seedFromText('0')).toBe(0)
    expect(seedFromText('七中')).toBe(seedFromText(' 七中 '))
    expect(seedFromText('七中')).not.toBe(seedFromText('鬼邮局'))
    const deck = [1, 2, 3, 4, 5]
    expect(shuffle(deck, 401)).toStrictEqual(shuffle(deck, 401))
    expect(shuffle(deck, 401)[0].sort((left, right) => left - right)).toEqual(deck)
    expect(deck).toEqual([1, 2, 3, 4, 5])
  })

  it('按优先级结算前置效果、原子动作、后置反应与普通跟进动作', () => {
    const state: string[] = []
    new ActionQueue<string[], string>({
      rules: [
        {
          id: 'later', priority: 20,
          after: action => action === 'actual' ? ['post'] : undefined,
        },
        {
          id: 'first', priority: 10,
          before: action => action === 'input' ? { action: 'actual', effects: ['pre'] } : undefined,
        },
      ],
      reduce(log, action) {
        log.push(action)
        if (action === 'actual') return ['followup']
      },
      onLimit(log, reason) { log.push(reason) },
    }).execute(state, ['input', 'next'])
    expect(state).toEqual(['pre', 'actual', 'post', 'followup', 'next'])
  })

  it('限制规则链的递归深度并清空待处理队列', () => {
    const state = { applied: 0, limit: '' }
    new ActionQueue<typeof state, string>({
      rules: [{ id: 'loop', priority: 10, after: () => ['loop'] }],
      reduce(draft) { draft.applied += 1 },
      onLimit(draft, reason) { draft.limit = reason },
    }).execute(state, ['loop'])
    expect(state.applied).toBe(MAX_TRIGGER_DEPTH)
    expect(state.limit).toBe('depth')
  })

  it('限制同一层不断扩展的动作数量', () => {
    const state = { applied: 0, limit: '' }
    new ActionQueue<typeof state, number>({
      reduce(draft, action) {
        draft.applied += 1
        if (action === 0) return Array.from({ length: MAX_ACTIONS_PER_QUEUE + 1 }, () => 1)
      },
      onLimit(draft, reason) { draft.limit = reason },
    }).execute(state, [0])
    expect(state.applied).toBe(MAX_ACTIONS_PER_QUEUE)
    expect(state.limit).toBe('actions')
  })

  it('战斗队列超限时写入日志并保留有效的卡牌区域', () => {
    const state = duel(['bullet'], 'warden')
    let nested: BattleAction = { type: 'log', text: '最终动作' }
    for (let depth = 0; depth <= MAX_TRIGGER_DEPTH; depth += 1) {
      nested = { type: 'triggerRule', id: 'numbers', effects: [nested] }
    }
    const next = applyBattleAction(state, nested)
    expect(next.guardTriggered).toBe(true)
    expect(hasLog(next, '队列保护')).toBe(true)
    expect(hasLog(next, '最终动作')).toBe(false)
    expect(next.hand).toEqual(state.hand)
    expect(state.guardTriggered).toBe(false)
  })
})

describe('核心战斗', () => {
  it('开局洗牌、抽五张，回合重置 AP、防御并降低一层鬼域', () => {
    const state = duel(STARTER_DECK, 'infant')
    expect(state.turn).toBe(1)
    expect(state.player.ap).toBe(3)
    expect(state.hand).toHaveLength(5)
    expect(state.player.hp).toBe(40)
    expect(state.drawPile).toHaveLength(STARTER_DECK.length - 5)
    const prepared = applyBattleAction(state, { type: 'changeDomain', delta: 2 })
    const next = end(prepared)
    expect(next.player.ap).toBe(3)
    expect(next.player.block).toBe(0)
    expect(next.player.domainLevel).toBe(1)
    expect(next.turn).toBe(2)
    expect(next.generatedCorruptions).toBe(0)
    expect(next.hand).toHaveLength(5 + Number(state.hand.some(card => card.id === 'bag')))
  })

  it('第三张高调牌只触发一次，低调潜行不计数', () => {
    let state = duel(['gaze', 'gaze', 'sneak', 'breathe', 'bullet'])
    state = play(play(play(state, 'gaze'), 'gaze'), 'sneak')
    expect(state.plays.conspicuous).toBe(2)
    expect(state.player.hp).toBe(40)
    expect(hasLog(state, '触发规律「敲门声律」')).toBe(false)
    state = play(play(state, 'breathe'), 'bullet')
    expect(state.player.hp).toBe(37)
    expect(state.battleLog.filter(line => line.includes('触发规律「敲门声律」'))).toHaveLength(1)
  })

  it('第三张牌的袭击会被已有的鬼域偏移', () => {
    let state = duel(['stack', 'bullet', 'gaze', 'bag'])
    state = play(play(play(state, 'stack'), 'gaze'), 'bullet')
    expect(state.player.hp).toBe(40)
    expect(hasLog(state, '触发规律「敲门声律」')).toBe(true)
    expect(hasLog(state, '鬼域偏移')).toBe(true)
    expect(state.enemy.rules.every(rule => rule.revealed)).toBe(false)
  })

  it('第三张牌的袭击会消耗一层红鬼烛', () => {
    let state = duel(['candle', 'gaze', 'bullet', 'bag'])
    state = play(play(play(state, 'candle'), 'gaze'), 'bullet')
    expect(state.player.hp).toBe(40)
    expect(state.player.candle).toBe(1)
    expect(hasLog(state, '烛火庇护：抵消')).toBe(true)
  })

  it('鬼烛优先抵消整次袭击，仅消耗一层并保留常规防御', () => {
    let state = duel(['candle', 'sneak'])
    state = play(play(state, 'candle'), 'sneak')
    state = applyBattleAction(state, { type: 'attack', level: 2, damage: 5, source: '第一袭击' })
    expect(state.player.block).toBe(6)
    expect(state.player.candle).toBe(1)
    expect(state.player.hp).toBe(40)
    expect(hasLog(state, '常规防御抵消')).toBe(false)
  })

  it('在弃牌之前检查空手，触发并揭示落单孤立', () => {
    const state = end(play(duel(['bullet']), 'bullet'))
    expect(hasLog(state, '触发规律「落单孤立」')).toBe(true)
    expect(state.enemy.rules.find(rule => rule.id === 'empty-hand')?.revealed).toBe(true)
    expect(state.player.hp).toBe(25)
  })

  it('额外抽牌生成侵蚀并使复苏最高的厉鬼加 4%，回合抽牌不触发', () => {
    let state = duel(STARTER_DECK, 'infant', [{ id: 'eye', revival: 24 }, { id: 'shadow', revival: 33 }])
    expect(state.generatedCorruptions).toBe(0)
    state = applyBattleAction(state, { type: 'draw', count: 1, extra: true })
    expect(state.generatedCorruptions).toBe(1)
    expect(state.discardPile.filter(card => card.id === 'corruption')).toHaveLength(1)
    expect(state.enemy.rules[0]?.revealed).toBe(true)
    expect(state.player.ghosts.map(ghost => ghost.revival)).toEqual([24, 37])
    expect(hasLog(state, '哭声扩散')).toBe(true)
    expect(end(state).generatedCorruptions).toBe(1)
  })

  it('哭声扩散达到 100% 时即刻败北，生成的侵蚀仍归入弃牌堆', () => {
    const state = duel(STARTER_DECK, 'infant', [{ id: 'eye', revival: 96 }, { id: 'shadow', revival: 96 }])
    const next = applyBattleAction(state, { type: 'draw', count: 1, extra: true })
    expect(next.player.ghosts.map(ghost => ghost.revival)).toEqual([100, 96])
    expect(next.defeat).toBe('revival')
    expect(next.discardPile.map(card => card.id)).toContain('corruption')
    expect(next.generatedCorruptions).toBe(1)
  })

  it('抽牌不能在原牌结算中重新抽到该牌', () => {
    const state = play(duel(['breathe'], 'infant'), 'breathe')
    expect(state.hand).toHaveLength(0)
    expect(state.discardPile.map(card => card.id)).toEqual(['breathe'])
    expect(state.generatedCorruptions).toBe(0)
  })

  it('侵蚀回合末施加于复苏最高的厉鬼，并移动到消耗区', () => {
    const state = duel(['corruption'], 'warden', [
      { id: 'eye', revival: 30 }, { id: 'shadow', revival: 55 },
    ])
    expect(getPlayRestriction(state, state.hand[0]!)).toContain('无法主动打出')
    const next = end(play(state, 'corruption'))
    expect(next.player.ghosts.map(ghost => ghost.revival)).toEqual([30, 61])
    expect(next.exhaustPile.map(card => card.id)).toEqual(['corruption'])
  })

  it('未死机的鬼差在单鬼时回退压制 10 点，双鬼时不回退', () => {
    const single = end(applyBattleAction(duel(['bag'], 'warden'), { type: 'suppress', amount: 23 }))
    expect(single.enemy.suppression).toBe(13)
    expect(hasLog(single, '数量压制')).toBe(true)
    const dual = duel(['bag'], 'warden', [{ id: 'eye', revival: 0 }, { id: 'shadow', revival: 0 }])
    const next = end(applyBattleAction(dual, { type: 'suppress', amount: 23 }))
    expect(next.enemy.suppression).toBe(23)
    expect(hasLog(next, '触发规律「数量压制」')).toBe(false)
  })

  it('鬼差满压制后即使单鬼且没抽到裹尸袋也不会回退', () => {
    const state = duel(['sneak'], 'warden')
    const stunned = applyBattleAction(state, { type: 'suppress', amount: 60 })
    const next = end(stunned)
    expect(next.enemy.suppression).toBe(60)
    expect(next.player.hp).toBe(40)
    expect(hasLog(next, '触发规律「数量压制」')).toBe(false)
    expect(hasLog(next, '常规袭击取消')).toBe(true)
  })

  it.each([
    [{}, { damage: 9, blocked: 0, defense: null }],
    [{ domainLevel: 1, candle: 2, block: 5 }, { damage: 0, blocked: 0, defense: 'domain' }],
    [{ candle: 2, block: 5 }, { damage: 0, blocked: 0, defense: 'candle' }],
    [{ block: 5 }, { damage: 4, blocked: 5, defense: null }],
    [{ block: 10 }, { damage: 0, blocked: 9, defense: null }],
    [{ hp: 5, puppet: 1 }, { damage: 0, blocked: 0, defense: 'puppet' }],
  ])('准确预判当前意图的净伤害并保持原状态（%j）', (player, expected) => {
    const state = duel(['bag'], 'infant')
    const prepared = { ...state, player: { ...state.player, ...player } }
    const snapshot = structuredClone(prepared)
    expect(previewIncomingIntent(prepared)).toEqual(expected)
    expect(prepared).toEqual(snapshot)
    const settled = applyBattleAction(prepared, { type: 'enemyIntent' })
    expect(Math.max(0, prepared.player.hp - settled.player.hp)).toBe(expected.damage)
    expect(prepared.player.block - settled.player.block).toBe(expected.blocked)
  })

  it('预判死机时跳过常规袭击', () => {
    const state = applyBattleAction(duel(['bag'], 'warden'), { type: 'suppress', amount: 60 })
    expect(previewIncomingIntent(state)).toEqual({ damage: 0, blocked: 0, defense: 'stunned' })
  })

  it('压制满时跳过常规袭击，黄金裹尸袋跨回合保留并完成关押', () => {
    let state = duel(['bag', 'bullet'])
    expect(getPlayRestriction(state, state.hand.find(card => card.id === 'bag')!)).toContain('压制未满')
    expect(play(state, 'bag').status).toBe('active')
    state = applyBattleAction(state, { type: 'suppress', amount: 30 })
    state = end(state)
    expect(state.player.hp).toBe(40)
    expect(state.hand.filter(card => card.id === 'bag')).toHaveLength(1)
    expect(hasLog(state, '常规袭击取消')).toBe(true)
    expect(play(state, 'bag').status).toBe('won')
  })

  it('行动点不足时保留原手牌和状态', () => {
    const state = duel(['bullet', 'bullet', 'bullet', 'bullet'], 'infant')
    let after = play(play(play(state, 'bullet'), 'bullet'), 'bullet')
    expect(after.player.ap).toBe(0)
    after = play(after, 'bullet')
    expect(after.hand).toHaveLength(1)
    expect(after.enemy.suppression).toBe(18)
    expect(hasLog(after, '行动点不足')).toBe(true)
    expect(state.player.ap).toBe(3)
  })

  it.each([
    [30, 15, 24, 9, '灵异互制'],
    [6, 4, 0, 0, '灵异互制'],
    [45, 10, 53, 10, '拼图失衡'],
    [10, 45, 10, 53, '拼图失衡'],
    [40, 16, 40, 16, null],
  ])('按双鬼差值精确计算回合末互制与失衡（%s / %s）', (eye, shadow, nextEye, nextShadow, log) => {
    const next = end(duel(['bag'], 'warden', [{ id: 'eye', revival: eye }, { id: 'shadow', revival: shadow }]))
    expect(next.player.ghosts.map(ghost => ghost.revival)).toEqual([nextEye, nextShadow])
    if (log) expect(hasLog(next, log)).toBe(true)
  })

  it('灵异平衡取双鬼平均值再减 5%，并在本场消耗', () => {
    const state = duel(['balance'], 'infant', [{ id: 'eye', revival: 31 }, { id: 'shadow', revival: 10 }])
    const next = play(state, 'balance')
    expect(next.player.ghosts.map(ghost => ghost.revival)).toEqual([15, 15])
    expect(next.exhaustPile.map(card => card.id)).toEqual(['balance'])
  })

  it('复苏达到 100% 时立即失败，停止该牌的压制和后续回合', () => {
    const state = duel(['gaze', 'bag'], 'knock', [{ id: 'eye', revival: 89 }])
    const next = play(state, 'gaze')
    expect(next.player.ghosts[0]?.revival).toBe(100)
    expect(next.enemy.suppression).toBe(0)
    expect(next.status).toBe('lost')
    expect(next.defeat).toBe('revival')
    expect(end(next)).toBe(next)
  })

  it('拼图失衡也可立即触发复苏死亡', () => {
    const state = duel(['bag'], 'warden', [{ id: 'eye', revival: 92 }, { id: 'shadow', revival: 1 }])
    const next = end(state)
    expect(next.defeat).toBe('revival')
    expect(next.turn).toBe(1)
  })

  it('替死娃娃挡下柴刀致命反噬，后续致命伤仍会失败', () => {
    const start = duel(['puppet', 'cleaver'], 'infant', undefined, 6)
    let state = play(play(start, 'puppet'), 'cleaver')
    expect(state.player.hp).toBe(10)
    expect(state.player.puppet).toBe(0)
    expect(state.enemy.suppression).toBe(18)
    state = applyBattleAction(state, { type: 'damageHp', amount: 10, source: '致命伤' })
    expect(state.defeat).toBe('injury')
    expect(state.player.hp).toBe(0)
  })

  it('相同 seed 与相同指令序列的最终完整状态相同', () => {
    const replay = (seed: number) => {
      let state = createBattle({ seed, deck: STARTER_DECK, enemy: 'infant' })
      for (let step = 0; step < 8; step += 1) {
        const playable = state.hand.find(card => !getPlayRestriction(state, card))
        state = playable && step % 3 !== 2
          ? applyBattleAction(state, { type: 'playCard', instanceId: playable.instanceId })
          : end(state)
      }
      return state
    }
    expect(replay(183)).toStrictEqual(replay(183))
    expect(replay(183)).not.toStrictEqual(replay(184))
  })
})

describe('整局推进', () => {
  it('生成固定六层并保持种子决定的分支排序与位置', () => {
    const map = generateMap(34)
    expect(map.layers.map(layer => layer.length)).toEqual([1, 2, 2, 1, 1, 1])
    expect(map).toStrictEqual(generateMap(34))
    expect(map).not.toStrictEqual(generateMap(51))
    expect(map.layers[0]?.[0]?.next).toEqual(['post', 'cache'])
    expect(map.layers.at(-1)?.[0]?.id).toBe('gate')
  })

  it('拒绝跳层和乱序交互，不污染之前的状态', () => {
    const start = createRun(42)
    expect(availableNodes(start)).toEqual(['school'])
    expect(applyRunCommand(start, { type: 'enterNode', id: 'gate' })).toStrictEqual(start)
    const next = applyRunCommand(start, { type: 'enterNode', id: 'school' })
    expect(next.phase).toBe('battle')
    expect(next.battle?.turn).toBe(1)
    expect(applyRunCommand(next, { type: 'chooseReward', id: 'cleaver' })).toStrictEqual(next)
    expect(applyRunCommand(next, { type: 'skipReward' })).toStrictEqual(next)
    expect(start.phase).toBe('map')
  })

  it('撕信获得侵蚀，整备站购牌、休整和移除各自准确结算', () => {
    let state = { ...createRun(42), completed: ['school'], hp: 24 }
    state = applyRunCommand(state, { type: 'enterNode', id: 'post' })
    state = applyRunCommand(state, { type: 'chooseEvent', id: 'tear' })
    expect(state.gold).toBe(32)
    expect(state.ghosts[0]?.revival).toBe(8)
    expect(state.deck.filter(id => id === 'corruption')).toHaveLength(1)
    state = { ...state, completed: ['school', 'post', 'shadow', 'nursery'] }
    state = applyRunCommand(state, { type: 'enterNode', id: 'station' })
    const offer = state.supply?.offers[0]
    if (!offer) throw new Error('整备站没有报价')
    state = applyRunCommand(state, { type: 'buyCard', id: offer.id })
    state = applyRunCommand(state, { type: 'buyCard', id: offer.id })
    expect(state.gold).toBe(32 - offer.price)
    state = applyRunCommand(state, { type: 'useSupply', service: 'purge' })
    expect(state.deck).not.toContain('corruption')
    state = applyRunCommand(state, { type: 'useSupply', service: 'bandage' })
    expect(state.hp).toBe(36)
    expect(state.ghosts[0]?.revival).toBe(8)
    expect(applyRunCommand(state, { type: 'useSupply', service: 'stabilize' })).toStrictEqual(state)
    expect(applyRunCommand(state, { type: 'useSupply', service: 'bandage' })).toStrictEqual(state)
    expect(state.gold).toBe(26 - offer.price)
    expect(applyRunCommand(state, { type: 'leaveSupply' }).completed.at(-1)).toBe('station')
  })

  it('压制镇定降低双鬼复苏，之后不能包扎', () => {
    const start = {
      ...createRun(42), completed: ['school', 'post', 'shadow', 'nursery'], hp: 24,
      ghosts: [{ id: 'eye', revival: 14 }, { id: 'shadow', revival: 6 }] satisfies GhostState[],
    }
    const supply = applyRunCommand(start, { type: 'enterNode', id: 'station' })
    const next = applyRunCommand(supply, { type: 'useSupply', service: 'stabilize' })
    expect(next.hp).toBe(24)
    expect(next.ghosts.map(ghost => ghost.revival)).toEqual([4, 0])
    expect(next.supply?.restChoice).toBe('stabilize')
    expect(applyRunCommand(next, { type: 'useSupply', service: 'bandage' })).toStrictEqual(next)
  })

  it('送信奖励 12 黄金、减 6% 复苏并扣除 4 HP，致命时立即结束', () => {
    const start = { ...createRun(42), completed: ['school'], ghosts: [{ id: 'eye', revival: 17 }] satisfies GhostState[] }
    const deliver = (hp: number) => {
      const event = applyRunCommand({ ...start, hp }, { type: 'enterNode', id: 'post' })
      return applyRunCommand(event, { type: 'chooseEvent', id: 'deliver' })
    }
    const next = deliver(10)
    expect(next.hp).toBe(6)
    expect(next.gold).toBe(20)
    expect(next.ghosts[0]?.revival).toBe(11)
    expect(next.completed).toEqual(['school', 'post'])
    const lost = deliver(4)
    expect(lost.hp).toBe(0)
    expect(lost.ending).toEqual({ won: false, reason: 'injury' })
    expect(lost.completed).toEqual(['school'])
  })

  it('总部先期补给可领取一次黄金，驾驭事件加入第二只厉鬼和三张牌', () => {
    let state = { ...createRun(42), completed: ['school'] }
    state = applyRunCommand(state, { type: 'enterNode', id: 'cache' })
    state = applyRunCommand(state, { type: 'useSupply', service: 'cache' })
    state = applyRunCommand(state, { type: 'useSupply', service: 'cache' })
    expect(state.gold).toBe(20)
    state = applyRunCommand(state, { type: 'leaveSupply' })
    state = applyRunCommand(state, { type: 'enterNode', id: 'shadow' })
    state = applyRunCommand(state, { type: 'chooseEvent', id: 'take-shadow' })
    expect(state.ghosts).toEqual([{ id: 'eye', revival: 0 }, { id: 'shadow', revival: 12 }])
    expect(state.deck.slice(-3)).toEqual(['erode', 'headless', 'balance'])
    expect(availableNodes(state)).toEqual(['nursery'])
  })

  it('可跳过战后卡牌，保留黄金和原牌组并解锁下一层', () => {
    const start = applyRunCommand(createRun(2026), { type: 'enterNode', id: 'school' })
    const reward = fight(start, SCHOOL_MOVES)
    expect(reward.phase).toBe('reward')
    const next = applyRunCommand(reward, { type: 'skipReward' })
    expect(next.phase).toBe('map')
    expect(next.deck).toEqual(STARTER_DECK)
    expect(next.gold).toBe(reward.gold)
    expect(next.completed).toEqual(['school'])
    expect(next.rewards).toEqual([])
    expect(availableNodes(next)).toEqual(['post', 'cache'])
  })

  it('以 v1.1 数值完整关押三个遭遇，通关六层', () => {
    let state = createRun(2026)
    const act = (action: RunCommand) => { state = applyRunCommand(state, action) }
    const enter = (id: string) => act({ type: 'enterNode', id })
    const reward = (id: CardId) => {
      expect(state.phase).toBe('reward')
      expect(new Set(state.rewards).size).toBe(3)
      expect(state.rewards).toContain(id)
      act({ type: 'chooseReward', id })
    }

    enter('school')
    state = fight(state, SCHOOL_MOVES)
    expect(state.hp).toBe(24)
    reward('puppet')
    enter('post')
    act({ type: 'chooseEvent', id: 'deliver' })
    expect(state.hp).toBe(20)
    enter('shadow')
    act({ type: 'chooseEvent', id: 'take-shadow' })
    enter('nursery')
    expect(state.battle?.player.ghosts).toEqual([{ id: 'eye', revival: 0 }, { id: 'shadow', revival: 12 }])
    state = fight(state, ['gaze', 'headless', 'gaze', 'end', 'bullet', 'bullet', 'balance', 'end', 'end', 'puppet', 'bag'])
    expect(state.hp).toBe(11)
    reward('stack')
    enter('station')
    act({ type: 'useSupply', service: 'bandage' })
    act({ type: 'buyCard', id: 'bullet' })
    act({ type: 'leaveSupply' })
    enter('gate')
    state = fight(state, [
      'erode', 'puppet', 'end', 'bullet', 'bullet', 'bullet', 'end', 'gaze',
      'headless', 'stack', 'end', 'balance', 'end', 'end', 'bag',
    ])
    expect(state.completed).toEqual(['school', 'post', 'shadow', 'nursery', 'station', 'gate'])
    expect(state.ending).toEqual({ won: true })
    expect(state.hp).toBe(10)
    expect(state.gold).toBe(78)
  })
})

describe('随机合法 Bot 压测', () => {
  it('1000 场战斗的每次动作均保持计数和唯一性，且在有界步数内结束', () => {
    const enemies = ['knock', 'infant', 'warden'] as const
    let wins = 0
    let losses = 0
    let turns = 0
    let actions = 0
    for (let seed = 0; seed < 1000; seed += 1) {
      const deck = seed % 2 === 0
        ? [...STARTER_DECK, 'candle', 'puppet', 'cleaver'] as const
        : [...STARTER_DECK, 'erode', 'headless', 'balance', 'corruption'] as const
      const ghosts: GhostState[] = [{ id: 'eye', revival: seed % 16 }]
      if (seed % 2 === 1) ghosts.push({ id: 'shadow', revival: 12 })
      let state = createBattle({ seed, enemy: enemies[seed % enemies.length]!, deck, ghosts })
      let botRng = seed ^ 0xabc19662

      const verify = () => {
        const cards = [...state.drawPile, ...state.hand, ...state.discardPile, ...state.exhaustPile]
        expect(cards.length, `seed=${seed}, turn=${state.turn}`).toBe(deck.length + state.generatedCorruptions)
        expect(new Set(cards.map(card => card.instanceId)).size).toBe(cards.length)
        for (const id of Object.keys(CARDS) as CardId[]) {
          const generated = id === 'corruption' ? state.generatedCorruptions : 0
          expect(cards.filter(card => card.id === id).length).toBe(deck.filter(cardId => cardId === id).length + generated)
        }
        expect(state.guardTriggered).toBe(false)
      }
      verify()
      for (let step = 0; state.status === 'active' && step < 400; step += 1) {
        const legal = state.hand.filter(card => !getPlayRestriction(state, card))
        const [value, progressedSeed] = randomFloat(botRng)
        botRng = progressedSeed
        const choice = legal[Math.floor(value * (legal.length + 1))]
        state = choice ? applyBattleAction(state, { type: 'playCard', instanceId: choice.instanceId }) : end(state)
        actions += 1
        verify()
      }
      expect(state.status, `seed=${seed} exceeded 400 actions`).not.toBe('active')
      turns += state.turn
      if (state.status === 'won') wins += 1
      else losses += 1
    }
    expect(wins / 1000).toBeGreaterThanOrEqual(.15)
    expect(wins / 1000).toBeLessThanOrEqual(.40)
    expect(turns).toBeGreaterThanOrEqual(500)
    console.info(`压测：1000 场 / ${turns} 回合 / ${actions} 动作 / ${wins} 胜 ${losses} 负`)
  }, 30_000)
})
