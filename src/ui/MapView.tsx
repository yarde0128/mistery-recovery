import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { GHOSTS, revivalStage } from '../data/ghosts'
import { availableNodes, MAP_DEPTH } from '../engine/map'
import type { MapNode, RunState } from '../engine/types'
import { Glyph } from './Controls'
import type { GlyphName } from './Controls'
import { shortcutKey } from './keyboard'
import { RelicStrip } from './RelicStrip'

const NODE_GLYPHS: Record<MapNode['kind'], GlyphName> = {
  battle: 'eye', elite: 'warning', event: 'route', shop: 'coin', supply: 'cross',
}

function MapLinks({ state }: { state: RunState }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const board = canvas?.parentElement
    if (!canvas || !board) return
    const nodes = state.map.layers.flat()
    const known = new Map(nodes.map(node => [node.id, node]))
    const available = new Set(availableNodes(state))

    const render = () => {
      const { clientWidth: width, clientHeight: height } = board
      const scale = Math.min(devicePixelRatio || 1, 2)
      canvas.width = width * scale
      canvas.height = height * scale
      const context = canvas.getContext('2d')
      if (!context) return
      context.scale(scale, scale)
      const mobile = matchMedia('(max-width: 720px)').matches
      const point = (node: MapNode): [number, number] => {
        const column = (node.layer - 0.5) / MAP_DEPTH
        const band = node.x / 100
        return mobile ? [band * width, column * height] : [column * width, band * height]
      }

      for (const source of nodes) {
        for (const id of source.next) {
          const target = known.get(id)
          if (!target) continue
          const [fromX, fromY] = point(source)
          const [toX, toY] = point(target)
          const traversed = state.completed.includes(source.id) &&
            (state.completed.includes(target.id) || state.activeNodeId === target.id)
          const open = state.completed.at(-1) === source.id && available.has(target.id)
          context.strokeStyle = traversed ? '#d0806f' : open ? '#c4aa78' : '#4a6260'
          context.lineWidth = traversed ? 2.5 : open ? 1.5 : 1
          context.setLineDash(traversed || open ? [] : [4, 5])
          context.beginPath()
          context.moveTo(fromX, fromY)
          if (mobile) {
            const joint = (fromY + toY) / 2
            context.bezierCurveTo(fromX, joint, toX, joint, toX, toY)
          } else {
            const joint = (fromX + toX) / 2
            context.bezierCurveTo(joint, fromY, joint, toY, toX, toY)
          }
          context.stroke()
        }
      }
    }
    const observer = new ResizeObserver(render)
    observer.observe(board)
    render()
    return () => observer.disconnect()
  }, [state])

  return <canvas ref={ref} className="map-links" aria-hidden="true" />
}

function RouteNode({ node, status, onEnter, shortcut }: {
  node: MapNode
  status: 'open' | 'visited' | 'current' | 'locked'
  onEnter?: (id: string) => void
  shortcut?: number
}) {
  const isBoss = node.layer === MAP_DEPTH
  const style = {
    '--map-col': `${(node.layer - 0.5) / MAP_DEPTH * 100}%`,
    '--map-band': `${node.x}%`,
  } as CSSProperties
  const enabled = status === 'open' && !!onEnter
  const nodeDescription = enabled ? '进入' : status === 'visited' ? '已完成' : status === 'current' ? '进行中' : '未到达'
  return (
    <button
      type="button"
      style={style}
      data-node-id={node.id}
      data-hotkey={enabled ? shortcut : undefined}
      className={`map-node map-node--${node.kind} map-node--${status}${isBoss ? ' map-node--boss' : ''}`}
      onClick={() => { if (enabled) onEnter(node.id) }}
      disabled={!enabled}
      aria-label={`第 ${node.layer} 层 ${node.name}，${nodeDescription}`}
      aria-keyshortcuts={enabled ? String(shortcut) : undefined}
      title={node.kind === 'elite' ? '精英战 · 获胜取得遗物与更多黄金' : undefined}
    >
      <span className="map-node__glyph"><Glyph name={isBoss ? 'seal' : NODE_GLYPHS[node.kind]} /></span>
      <span className="map-node__copy"><strong>{node.name}</strong><small>{node.subtitle}</small></span>
      {status === 'visited' && <span className="map-node__status" aria-hidden="true">✓</span>}
      {enabled && <kbd className="map-node__status" aria-hidden="true">{shortcut}</kbd>}
    </button>
  )
}

