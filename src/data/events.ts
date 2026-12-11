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
    kicker: '走廊深处 / 拼图',
    title: '借来的影子',
    description: '安全灯投下两道影子，贴在你脚边的那道没有头。只要再靠近一步，你就能把它带走。',
    choices: [
      {
        id: 'take-shadow', title: '驾驭无头鬼影',
        description: '获得复苏 12% 的第二只厉鬼及 3 张鬼影牌。双鬼可以抵消鬼差的数量压制。',
        effects: [{ type: 'bindShadow' }],
      },
      {
        id: 'seal-shadow', title: '封存影子', description: '恢复 12 HP，所有已驾驭厉鬼复苏 −12%。',
        effects: [{ type: 'healRun', amount: 12 }, { type: 'revivalRun', amount: -12 }],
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
}
