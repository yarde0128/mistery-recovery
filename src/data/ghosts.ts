import type { GhostId } from '../engine/types'

export const GHOSTS: Record<GhostId, { name: string; symbol: string; note: string }> = {
  eye: { name: '鬼眼', symbol: '眼', note: '窥见规律，展开鬼域。' },
  shadow: { name: '无头鬼影', symbol: '影', note: '提供压制，与鬼眼形成互制。' },
}

export const BALANCE_THRESHOLD = 15
export const IMBALANCE_THRESHOLD = 35
export const BALANCE_RELIEF = 6
export const IMBALANCE_PENALTY = 8
