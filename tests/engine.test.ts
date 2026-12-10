import { describe, expect, it } from 'vitest'
import { CARDS, STARTER_DECK } from '../src/data/cards'
import { ActionQueue, MAX_ACTIONS_PER_QUEUE, MAX_TRIGGER_DEPTH } from '../src/engine/actions'
import { applyBattleAction, createBattle, getPlayRestriction } from '../src/engine/battle'
import { availableNodes, generateMap } from '../src/engine/map'
import { randomFloat, seedFromText, shuffle } from '../src/engine/rng'
import { applyRunCommand, createRun } from '../src/engine/run'
import type { BattleAction, BattleState, CardId, GhostState, RunCommand } from '../src/engine/types'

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
    expect(state.player.hp).toBe(52)
    expect(hasLog(state, '触发规律「敲门声律」')).toBe(false)
    state = play(play(state, 'breathe'), 'bullet')
    expect(state.player.hp).toBe(51)
    expect(state.battleLog.filter(line => line.includes('触发规律「敲门声律」'))).toHaveLength(1)
  })

  it('第三张牌的袭击会被已有的鬼域偏移', () => {
    let state = duel(['stack', 'bullet', 'gaze', 'bag'])
    state = play(play(play(state, 'stack'), 'gaze'), 'bullet')
    expect(state.player.hp).toBe(52)
    expect(hasLog(state, '触发规律「敲门声律」')).toBe(true)
    expect(hasLog(state, '鬼域偏移')).toBe(true)
    expect(state.enemy.rules.every(rule => rule.revealed)).toBe(false)
  })

  it('第三张牌的袭击会消耗一层红鬼烛', () => {
    let state = duel(['candle', 'gaze', 'bullet', 'bag'])
    state = play(play(play(state, 'candle'), 'gaze'), 'bullet')
    expect(state.player.hp).toBe(52)
    expect(state.player.candle).toBe(1)
    expect(hasLog(state, '烛火庇护：抵消')).toBe(true)
  })

  it('先扣除常规防御，再用鬼烛挡下剩余伤害', () => {
    let state = duel(['candle', 'sneak'])
    state = play(play(state, 'candle'), 'sneak')
    state = applyBattleAction(state, { type: 'attack', level: 2, damage: 5, source: '第一袭击' })
    expect(state.player.block).toBe(1)
    expect(state.player.candle).toBe(2)
    state = applyBattleAction(state, { type: 'attack', level: 2, damage: 5, source: '第二袭击' })
    expect(state.player.block).toBe(0)
    expect(state.player.candle).toBe(1)
    expect(state.player.hp).toBe(52)
  })

  it('在弃牌之前检查空手，触发并揭示落单孤立', () => {
    const state = end(play(duel(['bullet']), 'bullet'))
    expect(hasLog(state, '触发规律「落单孤立」')).toBe(true)
    expect(state.enemy.rules.find(rule => rule.id === 'empty-hand')?.revealed).toBe(true)
    expect(state.player.hp).toBe(41)
  })

  it('卡牌额外抽牌会生成侵蚀，开局及回合开始抽牌不会生成', () => {
    let state = duel(STARTER_DECK, 'infant')
    expect(state.generatedCorruptions).toBe(0)
    state = applyBattleAction(state, { type: 'draw', count: 1, extra: true })
    expect(state.generatedCorruptions).toBe(1)
    expect(state.discardPile.filter(card => card.id === 'corruption')).toHaveLength(1)
    expect(state.enemy.rules[0]?.revealed).toBe(true)
    expect(hasLog(state, '哭声扩散')).toBe(true)
    expect(end(state).generatedCorruptions).toBe(1)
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

  it('鬼差在单鬼时回退压制 6 点，双鬼时不回退', () => {
    const single = end(applyBattleAction(duel(['bag'], 'warden'), { type: 'suppress', amount: 23 }))
    expect(single.enemy.suppression).toBe(17)
    expect(hasLog(single, '数量压制')).toBe(true)
    const dual = duel(['bag'], 'warden', [{ id: 'eye', revival: 0 }, { id: 'shadow', revival: 0 }])
    const next = end(applyBattleAction(dual, { type: 'suppress', amount: 23 }))
    expect(next.enemy.suppression).toBe(23)
    expect(hasLog(next, '触发规律「数量压制」')).toBe(false)
  })

  it('压制满时跳过常规袭击，黄金裹尸袋跨回合保留并完成关押', () => {
    let state = duel(['bag', 'bullet'])
    expect(getPlayRestriction(state, state.hand.find(card => card.id === 'bag')!)).toContain('压制未满')
    expect(play(state, 'bag').status).toBe('active')
    state = applyBattleAction(state, { type: 'suppress', amount: 24 })
    state = end(state)
    expect(state.player.hp).toBe(52)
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
    expect(after.enemy.suppression).toBe(21)
    expect(hasLog(after, '行动点不足')).toBe(true)
    expect(state.player.ap).toBe(3)
  })

  it.each([
    [30, 15, 22, 7, '灵异互制'],
    [6, 4, 0, 0, '灵异互制'],
    [45, 10, 51, 10, '拼图失衡'],
    [10, 45, 10, 51, '拼图失衡'],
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
    const state = duel(['gaze', 'bag'], 'knock', [{ id: 'eye', revival: 92 }])
    const next = play(state, 'gaze')
    expect(next.player.ghosts[0]?.revival).toBe(100)
    expect(next.enemy.suppression).toBe(0)
    expect(next.status).toBe('lost')
    expect(next.defeat).toBe('revival')
    expect(end(next)).toBe(next)
  })

  it('拼图失衡也可立即触发复苏死亡', () => {
    const state = duel(['bag'], 'warden', [{ id: 'eye', revival: 94 }, { id: 'shadow', revival: 1 }])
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
    expect(start.phase).toBe('map')
  })

  it('撕信获得侵蚀，整备站购牌、休整和移除各自准确结算', () => {
    let state = { ...createRun(42), completed: ['school'], hp: 30 }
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
    state = applyRunCommand(state, { type: 'useSupply', service: 'rest' })
    expect(state.hp).toBe(46)
    expect(state.ghosts[0]?.revival).toBe(0)
    expect(state.gold).toBe(26 - offer.price)
    expect(applyRunCommand(state, { type: 'leaveSupply' }).completed.at(-1)).toBe('station')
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

  it('用正常操作完整关押三个遭遇，保留跨战斗资源并通关六层', () => {
    let state = createRun(82126)
    const act = (action: RunCommand) => { state = applyRunCommand(state, action) }
    const enter = (id: string) => act({ type: 'enterNode', id })
    const encounter = (moves: readonly (CardId | 'end')[]) => {
      for (const move of moves) {
        if (move === 'end') {
          act({ type: 'battleAction', action: { type: 'endTurn' } })
          continue
        }
        const battle = state.battle
        const card = battle?.hand.find(entry => entry.id === move)
        if (!battle || !card) throw new Error(`回放无法打出 ${move}`)
        expect(getPlayRestriction(battle, card)).toBeNull()
        act({ type: 'battleAction', action: { type: 'playCard', instanceId: card.instanceId } })
      }
    }
    const reward = (id: CardId) => {
      expect(state.phase).toBe('reward')
      expect(new Set(state.rewards).size).toBe(3)
      act({ type: 'chooseReward', id })
    }

    enter('school')
    encounter(['stack', 'end', 'bullet', 'breathe', 'bullet', 'end', 'breathe', 'sneak', 'bag'])
    expect(state.ghosts[0]?.revival).toBe(10)
    reward('stack')
    enter('post')
    act({ type: 'chooseEvent', id: 'deliver' })
    enter('shadow')
    act({ type: 'chooseEvent', id: 'take-shadow' })
    enter('nursery')
    expect(state.battle?.player.ghosts).toEqual([{ id: 'eye', revival: 0 }, { id: 'shadow', revival: 12 }])
    encounter(['bullet', 'breathe', 'stack', 'erode', 'end', 'bullet', 'end', 'breathe', 'bag'])
    reward('headless')
    enter('station')
    act({ type: 'useSupply', service: 'rest' })
    act({ type: 'leaveSupply' })
    enter('gate')
    encounter(['evacuate', 'bullet', 'breathe', 'erode', 'gaze', 'end', 'headless', 'gaze', 'end', 'bag'])
    expect(state.completed).toEqual(['school', 'post', 'shadow', 'nursery', 'station', 'gate'])
    expect(state.ending).toEqual({ won: true })
    expect(state.hp).toBe(48)
    expect(state.gold).toBe(90)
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
    expect(wins).toBeGreaterThan(0)
    expect(losses).toBeGreaterThan(0)
    expect(turns).toBeGreaterThanOrEqual(500)
    console.info(`压测：1000 场 / ${turns} 回合 / ${actions} 动作 / ${wins} 胜 ${losses} 负`)
  }, 30_000)
})
