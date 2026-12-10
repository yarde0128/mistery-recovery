import { CARDS } from '../data/cards'
import type { CardId, EventDefinition } from '../engine/types'
import { CardView } from './CardView'
import { Glyph, Modal } from './Controls'

export function EventModal({ event, onChoose }: {
  event: EventDefinition
  onChoose: (id: string) => void
}) {
  return (
    <Modal title={event.title} kicker={event.kicker}>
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

export function RewardModal({ cards, message, onChoose }: {
  cards: CardId[]
  message: string
  onChoose: (id: CardId) => void
}) {
  return (
    <Modal title="选取战利品" kicker="关押成功" wide>
      <p className="modal__description">{message}从下方选取一张牌加入牌组。</p>
      <div className="reward-grid">
        {cards.map(id => <CardView key={id} id={id} ready onClick={() => onChoose(id)} label={`领取${CARDS[id].name}`} />)}
      </div>
    </Modal>
  )
}
