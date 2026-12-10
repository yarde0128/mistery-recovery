import { CARDS } from './cards'
import { isStunned } from '../engine/battle-state'
import type { BattleAction, EnemyDefinition, EnemyId, EnemyRule, RuleId } from '../engine/types'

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
      return trigger('third-play', { type: 'attack', level: 1, damage: 9, source: '敲门声律' })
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
      return trigger('empty-hand', { type: 'attack', level: 1, damage: 8, source: '落单孤立' })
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
        { type: 'addCorruption' },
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
}
