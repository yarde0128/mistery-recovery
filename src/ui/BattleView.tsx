import { useState } from 'react'
import type { CSSProperties } from 'react'
import { ENEMIES } from '../data/enemies'
import { BALANCE_THRESHOLD, GHOSTS, IMBALANCE_THRESHOLD } from '../data/ghosts'
import { AP_PER_TURN, getIntent, getPlayRestriction, isStunned } from '../engine/battle'
import type { BattleState, CardInstance, MapNode } from '../engine/types'
import { CardView } from './CardView'
import { Glyph, Meter, Modal } from './Controls'

const PILES = {
  drawPile: '抽牌堆',
  discardPile: '弃牌堆',
  exhaustPile: '消耗区',
} as const

type Pile = keyof typeof PILES

function StatusPanel({ state }: { state: BattleState }) {
  const player = state.player
  const [first, second] = player.ghosts
  const difference = first && second ? Math.abs(first.revival - second.revival) : null
  return (
    <section className="fighter panel" aria-label="驭鬼者状态">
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
        {player.ghosts.map(ghost => (
          <div className={`fighter__ghost${ghost.revival > 75 ? ' fighter__ghost--danger' : ''}`} key={ghost.id}>
            <div className="stat-title">
              <span className="ghost-name"><i aria-hidden="true">{GHOSTS[ghost.id].symbol}</i>{GHOSTS[ghost.id].name}</span>
              <strong>{ghost.revival}<small>%</small></strong>
            </div>
            <Meter label={`${GHOSTS[ghost.id].name}复苏`} value={ghost.revival} max={100} tone={ghost.revival > 75 ? 'danger' : 'revival'} />
            {ghost.revival > 75 && <span className="ghost-alert">复苏警戒</span>}
          </div>
        ))}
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

function EnemyPanel({ state }: { state: BattleState }) {
  const enemy = ENEMIES[state.enemy.id]
  const stunned = isStunned(state)
  const intent = getIntent(state)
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
        </div>
        <div className="enemy__suppression">
          <div className="stat-title">
            <span>{stunned ? '可关押' : '厉鬼压制'}</span>
            <strong>{state.enemy.suppression} <small>/ {enemy.maxSuppression}</small></strong>
          </div>
          <Meter label="厉鬼压制" value={state.enemy.suppression} max={enemy.maxSuppression} tone={stunned ? 'ready' : 'suppression'} />
        </div>
      </div>
      <div className="enemy__rules">
        <div className="rules-label"><h3>杀人规律</h3><span>{state.enemy.rules.filter(rule => rule.revealed).length} / {enemy.rules.length} 已揭示</span></div>
        <div className="rules-list">
          {enemy.rules.map(rule => {
            const revealed = state.enemy.rules.some(entry => entry.id === rule.id && entry.revealed)
            return (
              <div className={`rule${revealed ? ' rule--revealed' : ''}`} key={rule.id}>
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
      <button type="button" className="battle-log__toggle" aria-expanded={!folded} aria-controls="battle-log-entries" onClick={onToggle}>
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

export function BattleView({ state, node, onPlay, onEnd }: {
  state: BattleState
  node: MapNode | undefined
  onPlay: (id: string) => void
  onEnd: () => void
}) {
  const [folded, setFolded] = useState(false)
  const [pile, setPile] = useState<Pile | null>(null)
  const canContain = isStunned(state) && state.status === 'active'
  const bag = state.hand.find(card => card.id === 'bag')
  const containHint = canContain
    ? bag && !getPlayRestriction(state, bag) ? '压制已满，打出黄金裹尸袋完成关押。'
      : bag ? '压制已满，关押需要 1 个行动点。' : '压制已满，抽到黄金裹尸袋后即可关押。'
    : '选择手牌打出，或结束回合。'
  return (
    <main className="shell battle-page">
      <div className="battle-heading">
        <div className="battle-location"><span className="eyebrow">第 {node?.layer ?? 1} 层</span><span className="heading-slash">/</span><strong>{node?.name ?? ENEMIES[state.enemy.id].name}</strong></div>
        <span className="turn-indicator">回合 <strong>{String(state.turn).padStart(2, '0')}</strong></span>
      </div>
      <div className={`arena-grid${folded ? ' arena-grid--folded' : ''}`}>
        <StatusPanel state={state} />
        <EnemyPanel state={state} />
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
            <button type="button" className="button button--primary end-turn" disabled={state.status !== 'active'} onClick={onEnd}>结束回合 <span aria-hidden="true">→</span></button>
          </div>
        </div>
        <div className="hand-scroller">
          <div className="hand-cards">
            {state.hand.map((card, index) => {
              const offset = index - (state.hand.length - 1) / 2
              const style = {
                '--angle': `${Math.max(-8, Math.min(8, offset * 2.4))}deg`,
                '--drop': `${Math.min(12, Math.abs(offset) * 3)}px`,
              } as CSSProperties
              const restriction = getPlayRestriction(state, card)
              return (
                <div className="hand-slot" key={card.instanceId} style={style}>
                  <CardView id={card.id} ready={card.id === 'bag' && !restriction} restriction={restriction} onClick={() => onPlay(card.instanceId)} />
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
    </main>
  )
}
