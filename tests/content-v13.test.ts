import { describe, expect, it } from 'vitest'
import { CARDS, canUpgradeCard, canUseCard, cardDefinition, REWARD_POOL, SHOP_POOL } from '../src/data/cards'
import { SUPPLY_RULES } from '../src/data/events'
import { PARTNERS, PUZZLES, revivalStage } from '../src/data/ghosts'
import type { Partner } from '../src/data/ghosts'
import { PUZZLE_IDS } from '../src/data/puzzle-cards'
import { RELIC_IDS } from '../src/data/relics'
import {
  applyBattleAction, createBattle, getPlayRestriction, previewCardPlay, previewIncomingIntent, previewTurnEnd,
} from '../src/engine/battle'
import { applyRunCommand } from '../src/engine/run'
import type { BattleState, CardId, DeckCard, EnemyId, GhostState } from '../src/engine/types'
import { runBeforeNode } from './v13-replay'

function duel(deck: DeckCard[], partner?: Partner, revival = 0, enemy: EnemyId = 'warden') {
  const ghosts: GhostState[] = [{ id: 'eye', revival }]
  if (partner) ghosts.push({ id: partner, revival: 0 })
  return createBattle({ seed: 43, deck, enemy, ghosts })
}

function getCard(state: BattleState, id: CardId) {
  const card = state.hand.find(entry => entry.id === id)
  if (!card) throw new Error(`手中缺少${id}`)
  return card
}

function play(state: BattleState, id: CardId) {
  return applyBattleAction(state, { type: 'playCard', instanceId: getCard(state, id).instanceId })
}

const end = (state: BattleState) => applyBattleAction(state, { type: 'endTurn' })

