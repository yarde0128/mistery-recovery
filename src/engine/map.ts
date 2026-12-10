import { randomFloat, shuffle } from './rng'
import type { MapNode, MapNodeContent, RunMap, RunState } from './types'

type NodePlan = MapNodeContent & Pick<MapNode, 'id' | 'name' | 'subtitle'>

const LAYERS: readonly (readonly NodePlan[])[] = [
  [{ id: 'school', kind: 'battle', enemy: 'knock', name: '七中旧校舍', subtitle: '敲门鬼' }],
  [
    { id: 'post', kind: 'event', event: 'post', name: '鬼邮局', subtitle: '送信事件' },
    { id: 'cache', kind: 'supply', supply: 'cache', name: '黄金补给站', subtitle: '总部支援' },
  ],
  [
    { id: 'hall', kind: 'battle', enemy: 'knock', name: '空置走廊', subtitle: '敲门鬼再现' },
    { id: 'shadow', kind: 'event', event: 'shadow', name: '无头鬼影', subtitle: '驾驭抉择' },
  ],
  [{ id: 'nursery', kind: 'battle', enemy: 'infant', name: '荒废育婴室', subtitle: '精英遭遇 · 鬼婴' }],
  [{ id: 'station', kind: 'supply', supply: 'station', name: '总部整备站', subtitle: '休整与购牌' }],
  [{ id: 'gate', kind: 'battle', enemy: 'warden', name: '禁闭之门', subtitle: '关底 · 鬼差' }],
]

export const MAP_DEPTH = LAYERS.length

export function generateMap(seed: number): RunMap {
  let rng = seed ^ 0x7f4a7c15
  const layers = LAYERS.map((layer, index) => {
    const [ordered, nextRng] = shuffle(layer, rng)
    rng = nextRng
    return ordered.map((plan, position): MapNode => {
      const [offset, updatedRng] = randomFloat(rng)
      rng = updatedRng
      const band = ordered.length === 1 ? 50 : position === 0 ? 26 : 74
      return {
        ...plan,
        layer: index + 1,
        x: band + Math.floor(offset * 9) - 4,
        next: LAYERS[index + 1]?.map(node => node.id) ?? [],
      }
    })
  })
  return { layers }
}

export function findNode(map: RunMap, id: string | null): MapNode | undefined {
  return map.layers.flat().find(node => node.id === id)
}

export function availableNodes(state: Readonly<RunState>): readonly string[] {
  if (state.phase !== 'map') return []
  const last = state.completed.at(-1)
  return last ? findNode(state.map, last)?.next ?? [] : state.map.layers[0]?.map(node => node.id) ?? []
}
