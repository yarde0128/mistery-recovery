import { describe, expect, it } from 'vitest'
import { cardDefinition } from '../src/data/cards'
import {
  applyBattleAction, createBattle, getEnemyPhaseDetails, getIntent, getPlayRestriction, getRelicRestriction,
  parchmentChoices, previewCardPlay, previewIncomingIntent, previewTurnEnd,
} from '../src/engine/battle'
import { randomFloat } from '../src/engine/rng'
import { applyRunCommand } from '../src/engine/run'
import type { BattleState, CardId, DeckCard, EnemyId, GhostState, RelicId } from '../src/engine/types'
import { runBeforeNode } from './v13-replay'

const RELIC_DECK: readonly DeckCard[] = ['observe', 'gaze', 'bullet', 'domain', 'sneak', 'bag', 'evacuate', 'breathe', 'bullet']

function duel(deck: readonly DeckCard[], enemy: EnemyId, relics: readonly RelicId[] = [], ghosts?: GhostState[], hp?: number) {
  return createBattle({ seed: 145, deck, enemy, relics: relics.map(id => ({ id, spent: false })), ghosts, hp })
}

function inHand(state: BattleState, id: CardId) {
  const card = state.hand.find(card => card.id === id)
  if (!card) throw new Error(`找不到测试手牌 ${id}`)
  return card
}

function play(state: BattleState, id: CardId) {
  return applyBattleAction(state, { type: 'playCard', instanceId: inHand(state, id).instanceId })
}

function activate(state: BattleState, id: RelicId) {
  return applyBattleAction(state, { type: 'activateRelic', id })
}

const end = (state: BattleState) => applyBattleAction(state, { type: 'endTurn' })

