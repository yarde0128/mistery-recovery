import { Armchair, BusFront, RadioTower, Route } from 'lucide-react'
import { STOPS } from '../data/stops'
import type { BusStatus, GameState } from '../types/game'

const BUS_STATUS: Record<BusStatus, string> = {
  DRIVING: '正常行驶',
  STOPPING: '靠站停稳',
  STALLED: '车辆熄火',
  OVERLOADED: '满员超载',
}

const digits = (count: number) => String(count).padStart(2, '0')

const LED_SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

function GhostCount({ count }: { count: number }) {
  const number = digits(count)
  return (
    <strong className="ghost-digits" data-testid="ghost-count">
      <span className="sr-only">{number}</span>
      {[...number].map((digit, index) => (
        <span className="led-digit" key={index} aria-hidden="true">
          {[...'abcdefg'].map((segment) => (
            <i key={segment} className={'led-segment led-segment--' + segment} data-lit={LED_SEGMENTS[Number(digit)].includes(segment)} />
          ))}
        </span>
      ))}
    </strong>
  )
}

export function BusHeaderHUD({ state }: { state: GameState }) {
  const title = state.phase === 'TITLE'
  const ghostCount = state.busStatus === 'STALLED' ? 0 : title ? 29 : state.ghostCount
  const seat = title ? '未登车' : !state.isOnBus ? '车厢外' : state.hasSeat ? '已就座' : '无座'

  return (
    <section className={'bus-hud bus-hud--' + state.busStatus.toLowerCase()} aria-label="车载电子屏">
      <div className="hud-cell">
        <span className="hud-label"><BusFront size={15} /> 车辆状态</span>
        <div className="hud-status"><span className="status-lamp" />{BUS_STATUS[state.busStatus]}</div>
      </div>
      <div className="hud-cell">
        <span className="hud-label" title="电子屏只统计厉鬼，包含驭鬼者体内的鬼"><RadioTower size={15} /> 车内厉鬼</span>
        <div className="hud-reading">
          <GhostCount count={ghostCount} />
          <span>只</span>
        </div>
      </div>
      <div className="hud-cell">
        <span className="hud-label"><Route size={15} /> 路线进度</span>
        <div className="hud-reading">
          <strong>{digits(state.stopIndex)}</strong><span className="hud-total"> / {digits(STOPS.length)}</span>
          <span className="route-dots" aria-hidden="true">
            {STOPS.map((stop, index) => (
              <i key={stop} className={index < state.stopIndex ? 'route-dot-active' : ''} />
            ))}
          </span>
        </div>
      </div>
      <div className="hud-cell">
        <span className="hud-label"><Armchair size={15} /> 座位状态</span>
        <div className="hud-status hud-seat">{seat}<span>{state.maxSeats} 座</span></div>
      </div>
    </section>
  )
}
