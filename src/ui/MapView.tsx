import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { GHOSTS } from '../data/ghosts'
import { availableNodes, MAP_DEPTH } from '../engine/map'
import type { MapNode, RunState } from '../engine/types'
import { Glyph } from './Controls'
import type { GlyphName } from './Controls'

const NODE_GLYPHS: Record<MapNode['kind'], GlyphName> = { battle: 'eye', event: 'route', supply: 'cross' }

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
          context.strokeStyle = traversed ? '#a8824f' : open ? '#a19671' : '#4a6260'
          context.lineWidth = traversed ? 2 : 1
          context.setLineDash(traversed || open ? [] : [4, 5])
          context.beginPath()
          context.moveTo(fromX, fromY)
          if (mobile) {
            const joint = (fromY + toY) / 2
            context.lineTo(fromX, joint)
            context.lineTo(toX, joint)
          } else {
            const joint = (fromX + toX) / 2
            context.lineTo(joint, fromY)
            context.lineTo(joint, toY)
          }
          context.lineTo(toX, toY)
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

function RouteNode({ node, status, onEnter }: {
  node: MapNode
  status: 'open' | 'visited' | 'current' | 'locked'
  onEnter?: (id: string) => void
}) {
  const isBoss = node.kind === 'battle' && node.enemy === 'warden'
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
      className={`map-node map-node--${node.kind} map-node--${status}${isBoss ? ' map-node--boss' : ''}`}
      onClick={() => { if (enabled) onEnter(node.id) }}
      disabled={!enabled}
      aria-label={`第 ${node.layer} 层 ${node.name}，${nodeDescription}`}
    >
      <span className="map-node__glyph"><Glyph name={isBoss ? 'seal' : NODE_GLYPHS[node.kind]} /></span>
      <span className="map-node__copy"><strong>{node.name}</strong><small>{node.subtitle}</small></span>
      {status === 'visited' && <span className="map-node__status" aria-hidden="true">✓</span>}
      {status === 'open' && <span className="map-node__status" aria-hidden="true">→</span>}
    </button>
  )
}

export function MapRoute({ state, onEnter }: { state: RunState; onEnter?: (id: string) => void }) {
  const available = availableNodes(state)
  return (
    <section className="route-panel panel" aria-label="六层分支路线">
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
          return <RouteNode node={node} status={status} key={node.id} onEnter={onEnter} />
        })}
      </div>
      <div className="map-legend">
        <span><i className="legend-open" />下一站</span>
        <span><i className="legend-done" />已完成</span>
        <span><i className="legend-locked" />未到达</span>
      </div>
    </section>
  )
}

export function RunVitals({ state }: { state: RunState }) {
  const player = state.battle?.player
  return (
    <div className="run-vitals" aria-label="远征资源">
      <span><Glyph name="cross" /><b>{player?.hp ?? state.hp}</b><small> / {state.maxHp} HP</small></span>
      <span><Glyph name="coin" /><b>{state.gold}</b><small> 黄金</small></span>
      {(player?.ghosts ?? state.ghosts).map(ghost => (
        <span key={ghost.id}><Glyph name="eye" /><small>{GHOSTS[ghost.id].name}</small><b>{ghost.revival}%</b></span>
      ))}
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
        <div><p className="eyebrow">行动路线 / 第一章</p><h1>七中旧案</h1><p>选择下一处调查点，深入鬼域。</p></div>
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