describe('灵异拼图', () => {
  it.each(PARTNERS)('驾驭 %s 只发放对应的牌，封存与重复驾驭无效', partner => {
    const start = applyRunCommand(runBeforeNode('shadow'), { type: 'enterNode', id: 'shadow' })
    const state = applyRunCommand(start, { type: 'chooseEvent', id: 'take-' + partner })
    expect(state.ghosts).toEqual([{ id: 'eye', revival: 0 }, { id: partner, revival: 12 }])
    expect(state.deck.slice(-3)).toEqual(PUZZLES[partner].cards)
    expect(applyRunCommand(state, { type: 'chooseEvent', id: 'seal-shadow' })).toEqual(state)
    expect(applyRunCommand(state, { type: 'chooseEvent', id: 'take-hand' })).toEqual(state)
    expect(state.solo).toBe(false)
    for (const other of PARTNERS) {
      for (const id of PUZZLES[other].cards) expect(canUseCard(CARDS[id], state.ghosts)).toBe(other === partner)
    }
    const shop = applyRunCommand({ ...state, completed: runBeforeNode('vault').completed }, { type: 'enterNode', id: 'vault' })
    expect(shop.supply?.offers).toHaveLength(3)
    for (const offer of shop.supply!.offers) expect(canUseCard(CARDS[offer.id], state.ghosts)).toBe(true)
  })

  it('独行获得黄金封条，每回合只奖励首张道具', () => {
    const start = applyRunCommand(runBeforeNode('shadow'), { type: 'enterNode', id: 'shadow' })
    const solo = applyRunCommand(start, { type: 'chooseEvent', id: 'seal-shadow' })
    expect(solo.solo).toBe(true)
    expect(solo.deck.at(-1)).toBe('seal')
    const battle = applyRunCommand({ ...solo, completed: runBeforeNode('radio').completed, deck: ['bullet', 'bullet', 'bag'] },
      { type: 'enterNode', id: 'radio' }).battle!
    const after = play(play(battle, 'bullet'), 'bullet')
    expect(after.enemy.suppression).toBe(18)
    expect(play(end(after), 'bullet').enemy.suppression).toBe(30)
  })

  it('新牌全部可升级，通用牌池按驾驭条件过滤', () => {
    expect(Object.keys(CARDS)).toHaveLength(32)
    expect(PUZZLE_IDS).toHaveLength(15)
    for (const id of PUZZLE_IDS) {
      expect(canUpgradeCard(id)).toBe(true)
      expect(cardDefinition({ id, upgraded: true }).name).toBe(CARDS[id].name + '+')
      expect(REWARD_POOL).toContain(id)
      expect(SHOP_POOL).toContain(id)
      const state = duel([id])
      const allowed = !CARDS[id].requiresPair && (!CARDS[id].revival || CARDS[id].revival?.id === 'eye')
      expect(getPlayRestriction(state, state.hand[0]!) === null).toBe(allowed)
    }
  })

  it('鬼影与鬼眼顺序不限，同回合只触发一次，下一回合重置', () => {
    const first = duel(['gaze', 'erode', 'gaze', 'bag'], 'shadow')
    for (const pair of [['gaze', 'erode'], ['erode', 'gaze']] as const) {
      const state = play(play(first, pair[0]), pair[1])
      expect(state.enemy.suppression).toBe(17)
      expect(play(state, 'gaze').enemy.suppression).toBe(22)
      expect(end(state).castThisTurn).toEqual([])
    }
  })

  it('鬼手先提供组合封锁，再结算五指合拢的额外压制', () => {
    const state = play(duel(['gaze', 'grip', 'bullet', 'bag'], 'hand', 0, 'knock'), 'gaze')
    const after = play(state, 'grip')
    expect(after.enemy.suppression).toBe(24)
    expect(after.seals).toBe(1)
    const preview = previewCardPlay(after, getCard(after, 'bullet'))
    expect(preview).toMatchObject({ seals: -1, hpLoss: 0, knownRules: ['third-play'] })
    const next = play(after, 'bullet')
    expect(next.seals).toBe(0)
    expect(next.player.hp).toBe(40)
  })

  it('鬼手锁定最左普通牌，保护关押牌和污染牌，锁定只维持一回合', () => {
    const state = duel(['bag', 'touch', 'corruption', 'bullet', 'ash'], 'hand')
    const forecast = previewCardPlay(state, getCard(state, 'touch'))
    expect(forecast?.lockedCard).toBe('bullet')
    expect(state.locked).toEqual([])
    const after = play(state, 'touch')
    const target = getCard(after, 'bullet')
    expect(getPlayRestriction(after, target)).toContain('锁定')
    expect(previewCardPlay(after, target)).toBeNull()
    expect(play(after, 'bullet').hand).toEqual(after.hand)
    expect(end(after).locked).toEqual([])
  })

  it('结网和拼图束缚先于敌方意图结算，预判死机与实际伤害一致', () => {
    const state = play(play(duel(['gaze', 'weave', 'bag'], 'rope'), 'gaze'), 'weave')
    expect(state.binding).toBe(15)
    const near = applyBattleAction(state, { type: 'suppress', amount: 40 })
    expect(previewIncomingIntent(near)).toEqual({ damage: 0, blocked: 0, defense: 'stunned' })
    const after = end(near)
    expect(after.enemy.suppression).toBe(60)
    expect(after.player.hp).toBe(40)
    expect(after.binding).toBe(0)
    expect(after.player.ghosts[1]?.revival).toBe(6)
    expect(play(after, 'bag').status).toBe('won')
  })

  it('无防护时绳索反噬可致命，主动结算则免反噬', () => {
    const start = play(duel(['knot', 'tighten', 'bag'], 'rope'), 'knot')
    const danger = applyBattleAction(start, { type: 'changeRevival', source: '压力', changes: [{ id: 'rope', delta: 87 }] })
    expect(previewTurnEnd(danger)?.defeat).toBe('revival')
    expect(end(danger).defeat).toBe('revival')
    const safe = play(start, 'tighten')
    expect(safe.enemy.suppression).toBe(23)
    expect(safe.binding).toBe(0)
    expect(end(safe).player.ghosts[1]?.revival).toBe(24)
  })

  it('回环使用本次结算前的束缚总量', () => {
    const start = play(duel(['knot', 'release'], 'rope'), 'knot')
    expect(play(start, 'release').binding).toBe(30)
  })

  it('污染转移将污染移入消耗区，饿死鬼仍可吞噬它们', () => {
    const after = play(duel(['corruption', 'ash', 'detox', 'bag'], undefined, 0, 'starving'), 'detox')
    expect(after.enemy.phase).toBe(3)
    expect(after.enemy.suppression).toBe(24)
    expect(after.exhaustPile).toHaveLength(3)
    expect(after.hand.map(card => card.id)).toEqual(['bag'])
    expect(after.player.ghosts[0]?.revival).toBe(0)
  })
})

