export type BusStatus = 'DRIVING' | 'STOPPING' | 'STALLED' | 'OVERLOADED'
export type BurnSpeed = 'NORMAL' | 'FAST' | 'EXTREME'
export type AmbientEffect = 'NORMAL' | 'DIM' | 'GLITCH' | 'BLOOD' | 'BLACKOUT'
export type ItemKey = 'redCandle' | 'whiteCandle' | 'goldBullets' | 'ghostMoney'
export type GhostPower = 'EYE' | 'DOMAIN'
export type SurvivalGrade = 'S' | 'A' | 'B'
export type EndingId = 'ENDING_SURVIVE' | 'ENDING_REVIVAL' | 'ENDING_STRANDED' | 'ENDING_RULE_DEATH'
export type DeathCause = 'crying' | 'overload' | 'stall' | 'elder'
export type RuleId = 'seat' | 'suppression' | 'crying' | 'overload' | 'stall' | 'elder'

export interface Inventory {
  redCandle: number
  whiteCandle: number
  goldBullets: number
  ghostMoney: number
  goldBoxSealed: boolean
}

export interface PaperEntry {
  id: string
  stopIndex: number
  text: string
  isTrap: boolean
  markedSuspicious: boolean
}

export interface GameState {
  phase: 'TITLE' | 'PLAYING' | 'ENDING'
  stopIndex: number
  busStatus: BusStatus
  ghostCount: number
  maxSeats: number
  hasSeat: boolean
  isOnBus: boolean
  revivalRate: number
  lastRevivalCost: number
  redCandleLit: boolean
  redCandleBurnSpeed: BurnSpeed
  inventory: Inventory
  paperEntries: PaperEntry[]
  discoveredRules: RuleId[]
  flags: Record<string, boolean>
  currentNodeId: string
  endingId?: EndingId
  deathCause?: DeathCause
  sceneVersion: number
  deadlineAt: number | null
  clock: number
}

export interface ChoiceOption {
  id: string
  label: string
  subLabel?: string
  tag?: 'NORMAL' | 'GHOST_POWER' | 'ITEM' | 'RISKY'
  power?: { type: GhostPower; cost: number }
  item?: ItemKey
  condition?: (state: GameState) => boolean
  onSelect: (state: GameState) => Partial<GameState>
  nextNodeId: string
}

export interface StoryNode {
  id: string
  stopTitle: string
  stopIndex: number
  busStatus: BusStatus
  ambientEffect?: AmbientEffect
  timeout?: {
    seconds: number
    defaultNextNodeId: string
    label: string
  }
  candleProtection?: {
    speed: BurnSpeed
    exhaustedNextNodeId: string
  }
  narrative: (state: GameState) => string[]
  paperReveal?: Omit<PaperEntry, 'markedSuspicious'>
  ruleUnlock?: RuleId
  redirectTo?: (state: GameState) => string | undefined
  onEnter?: (state: GameState) => Partial<GameState>
  choices: ChoiceOption[]
}

export interface EndingDefinition {
  title: string
  text: string
}

export interface DeathDefinition extends EndingDefinition {
  rule: RuleId
}

export type RouteTarget = {
  endingId: EndingId
  deathCause?: DeathCause
}
