import type { BattleAction, CardDefinition, CardId, GhostId } from '../engine/types'

function supernatural(id: GhostId, amount: number) {
  return { kind: 'SUPERNATURAL', revival: { id, amount } } as const
}

const suppress = (amount: number): BattleAction => ({ type: 'suppress', amount })
const block = (delta: number): BattleAction => ({ type: 'changeBlock', delta })
const bind = (amount: number): BattleAction => ({ type: 'bind', amount })
const seal = (amount = 1): BattleAction => ({ type: 'addSeal', amount })

// Keep both versions of a card together, including the numbers in its description.
export function puzzleCards(upgraded: boolean) {
  const n = (base: number, plus: number) => upgraded ? plus : base
  return {
    palm: {
      id: 'palm', name: '鬼手封禁', cost: 1, ...supernatural('hand', n(11, 13)),
      description: `封锁 1 次规律，获得 ${n(7, 11)} 点防御。`,
      effect: () => [seal(), block(n(7, 11))],
    },
    touch: {
      id: 'touch', name: '冰冷触碰', cost: 0, ...supernatural('hand', n(10, 13)),
      description: `压制 ${n(9, 13)} 点。本回合锁住最左一张非污染、非关押牌。`,
      effect: () => [suppress(n(9, 13)), { type: 'lockCard' }],
    },
    grip: {
      id: 'grip', name: '五指合拢', cost: 1, ...supernatural('hand', n(14, 17)),
      description: `压制 ${n(13, 17)} 点。持有封锁时再压制 6 点。`,
      effect: state => [suppress(n(13, 17) + (state.seals ? 6 : 0))],
    },
    trace: {
      id: 'trace', name: '掌心印记', cost: n(1, 0), ...supernatural('hand', n(9, 11)), trait: 'exhaust',
      description: '揭示 1 条规律，封锁 2 次规律，抽 1 张牌。',
      effect: () => [{ type: 'revealRule' }, seal(2), { type: 'draw', count: 1, extra: true }],
    },
    knot: {
      id: 'knot', name: '死结', cost: 0, ...supernatural('rope', n(10, 13)),
      description: `积攒 ${n(11, 16)} 点束缚，回合末转为压制。`,
      effect: () => [bind(n(11, 16))],
    },
    weave: {
      id: 'weave', name: '结网', cost: 1, ...supernatural('rope', n(12, 14)),
      description: `积攒 ${n(9, 13)} 点束缚，获得 ${n(8, 10)} 点防御。`,
      effect: () => [bind(n(9, 13)), block(n(8, 10))],
    },
    tighten: {
      id: 'tighten', name: '收紧鬼绳', cost: 1, ...supernatural('rope', n(14, 16)),
      description: `压制 ${n(12, 16)} 点，立即结算全部束缚，免除绳索反噬。`,
      effect: () => [suppress(n(12, 16)), { type: 'settleBinding' }],
    },
    release: {
      id: 'release', name: '回环', cost: 1, ...supernatural('rope', n(14, 17)), trait: 'exhaust',
      description: `束缚翻倍后再积攒 ${n(8, 14)} 点束缚。`,
      effect: state => [bind(state.binding + n(8, 14))],
    },
    breach: {
      id: 'breach', name: '规律漏洞', kind: 'ACTION', cost: 1,
      description: `压制 ${n(4, 7)} 点，每条已知规律额外压制 ${n(5, 7)} 点。`,
      effect: state => [suppress(n(4, 7) + state.enemy.rules.filter(rule => rule.revealed).length * n(5, 7))],
    },
    detox: {
      id: 'detox', name: '污染转移', kind: 'ACTION', cost: n(1, 0), trait: 'exhaust',
      description: '获得 6 点防御。消耗手中全部污染牌，每张压制 12 点。',
      effect: () => [block(6), { type: 'detox', amount: 12 }],
    },
    brace: {
      id: 'brace', name: '屏息固守', kind: 'ACTION', cost: 1, quiet: true,
      description: `低调。获得 ${n(7, 10)} 点防御，最高复苏 −${n(5, 8)}%。`,
      effect: () => [block(n(7, 10)), { type: 'increaseHighestRevival', amount: -n(5, 8), source: '屏息固守' }],
    },
    seal: {
      id: 'seal', name: '黄金封条', kind: 'GOLD_ITEM', cost: n(1, 0), trait: 'exhaust',
      description: '封锁下一次规律，压制 8 点。',
      effect: () => [seal(), suppress(8)],
    },
    reserve: {
      id: 'reserve', name: '应急金匣', kind: 'GOLD_ITEM', cost: 0, trait: 'exhaust',
      description: `获得 1 AP，抽 ${n(1, 2)} 张牌。`,
      effect: () => [{ type: 'gainAp', amount: 1 }, { type: 'draw', count: n(1, 2), extra: true }],
    },
    iris: {
      id: 'iris', name: '重瞳', cost: 1, ...supernatural('eye', n(12, 15)),
      description: `压制 ${n(8, 12)} 点，每层鬼域额外压制 4 点。`,
      effect: state => [suppress(n(8, 12) + 4 * state.player.domainLevel)],
    },
    offset: {
      id: 'offset', name: '灵异对冲', kind: 'ACTION', cost: 0, trait: 'exhaust', requiresPair: true,
      description: `限双鬼。最高复苏 −${n(15, 20)}%，另一只 +6%。抽 1 张牌。`,
      effect: state => {
        const [a, b] = state.player.ghosts
        if (!a || !b) return []
        const [high, low] = a.revival >= b.revival ? [a, b] : [b, a]
        return [
          { type: 'changeRevival', source: '灵异对冲', changes: [{ id: high.id, delta: -n(15, 20) }, { id: low.id, delta: 6 }] },
          { type: 'draw', count: 1, extra: true },
        ]
      },
    },
  } satisfies Partial<Record<CardId, CardDefinition>>
}

export const PUZZLE_CARDS = puzzleCards(false)
export const PUZZLE_IDS = Object.keys(PUZZLE_CARDS) as (keyof typeof PUZZLE_CARDS)[]
