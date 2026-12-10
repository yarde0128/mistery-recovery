import type {
  DeathCause,
  DeathDefinition,
  EndingDefinition,
  EndingId,
  GameState,
  RouteTarget,
  RuleId,
  StoryNode,
} from '../types/game'

export const STOPS = ['大昌市郊外', '死寂荒村', '阴森十字路口', '黑雾鬼林', '民国古宅门口', '现实世界·凌晨公路'] as const
export const TITLE_NODE_ID = 'before-boarding'
export const START_NODE_ID = 'boarded'

export const RULES = {
  seat: { title: '座位铁律', text: '座位只有三十五个。超载时，站在过道里的人会先被袭击。' },
  suppression: { title: '行驶压制', text: '正常行驶时，厉鬼陷入沉睡。强行唤醒自己的鬼，代价更高。' },
  crying: { title: '哭坟鬼', text: '哭声来自遮脸布下。压低视线，别迎上它寻找活人的目光。' },
  overload: { title: '满员超载', text: '屏幕数字超过三十五，车厢失衡。无座者必须立即避险。' },
  stall: { title: '熄火', text: '电子屏归零时，车载压制失效。重启后必须及时回到车上。' },
  elder: { title: '长衫老人', text: '民国古宅上来的老人先走向第二排靠窗位。后排可以低头屏息。' },
} satisfies Record<RuleId, { title: string; text: string }>

export const ENDINGS = {
  ENDING_SURVIVE: { title: '绝境生还', text: '凌晨的路灯把你的影子拉得很长。这一次，它没有比你多走一步。' },
  ENDING_REVIVAL: { title: '厉鬼复苏', text: '鬼眼望向了自己的主人。红色电子屏上的数字没有变，车厢里却少了一个活人。' },
  ENDING_STRANDED: { title: '滞留鬼域', text: '你跑进车尾的红光里，却踩不到台阶。黑雾合拢后，车声再也没有回来。' },
  ENDING_RULE_DEATH: { title: '死于规律', text: '车载记录在厉鬼触发规律后中断。' },
} satisfies Record<EndingId, EndingDefinition>

export const DEATHS = {
  crying: { title: '哭坟鬼的回望', text: '你看清了遮脸布下的东西。哭声停了，下一声从你的喉咙里响起来。', rule: 'crying' },
  overload: { title: '超载时无座', text: '第三十六个影子挤过过道。它没有问你的座位在哪里。', rule: 'overload' },
  stall: { title: '熄火时失去庇护', text: '最后一点火光从车窗上消失。你听见座位弹起，一排接着一排。', rule: 'stall' },
  elder: { title: '第二排靠窗', text: '长衫老人停在你的座位旁。那张人皮纸曾让你换来这里，字迹现在干得像结痂。', rule: 'elder' },
} satisfies Record<DeathCause, DeathDefinition>

export const OUTCOMES: Readonly<Record<string, RouteTarget>> = {
  ENDING_SURVIVE: { endingId: 'ENDING_SURVIVE' },
  ENDING_REVIVAL: { endingId: 'ENDING_REVIVAL' },
  ENDING_STRANDED: { endingId: 'ENDING_STRANDED' },
  'death-crying': { endingId: 'ENDING_RULE_DEATH', deathCause: 'crying' },
  'death-overload': { endingId: 'ENDING_RULE_DEATH', deathCause: 'overload' },
  'death-stall': { endingId: 'ENDING_RULE_DEATH', deathCause: 'stall' },
  'death-elder': { endingId: 'ENDING_RULE_DEATH', deathCause: 'elder' },
}

const noChange = () => ({})
const takeSeat = () => ({ hasSeat: true })
const frontSeatHint = {
  id: 'front-seat',
  stopIndex: 3,
  text: '离开你现在的位置。第二排靠窗还有一个空位。坐在那里，你可以活过这个路口。',
  isTrap: true,
}

function canFollowPaper(state: GameState): boolean {
  return !state.inventory.goldBoxSealed && state.paperEntries.some((entry) => entry.id === frontSeatHint.id)
}

function takeFrontSeat(state: GameState): Partial<GameState> {
  return { hasSeat: true, flags: { ...state.flags, frontSeatTrap: true } }
}

function scene(stopIndex: number, node: Omit<StoryNode, 'stopTitle' | 'stopIndex'>): StoryNode {
  return { stopIndex, stopTitle: STOPS[stopIndex - 1], ...node }
}

