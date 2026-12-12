import { ENEMIES } from '../data/enemies'
import { randomFloat, shuffle } from './rng'
import type { EnemyId, MapNode, MapNodeContent, RunMap, RunState } from './types'

type NodePlan = MapNodeContent & Pick<MapNode, 'id' | 'name' | 'subtitle'>

export const MAP_DEPTH = 10

export function generateMap(seed: number): RunMap {
  let rng = seed ^ 0x7f4a7c15
  const roll = () => {
    const [value, next] = randomFloat(rng)
    rng = next
    return value
  }
  const firstEnemy = roll() < .5 ? 'knock' : 'infant'
  const boss = roll() < .5 ? 'warden' : 'starving'
  const [elites, eliteSeed] = shuffle(['painting', 'scissors'] as const, rng)
  rng = eliteSeed
  const encounter = (id: string, name: string, enemy: EnemyId, kind: 'battle' | 'elite' = 'battle'): NodePlan =>
    ({ id, kind, enemy, name, subtitle: ENEMIES[enemy].name })

  const plan: readonly (readonly NodePlan[])[] = [
    [encounter('school', '七中旧校舍', firstEnemy)],
    [
      { id: 'cache', kind: 'shop', supply: 'cache', name: '黄金补给站', subtitle: '总部交易' },
      { id: 'clinic', kind: 'supply', supply: 'station', name: '走廊安全屋', subtitle: '休整或升级' },
    ],
    [
      encounter('elite-3', elites[0] === 'painting' ? '无名画室' : '断影工坊', elites[0]!, 'elite'),
      { id: 'shadow', kind: 'event', event: 'shadow', name: '灵异拼图', subtitle: '驾驭或独行' },
    ],
    [
      { id: 'bus', kind: 'event', event: 'bus', name: '灵异公交车', subtitle: '熄火事件' },
      encounter('hall', '空置走廊', firstEnemy === 'knock' ? 'infant' : 'knock'),
    ],
    [
      encounter('elite-5', elites[1] === 'painting' ? '无名画室' : '断影工坊', elites[1]!, 'elite'),
      { id: 'waystation', kind: 'supply', supply: 'station', name: '后勤安全屋', subtitle: '休整或升级' },
    ],
    [
      { id: 'post', kind: 'event', event: 'post', name: '鬼邮局', subtitle: '送信事件' },
      { id: 'night-market', kind: 'shop', supply: 'cache', name: '灵异交易点', subtitle: '黄金交易' },
    ],
    [encounter('radio', '旧广播室', 'echo')],
    [{ id: 'vault', kind: 'shop', supply: 'cache', name: '黄金库房', subtitle: '遗物与精简' }],
    [{ id: 'station', kind: 'supply', supply: 'station', name: '战前安全屋', subtitle: '最后整备' }],
    [encounter('gate', '终局封锁区', boss)],
  ]

  const placed = plan.map((layer, index) => {
    const [ordered, next] = shuffle(layer, rng)
    rng = next
    return ordered.map((node, lane) => {
      const band = ordered.length === 1 ? 50 : lane === 0 ? 26 : 74
      return { ...node, layer: index + 1, x: band + Math.floor(roll() * 9) - 4 }
    })
  })

  return {
    layers: placed.map((layer, index) => {
      const nextLayer = placed[index + 1] ?? []
      const unbranched = layer.length < 2 || nextLayer.length < 2
      if (unbranched) return layer.map(node => ({ ...node, next: nextLayer.map(next => next.id) }))

      // Straight links carry each lane. The second-layer cross keeps the partner choice accessible.
      const shadowLane = nextLayer.findIndex(node => node.id === 'shadow')
      const crossingLane = shadowLane >= 0 ? 1 - shadowLane : Math.floor(roll() * 2)
      return layer.map((node, lane) => ({
        ...node,
        next: nextLayer.filter((_, target) => target === lane || lane === crossingLane).map(next => next.id),
      }))
    }),
  }
}

export function findNode(map: RunMap, id: string | null): MapNode | undefined {
  return map.layers.flat().find(node => node.id === id)
}

export function availableNodes(state: Readonly<RunState>): readonly string[] {
  if (state.phase !== 'map') return []
  const last = state.completed.at(-1)
  return last ? findNode(state.map, last)?.next ?? [] : state.map.layers[0]?.map(node => node.id) ?? []
}
