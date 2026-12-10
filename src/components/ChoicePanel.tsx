import { ArrowRight, ChevronDown, Clock3, MoveRight, ScrollText } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { getChoiceDetail } from '../engine/gameReducer'
import type { ChoiceOption, GameState, StoryNode } from '../types/game'
import { PaperMarkButton } from './SkinPaperDrawer'

interface ChoicePanelProps {
  state: GameState
  node: StoryNode
  choices: ChoiceOption[]
  onStart: () => void
  onChoose: (id: string) => void
  onMarkPaper: (id: string) => void
}

export function ChoicePanel({ state, node, choices, onStart, onChoose, onMarkPaper }: ChoicePanelProps) {
  const remaining = state.deadlineAt === null ? 0 : Math.max(0, state.deadlineAt - state.clock)
  const timer = state.deadlineAt !== null ? node.timeout : undefined
  const isTitle = state.phase === 'TITLE'
  const paperHint = !state.inventory.goldBoxSealed && node.paperReveal
    ? state.paperEntries.find(({ id }) => id === node.paperReveal?.id)
    : undefined
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    const element = panel.current
    if (!timer || !element) return
    const bounds = element.getBoundingClientRect()
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      element.scrollIntoView({ block: bounds.height > window.innerHeight ? 'start' : 'nearest' })
    }
  }, [timer, state.sceneVersion])

  return (
    <section className="choice-panel" ref={panel} aria-labelledby="choices-title">
      <div className="panel-heading">
        <h3 id="choices-title"><MoveRight size={16} /> {choices.length || isTitle ? '行动抉择' : '等待'}</h3>
        {(isTitle || choices.length > 0) && <span className="key-hint">按 {isTitle ? '1' : choices.length === 1 ? '1' : '1–' + choices.length} 选择</span>}
      </div>
      {timer && (
        <div className={'scene-timer' + (remaining <= 5000 ? ' scene-timer--urgent' : '')}>
          <div className="timer-caption"><span><Clock3 size={14} /> {timer.label}</span>
            <strong role="timer" aria-label={timer.label}>{Math.ceil(remaining / 1000)}<small> 秒</small></strong>
          </div>
          <div className="timer-track" aria-hidden="true">
            <div style={{ width: (remaining / (timer.seconds * 1000)) * 100 + '%' }} />
          </div>
        </div>
      )}
      {paperHint && (
        <details className="choice-paper" key={state.sceneVersion}>
          <summary><ScrollText size={15} /> 本段人皮纸 <ChevronDown size={14} /></summary>
          <div className="choice-paper-content">
            <p>{paperHint.text}</p>
            <PaperMarkButton entry={paperHint} onMark={onMarkPaper} />
          </div>
        </details>
      )}
      {isTitle && (
        <button type="button" className="choice-button choice-button--primary" onClick={onStart}>
          <span className="choice-key">1</span><span className="choice-content"><strong>登上公交</strong></span><ArrowRight size={17} />
        </button>
      )}
      {choices.length > 0 && (
        <div className={'choice-list' + (choices.length >= 4 ? ' choice-list--grid' : '')}>
          {choices.map((choice, index) => {
            const detail = getChoiceDetail(state, choice)
            return (
              <button type="button" key={choice.id} onClick={() => onChoose(choice.id)}
                className={'choice-button choice-button--' + (choice.tag?.toLowerCase() ?? 'normal')}>
                <span className="choice-key" aria-hidden="true">{index + 1}</span>
                <span className="choice-content"><strong>{choice.label}</strong>{detail && <small>{detail}</small>}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
