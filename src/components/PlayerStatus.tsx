import { Activity, Coins, Crosshair, Flame } from 'lucide-react'
import { CANDLE_BURN, formatItemAmount, ITEMS, ITEM_KEYS } from '../data/items'
import type { ChoiceOption, GameState, ItemKey } from '../types/game'

const ICONS = {
  redCandle: Flame,
  whiteCandle: Flame,
  goldBullets: Crosshair,
  ghostMoney: Coins,
}

interface PlayerStatusProps {
  state: GameState
  choices: ChoiceOption[]
  onChoose: (id: string) => void
}

export function PlayerStatus({ state, choices, onChoose }: PlayerStatusProps) {
  function itemContents(key: ItemKey) {
    const Icon = ICONS[key]
    const count = formatItemAmount(key, state.inventory[key])
    return (
      <>
        <span className={'item-icon item-icon--' + key}><Icon size={15} strokeWidth={1.7} /></span>
        <span className="item-count">{count}</span>
        <span className="item-name">{ITEMS[key].name}</span>
      </>
    )
  }

  return (
    <section className="surface player-card" aria-labelledby="player-title">
      <div className="panel-heading">
        <h2 id="player-title"><Activity size={16} /> 驭鬼者状态</h2>
        <span className="eye-label">鬼眼</span>
      </div>
      <div className={'revival-meter' + (state.revivalRate >= 70 ? ' revival-meter--critical' : '')}>
        <div className="meter-caption"><span>厉鬼复苏度</span><strong>{state.revivalRate}<small>%</small></strong></div>
        <div className="revival-track" role="progressbar" aria-label="厉鬼复苏度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.revivalRate}>
          <div className="revival-fill" style={{ width: state.revivalRate + '%' }} />
          <div className="revival-threshold" aria-hidden="true" />
        </div>
        <div className="meter-indicators"><span>0%</span><span>70% 危险</span><span>100%</span></div>
      </div>

      <h3 className="inventory-heading">灵异道具</h3>
      <div className="inventory-grid">
        {ITEM_KEYS.map((key) => {
          const available = choices.find((choice) => choice.item === key)
          const active = key === 'redCandle' && state.redCandleLit
          const itemClass = 'item-tile' + (active ? ' item-tile--burning' : '')
          return available ? (
            <button key={key} type="button" className={itemClass} title={ITEMS[key].description} aria-label={available.label}
              onClick={() => onChoose(available.id)}>
              {itemContents(key)}
            </button>
          ) : (
            <div key={key} className={itemClass} title={ITEMS[key].description}>
              {itemContents(key)}
            </div>
          )
        })}
      </div>
      {state.redCandleLit && (
        <div className={'candle-readout candle-readout--' + state.redCandleBurnSpeed.toLowerCase()}>
          <span className="candle-flame" aria-hidden="true" />
          红烛已点燃 · {CANDLE_BURN[state.redCandleBurnSpeed].label}
        </div>
      )}
    </section>
  )
}
