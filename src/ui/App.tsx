import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CARD_LABELS, CARDS, cardDefinition } from '../data/cards'
import { EVENTS } from '../data/events'
import { BALANCE_RELIEF, BALANCE_THRESHOLD, IMBALANCE_PENALTY, IMBALANCE_THRESHOLD, ROPE_BACKLASH, STAGES } from '../data/ghosts'
import { MAP_DEPTH } from '../engine/map'
import { seedFromText } from '../engine/rng'
import { applyRunCommand, createRun, getActiveNode } from '../engine/run'
import type { CardId, CardKind, DeckCard, RunCommand, RunState } from '../engine/types'
import { BattleView } from './BattleView'
import { CardView, groupCards } from './CardView'
import { Glyph, Modal } from './Controls'
import type { GlyphName } from './Controls'
import { EventModal, RewardModal } from './EventModal'
import { hasOpenDialog, shortcutKey } from './keyboard'
import { MapRoute, MapView } from './MapView'
import { EndingView, SupplyView } from './RunViews'

const BRIEFING: readonly { icon: GlyphName; title: string; text: string }[] = [
  { icon: 'eye', title: '探明规律', text: '用观察或鬼眼揭示触发条件，避免引来规律袭击。' },
  { icon: 'seal', title: '以黄金关押', text: '把压制推至满格，再用黄金裹尸袋封存厉鬼。' },
  { icon: 'warning', title: '警惕复苏', text: '复苏越高，压制越强。第三层可驾驭第二只厉鬼，借双鬼互制降低复苏。' },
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
          <button type="button" aria-keyshortcuts={state ? 'D' : undefined} title={state ? '牌组（D）' : undefined} onClick={() => openPanel('deck')}><Glyph name="book" /> {state ? '牌组' : '牌库'}</button>
          <button type="button" onClick={() => openPanel('rules')}><Glyph name="eye" /> 规则</button>
        </nav>
        <div className="site-status"><i aria-hidden="true" />{tier}</div>
      </div>
    </header>
  )
}

function getActiveNodeForHeader(state: RunState | null): string {
  if (!state) return 'v1.3 · 灵异拼图'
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
        <h2 id="briefing-title">行动须知 <small>灵异拼图 · 十层调查</small></h2>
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

function DeckModal({ deck, onClose }: { deck?: DeckCard[]; onClose: () => void }) {
  const [filter, setFilter] = useState<CardKind | 'all'>('all')
  const cards = useMemo(() => groupCards(deck ?? Object.keys(CARDS) as CardId[]), [deck])
  const visible = cards.filter(({ card }) => filter === 'all' || cardDefinition(card).kind === filter)
  return (
    <Modal title={deck ? `当前牌组 · ${deck.length} 张` : '牌库'} onClose={onClose} wide>
      <div className="filter-bar" aria-label="筛选牌类">
        <button className="filter-button" type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>全部</button>
        {(Object.keys(CARD_LABELS) as CardKind[]).map(kind => (
          <button className="filter-button" type="button" key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{CARD_LABELS[kind]}</button>
        ))}
      </div>
      {visible.length ? <div className="card-grid">{visible.map(({ key, card, count }) => <CardView key={key} {...card} count={deck ? count : undefined} />)}</div>
        : <p className="empty-state">牌组没有这种牌。</p>}
    </Modal>
  )
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="行动手册" onClose={onClose}>
      <dl className="manual">
        <div><dt>回合与手牌</dt><dd>每回合开始抽 5 张牌，行动点恢复为 3。未用手牌通常进入弃牌堆，保留牌留在手中。</dd></div>
        <div><dt>压制与关押</dt><dd>压制满格时，厉鬼跳过常规袭击。此时打出黄金裹尸袋完成关押。</dd></div>
        <div><dt>防御顺序</dt><dd>八音盒和替死草人先接管适用的袭击。随后依序结算鬼域、红鬼烛和常规防御。替死娃娃与鬼瓷保护致命伤。鬼域每回合末衰减 1 层。</dd></div>
        <div><dt>厉鬼复苏</dt><dd>复苏跨战斗保留。任一厉鬼达到 100% 即失败。双鬼差值不超过 {BALANCE_THRESHOLD}% 时各减 {BALANCE_RELIEF}%，差值达到 {IMBALANCE_THRESHOLD}% 时较高者加 {IMBALANCE_PENALTY}%。</dd></div>
        <div><dt>灵异拼图</dt><dd>第三层选择灵异拼图，可驾驭第二只厉鬼。同一回合各打出一张双方的灵异牌，触发一次组合效果，顺序不限。鬼影额外压制 4 点，鬼手获得 1 层封锁，鬼绳积攒 6 点束缚。选择独行则每回合首张道具额外压制 6 点。</dd></div>
        <div><dt>封锁与束缚</dt><dd>每层封锁抵消一次规律效果，可跨回合保留。出牌触发的规律先于牌面效果结算。束缚在回合末、常规袭击前转为等量压制。若此时防御和鬼域均为零，鬼绳复苏 +{ROPE_BACKLASH}%。提前收紧可避免反噬。</dd></div>
        <div><dt>复苏阶段</dt><dd>灵异牌支付复苏代价后，按对应厉鬼当前阶段结算。复苏下降会降阶。</dd>
          {STAGES.map(stage => <dd className="stage-row" key={stage.min}><b>{stage.min}% · {stage.name}</b><span>{stage.note}</span></dd>)}
        </div>
        <div><dt>快捷键</dt><dd>1–9 出牌，E 或空格结束回合，D 打开或关闭牌组，L 折叠或展开日志，Esc 关闭弹窗。</dd></div>
        <div><dt>路线与遗物</dt><dd>沿路线连线前进，精英战会掉落遗物。聚焦或悬停遗物可查看能力和代价。第八层黄金库房可移除侵蚀、精简牌组和购买遗物。安全屋可选休整、镇定或升级一张牌。</dd></div>
      </dl>
    </Modal>
  )
}

