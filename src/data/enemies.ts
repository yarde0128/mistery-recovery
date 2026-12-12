import { CARDS } from './cards'
import { isStunned } from '../engine/battle-state'
import type { BattleAction, EnemyDefinition, EnemyId, EnemyPhase, EnemyRule, Intent, RuleId } from '../engine/types'

export const STARVING_GROWTH_PERIOD = 2
export const STARVING_RETREAT = 8

function trigger(id: RuleId, ...effects: BattleAction[]): readonly BattleAction[] {
  return [{ type: 'triggerRule', id, effects }]
}

const thirdPlay: EnemyRule = {
  id: 'third-play',
  priority: 100,
  name: '敲门声律',
  description: '单回合第 3 张高调牌打出时，立即发动 1 层、9 伤害的袭击。',
  after(action, state) {
    if (action.type === 'cardPlayed' && state.plays.conspicuous === 3 && !CARDS[action.card.id].quiet) {
      return trigger('third-play', { type: 'attack', level: 1, damage: 9, source: '敲门声律', rule: 'third-play' })
    }
  },
}

const emptyHand: EnemyRule = {
  id: 'empty-hand',
  priority: 100,
  name: '落单孤立',
  description: '结束回合时若手牌为空，发动 1 层、8 伤害的袭击。',
  after(action, state) {
    if (action.type === 'endTurn' && state.hand.length === 0) {
      return trigger('empty-hand', { type: 'attack', level: 1, damage: 8, source: '落单孤立', rule: 'empty-hand' })
    }
  },
}

const extraDraw: EnemyRule = {
  id: 'extra-draw',
  priority: 100,
  name: '哭声扩散',
  description: '额外抽牌时，弃牌堆加入 1 张灵异侵蚀，复苏最高的厉鬼 +4%。',
  after(action) {
    if (action.type === 'extraDraw') {
      return trigger('extra-draw',
        { type: 'addPollution', id: 'corruption', into: 'discardPile' },
        { type: 'increaseHighestRevival', amount: 4, source: '哭声扩散' },
      )
    }
  },
}

const numbers: EnemyRule = {
  id: 'numbers',
  priority: 100,
  name: '数量压制',
  description: '仅驾驭 1 只厉鬼且鬼差未死机时，回合结束压制回退 10 点。',
  after(action, state) {
    if (action.type === 'afterEnemyIntent' && state.player.ghosts.length === 1 && !isStunned(state)) {
      return trigger('numbers', { type: 'suppress', amount: -10 })
    }
  },
}

const ashes: EnemyRule = {
  id: 'ashes', priority: 100, name: '灰烬侵蚀',
  description: '回合末手中还有非污染牌时，弃牌堆加入一张画布灰烬。可花 1 AP 烧毁手中灰烬。',
  after(action, state) {
    if (action.type === 'endTurn' && state.hand.some(card => CARDS[card.id].kind !== 'CORRUPTION')) {
      return trigger('ashes', { type: 'addPollution', id: 'ash', into: 'discardPile' })
    }
  },
}

const repetition: EnemyRule = {
  id: 'repetition', priority: 100, name: '重复反噬',
  description: '本回合首张牌与上回合末张牌同类时，立即承受 2 层、10 伤害的袭击。',
  after(action, state) {
    if (action.type === 'cardPlayed' && state.plays.count === 1
      && state.previousTurnLastKind === CARDS[action.card.id].kind) {
      return trigger('repetition', { type: 'attack', level: 2, damage: 10, source: '重复反噬', rule: 'repetition' })
    }
  },
}

const growth: EnemyRule = {
  id: 'growth', priority: 100, name: '四阶段成长',
  description: '每结束 2 回合或吞噬 1 张消耗的污染牌，进一阶段。四阶段每回合末压制回退 8 点。',
  after(action, state) {
    const phase = state.enemy.phase
    if (phase === undefined) return
    if (action.type === 'pollutionSpent' && phase < 4) {
      return trigger('growth', { type: 'advanceEnemyPhase', source: `吞噬「${CARDS[action.id].name}」` })
    }
    if (action.type !== 'afterEnemyIntent') return

    const effects: BattleAction[] = []
    const grows = phase < 4 && state.turn % STARVING_GROWTH_PERIOD === 0
    if (grows) effects.push({ type: 'advanceEnemyPhase', source: '完成两回合' })
    if (phase === 4 || (grows && phase === 3)) effects.push({ type: 'suppress', amount: -STARVING_RETREAT })
    if (effects.length > 0) return trigger('growth', ...effects)
  },
}

const STARVING_INTENTS: Record<EnemyPhase, Intent> = {
  1: { name: '窥视活人', level: 1, damage: 7 },
  2: { name: '寻声追猎', level: 2, damage: 10 },
  3: { name: '吞食灵异', level: 3, damage: 14 },
  4: { name: '饥荒降临', level: 4, damage: 18 },
}

export const ENEMIES: Record<EnemyId, EnemyDefinition> = {
  knock: {
    id: 'knock', name: '敲门鬼', subtitle: '七中残响', maxSuppression: 30, gold: 16,
    intents: [
      { name: '叩响旧门', level: 1, damage: 7 },
      { name: '走廊回声', level: 1, damage: 9 },
      { name: '逼近门槛', level: 2, damage: 11 },
    ],
    rules: [thirdPlay, emptyHand],
  },
  infant: {
    id: 'infant', name: '鬼婴', subtitle: '饿死鬼一阶段', maxSuppression: 42, gold: 22,
    intents: [
      { name: '墙后啼哭', level: 1, damage: 9 },
      { name: '循声爬行', level: 2, damage: 11 },
      { name: '扑食', level: 2, damage: 13 },
    ],
    rules: [extraDraw],
  },
  warden: {
    id: 'warden', name: '鬼差', subtitle: '灵异投影', maxSuppression: 60, gold: 30,
    intents: [
      { name: '狱门阴影', level: 2, damage: 11 },
      { name: '索命点卯', level: 2, damage: 14 },
      { name: '落下禁制', level: 3, damage: 16 },
    ],
    rules: [numbers],
  },
  painting: {
    id: 'painting', name: '鬼画衍生体', subtitle: '无名画室 / 精英', maxSuppression: 46, gold: 34,
    intents: [
      { name: '洒落灰烬', level: 1, damage: 8 },
      { name: '逼入画框', level: 2, damage: 11 },
      { name: '焚尽画室', level: 2, damage: 13 },
    ],
    rules: [ashes],
  },
  scissors: {
    id: 'scissors', name: '鬼剪刀诅咒', subtitle: '剪断倒影 / 精英', maxSuppression: 44, gold: 34,
    intents: [
      { name: '剪下残影', level: 1, damage: 8 },
      { name: '断开退路', level: 2, damage: 10 },
      { name: '循迹剪命', level: 2, damage: 13 },
    ],
    rules: [repetition],
  },
  echo: {
    id: 'echo', name: '回声鬼', subtitle: '旧广播室 / 双重规律', maxSuppression: 36, gold: 24,
    intents: [
      { name: '试音', level: 1, damage: 6 },
      { name: '走廊杂音', level: 1, damage: 8 },
      { name: '循环广播', level: 2, damage: 11 },
    ],
    rules: [thirdPlay, repetition],
  },
  starving: {
    id: 'starving', name: '饿死鬼', subtitle: '终局 / 饥荒封锁', maxSuppression: 66, gold: 34,
    intents: [STARVING_INTENTS[1]],
    phaseIntents: STARVING_INTENTS,
    rules: [growth],
  },
}
