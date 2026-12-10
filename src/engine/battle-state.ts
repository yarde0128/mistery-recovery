import type { BattleState } from './types'

export function isStunned(state: Readonly<BattleState>): boolean {
  return state.enemy.suppression >= state.enemy.maxSuppression
}
