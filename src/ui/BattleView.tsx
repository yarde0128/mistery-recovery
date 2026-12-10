import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { CARDS } from '../data/cards'
import { ENEMIES } from '../data/enemies'
import { BALANCE_THRESHOLD, GHOSTS, IMBALANCE_THRESHOLD } from '../data/ghosts'
import { AP_PER_TURN, getIntent, getPlayRestriction, isStunned, previewIncomingIntent } from '../engine/battle'
import type { BattleState, CardInstance, GhostId, MapNode } from '../engine/types'
import { CardView } from './CardView'
import { Glyph, Meter, Modal } from './Controls'
import { hasOpenDialog, shortcutKey } from './keyboard'

const PILES = {
  drawPile: '抽牌堆',
  discardPile: '弃牌堆',
  exhaustPile: '消耗区',
} as const

type Pile = keyof typeof PILES

interface RevivalForecast {
  ghost: GhostId
  increase: number
  after: number
}

function StatusPanel({ state, forecast, hits }: {
  state: BattleState
  forecast: RevivalForecast | undefined
  hits: number
}) {
  const player = state.player
  const [first, second] = player.ghosts
  const difference = first && second ? Math.abs(first.revival - second.revival) : null
  return (
    <section className="fighter panel" aria-label="驭鬼者状态">
      {hits > 0 && <i className="fighter__hit-flash" key={hits} aria-hidden="true" />}
      <div className="panel-heading"><span className="mini-mark">御</span><h2>驭鬼者</h2></div>
      <div className="fighter__health">
        <div className="stat-title"><span>肉体生命</span><strong>{player.hp} <small>/ {player.maxHp}</small></strong></div>
        <Meter label="肉体生命" value={player.hp} max={player.maxHp} tone={player.hp <= 12 ? 'danger' : 'health'} />
      </div>
      <div className="fighter__resources">
        <div>
          <span>行动点</span>
          <strong className="ap-pips" aria-label={`${player.ap} / ${AP_PER_TURN} 行动点`}>
            {Array.from({ length: AP_PER_TURN }, (_, index) => <i key={index} className={index < player.ap ? 'filled' : ''} />)}
          </strong>
        </div>
        <div><span>鬼域</span><strong>{player.domainLevel} <small>层</small></strong></div>
        <div><span>防御</span><strong>{player.block}</strong></div>
      </div>
      <div className="fighter__ghosts">
        <h3>厉鬼复苏</h3>
        {player.ghosts.map(ghost => {
          const prediction = forecast?.ghost === ghost.id ? forecast : undefined
          const danger = ghost.revival >= 75 || (prediction?.after ?? 0) >= 75
          const lethal = (prediction?.after ?? 0) >= 100
          return (
            <div className={`fighter__ghost${danger ? ' fighter__ghost--danger' : ''}`} key={ghost.id}>
              <div className="stat-title">
                <span className="ghost-name"><i aria-hidden="true">{GHOSTS[ghost.id].symbol}</i>{GHOSTS[ghost.id].name}</span>
                <strong>
                  {ghost.revival}<small>%</small>
                  {prediction && <span className="revival-preview">+{prediction.increase}%</span>}
                </strong>
              </div>
              <Meter label={`${GHOSTS[ghost.id].name}复苏`} value={ghost.revival} max={100} forecast={prediction?.after} tone={danger ? 'danger' : 'revival'} />
              {lethal
                ? <span className="ghost-alert ghost-alert--lethal" role="status">打出即复苏暴毙！</span>
                : danger && <span className="ghost-alert">复苏警戒</span>}
            </div>
          )
        })}
        {difference !== null && (
          <p className={`balance-state${difference >= IMBALANCE_THRESHOLD ? ' balance-state--danger' : ''}`}>
            <span>{difference <= BALANCE_THRESHOLD ? '可互制' : difference >= IMBALANCE_THRESHOLD ? '拼图失衡' : '尚未互制'}</span>
            <span>差值 {difference}%</span>
          </p>
        )}
      </div>
      {(player.candle > 0 || player.puppet > 0) && (
        <div className="active-protections" aria-label="生效道具">
          {player.candle > 0 && <span>烛火庇护 ×{player.candle}</span>}
          {player.puppet > 0 && <span>替死娃娃 ×{player.puppet}</span>}
        </div>
      )}
    </section>
  )
}

