import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CARD_LABELS, CARDS } from '../data/cards'
import { EVENTS } from '../data/events'
import { MAP_DEPTH } from '../engine/map'
import { seedFromText } from '../engine/rng'
import { applyRunCommand, createRun, getActiveNode } from '../engine/run'
import type { CardId, CardKind, RunCommand, RunState } from '../engine/types'
import { BattleView } from './BattleView'
import { CardView } from './CardView'
import { Glyph, Modal } from './Controls'
import type { GlyphName } from './Controls'
import { EventModal, RewardModal } from './EventModal'
import { MapRoute, MapView } from './MapView'
import { EndingView, SupplyView } from './RunViews'

const BRIEFING: readonly { icon: GlyphName; title: string; text: string }[] = [
  { icon: 'eye', title: '探明规律', text: '用观察或鬼眼揭示触发条件，避免引来规律袭击。' },
  { icon: 'seal', title: '以黄金关押', text: '把压制推至满格，再用黄金裹尸袋封存厉鬼。' },
  { icon: 'warning', title: '警惕复苏', text: '灵异能力会推高复苏值。任一厉鬼达到 100%，行动终止。' },
]

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!
}

type Panel = 'route' | 'deck' | 'rules'

function Header({ state, openPanel }: { state: RunState | null; openPanel: (panel: Panel) => void }) {
  const tier = getActiveNodeForHeader(state)
  return (
    <header className="site-header">
      <div className="shell site-header__inner">
        <div className="wordmark"><span className="wordmark__emblem" aria-hidden="true"><i /></span><span>鬼域档案</span></div>
        <nav className="site-nav" aria-label="主导航">
          {state ? (
            <button type="button" className="nav-active" onClick={() => openPanel('route')}><Glyph name="route" /> 路线</button>
          ) : <span className="nav-active" aria-current="page"><Glyph name="route" /> 出勤</span>}
          <button type="button" onClick={() => openPanel('deck')}><Glyph name="book" /> {state ? '牌组' : '牌库'}</button>
          <button type="button" onClick={() => openPanel('rules')}><Glyph name="eye" /> 规则</button>
        </nav>
        <div className="site-status"><i aria-hidden="true" />{tier}</div>
      </div>
    </header>
  )
}

function getActiveNodeForHeader(state: RunState | null): string {
  if (!state) return '档案待命'
  if (state.phase === 'ending') return state.ending?.won ? '行动已归档' : '行动中断'
  const layer = getActiveNode(state)?.layer ?? Math.min(MAP_DEPTH, state.completed.length + 1)
  return `第 ${String(layer).padStart(2, '0')} 层 / ${String(MAP_DEPTH).padStart(2, '0')}`
}