export function MapRoute({ state, onEnter }: { state: RunState; onEnter?: (id: string) => void }) {
  const available = availableNodes(state)
  const route = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!matchMedia('(max-width: 720px)').matches) return
    const target = route.current?.querySelector('.map-node--current, .map-node--open')
    target?.scrollIntoView({ block: 'nearest' })
  }, [state.completed.length])

  useEffect(() => {
    if (!onEnter) return
    function selectNode(event: KeyboardEvent) {
      const key = shortcutKey(event)
      const panel = route.current
      if (!panel || !key) return
      const dialog = document.querySelector('dialog[open]')
      if (dialog && !dialog.contains(panel)) return
      const enabled = [...panel.querySelectorAll<HTMLButtonElement>('.map-node:enabled')]
      if (enabled.length === 0) return
      if (/^[12]$/.test(key)) {
        const option = enabled[Number(key) - 1]
        if (!option) return
        event.preventDefault()
        option.click()
      } else if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault()
        const index = enabled.findIndex(button => button === document.activeElement)
        const delta = key === 'arrowup' || key === 'arrowleft' ? -1 : 1
        enabled[index < 0 ? 0 : (index + delta + enabled.length) % enabled.length]?.focus()
      }
    }
    window.addEventListener('keydown', selectNode)
    return () => window.removeEventListener('keydown', selectNode)
  }, [onEnter])

  const layout = { '--map-depth': MAP_DEPTH, '--map-step': `${100 / MAP_DEPTH}%` } as CSSProperties
  return (
    <section ref={route} style={layout} className="route-panel panel" aria-label={`${MAP_DEPTH} 层分支路线`}>
      <div className="map-layer-labels" aria-hidden="true">
        {state.map.layers.map((_, index) => (
          <span key={index} className={index === state.completed.length ? 'map-layer--current' : ''}>
            <i />第 {index + 1} 层
          </span>
        ))}
      </div>
      <div className="map-board">
        <MapLinks state={state} />
        {state.map.layers.flat().map(node => {
          const status = state.completed.includes(node.id) ? 'visited'
            : state.activeNodeId === node.id ? 'current'
              : available.includes(node.id) ? 'open' : 'locked'
          return <RouteNode node={node} status={status} key={node.id} onEnter={onEnter} shortcut={status === 'open' ? available.indexOf(node.id) + 1 : undefined} />
        })}
      </div>
      <div className="map-legend">
        <span><i className="legend-open" />下一站</span>
        <span><i className="legend-done" />已完成</span>
        <span><i className="legend-locked" />未到达</span>
        <span><i className="legend-elite" />精英掉落遗物</span>
        {onEnter && available.length > 0 && <span className="map-key-hint">方向键选择 · Enter 确认 · 1/2 前往</span>}
      </div>
    </section>
  )
}

export function RunVitals({ state }: { state: RunState }) {
  const player = state.battle?.player
  return (
    <div className="run-status">
      <div className="run-vitals" aria-label="远征资源">
        <span><Glyph name="cross" /><b>{player?.hp ?? state.hp}</b><small> / {state.maxHp} HP</small></span>
        <span><Glyph name="coin" /><b>{state.gold}</b><small> 黄金</small></span>
        {state.solo && <span>独行</span>}
        {(player?.ghosts ?? state.ghosts).map(ghost => (
          <span key={ghost.id}><Glyph name="eye" /><small>{GHOSTS[ghost.id].name}</small><b>{ghost.revival}%</b><small>{revivalStage(ghost.revival).name}</small></span>
        ))}
      </div>
      <RelicStrip relics={state.relics} wardrobeDebt={state.wardrobeDebt} />
    </div>
  )
}

export function MapView({ state, onEnter, onReopenEvent }: {
  state: RunState
  onEnter: (id: string) => void
  onReopenEvent?: () => void
}) {
  return (
    <main className="shell route-page">
      <div className="page-heading">
        <div><p className="eyebrow">行动路线 / 第一章</p><h1>七中旧案</h1><p>沿连线前往下一站，安排休整和精英战。</p></div>
        <RunVitals state={state} />
      </div>
      <MapRoute state={state} onEnter={onEnter} />
      <div className="route-footer">
        {onReopenEvent
          ? <button type="button" className="button button--primary" onClick={onReopenEvent}>继续事件 <span aria-hidden="true">→</span></button>
          : <span aria-live="polite">{state.lastMessage || '分支选择会影响牌组与复苏状态。'}</span>}
        <span>档案种子 <b>{state.seed}</b></span>
      </div>
    </main>
  )
}
