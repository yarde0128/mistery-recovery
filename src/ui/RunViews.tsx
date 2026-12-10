import { CARDS } from '../data/cards'
import { SUPPLY_RULES } from '../data/events'
import { MAP_DEPTH } from '../engine/map'
import type { RunCommand, RunState } from '../engine/types'
import { CardView } from './CardView'
import { Glyph } from './Controls'
import { RunVitals } from './MapView'
import { getActiveNode } from '../engine/run'

export function SupplyView({ state, dispatch }: { state: RunState; dispatch: (action: RunCommand) => void }) {
  const supply = state.supply
  if (!supply) return null
  const node = getActiveNode(state)
  const cache = supply.id === 'cache'
  const curseCount = state.deck.filter(id => id === 'corruption').length
  const purgeUsed = supply.used.includes('purge')
  const cannotPurge = purgeUsed || curseCount === 0 || state.gold < SUPPLY_RULES.purgePrice
  return (
    <main className="shell supply-page">
      <div className="page-heading">
        <div><p className="eyebrow">第 {node?.layer} 层 / 总部支援</p><h1>{node?.name}</h1><p>用黄金整备牌组，再继续调查。</p></div>
        <RunVitals state={state} />
      </div>
      <div className="supply-grid">
        <section className="panel service-panel">
          <div className="panel-heading"><span className="mini-mark">补</span><h2>补给服务</h2>{!cache && <span className="service-choice-note">休整二选一</span>}</div>
          {cache ? (
            <div className="service-row">
              <Glyph name="coin" />
              <div><h3>领取黄金</h3><p>总部支援 {SUPPLY_RULES.cacheGold} 黄金。</p></div>
              <button className="button button--outline" type="button" disabled={supply.used.includes('cache')} onClick={() => dispatch({ type: 'useSupply', service: 'cache' })}>{supply.used.includes('cache') ? '已领取' : '领取'}</button>
            </div>
          ) : (
            <>
              <div className="service-row">
                <Glyph name="cross" />
                <div><h3>包扎休整</h3><p>恢复 {SUPPLY_RULES.bandageHp} HP。</p></div>
                <button className="button button--outline" type="button" aria-label="包扎休整" disabled={supply.restChoice !== null} onClick={() => dispatch({ type: 'useSupply', service: 'bandage' })}>{supply.restChoice === 'bandage' ? '已选' : '包扎'}</button>
              </div>
              <div className="service-row">
                <Glyph name="eye" />
                <div><h3>压制镇定</h3><p>所有厉鬼复苏 −{SUPPLY_RULES.stabilizeRevival}%。</p></div>
                <button className="button button--outline" type="button" aria-label="压制镇定" disabled={supply.restChoice !== null} onClick={() => dispatch({ type: 'useSupply', service: 'stabilize' })}>{supply.restChoice === 'stabilize' ? '已选' : '镇定'}</button>
              </div>
              <div className="service-row">
                <Glyph name="seal" />
                <div><h3>移除侵蚀</h3><p>牌组中的侵蚀 {curseCount} 张。</p></div>
                <button className="button button--outline" type="button" disabled={cannotPurge} onClick={() => dispatch({ type: 'useSupply', service: 'purge' })}>{purgeUsed ? '已移除' : `${SUPPLY_RULES.purgePrice} 黄金移除`}</button>
              </div>
            </>
          )}
        </section>
        <section className="panel stock-panel">
          <div className="panel-heading"><span className="mini-mark">金</span><h2>黄金商店</h2></div>
          <div className="shop-offers">
            {supply.offers.map(offer => (
              <div className="shop-offer" key={offer.id}>
                <CardView id={offer.id} />
                <button
                  className="button button--outline" type="button" disabled={offer.bought || state.gold < offer.price}
                  aria-label={`购买${CARDS[offer.id].name} · ${offer.price} 黄金`}
                  onClick={() => dispatch({ type: 'buyCard', id: offer.id })}
                >{offer.bought ? '已购入' : `${offer.price} 黄金`}</button>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="supply-footer">
        <span aria-live="polite">{state.lastMessage}</span>
        <button className="button button--primary" type="button" onClick={() => dispatch({ type: 'leaveSupply' })}>返回路线 <span aria-hidden="true">→</span></button>
      </div>
    </main>
  )
}

export function EndingView({ state, onRestart, onReplay, onTitle }: {
  state: RunState
  onRestart: () => void
  onReplay: () => void
  onTitle: () => void
}) {
  const won = state.ending?.won === true
  const revived = state.ending?.won === false && state.ending.reason === 'revival'
  const title = won ? '关押完成' : revived ? '厉鬼复苏' : '死于灵异袭击'
  const description = won
    ? '鬼差已被收入黄金裹尸袋，七中旧案可以归档。'
    : revived ? '体内厉鬼的复苏值达到 100%，你失去了对它的控制。'
      : '肉体生命归零，出勤记录就此中断。'
  return (
    <main className="shell ending-page">
      <section className={`ending-panel panel${won ? ' ending-panel--won' : ''}`}>
        <div className="ending__art" aria-hidden="true" />
        <div className="ending__body">
          <p className="eyebrow">七中旧案 / 行动结算</p>
          <h1>{title}</h1>
          <p className="ending__description">{description}</p>
          <dl className="ending-stats">
            <div><dt>完成层数</dt><dd>{state.completed.length} <small>/ {MAP_DEPTH}</small></dd></div>
            <div><dt>剩余生命</dt><dd>{state.hp} <small>HP</small></dd></div>
            <div><dt>持有黄金</dt><dd>{state.gold}</dd></div>
          </dl>
          <div className="ending-actions">
            <button type="button" className="button button--primary" onClick={onRestart}>重新出勤 <span aria-hidden="true">→</span></button>
            <button type="button" className="button button--outline" onClick={onReplay}>重放此种子</button>
            <button type="button" className="button button--quiet" onClick={onTitle}>返回标题</button>
          </div>
          <p className="ending-seed">档案种子 {state.seed}</p>
        </div>
      </section>
    </main>
  )
}
