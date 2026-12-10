import { Bookmark, ChevronDown, ChevronUp, LockKeyhole, NotebookPen, ScrollText } from 'lucide-react'
import { useState } from 'react'
import { RULES, STOPS } from '../data/stops'
import type { GameState, PaperEntry } from '../types/game'
import { useTypewriter } from './useTypewriter'

interface SkinPaperDrawerProps {
  state: GameState
  onSeal: () => void
  onMark: (id: string) => void
}

export function PaperMarkButton({ entry, onMark }: { entry: PaperEntry; onMark: (id: string) => void }) {
  return (
    <button type="button" className="paper-mark" aria-pressed={entry.markedSuspicious} onClick={() => onMark(entry.id)}>
      <Bookmark size={13} /> {entry.markedSuspicious ? '已标记存疑' : '标记存疑'}
    </button>
  )
}

function PaperNote({ entry, animate, onMark }: { entry: PaperEntry; animate: boolean; onMark: (id: string) => void }) {
  const writing = useTypewriter(entry.text, animate, 38)
  return (
    <article className="paper-entry">
      <div className="paper-location">{STOPS[entry.stopIndex - 1]}</div>
      <p onClick={writing.skip}>
        <span aria-hidden="true">{writing.text}</span>
        <span className="sr-only">{entry.text}</span>
      </p>
      <PaperMarkButton entry={entry} onMark={onMark} />
    </article>
  )
}

export function SkinPaperDrawer({ state, onSeal, onMark }: SkinPaperDrawerProps) {
  const [tab, setTab] = useState<'paper' | 'rules'>('paper')
  const [expanded, setExpanded] = useState(true)
  const sealed = state.inventory.goldBoxSealed
  const entries = [...state.paperEntries].reverse()

  return (
    <section className="surface journal-card" aria-label="人皮纸与规律推演笔记">
      <div className="journal-tabs">
        <button type="button" aria-pressed={expanded && tab === 'paper'} aria-controls="journal-content"
          onClick={() => { setTab('paper'); setExpanded(true) }}>
          <ScrollText size={15} /> 人皮纸
        </button>
        <button type="button" aria-pressed={expanded && tab === 'rules'} aria-controls="journal-content"
          onClick={() => { setTab('rules'); setExpanded(true) }}>
          <NotebookPen size={15} /> 规律笔记
        </button>
        <button type="button" className="journal-collapse" aria-expanded={expanded} aria-controls="journal-content"
          aria-label={expanded ? '折叠人皮纸与规律笔记' : '展开人皮纸与规律笔记'} onClick={() => setExpanded(!expanded)}>
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      <div id="journal-content" hidden={!expanded} className="journal-content">
        {tab === 'paper' ? (
          <>
            {sealed || entries.length === 0 ? (
              <div className="paper-empty">
                {sealed ? <LockKeyhole size={20} /> : <ScrollText size={22} />}
                <p>{sealed ? '人皮纸已封存' : '纸面尚无字迹'}</p>
                <small>{sealed ? '黄金盒隔绝了新的提示。' : '字迹会在行程中渗出来。'}</small>
              </div>
            ) : (
              <div className="paper-stack">
                {entries.map((entry, index) => (
                  <PaperNote key={entry.id} entry={entry} animate={index === 0} onMark={onMark} />
                ))}
              </div>
            )}
            <button type="button" className="seal-button" onClick={onSeal} disabled={state.phase !== 'PLAYING'}>
              <LockKeyhole size={14} /> {sealed ? '打开黄金盒' : '用黄金盒封存'}
            </button>
          </>
        ) : (
          <div className="rules-notes">
            {state.discoveredRules.length === 0 ? <p>沿途推演出的规律会记录在这里。</p> : (
              <ul>
                {state.discoveredRules.map((rule) => (
                  <li key={rule}><strong>{RULES[rule].title}</strong><p>{RULES[rule].text}</p></li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
