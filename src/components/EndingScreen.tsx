import { ArrowRight, ChevronDown, FileText, RotateCcw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { formatItemAmount, ITEMS, ITEM_KEYS } from '../data/items'
import { DEATHS, ENDINGS, getPaperRecap, RULES, STOPS } from '../data/stops'
import { survivalGrade, survivalSupplies, SURVIVAL_TIERS } from '../engine/gameReducer'
import type { GameState } from '../types/game'

export function EndingScreen({ state, onRestart }: { state: GameState; onRestart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  if (!state.endingId) return null
  const ending = ENDINGS[state.endingId]
  const death = state.deathCause && DEATHS[state.deathCause]
  const grade = state.endingId === 'ENDING_SURVIVE' ? survivalGrade(state) : undefined
  const markedTrap = state.paperEntries.some(({ isTrap, markedSuspicious }) => isTrap && markedSuspicious)
  return (
    <div className="ending-layout">
      <section className="surface ending-card" aria-labelledby="ending-title">
        <div className="ending-eyebrow"><FileText size={17} /> 行程结局 <span>{STOPS[state.stopIndex - 1]}</span></div>
        <h2 id="ending-title" ref={heading} tabIndex={-1}>{ending.title}</h2>
        {death && <p className="ending-cause">{death.title}</p>}
        <p className="ending-description">{death ? death.text : ending.text}</p>
        <div className="ending-stats">
          <div><span>抵达站数</span><strong>{state.stopIndex}<small> / {STOPS.length}</small></strong></div>
          <div><span>厉鬼复苏度</span><strong>{state.revivalRate}<small>%</small></strong></div>
          {grade && (
            <>
              <div><span>剩余物资</span><strong>{survivalSupplies(state).toFixed(2)}<small> 点</small></strong></div>
              <div><span>生还评级</span><strong className="report-grade">{grade}</strong></div>
            </>
          )}
        </div>
        {grade && (
          <details className="ending-rating">
            <summary>查看评级依据 <ChevronDown size={15} /></summary>
            <dl className="ending-supplies">
              {ITEM_KEYS.map((id) => (
                <div key={id}><dt>{ITEMS[id].name}</dt><dd>{formatItemAmount(id, state.inventory[id])}</dd></div>
              ))}
            </dl>
            <p>红烛按剩余百分比折算，其余道具每件计 1 点。</p>
            <ul>
              {SURVIVAL_TIERS.map(({ grade, maxRevival, minSupplies }) => (
                <li key={grade}><strong>{grade} 级</strong> 复苏度 ≤ {maxRevival}%，剩余物资 ≥ {minSupplies} 点</li>
              ))}
              <li><strong>B 级</strong> 其余成功生还的行程</li>
            </ul>
          </details>
        )}
        <button type="button" className="choice-button choice-button--primary ending-restart" onClick={onRestart}>
          <RotateCcw size={16} /><span className="choice-content"><strong>重开行程</strong></span><ArrowRight size={16} />
        </button>
      </section>
      <aside className="surface ending-notes">
        <h3>人皮纸复盘</h3>
        <p>{getPaperRecap(state)}</p>
        {markedTrap && state.flags.frontSeatTrap && <p className="ending-note-muted">你标记过这条提示，后来仍选择了换座。</p>}
        <h3>本次记录的规律</h3>
        <ul>{state.discoveredRules.map((rule) => <li key={rule}>{RULES[rule].title}</li>)}</ul>
      </aside>
    </div>
  )
}
