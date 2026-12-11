import { useId } from 'react'
import { RELICS } from '../data/relics'
import { getRelicRestriction } from '../engine/battle'
import type { BattleState, RelicId, RelicState } from '../engine/types'

function RelicBadge({ relic, battle, onActivate }: {
  relic: RelicState
  battle?: BattleState
  onActivate?: (id: RelicId) => void
}) {
  const definition = RELICS[relic.id]
  const tip = useId()
  const restriction = battle && definition.activate ? getRelicRestriction(battle, relic.id) : null
  const turns = relic.id === 'music-box' ? battle?.musicBoxTurns ?? 0 : 0
  const exhausted = !!battle && turns === 0 && (relic.spent || restriction !== null)
  const action = definition.activate && battle && onActivate
  const status = turns > 0 ? `余 ${turns} 回合`
    : battle && relic.spent ? '本场已用'
      : restriction ?? (definition.activate ? battle ? '可发动' : '每战一次' : '被动')
  const alert = turns === 1 ? ' relic-badge--urgent' : ''
  const face = (
    <>
      <span className="relic-icon" data-relic-icon={relic.id} aria-hidden="true" />
      <span className="relic-badge__label"><strong>{definition.name}</strong><small>{status}</small></span>
    </>
  )

  return (
    <span className={`relic-badge${exhausted ? ' relic-badge--spent' : ''}${alert}`} data-relic-id={relic.id}>
      {action
        ? <button className="relic-badge__face" type="button" aria-disabled={!!restriction} aria-describedby={tip}
            aria-label={`发动${definition.name}`} onClick={() => { if (!restriction) action(relic.id) }}>{face}</button>
        : <span className="relic-badge__face" tabIndex={0} aria-describedby={tip}>{face}</span>}
      <span className="relic-tooltip" id={tip} role="tooltip">
        <strong>{definition.name}</strong><span>{definition.benefit}</span><em>{definition.drawback}</em>
      </span>
    </span>
  )
}

export function RelicStrip({ relics, wardrobeDebt, battle, onActivate }: {
  relics: readonly RelicState[]
  wardrobeDebt: boolean
  battle?: BattleState
  onActivate?: (id: RelicId) => void
}) {
  return (
    <div className="relic-strip" aria-label="灵异遗物">
      <span className="relic-strip__heading">遗物</span>
      {relics.length === 0 && <span className="relic-strip__empty">暂无</span>}
      {relics.map(relic => <RelicBadge key={relic.id} relic={relic} battle={battle} onActivate={onActivate} />)}
      {wardrobeDebt && <span className="relic-strip__debt" title="下一战收债，复苏各 +6% 并加入侵蚀">鬼橱欠债</span>}
    </div>
  )
}
