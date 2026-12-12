import { GHOSTS, PARTNERS } from './ghosts'
import type { EventDefinition, EventId } from '../engine/types'

export const EVENTS: Record<EventId, EventDefinition> = {
  post: {
    kicker: '鬼邮局 / 封信',
    title: '一封无址的信',
    description: '门缝里探出一只湿透的信封。封皮上没有地址，收件人却是你的名字。投递口里传来指关节叩击木板的声音。',
    choices: [
      {
        id: 'deliver', title: '完成送信', description: '获得 12 黄金，所有厉鬼复苏 −6%，承受 4 点肉体伤害。',
        effects: [
          { type: 'earnGold', amount: 12 }, { type: 'revivalRun', amount: -6 },
          { type: 'damageRun', amount: 4 },
        ],
      },
      {
        id: 'tear', title: '撕掉封信', description: '获得 24 黄金，复苏各 +8%，牌组加入 1 张灵异侵蚀。',
        effects: [
          { type: 'earnGold', amount: 24 }, { type: 'addCard', id: 'corruption' },
          { type: 'revivalRun', amount: 8 },
        ],
      },
    ],
  },
  shadow: {
    kicker: '走廊深处 / 灵异拼图',
    title: '只能带走一个',
    description: '安全灯闪了三次。地上多出一道无头的影子，门上印出一只手，天花板垂下一截还在收紧的绳。',
    choices: [
      ...PARTNERS.map(id => ({
        id: 'take-' + id, title: '驾驭' + GHOSTS[id].name, description: GHOSTS[id].note,
        effects: [{ type: 'bindGhost' as const, id }],
      })),
      {
        id: 'seal-shadow', title: '全部封存，独自调查',
        description: '恢复 12 HP，鬼眼复苏 −12%，获得黄金封条。此后每回合首张道具额外压制 6 点，仍受鬼差数量压制。',
        effects: [{ type: 'healRun', amount: 12 }, { type: 'revivalRun', amount: -12 }, { type: 'goSolo' }],
      },
    ],
  },
  bus: {
    kicker: '灵异公交车 / 熄火',
    title: '末班车熄火了',
    description: '车厢里的灯一盏盏暗下去。车门还开着，但最后一排的乘客已经站了起来。',
    choices: [
      {
        id: 'stay', title: '死守车厢熬过熄火',
        description: '承受 6 HP 伤害，复苏最高的厉鬼 +8%。若活下来，获得一件新遗物与 15 黄金。',
        effects: [
          { type: 'damageRun', amount: 6 }, { type: 'highestRevivalRun', amount: 8 },
          { type: 'earnRelic' }, { type: 'earnGold', amount: 15 },
        ],
      },
      {
        id: 'get-off', title: '趁车门打开立刻下车',
        description: '获得 8 黄金，所有厉鬼复苏 −4%。',
        effects: [{ type: 'earnGold', amount: 8 }, { type: 'revivalRun', amount: -4 }],
      },
    ],
  },
}

export const SUPPLY_RULES = {
  cacheGold: 12,
  bandageHp: 12,
  stabilizeRevival: 10,
  purgePrice: 6,
  removePrice: 18,
  relicPrice: 32,
}
