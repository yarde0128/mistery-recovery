import { CANDLE_BURN, INITIAL_INVENTORY, ITEMS } from '../data/items'
import { DEATHS, NODES, OUTCOMES, START_NODE_ID, TITLE_NODE_ID } from '../data/stops'
import type { ChoiceOption, GameState, RouteTarget, RuleId, StoryNode, SurvivalGrade } from '../types/game'

export const SURVIVAL_TIERS = [
  { grade: 'S', maxRevival: 25, minSupplies: 4 },
  { grade: 'A', maxRevival: 65, minSupplies: 1 },
] as const

export type GameAction =
  | { type: 'START'; now: number }
  | { type: 'RESTART' }
  | { type: 'CHOOSE'; choiceId: string; now: number; sceneVersion: number }
  | { type: 'TICK'; now: number; sceneVersion: number }
  | { type: 'TOGGLE_SEAL'; now: number; sceneVersion: number }
  | { type: 'TOGGLE_SUSPICION'; entryId: string; now: number; sceneVersion: number }

export function initialState(sceneVersion = 0): GameState {
  return {
    phase: 'TITLE',
    stopIndex: 1,
    busStatus: 'STOPPING',
    ghostCount: 30,
    maxSeats: 35,
    hasSeat: false,
    isOnBus: false,
    revivalRate: 0,
    lastRevivalCost: 0,
    redCandleLit: false,
    redCandleBurnSpeed: 'NORMAL',
    inventory: { ...INITIAL_INVENTORY },
    paperEntries: [],
    discoveredRules: [],
    flags: {},
    currentNodeId: TITLE_NODE_ID,
    sceneVersion,
    deadlineAt: null,
    clock: 0,
  }
}

function learnRule(state: GameState, rule?: RuleId): GameState {
  if (!rule || state.discoveredRules.includes(rule)) return state
  return { ...state, discoveredRules: [...state.discoveredRules, rule] }
}

function revealPaper(state: GameState, node: StoryNode): GameState {
  const entry = node.paperReveal
  if (!entry || state.inventory.goldBoxSealed || state.paperEntries.some(({ id }) => id === entry.id)) return state
  return { ...state, paperEntries: [...state.paperEntries, { ...entry, markedSuspicious: false }] }
}

function finish(state: GameState, outcome: RouteTarget): GameState {
  const result: GameState = {
    ...state,
    ...outcome,
    phase: 'ENDING',
    redCandleLit: false,
    deadlineAt: null,
  }
  return learnRule(result, outcome.deathCause && DEATHS[outcome.deathCause].rule)
}

function enterNode(state: GameState, target: string, now: number, revivalCost = 0): GameState {
  const transition = { sceneVersion: state.sceneVersion + 1, clock: now, lastRevivalCost: revivalCost }
  const outcome = state.revivalRate >= 100 ? OUTCOMES.ENDING_REVIVAL : OUTCOMES[target]
  if (outcome) return finish({ ...state, ...transition }, outcome)

  const scene = NODES[target]
  const redirect = scene.redirectTo?.(state)
  const node = redirect ? NODES[redirect] : scene
  const next: GameState = {
    ...state,
    ...node.onEnter?.(state),
    ...transition,
    phase: 'PLAYING',
    currentNodeId: node.id,
    stopIndex: node.stopIndex,
    busStatus: node.busStatus,
    deadlineAt: node.timeout ? now + node.timeout.seconds * 1000 : null,
    redCandleLit: Boolean(node.candleProtection),
    redCandleBurnSpeed: node.candleProtection?.speed ?? 'NORMAL',
  }
  return revealPaper(learnRule(next, node.ruleUnlock), node)
}

