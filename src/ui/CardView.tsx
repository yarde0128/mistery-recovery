import { useId } from 'react'
import { CARD_LABELS, cardCopy, cardDefinition } from '../data/cards'
import { GhostMark } from './GhostMark'
import { GHOSTS } from '../data/ghosts'
import type { CardCopy, CardId, CardKind, DeckCard } from '../engine/types'

const CARD_STYLE: Record<CardKind, string> = {
  ACTION: 'action',
  SUPERNATURAL: 'supernatural',
  GOLD_ITEM: 'gold',
  CORRUPTION: 'corruption',
}

interface CardProps {
  id: CardId
  onClick?: () => void
  restriction?: string | null
  warning?: string
  ready?: boolean
  count?: number
  label?: string
  shortcut?: number
  upgraded?: boolean
}

export function groupCards(deck: readonly DeckCard[]) {
  const groups = new Map<string, { key: string; card: CardCopy; count: number }>()
  for (const entry of deck) {
    const card = cardCopy(entry)
    const key = card.upgraded ? `${card.id}+` : card.id
    const group = groups.get(key)
    if (group) group.count += 1
    else groups.set(key, { key, card, count: 1 })
  }
  return [...groups.values()]
}

export function CardView({ id, upgraded = false, onClick, restriction, warning, ready = false, count, label, shortcut }: CardProps) {
  const card = cardDefinition({ id, upgraded })
  const details = useId()
  const ghost = card.revival?.id ?? card.requiresGhost
  const style = CARD_STYLE[card.kind]
  const classes = `card card--${style}${restriction ? ' card--locked' : ''}${ready ? ' card--ready' : ''}${upgraded ? ' card--upgraded' : ''}`
  const content = (
    <>
      <span className="card__header">
        <span className="card__cost" aria-label={card.cost === null ? '不可打出' : `${card.cost} 行动点`}>{card.cost ?? '—'}</span>
        <span className="card__type">{CARD_LABELS[card.kind]}</span>
        {count !== undefined && <span className="card__count">×{count}</span>}
        {shortcut !== undefined && <kbd className="card__shortcut" aria-hidden="true">{shortcut}</kbd>}
      </span>
      <span className="card__art" aria-hidden="true">
        {ghost && ghost !== 'eye' ? <GhostMark id={ghost} /> : <i />}
      </span>
      <span className="card__content" id={details}>
        {warning && <span className="card__warning">{warning}</span>}
        <strong className="card__name">{card.name}</strong>
        <span className="card__description">{card.description}</span>
        <span className="card__tags">
          {card.revival && <span className="card__revival">{GHOSTS[card.revival.id].name} +{card.revival.amount}%</span>}
          {!card.revival && card.requiresGhost && <span>{GHOSTS[card.requiresGhost].name}</span>}
          {card.trait && <span>{card.trait === 'retain' ? '保留' : '消耗'}</span>}
        </span>
      </span>
      {restriction && <span className="card__restriction">{restriction}</span>}
    </>
  )
  return onClick ? (
    <button
      type="button"
      className="card-button"
      data-card-id={id}
      data-upgraded={upgraded || undefined}
      aria-label={label ?? `打出${card.name}`}
      aria-describedby={details}
      aria-disabled={!!restriction}
      aria-keyshortcuts={restriction ? undefined : shortcut?.toString()}
      title={restriction ?? undefined}
      onClick={() => { if (!restriction) onClick() }}
    >
      <span className={classes}>{content}</span>
    </button>
  ) : <article className={classes} data-card-id={id} data-upgraded={upgraded || undefined}>{content}</article>
}