describe('灵异遗物', () => {
  it('人皮纸用种子选择复苏目标，取一张牌并保持余牌顺序', () => {
    const start = duel(RELIC_DECK, 'knock', ['parchment'], [
      { id: 'eye', revival: 10 }, { id: 'shadow', revival: 23 },
    ])
    const [roll, nextSeed] = randomFloat(start.rng)
    const opened = activate(start, 'parchment')
    expect(opened).toEqual(activate(start, 'parchment'))
    expect(opened.rng).toBe(nextSeed)
    expect(opened.player.ghosts.map((ghost, index) => ghost.revival - start.player.ghosts[index]!.revival))
      .toEqual(roll < .5 ? [4, 0] : [0, 4])
    const choices = parchmentChoices(opened)
    expect(choices).toEqual(start.drawPile.slice(-3).reverse())
    expect(end(opened)).toBe(opened)
    const ineligible = start.drawPile[0]!
    const refused = applyBattleAction(opened, { type: 'chooseParchment', instanceId: ineligible.instanceId })
    expect(refused).toEqual(opened)
    const selected = choices[1]!
    const next = applyBattleAction(opened, { type: 'chooseParchment', instanceId: selected.instanceId })
    expect(next.hand).toEqual([...start.hand, selected])
    expect(next.drawPile).toEqual(start.drawPile.filter(card => card.instanceId !== selected.instanceId))
    expect(next.parchmentPending).toBe(false)
    expect(getRelicRestriction(next, 'parchment')).toBe('本场已发动')
    expect(activate(next, 'parchment')).toEqual(next)
  })

  it('人皮纸抽牌堆为空时耗用为零，短牌堆只展示实有牌', () => {
    const empty = duel(['bag'], 'knock', ['parchment'])
    expect(getRelicRestriction(empty, 'parchment')).toBe('抽牌堆为空')
    expect(activate(empty, 'parchment')).toEqual(empty)
    const short = duel(RELIC_DECK.slice(0, 6), 'knock', ['parchment'])
    expect(parchmentChoices(activate(short, 'parchment'))).toHaveLength(1)
  })

  it('八音盒免疫规律袭击与直接伤害，预判与实际相同', () => {
    const start = duel(['bag'], 'knock', ['music-box', 'straw-man'])
    let state = activate(start, 'music-box')
    expect(state.musicBoxTurns).toBe(2)
    expect(getRelicRestriction(state, 'music-box')).toBe('本场已发动')
    expect(previewIncomingIntent(state)).toEqual({ damage: 0, blocked: 0, defense: 'music-box' })
    state = applyBattleAction(state, { type: 'attack', rule: 'third-play', level: 3, damage: 30, source: '规律' })
    state = applyBattleAction(state, { type: 'damageHp', amount: 8, source: '直接伤害' })
    expect(state.player.hp).toBe(40)
    expect(state.relics.find(relic => relic.id === 'straw-man')?.spent).toBe(false)
    expect(activate(state, 'music-box')).toEqual(state)
  })

  it('八音盒第二回合结束立即判伤亡，替死娃娃无效', () => {
    const armed = applyBattleAction(duel(['bag'], 'knock', ['music-box']), { type: 'adjustProtection', protection: 'puppet', delta: 1 })
    const one = end(activate(armed, 'music-box'))
    expect(one.musicBoxTurns).toBe(1)
    expect(one.player.hp).toBe(40)
    expect(previewTurnEnd(one)?.defeat).toBe('injury')
    const lost = end(one)
    expect(lost.status).toBe('lost')
    expect(lost.player.hp).toBe(0)
    expect(lost.player.puppet).toBe(1)
    expect(lost.turn).toBe(one.turn)
  })

  it('鬼瓷能抵挡八音盒必死诅咒，关押完成则不计时', () => {
    const start = duel(['bag'], 'knock', ['porcelain', 'music-box'])
    const finalWarning = end(activate(start, 'music-box'))
    expect(previewTurnEnd(finalWarning)?.porcelainShatters).toBe(true)
    const survived = end(finalWarning)
    expect(survived.status).toBe('active')
    expect(survived.player.hp).toBe(1)
    expect(survived.relics.map(relic => relic.id)).toEqual(['music-box'])
    const win = play(applyBattleAction(finalWarning, { type: 'suppress', amount: 30 }), 'bag')
    expect(end(win)).toBe(win)
    expect(win.status).toBe('won')
    expect(win.relics.some(relic => relic.id === 'porcelain')).toBe(true)
  })

  it('鬼瓷挡一次致命伤，1 HP 时再次受击正常判败', () => {
    const start = duel(['bag'], 'knock', ['porcelain'], undefined, 4)
    expect(previewIncomingIntent(start)).toEqual({ damage: 3, blocked: 0, defense: 'porcelain' })
    const hit = (state: BattleState) => applyBattleAction(state, { type: 'damageHp', amount: 10, source: '致命' })
    const saved = hit(start)
    expect(saved.player.hp).toBe(1)
    expect(saved.status).toBe('active')
    expect(saved.relics).toEqual([])
    expect(saved.battleLog.some(line => line.includes('鬼瓷碎裂'))).toBe(true)
    expect(hit(saved).defeat).toBe('injury')
  })

  it('鬼瓷将致命复苏降到 85%，随后继续执行卡牌动作', () => {
    const start = duel(['gaze', 'bag'], 'knock', ['porcelain'], [{ id: 'eye', revival: 89 }])
    const prediction = previewCardPlay(start, inHand(start, 'gaze'))
    expect(prediction?.revival[0]).toEqual({ ghostId: 'eye', initial: 89, peak: 100, final: 85 })
    expect(prediction?.porcelainShatters).toBe(true)
    expect(prediction?.defeat).toBeNull()
    expect(start.relics).toHaveLength(1)
    const saved = play(start, 'gaze')
    expect(saved.player.ghosts[0]?.revival).toBe(85)
    expect(saved.enemy.suppression).toBe(11) // 5 点基础压制与 85% 失控阶段的 6 点加成
    expect(saved.generatedCorruptions).toBe(1)
    expect(saved.player.hp).toBe(38)
    expect(saved.relics).toEqual([])
  })

  it('两鬼同时暴毙时，鬼瓷只保护先结算的一只', () => {
    const start = duel(['bag'], 'knock', ['porcelain'], [{ id: 'eye', revival: 97 }, { id: 'shadow', revival: 97 }])
    const lost = applyBattleAction(start, { type: 'changeRevival', source: '双鬼检验', changes: [
      { id: 'eye', delta: 3 }, { id: 'shadow', delta: 3 },
    ] })
    expect(lost.player.ghosts.map(ghost => ghost.revival)).toEqual([85, 100])
    expect(lost.defeat).toBe('revival')
  })

  it('战斗中鬼瓷碎裂立即从本局移除，后续遗物抽取排除它', () => {
    let run = applyRunCommand({
      ...runBeforeNode('school'), hp: 1, relics: [{ id: 'porcelain', spent: false }],
    }, { type: 'enterNode', id: 'school' })
    run = applyRunCommand(run, { type: 'battleAction', action: { type: 'endTurn' } })
    expect(run.battle?.player.hp).toBe(1)
    expect(run.relics).toEqual([])
    expect(run.porcelainShattered).toBe(true)
    const bus = applyRunCommand({ ...runBeforeNode('bus'), porcelainShattered: run.porcelainShattered }, { type: 'enterNode', id: 'bus' })
    for (let seed = 0; seed < 50; seed += 1) {
      const rescued = applyRunCommand({ ...bus, rng: seed }, { type: 'chooseEvent', id: 'stay' })
      expect(rescued.relics).toHaveLength(1)
      expect(rescued.relics[0]?.id).not.toBe('porcelain')
    }
  })

  it('鬼橱首回合增加 2 AP 并抽 2 张，之后无法再次使用', () => {
    const start = duel(RELIC_DECK, 'knock', ['wardrobe'])
    const traded = activate(start, 'wardrobe')
    expect(traded.player.ap).toBe(5)
    expect(traded.hand).toHaveLength(7)
    expect(traded.wardrobeDebt).toBe(true)
    expect(activate(traded, 'wardrobe')).toEqual(traded)
    const late = end(start)
    expect(getRelicRestriction(late, 'wardrobe')).toBe('仅首回合可交易')
    expect(activate(late, 'wardrobe').wardrobeDebt).toBe(false)
  })

  it('鬼橱欠债随远征传到下一战，开局只收一次', () => {
    let run = applyRunCommand({
      ...runBeforeNode('school'), relics: [{ id: 'wardrobe', spent: false }], deck: RELIC_DECK.slice(0, 7),
    }, { type: 'enterNode', id: 'school' })
    run = applyRunCommand(run, { type: 'battleAction', action: { type: 'activateRelic', id: 'wardrobe' } })
    expect(run.wardrobeDebt).toBe(true)
    const prepared = applyBattleAction(run.battle!, { type: 'suppress', amount: 100 })
    run = applyRunCommand({ ...run, battle: prepared }, { type: 'battleAction', action: { type: 'playCard', instanceId: inHand(prepared, 'bag').instanceId } })
    run = applyRunCommand(run, { type: 'skipReward' })
    expect(run.wardrobeDebt).toBe(true)
    run = applyRunCommand({ ...run, completed: runBeforeNode('elite-5').completed }, { type: 'enterNode', id: 'elite-5' })
    const battle = run.battle!
    expect(battle.wardrobeDebt).toBe(false)
    expect(run.wardrobeDebt).toBe(false)
    expect(battle.generatedCorruptions).toBe(1)
    expect(battle.hand[0]?.id).toBe('corruption')
    expect(battle.player.ghosts[0]!.revival).toBe(run.ghosts[0]!.revival + 6)
    expect(getRelicRestriction(battle, 'wardrobe')).toBeNull()
  })

  it('替死草人第一次规律袭击改为 3 点直伤，保留常规防御', () => {
    const start = applyBattleAction(duel(['bag'], 'knock', ['straw-man']), { type: 'changeBlock', delta: 8 })
    const attack = { type: 'attack', level: 2, damage: 9, source: '敲门声律', rule: 'third-play' } as const
    const first = applyBattleAction(start, attack)
    expect(first.player.hp).toBe(37)
    expect(first.player.block).toBe(8)
    expect(first.relics[0]?.spent).toBe(true)
    const next = applyBattleAction(first, attack)
    expect(next.player.hp).toBe(36)
    expect(next.player.block).toBe(0)
    expect(applyBattleAction(start, { ...attack, rule: undefined }).relics[0]?.spent).toBe(false)
  })

  it('黄金罗盘开局揭示一条规律并增加最高复苏 3%', () => {
    const state = duel(['bag'], 'knock', ['compass'], [{ id: 'eye', revival: 20 }, { id: 'shadow', revival: 31 }])
    expect(state.enemy.rules.map(rule => rule.revealed)).toEqual([true, false])
    expect(state.player.ghosts.map(ghost => ghost.revival)).toEqual([20, 34])
    expect(getRelicRestriction(state, 'compass')).toBe('被动遗物')
    expect(state.battleLog.filter(line => line.includes('黄金罗盘指向'))).toHaveLength(1)
  })

  it('遗物开场代价触发判败时，远征立即结算', () => {
    const run = applyRunCommand({
      ...runBeforeNode('school'), ghosts: [{ id: 'eye', revival: 97 }],
      relics: [{ id: 'compass', spent: false }],
    }, { type: 'enterNode', id: 'school' })
    expect(run.phase).toBe('ending')
    expect(run.ending).toEqual({ won: false, reason: 'revival' })
    expect(run.battle?.turn).toBe(0)
  })
})

