import { CARDS } from '../data/cards'
import type { CardId, EventDefinition } from '../engine/types'
import { CardView } from './CardView'
import { Glyph, Modal } from './Controls'

export function EventModal({ event, onChoose, onClose }: {
  event: EventDefinition
  onChoose: (id: string) => void
  onClose: () => void
}) {
  return (
    <Modal title={event.title} kicker={event.kicker} onClose={onClose}>
      <p className="event-story">{event.description}</p>
      <div className="event-choices">
        {event.choices.map(choice => (
          <button className="event-choice" key={choice.id} type="button" onClick={() => onChoose(choice.id)}>
            <span className="event-choice__glyph"><Glyph name={choice.id === 'take-shadow' ? 'eye' : 'seal'} /></span>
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