const DEFENSE_LABELS = {
  inactive: '',
  stunned: '短暂死机',
  domain: '鬼域偏移',
  candle: '烛火庇护',
  puppet: '替死娃娃',
}

function EnemyPanel({ state, warnThirdPlay, suppressionGains }: {
  state: BattleState
  warnThirdPlay: boolean
  suppressionGains: number
}) {
  const enemy = ENEMIES[state.enemy.id]
  const stunned = isStunned(state)
  const intent = getIntent(state)
  const forecast = useMemo(() => previewIncomingIntent(state), [state])
  const defenseNote = forecast.defense ? DEFENSE_LABELS[forecast.defense]
    : forecast.blocked > 0 ? `防御抵消 ${forecast.blocked}` : ''
  return (
    <section className="enemy panel" aria-label="敌方档案">
      <div className={`enemy__visual enemy__visual--${enemy.id}`}>
        <div className="enemy__image" aria-hidden="true"><i /></div>
        <div className="enemy__copy">
          <p className="eyebrow">{enemy.subtitle}</p>
          <h2>{enemy.name}</h2>
          {state.status === 'won'
            ? <span className="intent intent--ready"><Glyph name="seal" /> 已关押</span>
            : stunned
              ? <span className="intent intent--ready"><Glyph name="seal" /> 短暂死机 · 常规袭击取消</span>
              : (
                <div className="intent">
                  <Glyph name="warning" />
                  <span><strong>{intent.name}</strong><small>回合末 · {intent.level} 层 / {intent.damage} 伤害</small></span>
                </div>
              )}
          {state.status === 'active' && (
            <p className={`intent-forecast${forecast.damage > 0 ? ' intent-forecast--damage' : ''}`} title="按当前状态预判常规意图">
              预计承受 <strong>{forecast.damage}</strong> 点伤害 {defenseNote && <span>（{defenseNote}）</span>}
            </p>
          )}
        </div>
        <div className="enemy__suppression">
          <div className="stat-title">
            <span>{stunned ? '可关押' : '厉鬼压制'}</span>
            <strong>{state.enemy.suppression} <small>/ {enemy.maxSuppression}</small></strong>
          </div>
          <Meter label="厉鬼压制" value={state.enemy.suppression} max={enemy.maxSuppression} tone={stunned ? 'ready' : 'suppression'} flash={suppressionGains} />
        </div>
      </div>
      <div className="enemy__rules">
        <div className="rules-label">
          <h3>杀人规律</h3>
          {warnThirdPlay
            ? <span className="rule-warning" role="status">将触发敲门声律</span>
            : <span>{state.enemy.rules.filter(rule => rule.revealed).length} / {enemy.rules.length} 已揭示</span>}
        </div>
        <div className="rules-list">
          {enemy.rules.map(rule => {
            const revealed = state.enemy.rules.some(entry => entry.id === rule.id && entry.revealed)
            return (
              <div className={`rule${revealed ? ' rule--revealed' : ''}${warnThirdPlay && rule.id === 'third-play' ? ' rule--imminent' : ''}`} key={rule.id}>
                <Glyph name={revealed ? 'warning' : 'eye'} />
                <div><strong>{revealed ? rule.name : '？？？'}</strong><p>{revealed ? rule.description : '尚未发现触发条件'}</p></div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function LogPanel({ logs, folded, onToggle }: { logs: string[]; folded: boolean; onToggle: () => void }) {
  const lastEntries = logs.slice(-60).reverse()
  return (
    <aside className={`battle-log panel${folded ? ' battle-log--folded' : ''}`} aria-label="战斗日志">
      <button type="button" className="battle-log__toggle" aria-expanded={!folded} aria-controls="battle-log-entries" aria-keyshortcuts="L" title="战斗日志（L）" onClick={onToggle}>
        <Glyph name="log" /><span>战斗日志</span><span aria-hidden="true">{folded ? '‹' : '−'}</span>
      </button>
      <ol id="battle-log-entries" hidden={folded} className="battle-log__entries" tabIndex={folded ? -1 : 0}>
        {lastEntries.map((line, index) => {
          const tone = line.includes('触发规律') || line.includes('伤害，剩余') ? 'danger'
            : line.includes('回合开始') || line.includes('已关押') ? 'accent' : 'neutral'
          return <li className={`log-${tone}`} key={`${logs.length - index}-${line}`}>{line}</li>
        })}
      </ol>
      <span className="sr-only" aria-live="polite">{logs.at(-1)}</span>
    </aside>
  )
}

function PileCards({ cards }: { cards: CardInstance[] }) {
  if (!cards.length) return <p className="empty-state">这个区域还没有牌。</p>
  const count = new Map<CardInstance['id'], number>()
  for (const card of cards) count.set(card.id, (count.get(card.id) ?? 0) + 1)
  return <div className="card-grid">{[...count].map(([id, copies]) => <CardView key={id} id={id} count={copies} />)}</div>
}

export function BattleView({ state, node, onPlay, onEnd, onReopenReward }: {
  state: BattleState
  node: MapNode | undefined
  onPlay: (id: string) => void
  onEnd: () => void
  onReopenReward?: () => void
}) {
  const [folded, setFolded] = useState(false)
  const [pile, setPile] = useState<Pile | null>(null)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const previousState = useRef(state)
  const [feedback, setFeedback] = useState({ hits: 0, suppressionGains: 0 })
  const canContain = isStunned(state) && state.status === 'active'
  const bag = state.hand.find(card => card.id === 'bag')
  const canPlayBag = !!bag && getPlayRestriction(state, bag) === null
  const containHint = canContain
    ? canPlayBag ? '压制已满，打出黄金裹尸袋完成关押。'
      : bag ? '压制已满，关押需要 1 个行动点。' : '压制已满，抽到黄金裹尸袋后即可关押。'
    : '1–9 出牌 · E 或空格结束回合'
  const inspected = state.hand.find(card => card.instanceId === hoveredId)
    ?? state.hand.find(card => card.instanceId === focusedId)
  const card = inspected && CARDS[inspected.id]
  const revival = card?.revival
  const ghost = revival && state.player.ghosts.find(entry => entry.id === revival.id)
  const forecast = state.status === 'active' && revival && ghost
    ? { ghost: ghost.id, increase: revival.amount, after: ghost.revival + revival.amount }
    : undefined
  const warnThirdPlay = state.status === 'active' && !!card && card.cost !== null && !card.quiet && (forecast?.after ?? 0) < 100
    && state.plays.conspicuous === 2 && state.enemy.rules.some(rule => rule.id === 'third-play' && rule.revealed)

  useEffect(() => {
    const previous = previousState.current
    previousState.current = state
    const hit = state.player.hp < previous.player.hp
    const suppressionGrew = state.enemy.suppression > previous.enemy.suppression
    if (hit || suppressionGrew) {
      setFeedback(current => ({
        hits: current.hits + Number(hit),
        suppressionGains: current.suppressionGains + Number(suppressionGrew),
      }))
    }
  }, [state])

  const requestEnd = useCallback(() => {
    if (state.status !== 'active') return
    if (canPlayBag) setConfirmEnd(true)
    else onEnd()
  }, [canPlayBag, onEnd, state.status])

  useEffect(() => {
    function handleBattleShortcut(event: KeyboardEvent) {
      const key = shortcutKey(event)
      if (!key || hasOpenDialog()) return
      if (key === 'l') {
        event.preventDefault()
        setFolded(value => !value)
        return
      }
      if (state.status !== 'active') return
      if (key === 'e' || key === ' ') {
        event.preventDefault()
        requestEnd()
      } else if (/^[1-9]$/.test(key)) {
        const slot = state.hand[Number(key) - 1]
        if (slot && !getPlayRestriction(state, slot)) {
          event.preventDefault()
          onPlay(slot.instanceId)
        }
      }
    }
    window.addEventListener('keydown', handleBattleShortcut)
    return () => window.removeEventListener('keydown', handleBattleShortcut)
  }, [onPlay, requestEnd, state])

  return (
    <main className="shell battle-page">
      <div className="battle-heading">
        <div className="battle-location"><span className="eyebrow">第 {node?.layer ?? 1} 层</span><span className="heading-slash">/</span><strong>{node?.name ?? ENEMIES[state.enemy.id].name}</strong></div>
        <span className="turn-indicator">回合 <strong>{String(state.turn).padStart(2, '0')}</strong></span>
      </div>
      <div className={`arena-grid${folded ? ' arena-grid--folded' : ''}`}>
        <StatusPanel state={state} forecast={forecast} hits={feedback.hits} />
        <EnemyPanel state={state} warnThirdPlay={warnThirdPlay} suppressionGains={feedback.suppressionGains} />
        <LogPanel logs={state.battleLog} folded={folded} onToggle={() => setFolded(value => !value)} />
      </div>
      <section className="hand-panel" aria-label="手牌区">
        <div className="hand-controls">
          <div className="hand-controls__title"><h2>手牌 <small>{state.hand.length}</small></h2><p className={canContain ? 'contain-hint' : ''}>{containHint}</p></div>
          <div className="hand-controls__actions">
            <div className="piles">
              {(Object.keys(PILES) as Pile[]).map(key => (
                <button className="pile-button" key={key} type="button" onClick={() => setPile(key)}>{PILES[key]} <b>{state[key].length}</b></button>
              ))}
            </div>
            {onReopenReward
              ? <button type="button" className="button button--primary end-turn" onClick={onReopenReward}>查看奖励 <span aria-hidden="true">→</span></button>
              : <button type="button" className="button button--primary end-turn" disabled={state.status !== 'active'} aria-keyshortcuts="E Space" onClick={requestEnd}>结束回合 <span aria-hidden="true">→</span></button>}
          </div>
        </div>
        <div className="hand-scroller">
          <div className="hand-cards">
            {state.hand.map((card, index) => {
              const offset = index - (state.hand.length - 1) / 2
              const style = {
                '--angle': `${Math.max(-5, Math.min(5, offset * 1.8))}deg`,
                '--drop': `${Math.min(8, Math.abs(offset) * 2.5)}px`,
              } as CSSProperties
              const restriction = getPlayRestriction(state, card)
              return (
                <div
                  className={`hand-slot${card === inspected && (forecast?.after ?? 0) >= 100 ? ' hand-slot--lethal' : ''}`}
                  key={card.instanceId} style={style}
                  onMouseEnter={() => setHoveredId(card.instanceId)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={event => {
                    if (event.target.matches(':focus-visible')) {
                      setFocusedId(card.instanceId)
                      setHoveredId(null)
                    }
                  }}
                  onBlur={() => setFocusedId(null)}
                >
                  <CardView
                    id={card.id} ready={card.id === 'bag' && !restriction} restriction={restriction}
                    shortcut={index < 9 ? index + 1 : undefined}
                    onClick={() => onPlay(card.instanceId)}
                  />
                </div>
              )
            })}
            {state.hand.length === 0 && <p className="empty-state">手牌已用完。结束回合以抽取新牌。</p>}
          </div>
        </div>
      </section>
      {pile && (
        <Modal title={`${PILES[pile]} · ${state[pile].length} 张`} onClose={() => setPile(null)} wide>
          {pile === 'drawPile' && <p className="modal__description">仅显示牌的数量，抽取顺序保持隐藏。</p>}
          <PileCards cards={state[pile]} />
        </Modal>
      )}
      {confirmEnd && (
        <Modal title="现在可以关押" onClose={() => setConfirmEnd(false)}>
          <p className="modal__description">压制已满，手中的黄金裹尸袋可打出。要结束回合吗？</p>
          <div className="modal__actions">
            <button type="button" className="button button--outline" onClick={() => { setConfirmEnd(false); onEnd() }}>仍然结束回合</button>
            <button type="button" className="button button--primary" onClick={() => setConfirmEnd(false)}>继续出牌</button>
          </div>
        </Modal>
      )}
    </main>
  )
}