describe('新厉鬼与预判', () => {
  it('鬼画回合末生成临时灰烬，1 AP 可将其烧毁', () => {
    const next = end(duel(['bag'], 'painting'))
    expect(next.generatedAshes).toBe(1)
    expect(next.enemy.rules[0]?.revealed).toBe(true)
    expect(next.hand.some(card => card.id === 'bag')).toBe(true)
    const ash = inHand(next, 'ash')
    const burned = play(next, 'ash')
    expect(burned.player.ap).toBe(2)
    expect(burned.exhaustPile).toContainEqual(ash)
    expect(burned.player.ghosts[0]?.revival).toBe(0)
  })

  it('手牌只有污染时鬼画不生成灰烬，遗留灰烬使最高复苏 +5%', () => {
    const start = duel(['ash'], 'painting', [], [{ id: 'eye', revival: 16 }, { id: 'shadow', revival: 38 }])
    const next = end(start)
    expect(next.generatedAshes).toBe(0)
    expect(next.player.ghosts.map(ghost => ghost.revival)).toEqual([16, 43])
    expect(next.exhaustPile[0]?.id).toBe('ash')
  })

  it('鬼剪刀复用真结算预判第一张同类牌的反噬', () => {
    const next = end(play(duel(['sneak', 'bullet', 'bag'], 'scissors', ['straw-man']), 'bullet'))
    expect(previewCardPlay(next, inHand(next, 'bullet'))?.knownRules).toEqual([])
    const revealed = applyBattleAction(next, { type: 'revealRule' })
    const preview = previewCardPlay(revealed, inHand(revealed, 'bullet'))
    expect(preview?.knownRules).toEqual(['repetition'])
    expect(preview?.hpLoss).toBe(3)
    expect(preview?.defense).toBe('straw-man')
    expect(revealed.relics[0]?.spent).toBe(false)
    const after = play(revealed, 'bullet')
    expect(after.player.hp).toBe(revealed.player.hp - 3)
    expect(after.enemy.suppression).toBe(12)
  })

  it('鬼剪刀按首张及前一回合末张计数，低调牌也计入类别', () => {
    const state = end(play(duel(['sneak', 'bullet', 'bag'], 'scissors'), 'bullet'))
    const mixed = play(play(state, 'sneak'), 'bullet')
    expect(mixed.enemy.rules[0]?.revealed).toBe(false)
    expect(mixed.player.hp).toBe(state.player.hp)
    const quiet = end(play(duel(['sneak', 'bullet', 'bag'], 'scissors'), 'sneak'))
    expect(quiet.previousTurnLastKind).toBe('ACTION')
    expect(play(quiet, 'sneak').enemy.rules[0]?.revealed).toBe(true)
  })

  it('饿死鬼每完整结算两回合推进，阶段变化影响意图', () => {
    const start = duel(['bag'], 'starving')
    expect(getEnemyPhaseDetails(start)).toEqual({ phase: 1, roundsUntilGrowth: 2, retreat: 0 })
    expect(getIntent(start)).toMatchObject({ level: 1, damage: 7 })
    const second = end(start)
    expect(second.enemy.phase).toBe(1)
    expect(previewTurnEnd(second)?.phase).toBe(2)
    const third = end(second)
    expect(third.player.hp).toBe(26)
    expect(third.enemy.phase).toBe(2)
    expect(getIntent(third)).toMatchObject({ level: 2, damage: 10 })
  })

  it('主动烧毁或回合末消耗污染都会被饿死鬼吞噬，预判可跨阶段', () => {
    const scene = duel(['ash', 'corruption', 'bag'], 'starving')
    const second = play(scene, 'ash')
    expect(second.enemy.phase).toBe(2)
    expect(second.exhaustPile.some(card => card.id === 'ash')).toBe(true)
    expect(previewIncomingIntent(second).damage).toBe(10)
    expect(previewTurnEnd(second)).toMatchObject({ phase: 3, hpLoss: 14 })
    const after = end(second)
    expect(after.enemy.phase).toBe(3)
    expect(after.player.hp).toBe(26)
    expect(after.exhaustPile.some(card => card.id === 'corruption')).toBe(true)
  })

  it('进入四阶段的回合就回退压制，死机也会回退且阶段不超过四', () => {
    let state = duel(['bag'], 'starving')
    state = applyBattleAction(state, { type: 'pollutionSpent', id: 'ash' })
    state = applyBattleAction(state, { type: 'pollutionSpent', id: 'corruption' })
    state = end(state)
    state = applyBattleAction(state, { type: 'suppress', amount: 66 })
    const fourth = end(state)
    expect(fourth.enemy.phase).toBe(4)
    expect(fourth.enemy.suppression).toBe(58)
    expect(getIntent(fourth)).toMatchObject({ level: 4, damage: 18 })
    const stillFourth = applyBattleAction(fourth, { type: 'pollutionSpent', id: 'ash' })
    expect(stillFourth.enemy.phase).toBe(4)
    expect(end(stillFourth).enemy.suppression).toBe(50)
  })

  it('敲门已揭示时，AP 不足的第三张高调牌没有预警', () => {
    let state = duel(['observe', 'bullet', 'sneak', 'evacuate', 'bag'], 'knock')
    state = play(play(play(state, 'observe'), 'bullet'), 'sneak')
    expect(state.plays.conspicuous).toBe(2)
    expect(state.enemy.rules[0]?.revealed).toBe(true)
    const card = inHand(state, 'evacuate')
    expect(getPlayRestriction(state, card)).toBe('行动点不足')
    expect(previewCardPlay(state, card)).toBeNull()
    const able = applyBattleAction(state, { type: 'gainAp', amount: 1 })
    const preview = previewCardPlay(able, card)
    expect(preview?.knownRules).toEqual(['third-play'])
    expect(preview?.hpLoss).toBe(3)
    expect(play(able, 'evacuate').player.hp).toBe(37)
  })
})