function Intro({ onStart }: { onStart: (seed: number) => void }) {
  const [seed, setSeed] = useState('')
  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onStart(seed.trim() ? seedFromText(seed) : randomSeed())
  }

  return (
    <main className="shell intro-page">
      <section className="intro-hero panel" aria-label="七中旧案">
        <div className="intro-hero__image" aria-hidden="true" />
        <div className="intro-hero__copy">
          <p className="chapter-label"><span aria-hidden="true" /> 第一章 <span className="chapter-divider">/</span> 七中旧案</p>
          <h1>神秘复苏<span>鬼域牌局</span></h1>
          <p className="intro-hero__description">鬼无法被杀死。<br />探明规律，压制厉鬼，用黄金完成关押。</p>
          <form className="intro-start" onSubmit={start}>
            <button type="submit" className="button button--primary button--start"><Glyph name="seal" /> 开始调查 <span aria-hidden="true">→</span></button>
            <label className="seed-input"><span>档案种子</span><input value={seed} onChange={event => setSeed(event.target.value)} placeholder="留空随机" maxLength={40} autoComplete="off" /></label>
          </form>
        </div>
        <div className="scene-caption"><span>调查地点</span><strong>七中旧校舍</strong></div>
      </section>
      <section className="briefing" aria-labelledby="briefing-title">
        <h2 id="briefing-title">行动须知</h2>
        <div className="briefing-grid">
          {BRIEFING.map(item => (
            <article key={item.title} className={`brief-item brief-item--${item.icon}`}>
              <span className="brief-item__icon"><Glyph name={item.icon} /></span>
              <div><h3>{item.title}</h3><p>{item.text}</p></div>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

function DeckModal({ deck, onClose }: { deck?: CardId[]; onClose: () => void }) {
  const [filter, setFilter] = useState<CardKind | 'all'>('all')
  const cards = useMemo(() => {
    const counts = new Map<CardId, number>()
    for (const id of deck ?? Object.keys(CARDS) as CardId[]) counts.set(id, (counts.get(id) ?? 0) + 1)
    return [...counts].sort(([left], [right]) => Object.keys(CARDS).indexOf(left) - Object.keys(CARDS).indexOf(right))
  }, [deck])
  const visible = cards.filter(([id]) => filter === 'all' || CARDS[id].kind === filter)
  return (
    <Modal title={deck ? `当前牌组 · ${deck.length} 张` : '牌库'} onClose={onClose} wide>
      <div className="filter-bar" aria-label="筛选牌类">
        <button className="filter-button" type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>全部</button>
        {(Object.keys(CARD_LABELS) as CardKind[]).map(kind => (
          <button className="filter-button" type="button" key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{CARD_LABELS[kind]}</button>
        ))}
      </div>
      {visible.length ? <div className="card-grid">{visible.map(([id, count]) => <CardView key={id} id={id} count={deck ? count : undefined} />)}</div>
        : <p className="empty-state">牌组没有这种牌。</p>}
    </Modal>
  )
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="行动手册" onClose={onClose}>
      <dl className="manual">
        <div><dt>回合与手牌</dt><dd>每回合开始抽 5 张牌，行动点恢复为 3。未用手牌通常进入弃牌堆，保留牌留在手中。</dd></div>
        <div><dt>压制与关押</dt><dd>厉鬼没有血条。压制满格后，厉鬼跳过常规袭击。此时花 1 AP 打出黄金裹尸袋，以结束战斗。</dd></div>
        <div><dt>防御顺序</dt><dd>鬼域层数足够时整次偏移。否则先结算常规防御，红鬼烛再抵消剩余袭击，替死娃娃可替你承受致命伤。鬼域回合末衰减 1 层。</dd></div>
        <div><dt>厉鬼复苏</dt><dd>复苏跨战斗保留。任一厉鬼达到 100% 即失败。双鬼回合末差值不超过 15% 时各减 8%，差值达到 35% 时较高者加 6%。</dd></div>
      </dl>
    </Modal>
  )
}

export function App() {
  const [state, setState] = useState<RunState | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const node = state && getActiveNode(state)

  function start(seed: number) {
    setPanel(null)
    setState(createRun(seed))
  }

  function dispatch(action: RunCommand) {
    setState(current => current ? applyRunCommand(current, action) : current)
  }

  function enter(id: string) {
    dispatch({ type: 'enterNode', id })
  }

  const close = () => setPanel(null)
  let view
  if (!state) {
    view = <Intro onStart={start} />
  } else if (state.phase === 'ending') {
    view = <EndingView
      state={state} onRestart={() => start(randomSeed())}
      onReplay={() => start(state.seed)}
      onTitle={() => { close(); setState(null) }}
    />
  } else if (state.phase === 'supply') {
    view = <SupplyView state={state} dispatch={dispatch} />
  } else if ((state.phase === 'battle' || state.phase === 'reward') && state.battle) {
    view = <BattleView
      key={state.battle.seed} state={state.battle} node={node || undefined}
      onPlay={instanceId => dispatch({ type: 'battleAction', action: { type: 'playCard', instanceId } })}
      onEnd={() => dispatch({ type: 'battleAction', action: { type: 'endTurn' } })}
    />
  } else {
    view = <MapView state={state} onEnter={enter} />
  }

  return (
    <>
      <Header state={state} openPanel={setPanel} />
      {view}
      {state?.phase === 'event' && node?.kind === 'event' && (
        <EventModal event={EVENTS[node.event]} onChoose={id => dispatch({ type: 'chooseEvent', id })} />
      )}
      {state?.phase === 'reward' && (
        <RewardModal cards={state.rewards} message={state.lastMessage} onChoose={id => dispatch({ type: 'chooseReward', id })} />
      )}
      {panel === 'deck' && <DeckModal deck={state?.deck} onClose={close} />}
      {panel === 'rules' && <RulesModal onClose={close} />}
      {panel === 'route' && state && (
        <Modal title="行动路线" kicker="第一章 / 七中旧案" onClose={close} wide>
          <MapRoute state={state} onEnter={state.phase === 'map' ? id => { close(); enter(id) } : undefined} />
        </Modal>
      )}
    </>
  )
}
