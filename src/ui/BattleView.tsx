import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { CARD_LABELS, cardDefinition } from '../data/cards'
import { ENEMIES } from '../data/enemies'
import { BALANCE_THRESHOLD, GHOSTS, IMBALANCE_THRESHOLD, PUZZLES, ROPE_BACKLASH, revivalStage } from '../data/ghosts'
import {
  AP_PER_TURN, getEnemyPhaseDetails, getIntent, getPlayRestriction, isStunned,
  parchmentChoices, previewCardPlay, previewIncomingIntent, previewTurnEnd,
} from '../engine/battle'
import type { PlayPreview } from '../engine/battle'
import type { BattleCommand, BattleState, CardInstance, MapNode, RelicState } from '../engine/types'
import { CardView, groupCards } from './CardView'
import { Glyph, Meter, Modal } from './Controls'
import { hasOpenDialog, shortcutKey } from './keyboard'
import { RelicStrip } from './RelicStrip'

const PILES = {
  drawPile: '抽牌堆',
  discardPile: '弃牌堆',
  exhaustPile: '消耗区',
} as const

type Pile = keyof typeof PILES

function StatusPanel({ state, forecast, hits }: {
  state: BattleState
  forecast: PlayPreview | null
  hits: number
}) {
  const player = state.player
  const [first, second] = player.ghosts
  const difference = first && second ? Math.abs(first.revival - second.revival) : null
  const puzzle = second && second.id !== 'eye' ? PUZZLES[second.id] : null
  const missing = player.ghosts.find(ghost => !state.castThisTurn.includes(ghost.id))
  const apSlots = Math.max(AP_PER_TURN, player.ap)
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
          <strong className="ap-pips" aria-label={`${player.ap} / ${apSlots} 行动点`}>
            {Array.from({ length: apSlots }, (_, index) => <i key={index} className={index < player.ap ? 'filled' : ''} />)}
          </strong>
        </div>
        <div><span>鬼域</span><strong>{player.domainLevel} <small>层</small></strong></div>
        <div><span>防御</span><strong>{player.block}</strong></div>
      </div>
      <div className="fighter__ghosts">
        <h3>厉鬼复苏</h3>
        {player.ghosts.map(ghost => {
          const prediction = forecast?.revival.find(change => change.ghostId === ghost.id)
          const stage = revivalStage(ghost.revival)
          const next = prediction && revivalStage(prediction.final)
          const danger = ghost.revival >= 70 || (prediction?.peak ?? 0) >= 70
          const lethal = forecast?.defeat === 'revival' && (prediction?.final ?? 0) >= 100
          const porcelainBreaks = forecast?.porcelainShatters && (prediction?.peak ?? 0) >= 100 && !lethal
          return (
            <div className={`fighter__ghost${danger ? ' fighter__ghost--danger' : ''}`} key={ghost.id}>
              <div className="stat-title">
                <span className="ghost-name"><i aria-hidden="true">{GHOSTS[ghost.id].symbol}</i>{GHOSTS[ghost.id].name}
                  <small className="ghost-stage" title={stage.note}>{stage.name}{next && next !== stage && ` → ${next.name}`}</small>
                </span>
                <strong>
                  {ghost.revival}<small>%</small>
                  {prediction && <span className="revival-preview">+{prediction.peak - prediction.initial}%</span>}
                </strong>
              </div>
              <Meter label={`${GHOSTS[ghost.id].name}复苏`} value={ghost.revival} max={100} forecast={prediction?.peak} tone={danger ? 'danger' : 'revival'} />
              {lethal
                ? <span className="ghost-alert ghost-alert--lethal" role="status">打出即复苏暴毙！</span>
                : porcelainBreaks ? <span className="ghost-alert ghost-alert--lethal" role="status">鬼瓷将碎裂</span>
                  : stage.min >= 70 && <span className="ghost-alert">灵异反噬 2 HP{stage.min === 90 && !state.surged.includes(ghost.id) && ' · 临界可用'}</span>}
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
      {puzzle && <p className="puzzle-status">
        <b>{puzzle.name}</b>
        {state.castThisTurn.length === 2 ? '本回合已触发'
          : state.castThisTurn.length === 1 && missing ? `再出${GHOSTS[missing.id].name}牌`
            : puzzle.bonus}
      </p>}
      {state.solo && <p className="puzzle-status"><b>独行</b>{state.itemPlayed ? '本回合已触发' : '首张道具压制 +6'}</p>}
      {(player.candle > 0 || player.puppet > 0 || state.seals > 0 || state.binding > 0) && (
        <div className="active-protections" aria-label="生效道具">
          {state.seals > 0 && <span>封锁 ×{state.seals}</span>}
          {state.binding > 0 && <span>束缚 {state.binding}{!player.block && !player.domainLevel && ` · 绳 +${ROPE_BACKLASH}%`}</span>}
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
  'music-box': '八音盒庇护',
  'straw-man': '替死草人',
  porcelain: '鬼瓷救命',
}

const PHASE_NAMES = ['一阶段', '二阶段', '三阶段', '四阶段'] as const

function EnemyPanel({ state, playPreview, suppressionGains }: {
  state: BattleState
  playPreview: PlayPreview | null
  suppressionGains: number
}) {
  const enemy = ENEMIES[state.enemy.id]
  const stunned = isStunned(state)
  const intent = getIntent(state)
  const forecast = useMemo(() => previewIncomingIntent(state), [state])
  const endPreview = useMemo(() => previewTurnEnd(state), [state])
  const phase = getEnemyPhaseDetails(state)
  const warnings = enemy.rules.filter(rule => playPreview?.knownRules.includes(rule.id))
  const repetitionShown = state.enemy.rules.some(rule => rule.id === 'repetition' && rule.revealed)
  const phaseProgress = endPreview?.phase
  const defenseNote = forecast.defense ? DEFENSE_LABELS[forecast.defense]
    : forecast.blocked > 0 ? `防御抵消 ${forecast.blocked}` : ''
  return (
    <section className="enemy panel" aria-label="敌方档案">
      <div className={`enemy__visual enemy__visual--${enemy.id}`}>
        <div className="enemy__image" aria-hidden="true"><i /></div>
        <div className="enemy__copy">
          <p className="eyebrow">{enemy.subtitle}</p>
          <h2>{enemy.name}{phase && <span className="enemy-stage" data-phase={phase.phase}>{PHASE_NAMES[phase.phase - 1]}</span>}</h2>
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
          {phase && (
            <p className="enemy-phase-hint">
              {phase.retreat > 0 ? `回合末压制回退 ${phase.retreat} 点`
                : phaseProgress !== undefined && phaseProgress > phase.phase ? `回合末将进入${PHASE_NAMES[phaseProgress - 1]}`
                  : `再结算 ${phase.roundsUntilGrowth} 回合或吞噬污染后成长`}
            </p>
          )}
          {endPreview?.defeat
            ? <p className="intent-forecast intent-forecast--damage">结束回合将{endPreview.defeat === 'revival' ? '触发致命复苏' : '因致命伤判败'}</p>
            : endPreview?.porcelainShatters
              ? <p className="intent-forecast intent-forecast--damage">结束回合将消耗鬼瓷</p>
              : endPreview && endPreview.hpLoss !== forecast.damage && (phase || endPreview.knownRules.length > 0)
                && <p className="intent-forecast">回合结算预计失去 {endPreview.hpLoss} HP</p>}
        </div>
        <div className="enemy__suppression">
          <div className="stat-title">
            <span>{stunned ? '可关押' : '厉鬼压制'}{state.binding > 0 && ` · 回合末 +${state.binding}`}</span>
            <strong>{state.enemy.suppression} <small>/ {enemy.maxSuppression}</small></strong>
          </div>
          <Meter label="厉鬼压制" value={state.enemy.suppression} max={enemy.maxSuppression} tone={stunned ? 'ready' : 'suppression'} flash={suppressionGains} />
        </div>
      </div>
      <div className="enemy__rules">
        <div className="rules-label">
          <h3>杀人规律</h3>
          {warnings.length > 0
            ? <span className="rule-warning" role="status">将触发{warnings.map(rule => rule.name).join('、')}{!!playPreview?.hpLoss && ` · ${playPreview.hpLoss} HP`}</span>
            : repetitionShown && state.previousTurnLastKind
              ? <span>上回合末张 · {CARD_LABELS[state.previousTurnLastKind]}</span>
            : <span>{state.enemy.rules.filter(rule => rule.revealed).length} / {enemy.rules.length} 已揭示</span>}
        </div>
        <div className="rules-list">
          {enemy.rules.map(rule => {
            const revealed = state.enemy.rules.some(entry => entry.id === rule.id && entry.revealed)
            return (
              <div className={`rule${revealed ? ' rule--revealed' : ''}${playPreview?.knownRules.includes(rule.id) ? ' rule--imminent' : ''}`} key={rule.id}>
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

function previewText(preview: PlayPreview) {
  const delta = (name: string, n: number) => n ? name + (n > 0 ? ' +' : ' ') + n : ''
  return [
    preview.defeat && '打出将判败',
    delta('压制', preview.suppression), delta('束缚', preview.binding),
    delta('封锁', preview.seals), delta('HP', -preview.hpLoss),
    delta('侵蚀', preview.newPollution),
    preview.lockedCard && `锁住${cardDefinition(preview.lockedCard).name}`,
  ].filter(Boolean).join(' · ')
}

function PileCards({ cards }: { cards: CardInstance[] }) {
  if (!cards.length) return <p className="empty-state">这个区域还没有牌。</p>
  return <div className="card-grid">{groupCards(cards).map(({ key, card, count }) => <CardView key={key} {...card} count={count} />)}</div>
}

export function BattleView({ state, node, onAction, runRelics, onReopenReward }: {
  state: BattleState
  node: MapNode | undefined
  onAction: (command: BattleCommand) => void
  runRelics: readonly RelicState[]
  onReopenReward?: () => void
}) {
  const [folded, setFolded] = useState(() => window.matchMedia('(max-width: 820px)').matches)
  const [pile, setPile] = useState<Pile | null>(null)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [parchmentHidden, setParchmentHidden] = useState(false)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const previousState = useRef(state)
  const [feedback, setFeedback] = useState({ hits: 0, suppressionGains: 0 })
  const canContain = isStunned(state) && state.status === 'active' && !state.parchmentPending
  const bag = state.hand.find(card => card.id === 'bag')
  const canPlayBag = !!bag && getPlayRestriction(state, bag) === null
  const containHint = canContain
    ? canPlayBag ? '压制已满，打出黄金裹尸袋完成关押。'
      : bag ? '压制已满，关押需要 1 个行动点。' : '压制已满，抽到黄金裹尸袋后即可关押。'
    : state.parchmentPending ? '请先选定人皮纸上的牌。' : null
  const inspected = state.hand.find(card => card.instanceId === hoveredId)
    ?? state.hand.find(card => card.instanceId === focusedId)
  const predictions = useMemo(() => new Map(
    state.hand.map(card => [card.instanceId, previewCardPlay(state, card)]),
  ), [state])
  const forecast = (inspected && predictions.get(inspected.instanceId)) ?? null
  const hint = forecast && previewText(forecast)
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
    if (state.parchmentPending) setParchmentHidden(false)
    else if (canPlayBag) setConfirmEnd(true)
    else onAction({ type: 'endTurn' })
  }, [canPlayBag, onAction, state.parchmentPending, state.status])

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
          onAction({ type: 'playCard', instanceId: slot.instanceId })
        }
      }
    }
    window.addEventListener('keydown', handleBattleShortcut)
    return () => window.removeEventListener('keydown', handleBattleShortcut)
  }, [onAction, requestEnd, state])

  return (
    <main className="shell battle-page">
      <div className="battle-heading">
        <div className="battle-location">
          <span className="eyebrow">第 {node?.layer ?? 1} 层</span><span className="heading-slash">/</span>
          <strong>{node?.name ?? ENEMIES[state.enemy.id].name}</strong>
          {node?.kind === 'elite' && <span className="elite-indicator">精英战</span>}
        </div>
        <div className="battle-toolbar">
          <RelicStrip
            relics={state.status === 'active' ? state.relics : runRelics} wardrobeDebt={state.wardrobeDebt}
            battle={state.status === 'active' ? state : undefined}
            onActivate={id => {
              setParchmentHidden(false)
              onAction({ type: 'activateRelic', id })
            }}
          />
          <span className="turn-indicator">回合 <strong>{String(state.turn).padStart(2, '0')}</strong></span>
        </div>
      </div>
      <div className={`arena-grid${folded ? ' arena-grid--folded' : ''}`}>
        <StatusPanel state={state} forecast={forecast} hits={feedback.hits} />
        <EnemyPanel state={state} playPreview={forecast} suppressionGains={feedback.suppressionGains} />
        <LogPanel logs={state.battleLog} folded={folded} onToggle={() => setFolded(value => !value)} />
      </div>
      <section className="hand-panel" aria-label="手牌区">
        <div className="hand-controls">
          <div className="hand-controls__title"><h2>手牌 <small>{state.hand.length}</small></h2><p className={forecast?.defeat ? 'danger-hint' : canContain || hint ? 'contain-hint' : ''}>{hint || containHint || <>
            <span className="keys-hint">1–9 出牌 · E 或空格结束回合</span>
            <span className="touch-hint">横滑查看手牌</span>
          </>}</p></div>
          <div className="hand-controls__actions">
            <div className="piles">
              {(Object.keys(PILES) as Pile[]).map(key => (
                <button className="pile-button" key={key} type="button" onClick={() => setPile(key)}>{PILES[key]} <b>{state[key].length}</b></button>
              ))}
            </div>
            {onReopenReward
              ? <button type="button" className="button button--primary end-turn" onClick={onReopenReward}>查看奖励 <span aria-hidden="true">→</span></button>
              : <button type="button" className="button button--primary end-turn" disabled={state.status !== 'active'} aria-keyshortcuts="E Space" onClick={requestEnd}>{state.parchmentPending ? '选取人皮纸' : '结束回合'} <span aria-hidden="true">→</span></button>}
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
              const preview = predictions.get(card.instanceId)
              const warning = preview?.defeat ? '打出将判败'
                : preview?.porcelainShatters ? '鬼瓷将碎裂' : undefined
              return (
                <div
                  className={`hand-slot${preview?.defeat ? ' hand-slot--lethal' : ''}`}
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
                    id={card.id} upgraded={card.upgraded} ready={card.id === 'bag' && !restriction} restriction={restriction} warning={warning}
                    shortcut={index < 9 ? index + 1 : undefined}
                    onClick={() => onAction({ type: 'playCard', instanceId: card.instanceId })}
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
            <button type="button" className="button button--outline" onClick={() => { setConfirmEnd(false); onAction({ type: 'endTurn' }) }}>仍然结束回合</button>
            <button type="button" className="button button--primary" onClick={() => setConfirmEnd(false)}>继续出牌</button>
          </div>
        </Modal>
      )}
      {state.parchmentPending && !parchmentHidden && (
        <Modal title="人皮纸" kicker="遗物 / 抽牌堆顶" onClose={() => setParchmentHidden(true)} wide>
          <p className="modal__description">选取一张加入手牌，其余保持原顺序。</p>
          <div className="reward-grid">
            {parchmentChoices(state).map(card => (
              <CardView key={card.instanceId} id={card.id} upgraded={card.upgraded}
                label={`选取${cardDefinition(card).name}`} onClick={() => onAction({ type: 'chooseParchment', instanceId: card.instanceId })} />
            ))}
          </div>
        </Modal>
      )}
    </main>
  )
}