describe('公交车与拼图', () => {
  it('熄火死守支付生命与最高复苏，成功抽取未拥有的遗物', () => {
    const bus = applyRunCommand({
      ...runBeforeNode('bus'), relics: [{ id: 'parchment', spent: false }],
      ghosts: [{ id: 'eye', revival: 40 }, { id: 'shadow', revival: 58 }],
    }, { type: 'enterNode', id: 'bus' })
    const next = applyRunCommand(bus, { type: 'chooseEvent', id: 'stay' })
    expect(next.hp).toBe(34)
    expect(next.gold).toBe(23)
    expect(next.ghosts.map(ghost => ghost.revival)).toEqual([40, 66])
    expect(next.relics).toHaveLength(2)
    expect(next.relics[1]?.id).not.toBe('parchment')
    expect(next.completed.at(-1)).toBe('bus')
    expect(next).toEqual(applyRunCommand(bus, { type: 'chooseEvent', id: 'stay' }))
  })

  it('死守途中致命伤或复苏判败时不会发奖励', () => {
    const bus = applyRunCommand(runBeforeNode('bus'), { type: 'enterNode', id: 'bus' })
    const lethal = applyRunCommand({ ...bus, hp: 6 }, { type: 'chooseEvent', id: 'stay' })
    const revival = applyRunCommand({ ...bus, ghosts: [{ id: 'eye', revival: 92 }] }, { type: 'chooseEvent', id: 'stay' })
    expect(lethal.ending).toEqual({ won: false, reason: 'injury' })
    expect(revival.ending).toEqual({ won: false, reason: 'revival' })
    for (const result of [lethal, revival]) {
      expect(result.gold).toBe(bus.gold)
      expect(result.relics).toEqual([])
      expect(result.completed).toEqual(bus.completed)
    }
  })

  it('安全下车获得 8 黄金并使每只厉鬼复苏 −4%', () => {
    const bus = applyRunCommand({
      ...runBeforeNode('bus'), ghosts: [{ id: 'eye', revival: 1 }, { id: 'shadow', revival: 40 }],
    }, { type: 'enterNode', id: 'bus' })
    const next = applyRunCommand(bus, { type: 'chooseEvent', id: 'get-off' })
    expect(next.hp).toBe(40)
    expect(next.gold).toBe(16)
    expect(next.ghosts.map(ghost => ghost.revival)).toEqual([0, 36])
    expect(next.relics).toEqual([])
  })

  it('公交车致命伤时鬼瓷碎裂并保留 1 HP，随后支付代价并取得奖励', () => {
    const bus = applyRunCommand({
      ...runBeforeNode('bus'), hp: 4, relics: [{ id: 'porcelain', spent: false }],
    }, { type: 'enterNode', id: 'bus' })
    const next = applyRunCommand(bus, { type: 'chooseEvent', id: 'stay' })
    expect(next.hp).toBe(1)
    expect(next.phase).toBe('map')
    expect(next.porcelainShattered).toBe(true)
    expect(next.relics).toHaveLength(1)
    expect(next.relics[0]?.id).not.toBe('porcelain')
    expect(next.lastMessage).toContain('鬼瓷碎裂')
  })

  it('安全屋升级一张指定复制牌，与回血和镇定互斥', () => {
    const start = { ...runBeforeNode('station'), deck: ['gaze', 'gaze', 'corruption', 'bag'] satisfies DeckCard[] }
    const shelter = applyRunCommand(start, { type: 'enterNode', id: 'station' })
    expect(applyRunCommand(shelter, { type: 'upgradeCard', index: 2 })).toEqual(shelter)
    const upgraded = applyRunCommand(shelter, { type: 'upgradeCard', index: 1 })
    expect(shelter.deck[1]).toBe('gaze')
    expect(upgraded.deck).toEqual(['gaze', { id: 'gaze', upgraded: true }, 'corruption', 'bag'])
    expect(upgraded.supply?.restChoice).toBe('upgrade')
    expect(applyRunCommand(upgraded, { type: 'upgradeCard', index: 0 })).toEqual(upgraded)
    expect(applyRunCommand(upgraded, { type: 'useSupply', service: 'bandage' })).toEqual(upgraded)
    expect(applyRunCommand(upgraded, { type: 'useSupply', service: 'stabilize' })).toEqual(upgraded)
  })

  it('旧式字符串牌组与升级牌共存，灵异升压、行动增防、黄金减费', () => {
    const deck: readonly DeckCard[] = ['gaze', { id: 'gaze', upgraded: true }, { id: 'sneak', upgraded: true }, { id: 'bullet', upgraded: true }]
    const start = duel(deck, 'scissors')
    const casts = start.hand.filter(card => card.id === 'gaze')
    expect(casts.map(cardDefinition).map(card => card.revival?.amount).sort()).toEqual([11, 14])
    const upgraded = casts.find(card => card.upgraded)!
    expect(previewCardPlay(start, upgraded)?.revival[0]?.peak).toBe(14)
    let state = applyBattleAction(start, { type: 'playCard', instanceId: upgraded.instanceId })
    expect(state.enemy.suppression).toBe(9)
    expect(state.player.ghosts[0]?.revival).toBe(14)
    state = play(state, 'sneak')
    expect(state.player.block).toBe(9)
    const ap = state.player.ap
    expect(play(state, 'bullet').player.ap).toBe(ap)
  })
})
