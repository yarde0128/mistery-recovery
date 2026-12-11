import type { BattleState, DefeatCause, GhostState, RelicId, RelicState } from './types'

export function isStunned(state: Readonly<BattleState>): boolean {
  return state.enemy.suppression >= state.enemy.maxSuppression
}

export function highestRevival(ghosts: readonly GhostState[]): GhostState | undefined {
  return ghosts.reduce<GhostState | undefined>(
    (best, ghost) => !best || ghost.revival > best.revival ? ghost : best, undefined,
  )
}

export function defeatCause(hp: number, ghosts: readonly GhostState[]): DefeatCause | null {
  const revived = ghosts.find(ghost => ghost.revival >= 100)
  if (revived) return { reason: 'revival', ghostId: revived.id }
  return hp <= 0 ? { reason: 'injury' } : null
}

export function hasRelic(relics: readonly RelicState[], id: RelicId): boolean {
  return relics.some(relic => relic.id === id)
}