function advanceClock(state: GameState, now: number): GameState {
  if (state.deadlineAt === null || now <= state.clock) return state

  const node = NODES[state.currentNodeId]
  const until = Math.min(now, state.deadlineAt)
  let updated: GameState = { ...state, clock: until }

  if (node.candleProtection) {
    const burn = CANDLE_BURN[node.candleProtection.speed].perSecond
    const exhaustion = state.clock + (state.inventory.redCandle / burn) * 1000
    // A candle that lasts exactly until the bus changes scenes has completed its job.
    if (exhaustion < state.deadlineAt - 0.001 && now >= exhaustion) {
      updated = { ...updated, inventory: { ...state.inventory, redCandle: 0 } }
      return enterNode(updated, node.candleProtection.exhaustedNextNodeId, exhaustion)
    }
    const fuel = Math.max(0, state.inventory.redCandle - (burn * (until - state.clock)) / 1000)
    updated = { ...updated, inventory: { ...state.inventory, redCandle: fuel } }
  }

  if (now < state.deadlineAt || !node.timeout) return updated
  // Apply chained timers at their original deadlines when a background tab wakes up.
  return advanceClock(enterNode(updated, node.timeout.defaultNextNodeId, state.deadlineAt), now)
}

export function getRevivalCost(state: GameState, choice: ChoiceOption): number {
  if (!choice.power) return 0
  if (state.busStatus !== 'DRIVING') return choice.power.cost
  return choice.power.type === 'DOMAIN' ? 40 : choice.power.cost * 2
}

export function getAvailableChoices(state: GameState): ChoiceOption[] {
  if (state.phase !== 'PLAYING') return []
  return NODES[state.currentNodeId].choices.filter((choice) =>
    (!choice.item || state.inventory[choice.item] > 0) && (!choice.condition || choice.condition(state)),
  )
}

export function getChoiceDetail(state: GameState, choice: ChoiceOption): string | undefined {
  if (choice.power) return '复苏度 +' + getRevivalCost(state, choice) + '%'
  if (choice.item === 'redCandle') {
    const target = NODES[choice.nextNodeId]
    if (!target?.candleProtection || !target.timeout) return ITEMS.redCandle.description
    const burn = CANDLE_BURN[target.candleProtection.speed]
    return state.inventory.redCandle + 0.001 < burn.perSecond * target.timeout.seconds
      ? burn.label + ' · 余量不足，可能提前熄灭'
      : burn.label + ' · 持续抵御袭击'
  }
  if (choice.item) return '消耗' + ITEMS[choice.item].name + ' ×1'
  return choice.subLabel
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === 'RESTART') return initialState(state.sceneVersion + 1)
  if (action.type === 'START') {
    return state.phase === 'TITLE' ? enterNode(state, START_NODE_ID, action.now) : state
  }
  if (state.phase !== 'PLAYING' || state.sceneVersion !== action.sceneVersion) return state

  const current = advanceClock(state, action.now)
  if (current.sceneVersion !== state.sceneVersion) return current

  switch (action.type) {
    case 'TICK':
      return current
    case 'CHOOSE': {
      const choice = getAvailableChoices(current).find(({ id }) => id === action.choiceId)
      if (!choice) return current
      const updated = { ...current, ...choice.onSelect(current) }
      const item = choice.item
      if (item && item !== 'redCandle') {
        updated.inventory = { ...updated.inventory, [item]: updated.inventory[item] - 1 }
      }
      const cost = getRevivalCost(current, choice)
      updated.revivalRate = Math.min(100, updated.revivalRate + cost)
      return enterNode(updated, choice.nextNodeId, action.now, cost)
    }
    case 'TOGGLE_SEAL': {
      const updated = {
        ...current,
        inventory: { ...current.inventory, goldBoxSealed: !current.inventory.goldBoxSealed },
      }
      return revealPaper(updated, NODES[updated.currentNodeId])
    }
    case 'TOGGLE_SUSPICION':
      if (current.inventory.goldBoxSealed || !current.paperEntries.some(({ id }) => id === action.entryId)) return current
      return {
        ...current,
        paperEntries: current.paperEntries.map((entry) =>
          entry.id === action.entryId ? { ...entry, markedSuspicious: !entry.markedSuspicious } : entry,
        ),
      }
  }
}

export function survivalSupplies({ inventory }: GameState): number {
  return inventory.whiteCandle + inventory.goldBullets + inventory.ghostMoney + inventory.redCandle / 100
}

export function survivalGrade(state: GameState): SurvivalGrade {
  const supplies = survivalSupplies(state)
  return SURVIVAL_TIERS.find((tier) => state.revivalRate <= tier.maxRevival && supplies >= tier.minSupplies)?.grade ?? 'B'
}
