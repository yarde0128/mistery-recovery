import type { BattleAction, CardId, GhostId } from '../engine/types'

export const GHOSTS: Record<GhostId, { name: string; symbol: string; note: string }> = {
  eye: { name: '鬼眼', symbol: '眼', note: '窥见规律，展开鬼域。' },
  shadow: { name: '无头鬼影', symbol: '影', note: '揭示规律后打出高额压制，平衡双鬼复苏。' },
  hand: { name: '鬼手', symbol: '手', note: '封锁敌方规律，部分牌会暂时锁住自己的手牌。' },
  rope: { name: '鬼绳', symbol: '绳', note: '积攒束缚，回合末结算。没有防御和鬼域时会反噬。' },
}

export const BALANCE_THRESHOLD = 15
export const IMBALANCE_THRESHOLD = 35
export const BALANCE_RELIEF = 6
export const IMBALANCE_PENALTY = 8
export const BIND_REVIVAL = 12
export const ROPE_BACKLASH = 4

export type Partner = Exclude<GhostId, 'eye'>
export const PARTNERS = ['shadow', 'hand', 'rope'] as const
export const PUZZLES: Record<Partner, {
  name: string
  bonus: string
  effect: Extract<BattleAction, { type: 'suppress' | 'addSeal' | 'bind' }>
  cards: readonly CardId[]
}> = {
  shadow: { name: '域中暗影', bonus: '立即压制 4 点', effect: { type: 'suppress', amount: 4 }, cards: ['erode', 'headless', 'balance'] },
  hand: { name: '隔空禁制', bonus: '获得 1 层封锁', effect: { type: 'addSeal', amount: 1 }, cards: ['palm', 'touch', 'grip'] },
  rope: { name: '天罗地网', bonus: '积攒 6 点束缚', effect: { type: 'bind', amount: 6 }, cards: ['knot', 'weave', 'tighten'] },
}

export const STAGES = [
  { min: 0, name: '稳定', bonus: 0, note: '灵异牌按牌面生效。' },
  { min: 30, name: '活跃', bonus: 2, note: '额外压制 2 点。' },
  { min: 50, name: '侵蚀', bonus: 4, note: '额外压制 4 点。每只鬼每战首次在此阶段或更高阶段出灵异牌时，弃牌堆加入 1 张灵异侵蚀。' },
  { min: 70, name: '失控', bonus: 6, note: '额外压制 6 点，每次反噬 2 HP。仍会触发侵蚀。' },
  { min: 90, name: '临界', bonus: 6, note: '保留失控效果。每只鬼每战首次在临界发动时，再压制 12 点并获得 1 AP。' },
  { min: 100, name: '复苏', bonus: 0, note: '立即判败，鬼瓷可救命。' },
] as const

export function revivalStage(value: number) {
  for (let i = STAGES.length - 1; i > 0; i--) {
    if (value >= STAGES[i]!.min) return STAGES[i]!
  }
  return STAGES[0]
}