const story: StoryNode[] = [
  scene(1, {
    id: TITLE_NODE_ID,
    busStatus: 'STOPPING',
    narrative: () => [
      '凌晨，一辆锈迹斑斑的公交车从浓雾里滑出来。它没有线路号，在你面前缓缓停下。',
      '前门敞开。司机没有转头，车厢深处的红色电子屏停在 29。',
    ],
    choices: [],
  }),
  scene(1, {
    id: START_NODE_ID,
    busStatus: 'STOPPING',
    ruleUnlock: 'seat',
    onEnter: () => ({ ghostCount: 30, isOnBus: true }),
    narrative: () => [
      '脚刚踩上踏板，门就在身后咬死。电子屏从 29 跳到 30。你体内的鬼眼轻轻转了一下。',
      '车厢没有交谈声。借着前灯扫过，你看见最后一排贴过道的座位还空着。',
    ],
    paperReveal: { id: 'first-seat', stopIndex: 1, text: '有座可活，无座必死。趁它们还没有转头，去车尾。', isTrap: false },
    choices: [
      { id: 'back-seat', label: '抢占后排空座', onSelect: takeSeat, nextNodeId: 'village-approach' },
      { id: 'stand', label: '留在过道观察', tag: 'RISKY', onSelect: noChange, nextNodeId: 'village-approach' },
    ],
  }),
  scene(2, {
    id: 'village-approach',
    busStatus: 'STOPPING',
    ambientEffect: 'DIM',
    narrative: () => [
      '公交驶离市郊。等它再次减速，窗外只剩一座没有灯的村子。站牌下的人披着一身惨白的孝衣。',
      '它把脸藏在一块布后。车门还没打开，你有片刻可以行动。',
    ],
    choices: [
      {
        id: 'peek',
        label: '用鬼眼窥视站台',
        tag: 'GHOST_POWER',
        power: { type: 'EYE', cost: 8 },
        onSelect: (s) => ({ flags: { ...s.flags, sawCryingGhost: true }, discoveredRules: [...s.discoveredRules, 'crying'] }),
        nextNodeId: 'village-board',
      },
      { id: 'wait', label: '移开视线，等它上车', onSelect: noChange, nextNodeId: 'village-board' },
    ],
  }),
  scene(2, {
    id: 'village-board',
    busStatus: 'STOPPING',
    ambientEffect: 'DIM',
    onEnter: () => ({ ghostCount: 31 }),
    narrative: (s) => [
      '披麻戴孝的身影踏上台阶。数字跳到 31，细长的哭声沿着座椅下面钻过来。',
      s.flags.sawCryingGhost
        ? '鬼眼看见它的遮脸布抬起了一角。只要脸还藏在布的阴影下，它就找不到你。'
        : '哭声在你身后停住，和肩膀隔着不到一掌。',
    ],
    choices: [
      { id: 'duck', label: '捂紧双耳，压低头', onSelect: noChange, nextNodeId: 'village-departure' },
      {
        id: 'shadow',
        label: '借遮脸布的阴影低头',
        subLabel: '鬼眼窥视解锁',
        condition: (s) => s.flags.sawCryingGhost,
        onSelect: noChange,
        nextNodeId: 'village-departure',
      },
      { id: 'look', label: '回头查看哭声', tag: 'RISKY', onSelect: noChange, nextNodeId: 'crying-attack' },
    ],
  }),
  scene(2, {
    id: 'crying-attack',
    busStatus: 'STOPPING',
    ambientEffect: 'BLOOD',
    timeout: { seconds: 12, defaultNextNodeId: 'death-crying', label: '哭坟鬼逼近' },
    ruleUnlock: 'crying',
    narrative: () => ['遮脸布里没有眼睛。你仍然清楚地感觉到：它看见了你。哭声已贴到你耳边。'],
    choices: [
      {
        id: 'pay', label: '交出买命钱', tag: 'ITEM', item: 'ghostMoney',
        onSelect: (s) => ({ flags: { ...s.flags, paidCryingGhost: true } }), nextNodeId: 'village-departure',
      },
      {
        id: 'domain', label: '强开鬼域逃离视线', tag: 'GHOST_POWER',
        power: { type: 'DOMAIN', cost: 25 },
        onSelect: (s) => ({ flags: { ...s.flags, escapedCryingGhost: true } }), nextNodeId: 'village-departure',
      },
    ],
  }),
  scene(2, {
    id: 'village-departure',
    busStatus: 'DRIVING',
    ruleUnlock: 'suppression',
    narrative: (s) => [
      ...(s.flags.paidCryingGhost ? ['遮脸布扫过你的掌心。买命钱不见了，那张脸也转了过去。'] : []),
      ...(s.flags.escapedCryingGhost ? ['鬼域把你的影子挪开半步。哭坟鬼的手从影子原先的位置摸过去。'] : []),
      '引擎重新转起来。哭声像被掐断了，后视镜里的身影齐齐垂下头。',
      s.hasSeat ? '玻璃外有四条路并在一处，路中间停着一顶纸轿。'
        : '你还站在过道里。右后方有一个座位，只要强开鬼域就能在靠站前挪过去。',
    ],
    choices: [
      { id: 'continue', label: '等公交驶入路口', onSelect: noChange, nextNodeId: 'crossroads' },
      {
        id: 'domain-seat', label: '在行驶中开鬼域抢座', tag: 'GHOST_POWER', power: { type: 'DOMAIN', cost: 25 },
        condition: (s) => !s.hasSeat, onSelect: takeSeat, nextNodeId: 'crossroads',
      },
    ],
  }),
  scene(3, {
    id: 'crossroads',
    busStatus: 'OVERLOADED',
    ambientEffect: 'GLITCH',
    redirectTo: (s) => s.hasSeat ? undefined : 'overload-attack',
    onEnter: () => ({ ghostCount: 36 }),
    ruleUnlock: 'overload',
    paperReveal: frontSeatHint,
    narrative: (s) => [
      '抬轿的纸人贴着车门掠进来。红屏连跳五格，在 36 上死死定住。',
      '过道里的驭鬼者举枪指着你，要你交出后排座位。他身后的纸人同时偏过头。',
      ...(s.inventory.goldBoxSealed ? [] : ['怀里的人皮纸热起来。第二排靠窗的空椅上没有一丝灰。']),
    ],
    choices: [
      {
        id: 'swap', label: '听从人皮纸，换到第二排', tag: 'RISKY',
        condition: canFollowPaper, onSelect: takeFrontSeat, nextNodeId: 'crossroads-departure',
      },
      {
        id: 'warn', label: '用黄金手枪威慑，守住后排', tag: 'ITEM', item: 'goldBullets',
        onSelect: (s) => ({ flags: { ...s.flags, warnedRider: true } }), nextNodeId: 'crossroads-departure',
      },
      { id: 'give-up', label: '让出座位，留在过道', tag: 'RISKY', onSelect: () => ({ hasSeat: false }), nextNodeId: 'overload-attack' },
    ],
  }),
  scene(3, {
    id: 'overload-attack',
    busStatus: 'OVERLOADED',
    ambientEffect: 'BLOOD',
    onEnter: () => ({ ghostCount: 36 }),
    ruleUnlock: 'overload',
    paperReveal: frontSeatHint,
    timeout: { seconds: 12, defaultNextNodeId: 'death-overload', label: '过道遭到袭击' },
    narrative: () => ['红屏显示 36。你的脚还在过道里，纸人已经贴到背后，乘客开始挪动。你必须立刻找出一个空位。'],
    choices: [
      {
        id: 'swap', label: '照人皮纸说的扑向第二排', tag: 'RISKY',
        condition: canFollowPaper, onSelect: takeFrontSeat, nextNodeId: 'crossroads-departure',
      },
      {
        id: 'lure', label: '用白色鬼烛引开纸人', tag: 'ITEM', item: 'whiteCandle',
        onSelect: (s) => ({ hasSeat: true, flags: { ...s.flags, luredPaperFigures: true } }), nextNodeId: 'crossroads-departure',
      },
      {
        id: 'candle', label: '点燃红色鬼烛抢座', tag: 'ITEM', item: 'redCandle',
        onSelect: takeSeat, nextNodeId: 'overload-candle',
      },
      { id: 'pay', label: '用买命钱换一次喘息', tag: 'ITEM', item: 'ghostMoney', onSelect: takeSeat, nextNodeId: 'crossroads-departure' },
      {
        id: 'domain', label: '开鬼域挪到空座', tag: 'GHOST_POWER',
        power: { type: 'DOMAIN', cost: 25 }, onSelect: takeSeat, nextNodeId: 'crossroads-departure',
      },
    ],
  }),
  scene(3, {
    id: 'overload-candle',
    busStatus: 'OVERLOADED',
    ambientEffect: 'BLOOD',
    candleProtection: { speed: 'FAST', exhaustedNextNodeId: 'death-overload' },
    timeout: { seconds: 4, defaultNextNodeId: 'overload-candle-clear', label: '鬼烛抵御袭击' },
    narrative: () => ['红色烛火在纸人之间划出一道细缝。你跌进空座，扶稳火苗，等纸轿退出车厢。'],
    choices: [],
  }),
  scene(3, {
    id: 'overload-candle-clear',
    busStatus: 'DRIVING',
    onEnter: () => ({ ghostCount: 34 }),
    candleProtection: { speed: 'NORMAL', exhaustedNextNodeId: 'crossroads-departure' },
    timeout: { seconds: 3, defaultNextNodeId: 'crossroads-departure', label: '收起鬼烛前的余焰' },
    narrative: () => ['纸轿抬走了两个身影。公交恢复行驶，红烛重新正常燃烧。趁火苗稳定，你可以熄灭它。'],
    choices: [{ id: 'extinguish', label: '熄灭鬼烛', onSelect: noChange, nextNodeId: 'crossroads-departure' }],
  }),
  scene(3, {
    id: 'crossroads-departure',
    busStatus: 'DRIVING',
    onEnter: () => ({ ghostCount: 34 }),
    narrative: (s) => [
      ...(s.flags.warnedRider ? ['枪声在密闭的车厢里炸开。逼你让座的人退进下一排，放下了枪。'] : []),
      ...(s.flags.luredPaperFigures ? ['白烛滚到车门边，纸人齐齐转向火光。你趁机沉进后排空座。'] : []),
      s.flags.frontSeatTrap
        ? '你在第二排坐定。纸人放过了你，人皮纸上的字迹慢慢褪下去。'
        : '后排座位终于稳住了。发动机的低鸣重新把哭声压了下去。',
      '留在路口的纸轿抬走了两个身影。红屏慢慢回落到 34。',
      '路灯到此为止。公交在黑雾里越开越慢。',
    ],
    choices: [{ id: 'continue', label: '在座位上等下一站', onSelect: noChange, nextNodeId: 'forest-stalled' }],
  }),
  scene(4, {
    id: 'forest-stalled',
    busStatus: 'STALLED',
    ambientEffect: 'BLACKOUT',
    ruleUnlock: 'stall',
    timeout: { seconds: 25, defaultNextNodeId: 'death-stall', label: '熄火应对时间' },
    narrative: () => [
      '引擎像被拔断了一样，电灯全灭，红屏归零。',
      '车门弹开一条缝。黑雾从缝里涌进来。刚才还垂着头的乘客已经站起来了。',
    ],
    choices: [
      { id: 'candle', label: '点燃红色鬼烛', tag: 'ITEM', item: 'redCandle', onSelect: noChange, nextNodeId: 'forest-candle' },
      {
        id: 'domain', label: '强开鬼域，偏移位置', tag: 'GHOST_POWER',
        power: { type: 'DOMAIN', cost: 25 }, onSelect: noChange, nextNodeId: 'forest-domain',
      },
      { id: 'leave', label: '下车躲入黑雾', tag: 'RISKY', onSelect: noChange, nextNodeId: 'forest-outside' },
    ],
  }),
  scene(4, {
    id: 'forest-candle',
    busStatus: 'STALLED',
    ambientEffect: 'BLACKOUT',
    candleProtection: { speed: 'EXTREME', exhaustedNextNodeId: 'death-stall' },
    timeout: { seconds: 8, defaultNextNodeId: 'manor', label: '鬼烛维持庇护' },
    narrative: () => ['红烛照出一圈惨白的脸。火苗急得向下烧，你只能等引擎重启。'],
    choices: [],
  }),
  scene(4, {
    id: 'forest-domain',
    busStatus: 'STALLED',
    ambientEffect: 'BLOOD',
    timeout: { seconds: 4, defaultNextNodeId: 'manor', label: '等待引擎重启' },
    narrative: () => ['鬼域刚将你从座位上拨开，一只手就穿过你刚才坐过的位置。黑暗里，发动机开始尝试点火。'],
    choices: [],
  }),
  scene(4, {
    id: 'forest-outside',
    busStatus: 'STALLED',
    ambientEffect: 'BLACKOUT',
    onEnter: (s) => ({ isOnBus: false, hasSeat: false, ghostCount: s.ghostCount - 1 }),
    timeout: { seconds: 4, defaultNextNodeId: 'forest-restart', label: '等待引擎重启' },
    narrative: () => ['你滚进路旁的黑雾，车厢里的脚步停在踏板上方。隔着雾，你摸住车门的轮廓，不敢离开太远。'],
    choices: [],
  }),
  scene(4, {
    id: 'forest-restart',
    busStatus: 'STOPPING',
    ambientEffect: 'DIM',
    timeout: { seconds: 10, defaultNextNodeId: 'ENDING_STRANDED', label: '车门关闭前返回' },
    narrative: () => ['引擎突然轰响，尾灯在雾里向前移动。车门正在合拢。你的座位还空着。'],
    choices: [{
      id: 'reboard', label: '赶在关门前返回车厢',
      onSelect: (s) => ({ isOnBus: true, hasSeat: true, ghostCount: s.ghostCount + 1 }),
      nextNodeId: 'manor',
    }],
  }),
  scene(5, {
    id: 'manor',
    busStatus: 'STOPPING',
    ambientEffect: 'DIM',
    redirectTo: (s) => s.flags.frontSeatTrap ? 'manor-front' : undefined,
    onEnter: () => ({ ghostCount: 35 }),
    ruleUnlock: 'elder',
    narrative: () => [
      '车灯亮了。民国古宅的门槛上站着个穿长衫的老人，它迈过踏板，车厢里的温度猛地降下去。',
      '它在第二排靠窗的位置前停下。你还在后排，双脚都踩在座位阴影里。',
    ],
    choices: [{ id: 'hold-breath', label: '低头屏息，等它走过', onSelect: noChange, nextNodeId: 'highway' }],
  }),
  scene(5, {
    id: 'manor-front',
    busStatus: 'STOPPING',
    ambientEffect: 'BLOOD',
    onEnter: (s) => ({ ghostCount: 35, flags: { ...s.flags, paperTrapTriggered: true } }),
    ruleUnlock: 'elder',
    timeout: { seconds: 12, defaultNextNodeId: 'death-elder', label: '长衫老人逼近' },
    narrative: () => [
      '车灯一盏盏亮起，长衫老人已经跨进车厢。第二排靠窗的位置正对它，它连一步都没有偏。',
      '你终于明白人皮纸的措辞：那个座位，只能让你活过路口。',
    ],
    choices: [
      { id: 'pay', label: '递上买命钱，避开它的手', tag: 'ITEM', item: 'ghostMoney', onSelect: noChange, nextNodeId: 'highway' },
      {
        id: 'domain', label: '开鬼域挣脱老人的规律', tag: 'GHOST_POWER',
        power: { type: 'DOMAIN', cost: 30 }, onSelect: noChange, nextNodeId: 'highway',
      },
    ],
  }),
  scene(6, {
    id: 'highway',
    busStatus: 'STOPPING',
    narrative: () => [
      '天边泛出一点铅灰。公路反光牌、护栏和现代路灯从窗外掠过。',
      '公交完全停住，前门打开。门外的路面上有你熟悉的柏油味。',
    ],
    choices: [{
      id: 'disembark', label: '下车，回到现实', onSelect: () => ({ isOnBus: false, hasSeat: false }),
      nextNodeId: 'ENDING_SURVIVE',
    }],
  }),
]

export const NODES: Readonly<Record<string, StoryNode>> = Object.fromEntries(story.map((node) => [node.id, node]))

export function getPaperRecap(state: GameState): string {
  if (state.flags.paperTrapTriggered) {
    return '第二排的提示让你躲过了路口的冲突。古宅站上车的老人却专找第二排靠窗的人。'
  }
  if (state.flags.frontSeatTrap) return '你按它的指示换到了第二排。字条的承诺只覆盖了十字路口。'
  const hint = state.paperEntries.find((entry) => entry.id === frontSeatHint.id)
  if (hint?.markedSuspicious) return '你标记了换座提示并避开第二排。那个座位正对古宅上来的老人。'
  if (hint) return '你没有换到第二排，避开了人皮纸借空座设下的陷阱。'
  if (state.stopIndex >= frontSeatHint.stopIndex) return '抵达十字路口时人皮纸被封存，换座提示没有显现。'
  return '行程在十字路口前中断，换座提示尚未出现。'
}
