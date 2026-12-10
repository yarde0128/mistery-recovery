import type { BattleAction, CardDefinition, CardId, CardKind } from '../engine/types'

const draw = (): BattleAction => ({ type: 'draw', count: 1, extra: true })

export const CARD_LABELS: Record<CardKind, string> = {
  ACTION: '行动',
  SUPERNATURAL: '灵异',
  GOLD_ITEM: '道具',
  CORRUPTION: '侵蚀',
}

export const CARDS: Record<CardId, CardDefinition> = {
  observe: {
    id: 'observe', name: '观察线索', kind: 'ACTION', cost: 1,
    description: '揭示 1 条杀人规律，抽 1 张牌。',
    effect: () => [{ type: 'revealRule' }, draw()],
  },
  sneak: {
    id: 'sneak', name: '低调潜行', kind: 'ACTION', cost: 1, quiet: true,
    description: '获得 6 点防御，不计入高调行动。',
    effect: () => [{ type: 'changeBlock', delta: 6 }],
  },
  evacuate: {
    id: 'evacuate', name: '紧急撤离', kind: 'ACTION', cost: 1,
    description: '获得 5 点防御，抽 1 张牌。',
    effect: () => [{ type: 'changeBlock', delta: 5 }, draw()],
  },
  breathe: {
    id: 'breathe', name: '冷静呼吸', kind: 'ACTION', cost: 0,
    description: '抽 1 张牌。若本回合未打出灵异牌，所有复苏值 −3%。',
    effect: state => state.plays.supernatural === 0
      ? [draw(), {
        type: 'changeRevival', source: '冷静呼吸',
        changes: state.player.ghosts.map(ghost => ({ id: ghost.id, delta: -3 })),
      }]
      : [draw()],
  },
  gaze: {
    id: 'gaze', name: '鬼眼窥视', kind: 'SUPERNATURAL', cost: 0,
    revival: { id: 'eye', amount: 11 },
    description: '施加 5 点压制，揭示 1 条杀人规律。',
    effect: () => [{ type: 'suppress', amount: 5 }, { type: 'revealRule' }],
  },
  domain: {
    id: 'domain', name: '一层鬼域', kind: 'SUPERNATURAL', cost: 1,
    revival: { id: 'eye', amount: 12 },
    description: '鬼域 +1 层，获得 4 点防御。',
    effect: () => [{ type: 'changeDomain', delta: 1 }, { type: 'changeBlock', delta: 4 }],
  },
  stack: {
    id: 'stack', name: '鬼眼叠加', kind: 'SUPERNATURAL', cost: 1,
    revival: { id: 'eye', amount: 18 },
    description: '鬼域 +2 层，施加 10 点压制。',
    effect: () => [{ type: 'changeDomain', delta: 2 }, { type: 'suppress', amount: 10 }],
  },
  erode: {
    id: 'erode', name: '鬼影侵蚀', kind: 'SUPERNATURAL', cost: 0,
    revival: { id: 'shadow', amount: 13 },
    description: '施加 8 点压制。',
    effect: () => [{ type: 'suppress', amount: 8 }],
  },
  headless: {
    id: 'headless', name: '无头压制', kind: 'SUPERNATURAL', cost: 1,
    revival: { id: 'shadow', amount: 18 },
    description: '施加 14 点压制。规律全部揭示时，额外压制 6 点。',
    effect: state => [{ type: 'suppress', amount: state.enemy.rules.every(rule => rule.revealed) ? 20 : 14 }],
  },
  balance: {
    id: 'balance', name: '灵异平衡', kind: 'SUPERNATURAL', cost: 1, trait: 'exhaust',
    requiresGhost: 'shadow',
    description: '将双鬼复苏值拉平为平均值，再各 −5%。',
    effect: () => [{ type: 'equalizeGhosts' }],
  },
  bullet: {
    id: 'bullet', name: '黄金子弹', kind: 'GOLD_ITEM', cost: 1,
    description: '施加 6 点压制，无复苏代价。',
    effect: () => [{ type: 'suppress', amount: 6 }],
  },
  bag: {
    id: 'bag', name: '黄金裹尸袋', kind: 'GOLD_ITEM', cost: 1, trait: 'retain',
    description: '压制槽已满时，关押厉鬼并结束战斗。',
    effect: () => [{ type: 'contain' }],
  },
  candle: {
    id: 'candle', name: '红鬼烛', kind: 'GOLD_ITEM', cost: 1, trait: 'exhaust',
    description: '获得 2 层烛火庇护，每层抵消一次灵异袭击。',
    effect: () => [{ type: 'adjustProtection', protection: 'candle', delta: 2 }],
  },
  puppet: {
    id: 'puppet', name: '替死娃娃', kind: 'GOLD_ITEM', cost: 0, trait: 'exhaust',
    description: '抵消下一次致命伤害，恢复至 10 HP。',
    effect: () => [{ type: 'adjustProtection', protection: 'puppet', delta: 1 }],
  },
  cleaver: {
    id: 'cleaver', name: '柴刀媒介', kind: 'GOLD_ITEM', cost: 1, trait: 'exhaust',
    revival: { id: 'eye', amount: 15 },
    description: '施加 18 点压制，自身承受 6 点反噬。',
    effect: () => [
      { type: 'suppress', amount: 18 },
      { type: 'damageHp', amount: 6, source: '柴刀反噬' },
    ],
  },
  corruption: {
    id: 'corruption', name: '灵异侵蚀', kind: 'CORRUPTION', cost: null, trait: 'exhaust',
    description: '回合结束时，复苏最高的厉鬼 +6%，随后消耗。',
    effect: () => [],
  },
}

export const STARTER_DECK: readonly CardId[] = [
  'observe', 'sneak', 'evacuate', 'breathe', 'gaze', 'gaze',
  'domain', 'observe', 'bullet', 'bullet', 'bag',
]

export const SHADOW_CARDS: readonly CardId[] = ['erode', 'headless', 'balance']

export const REWARD_POOL: readonly CardId[] = [
  'observe', 'sneak', 'evacuate', 'gaze', 'domain', 'stack',
  'bullet', 'candle', 'puppet', 'cleaver', 'erode', 'headless', 'balance',
]

export const SHOP_POOL: readonly CardId[] = ['candle', 'puppet', 'bullet', 'cleaver', 'domain', 'stack', 'headless', 'balance']
