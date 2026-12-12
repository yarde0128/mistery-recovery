import { useState } from 'react'
import { CARDS, cardDefinition, canUpgradeCard, cardCopy } from '../data/cards'
import { ENEMIES } from '../data/enemies'
import { SUPPLY_RULES } from '../data/events'
import { MAP_DEPTH } from '../engine/map'
import { availableRelics, canRemoveCard, getActiveNode } from '../engine/run'
import type { CardCopy, RunCommand, RunState } from '../engine/types'
import { CardView } from './CardView'
import { Glyph, Modal } from './Controls'
import { RunVitals } from './MapView'
import { RelicStrip } from './RelicStrip'

type UpgradeOption = { card: CardCopy; index: number }

function UpgradePicker({ options, onChoose, onClose }: {
  options: readonly UpgradeOption[]
  onChoose: (index: number) => void
  onClose: () => void
}) {
  const [index, setIndex] = useState(options[0]?.index)
  const selected = options.find(option => option.index === index)
  if (!selected) return null
  return (
    <Modal title="补全拼图" kicker="安全屋 / 卡牌升级" onClose={onClose}>
      <label className="upgrade-picker">
        <span>选择一张牌</span>
        <select value={index} onChange={event => setIndex(Number(event.target.value))}>
          {options.map(option => (
            <option value={option.index} key={option.index}>{CARDS[option.card.id].name}</option>
          ))}
        </select>
      </label>
      <div className="upgrade-comparison">
        <div><h3>当前</h3><CardView {...selected.card} /></div>
        <div><h3>升级后</h3><CardView id={selected.card.id} upgraded /></div>
      </div>
      <div className="modal__actions">
        <button type="button" className="button button--quiet" onClick={onClose}>取消</button>
        <button type="button" className="button button--primary" onClick={() => onChoose(selected.index)}>确认升级</button>
      </div>
    </Modal>
  )
}

