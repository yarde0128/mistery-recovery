import type { BurnSpeed, Inventory, ItemKey } from '../types/game'

export const INITIAL_INVENTORY: Readonly<Inventory> = {
  redCandle: 100,
  whiteCandle: 1,
  goldBullets: 3,
  ghostMoney: 1,
  goldBoxSealed: false,
}

export const ITEMS = {
  redCandle: { name: '红色鬼烛', description: '点燃可抵御厉鬼，越危险燃得越快。' },
  whiteCandle: { name: '白色鬼烛', description: '引开附近的厉鬼。' },
  goldBullets: { name: '黄金子弹', description: '只能威慑活人或压制低级鬼奴。' },
  ghostMoney: { name: '买命钱', description: '交给厉鬼，可豁免一次主动袭击。' },
} satisfies Record<ItemKey, { name: string; description: string }>

export const ITEM_KEYS: readonly ItemKey[] = ['redCandle', 'whiteCandle', 'goldBullets', 'ghostMoney']

export function formatItemAmount(key: ItemKey, amount: number): string {
  if (key !== 'redCandle') return '×' + amount
  const percent = amount > 0 ? Math.max(1, Math.ceil(amount - 0.000001)) : 0
  return percent + '%'
}

export const CANDLE_BURN = {
  NORMAL: { label: '正常燃烧', perSecond: 2 },
  FAST: { label: '快速燃烧', perSecond: 6 },
  EXTREME: { label: '极速燃烧', perSecond: 12 },
} satisfies Record<BurnSpeed, { label: string; perSecond: number }>
