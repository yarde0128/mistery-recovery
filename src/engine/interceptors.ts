import { RELICS } from '../data/relics'
import type { EnemyDefinition, RelicState, RuleInterceptor } from './types'

const domain: RuleInterceptor = {
  id: 'domain',
  priority: 10,
  before(action, state) {
    if (action.type !== 'attack' || state.player.domainLevel < action.level) return
    return {
      cancel: true,
      effects: [{ type: 'log', text: `鬼域偏移：第 ${state.player.domainLevel} 层抵消「${action.source}」。`, defense: 'domain' }],
    }
  },
}

const candle: RuleInterceptor = {
  id: 'candle',
  priority: 20,
  before(action, state) {
    if (action.type !== 'attack' || action.damage === 0 || state.player.candle === 0) return
    return {
      cancel: true,
      effects: [
        { type: 'adjustProtection', protection: 'candle', delta: -1 },
        { type: 'log', text: `烛火庇护：抵消「${action.source}」的 ${action.damage} 点伤害。`, defense: 'candle' },
      ],
    }
  },
}

const block: RuleInterceptor = {
  id: 'block',
  priority: 30,
  before(action, state) {
    if (action.type !== 'attack' || state.player.block === 0 || action.damage === 0) return
    const absorbed = Math.min(state.player.block, action.damage)
    const damage = action.damage - absorbed
    return {
      action: { ...action, damage },
      cancel: damage === 0,
      effects: [
        { type: 'changeBlock', delta: -absorbed },
        { type: 'log', text: `常规防御抵消了 ${absorbed} 点伤害。` },
      ],
    }
  },
}

const puppet: RuleInterceptor = {
  id: 'puppet',
  priority: 40,
  before(action, state) {
    if (action.type !== 'damageHp' || action.amount < state.player.hp || state.player.puppet === 0) return
    return {
      cancel: true,
      effects: [
        { type: 'adjustProtection', protection: 'puppet', delta: -1 },
        { type: 'restoreHp', amount: 10 },
        { type: 'log', text: '替死娃娃承受了致命伤，肉体恢复至 10 HP。', defense: 'puppet' },
      ],
    }
  },
}

export function battleInterceptors(enemy: EnemyDefinition, relics: readonly RelicState[]): readonly RuleInterceptor[] {
  const relicRules = relics.flatMap(relic => RELICS[relic.id].rules ?? [])
  return [domain, candle, block, puppet, ...enemy.rules, ...relicRules]
}