describe('复苏阶段', () => {
  it.each([
    [29, '稳定', 5, 0, 40, 3], [30, '活跃', 7, 0, 40, 3], [49, '活跃', 7, 0, 40, 3],
    [50, '侵蚀', 9, 1, 40, 3], [69, '侵蚀', 9, 1, 40, 3], [70, '失控', 11, 1, 38, 3],
    [89, '失控', 11, 1, 38, 3], [90, '临界', 23, 1, 38, 4], [99, '临界', 23, 1, 38, 4],
    [100, '复苏', 0, 0, 40, 3],
  ] as const)('支付后 %i%% 为 %s，预判不改变原局面', (level, name, gain, curses, hp, ap) => {
    const state = duel(['gaze', 'bag'], undefined, level - 11)
    const before = structuredClone(state)
    expect(revivalStage(level).name).toBe(name)
    expect(previewCardPlay(state, getCard(state, 'gaze'))).toMatchObject({
      suppression: gain, newPollution: curses, hpLoss: 40 - hp, defeat: level === 100 ? 'revival' : null,
    })
    expect(state).toEqual(before)
    const after = play(state, 'gaze')
    expect(after.player).toMatchObject({ hp, ap })
    expect(after.enemy.suppression).toBe(gain)
    expect(after.generatedCorruptions).toBe(curses)
  })

  it('同一只鬼降阶再升阶也只触发一次污染与临界奖励', () => {
    const first = play(duel(['gaze', 'gaze'], undefined, 79), 'gaze')
    const lower = applyBattleAction(first, { type: 'changeRevival', source: '降阶', changes: [{ id: 'eye', delta: -11 }] })
    const again = play(lower, 'gaze')
    expect(again.generatedCorruptions).toBe(1)
    expect(again.player.ap).toBe(4)
    expect(again.enemy.suppression).toBe(34)
    expect(again.player.hp).toBe(36)
  })
})

describe('黄金库房', () => {
  function vault(gold = 64) {
    return applyRunCommand({
      ...runBeforeNode('vault'), gold, deck: ['bag', 'corruption', 'observe', { id: 'observe', upgraded: true }],
    }, { type: 'enterNode', id: 'vault' })
  }

  it('黄金不足时拒绝交易，普通补给站没有库房权限', () => {
    const poor = vault(SUPPLY_RULES.removePrice - 1)
    const early = applyRunCommand({ ...runBeforeNode('cache'), gold: 100 }, { type: 'enterNode', id: 'cache' })
    for (const state of [poor, early]) {
      expect(applyRunCommand(state, { type: 'removeCard', index: 2 })).toEqual(state)
      expect(applyRunCommand(state, { type: 'useSupply', service: 'relic' })).toEqual(state)
    }
  })

  it('移除指定复制牌，保留关押牌，净化侵蚀与精简互不占用', () => {
    const state = vault()
    for (const index of [0, 1, 42]) expect(applyRunCommand(state, { type: 'removeCard', index })).toEqual(state)
    const slim = applyRunCommand(state, { type: 'removeCard', index: 2 })
    expect(slim.deck).toEqual(['bag', 'corruption', { id: 'observe', upgraded: true }])
    expect(applyRunCommand(slim, { type: 'removeCard', index: 2 })).toEqual(slim)
    const purged = applyRunCommand(slim, { type: 'useSupply', service: 'purge' })
    expect(purged.deck).toEqual(['bag', { id: 'observe', upgraded: true }])
    expect(purged.gold).toBe(64 - SUPPLY_RULES.removePrice - SUPPLY_RULES.purgePrice)
  })

  it('同一种子可复现遗物，售罄或无合格遗物时不能扣款', () => {
    const initial = vault()
    const purchase = { type: 'useSupply', service: 'relic' } as const
    const bought = applyRunCommand(initial, purchase)
    expect(bought).toEqual(applyRunCommand(initial, purchase))
    expect(bought.relics).toHaveLength(1)
    expect(bought.gold).toBe(64 - SUPPLY_RULES.relicPrice)
    expect(applyRunCommand(bought, purchase)).toEqual(bought)
    const full = {
      ...initial, porcelainShattered: true,
      relics: RELIC_IDS.filter(id => id !== 'porcelain').map(id => ({ id, spent: false })),
    }
    expect(applyRunCommand(full, purchase)).toEqual(full)
  })
})