export function App() {
  const [state, setState] = useState<RunState | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [dismissedChoice, setDismissedChoice] = useState<string | null>(null)
  const node = state && getActiveNode(state)
  const hasRun = state !== null
  const choice = state && (state.phase === 'event' || state.phase === 'reward')
    ? `${state.phase}:${state.activeNodeId}`
    : null
  const choiceHidden = choice !== null && choice === dismissedChoice
  const dismissChoice = () => setDismissedChoice(choice)
  const reopenChoice = () => setDismissedChoice(null)

  useEffect(() => {
    if (!hasRun) return
    function handleDeckShortcut(event: KeyboardEvent) {
      if (shortcutKey(event) !== 'd' || (panel !== 'deck' && hasOpenDialog())) return
      event.preventDefault()
      setPanel(panel === 'deck' ? null : 'deck')
    }
    window.addEventListener('keydown', handleDeckShortcut)
    return () => window.removeEventListener('keydown', handleDeckShortcut)
  }, [hasRun, panel])

  function start(seed: number) {
    setPanel(null)
    setDismissedChoice(null)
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
      onAction={action => dispatch({ type: 'battleAction', action })}
      runRelics={state.relics}
      onReopenReward={choiceHidden ? reopenChoice : undefined}
    />
  } else {
    view = <MapView state={state} onEnter={enter} onReopenEvent={choiceHidden ? reopenChoice : undefined} />
  }

  return (
    <>
      <Header state={state} openPanel={setPanel} />
      {view}
      {!choiceHidden && state?.phase === 'event' && node?.kind === 'event' && (
        <EventModal event={EVENTS[node.event]} onChoose={id => dispatch({ type: 'chooseEvent', id })} onClose={dismissChoice} />
      )}
      {!choiceHidden && state?.phase === 'reward' && (
        <RewardModal
          cards={state.rewards} message={state.lastMessage}
          onChoose={id => dispatch({ type: 'chooseReward', id })}
          onSkip={() => dispatch({ type: 'skipReward' })}
          onClose={dismissChoice}
        />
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
