import { hasRelic } from '../engine/battle-state'
import type { RelicDefinition, RelicId } from '../engine/types'

export const PORCELAIN_REVIVAL = 85
export const MUSIC_BOX_TURNS = 2

export const RELICS: Record<RelicId, RelicDefinition> = {
  parchment: {
    id: 'parchment', name: '人皮纸',
    benefit: '每战一次。查看抽牌堆顶（最多 3 张），选 1 张加入手牌，其余原序放回。',
    drawback: '发动时随机一只未暴毙的厉鬼复苏 +4%。',
    activate: {
      restriction: state => state.drawPile.length === 0 ? '抽牌堆为空' : null,
      effects: [{ type: 'randomRevival', amount: 4, source: '人皮纸' }, { type: 'peekParchment' }],
    },
  },
  'music-box': {
    id: 'music-box', name: '八音盒',
    benefit: '每战一次。从现在起的 2 个回合内免疫所有生命伤害。',
    drawback: '第二个回合结束时若战斗未胜，诅咒直接判败。鬼瓷可抵挡。',
    activate: { effects: [{ type: 'startMusicBox' }] },
    rules: [{
      id: 'music-box:protection', priority: 1,
      before(action, state) {
        if (state.musicBoxTurns === 0 || (action.type !== 'attack' && action.type !== 'damageHp')) return
        return {
          cancel: true,
          effects: [{ type: 'log', text: `八音盒庇护：抵消「${action.source}」的生命伤害。`, defense: 'music-box' }],
        }
      },
    }],
  },
  porcelain: {
    id: 'porcelain', name: '鬼瓷',
    benefit: '免除一次判败。致命伤后保留 1 HP，或把即将暴毙的厉鬼复苏降至 85%。',
    drawback: '救命后碎裂，本局无法再次获得。',
    rules: [{
      id: 'porcelain:rescue', priority: 50,
      before(action, state) {
        if (action.type !== 'defeat' || !hasRelic(state.relics, 'porcelain')) return
        return { cancel: true, effects: [{ type: 'saveWithPorcelain', cause: action.cause }] }
      },
    }],
  },
  wardrobe: {
    id: 'wardrobe', name: '鬼橱',
    benefit: '仅每场第 1 回合可发动一次。本回合获得 2 AP 并抽 2 张牌。',
    drawback: '下一场开局将 1 张灵异侵蚀放到抽牌堆顶，所有厉鬼复苏 +6%。',
    activate: {
      restriction: state => state.turn !== 1 ? '仅首回合可交易' : null,
      effects: [{ type: 'setWardrobeDebt', owed: true }, { type: 'gainAp', amount: 2 }, { type: 'draw', count: 2, extra: true }],
    },
    rules: [{
      id: 'wardrobe:debt', priority: 10,
      after(action, state) {
        if (action.type !== 'battleOpened' || !state.wardrobeDebt) return
        return [
          { type: 'setWardrobeDebt', owed: false },
          { type: 'log', text: '鬼橱来收债，抽牌堆顶多了一张灵异侵蚀。' },
          { type: 'addPollution', id: 'corruption', into: 'drawPile' },
          {
            type: 'changeRevival', source: '鬼橱收债',
            changes: state.player.ghosts.map(ghost => ({ id: ghost.id, delta: 6 })),
          },
        ]
      },
    }],
  },
  'straw-man': {
    id: 'straw-man', name: '替死草人',
    benefit: '每战一次。替你抵消第一次生效的敌方规律袭击。',
    drawback: '改为承受 3 点直接生命伤害，普通防御无法格挡。',
    rules: [{
      id: 'straw-man:intercept', priority: 5,
      before(action, state) {
        if (action.type !== 'attack' || !action.rule || action.damage <= 0
          || !state.relics.some(relic => relic.id === 'straw-man' && !relic.spent)) return
        return {
          cancel: true,
          effects: [
            { type: 'spendRelic', id: 'straw-man' },
            { type: 'log', text: `替死草人挡下「${action.source}」。`, defense: 'straw-man' },
            { type: 'damageHp', amount: 3, source: '替死草人' },
          ],
        }
      },
    }],
  },
  compass: {
    id: 'compass', name: '黄金罗盘',
    benefit: '每场开局自动揭示一条未揭示的敌方规律。',
    drawback: '开局时复苏最高的厉鬼复苏 +3%。',
    rules: [{
      id: 'compass:reveal', priority: 11,
      after(action) {
        if (action.type !== 'battleOpened') return
        return [
          { type: 'log', text: '黄金罗盘指向一条杀人规律。' },
          { type: 'revealRule' },
          { type: 'increaseHighestRevival', amount: 3, source: '黄金罗盘' },
        ]
      },
    }],
  },
}

export const RELIC_IDS = Object.values(RELICS).map(relic => relic.id)