export function SupplyView({ state, dispatch }: { state: RunState; dispatch: (action: RunCommand) => void }) {
  const [removing, setRemoving] = useState<number | null>(null)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const supply = state.supply
  if (!supply) return null
  const node = getActiveNode(state)
  const vault = node?.id === 'vault'
  const removable = state.deck.flatMap((card, index) => canRemoveCard(card) ? [index] : [])
  const cache = supply.id === 'cache'
  const curseCount = state.deck.filter(card => cardCopy(card).id === 'corruption').length
  const purgeUsed = supply.used.includes('purge')
  const cannotPurge = purgeUsed || curseCount === 0 || state.gold < SUPPLY_RULES.purgePrice
  const upgradeOptions = cache ? [] : state.deck.flatMap((card, index) => canUpgradeCard(card) ? [{ card: cardCopy(card), index }] : [])
  const rested = supply.restChoice !== null

  return (
    <main className="shell supply-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">第 {node?.layer} 层 / {cache ? '黄金交易' : '安全屋'}</p>
          <h1>{node?.name}</h1>
          <p>{cache ? '用黄金整备牌组，再继续调查。' : '选择一项整备，为接下来的遭遇做准备。'}</p>
        </div>
        <RunVitals state={state} />
      </div>
      {cache ? (
        <div className="supply-grid">
          <section className="panel service-panel">
            <div className="panel-heading"><span className="mini-mark">补</span><h2>补给服务</h2></div>
            <div className="service-row">
              <Glyph name="coin" />
              <div><h3>领取黄金</h3><p>总部支援 {SUPPLY_RULES.cacheGold} 黄金。</p></div>
              <button className="button button--outline" type="button" disabled={supply.used.includes('cache')} onClick={() => dispatch({ type: 'useSupply', service: 'cache' })}>{supply.used.includes('cache') ? '已领取' : '领取'}</button>
            </div>
            <div className="service-row">
              <Glyph name="seal" />
              <div><h3>移除侵蚀</h3><p>牌组中有 {curseCount} 张侵蚀。</p></div>
              <button className="button button--outline" type="button" disabled={cannotPurge} onClick={() => dispatch({ type: 'useSupply', service: 'purge' })}>{purgeUsed ? '已移除' : `${SUPPLY_RULES.purgePrice} 黄金移除`}</button>
            </div>
            {vault && <>
              <div className="service-row">
                <Glyph name="layers" />
                <div><h3>精简牌组</h3><p>移除一张牌，关押牌和污染牌除外。</p></div>
                <button type="button" className="button button--outline"
                  disabled={supply.used.includes('remove') || !removable.length || state.gold < SUPPLY_RULES.removePrice}
                  onClick={() => setRemoving(removable[0]!)}>
                  {supply.used.includes('remove') ? '已精简' : `${SUPPLY_RULES.removePrice} 黄金选牌`}
                </button>
              </div>
              <div className="service-row">
                <Glyph name="eye" />
                <div><h3>封存遗物</h3><p>随机获得一件未持有的遗物。</p></div>
                <button type="button" className="button button--outline"
                  disabled={supply.used.includes('relic') || !availableRelics(state).length || state.gold < SUPPLY_RULES.relicPrice}
                  onClick={() => dispatch({ type: 'useSupply', service: 'relic' })}>
                  {supply.used.includes('relic') ? '已购入' : `${SUPPLY_RULES.relicPrice} 黄金购买`}
                </button>
              </div>
            </>}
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
      ) : (
        <section className="panel service-panel safety-panel">
          <div className="panel-heading"><span className="mini-mark">补</span><h2>安全屋整备</h2><span className="service-choice-note">三选一</span></div>
          <div className="rest-options">
            <div className="rest-option">
              <span className="rest-option__mark"><Glyph name="cross" /></span>
              <h3>包扎休整</h3><p>恢复 {SUPPLY_RULES.bandageHp} HP。</p>
              <button className="button button--outline" type="button" aria-label="包扎休整" disabled={rested} onClick={() => dispatch({ type: 'useSupply', service: 'bandage' })}>{supply.restChoice === 'bandage' ? '已选' : '包扎'}</button>
            </div>
            <div className="rest-option">
              <span className="rest-option__mark"><Glyph name="eye" /></span>
              <h3>压制镇定</h3><p>所有厉鬼复苏 −{SUPPLY_RULES.stabilizeRevival}%。</p>
              <button className="button button--outline" type="button" aria-label="压制镇定" disabled={rested} onClick={() => dispatch({ type: 'useSupply', service: 'stabilize' })}>{supply.restChoice === 'stabilize' ? '已选' : '镇定'}</button>
            </div>
            <div className="rest-option">
              <span className="rest-option__mark"><Glyph name="seal" /></span>
              <h3>补全拼图</h3><p>升级牌组中的一张牌，先比较两种效果。</p>
              <button className="button button--outline" type="button" aria-label="补全拼图" disabled={rested || upgradeOptions.length === 0} onClick={() => setUpgradeOpen(true)}>
                {supply.restChoice === 'upgrade' ? '已选' : '选牌'}
              </button>
            </div>
          </div>
        </section>
      )}
      <div className="supply-footer">
        <span aria-live="polite">{state.lastMessage}</span>
        <button className="button button--primary" type="button" onClick={() => dispatch({ type: 'leaveSupply' })}>返回路线 <span aria-hidden="true">→</span></button>
      </div>
      {removing !== null && state.deck[removing] && (
        <Modal title="精简牌组" kicker="黄金库房 / 本局永久移除" onClose={() => setRemoving(null)}>
          <label className="upgrade-picker">
            <span>选择要移除的牌</span>
            <select value={removing} onChange={event => setRemoving(Number(event.target.value))}>
              {removable.map(index => <option key={index} value={index}>{cardDefinition(state.deck[index]!).name}</option>)}
            </select>
          </label>
          <p className="modal__description">{cardDefinition(state.deck[removing]).description}</p>
          <div className="modal__actions">
            <button className="button button--quiet" type="button" onClick={() => setRemoving(null)}>取消</button>
            <button className="button button--primary" type="button" onClick={() => {
              dispatch({ type: 'removeCard', index: removing })
              setRemoving(null)
            }}>花费 {SUPPLY_RULES.removePrice} 黄金移除</button>
          </div>
        </Modal>
      )}
      {upgradeOpen && (
        <UpgradePicker options={upgradeOptions} onClose={() => setUpgradeOpen(false)} onChoose={index => {
          dispatch({ type: 'upgradeCard', index })
          setUpgradeOpen(false)
        }} />
      )}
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
  const boss = state.map.layers.at(-1)?.[0]
  const bossName = boss && (boss.kind === 'battle' || boss.kind === 'elite') ? ENEMIES[boss.enemy].name : '厉鬼'
  const description = won
    ? `${bossName}已被收入黄金裹尸袋，七中旧案可以归档。`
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
          <RelicStrip relics={state.relics} wardrobeDebt={state.wardrobeDebt} />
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
