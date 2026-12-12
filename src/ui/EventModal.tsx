import { useState } from 'react'
import { BIND_REVIVAL, GHOSTS, PUZZLES } from '../data/ghosts'
import { GhostMark } from './GhostMark'
import { CARDS } from '../data/cards'
import type { CardId, EventDefinition } from '../engine/types'
import { CardView } from './CardView'
import { Glyph, Modal } from './Controls'

type EventProps = {
  event: EventDefinition
  onChoose: (id: string) => void
  onClose: () => void
}

function ContractModal({ event, onChoose, onClose }: EventProps) {
  const [selected, setSelected] = useState(0)
  const current = event.choices[selected]!
  const bind = current.effects.find(effect => effect.type === 'bindGhost')
  const puzzle = bind && PUZZLES[bind.id]
  const cards = puzzle?.cards ?? ['seal'] as const
  return (
    <Modal title={event.title} kicker={event.kicker} onClose={onClose} wide>
      <p className="event-story">{event.description}</p>
      <div className="contracts" role="group" aria-label="选择驾驭路线">
        {event.choices.map((choice, index) => {
          const ghost = choice.effects.find(effect => effect.type === 'bindGhost')
          return (
            <button type="button" key={choice.id} aria-pressed={index === selected}
              onClick={() => setSelected(index)} className="contract">
              <GhostMark id={ghost?.id ?? 'solo'} />
              <strong>{ghost ? GHOSTS[ghost.id].name : '独行'}</strong>
              <small>{ghost ? PUZZLES[ghost.id].name : '全部封存'}</small>
            </button>
          )
        })}
      </div>
      <div className="contract-detail" aria-live="polite">
        <p>{current.description}</p>
        {puzzle && <p>初始复苏 {BIND_REVIVAL}% · 同回合打出双方灵异牌时，{puzzle.bonus}，每回合一次。</p>}
        <div className="contract-cards">
          {cards.map(id => <div key={id}>
            <strong>{CARDS[id].name}</strong><small>{CARDS[id].cost} AP {CARDS[id].revival && `· +${CARDS[id].revival.amount}%`}</small>
            <p>{CARDS[id].description}</p>
          </div>)}
        </div>
      </div>
      <div className="modal__actions">
        <button type="button" className="button button--primary" onClick={() => onChoose(current.id)}>
          {current.title} <span aria-hidden="true">→</span>
        </button>
      </div>
    </Modal>
  )
}

export function EventModal(props: EventProps) {
  const { event, onChoose, onClose } = props
  if (event.choices.some(choice => choice.effects.some(effect => effect.type === 'bindGhost'))) {
    return <ContractModal {...props} />
  }
  return (
    <Modal title={event.title} kicker={event.kicker} onClose={onClose}>
      <p className="event-story">{event.description}</p>
      <div className="event-choices">
        {event.choices.map(choice => (
          <button className="event-choice" key={choice.id} type="button" onClick={() => onChoose(choice.id)}>
            <span className="event-choice__glyph"><Glyph name="seal" /></span>
            <span><strong>{choice.title}</strong><small>{choice.description}</small></span>
            <span aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

export function RewardModal({ cards, message, onChoose, onSkip, onClose }: {
  cards: CardId[]
  message: string
  onChoose: (id: CardId) => void
  onSkip: () => void
  onClose: () => void
}) {
  return (
    <Modal title="选取战利品" kicker="关押成功" onClose={onClose} wide>
      <p className="modal__description">{message}选取一张牌加入牌组，或跳过奖励。</p>
      <div className="reward-grid">
        {cards.map(id => <CardView key={id} id={id} ready onClick={() => onChoose(id)} label={`领取${CARDS[id].name}`} />)}
      </div>
      <div className="modal__actions">
        <button type="button" className="button button--outline" onClick={onSkip}>跳过（不拿牌）</button>
      </div>
    </Modal>
  )
}
