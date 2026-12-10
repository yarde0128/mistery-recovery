export type GhostId = 'eye' | 'shadow'
export type EnemyId = 'knock' | 'infant' | 'warden'
export type RuleId = 'third-play' | 'empty-hand' | 'extra-draw' | 'numbers'
export type CardKind = 'ACTION' | 'SUPERNATURAL' | 'GOLD_ITEM' | 'CORRUPTION'
export type CardId =
  | 'observe' | 'sneak' | 'evacuate' | 'breathe'
  | 'gaze' | 'domain' | 'stack' | 'erode' | 'headless' | 'balance'
  | 'bullet' | 'bag' | 'candle' | 'puppet' | 'cleaver' | 'corruption'

export interface GhostState {
  id: GhostId
  revival: number
}

export interface CardInstance {
  id: CardId
  instanceId: string
}

export interface Intent {
  name: string
  level: number
  damage: number
}

export interface PlayerState {
  hp: number
  maxHp: number
  ap: number
  block: number
  domainLevel: number
  ghosts: GhostState[]
  candle: number
  puppet: number
}

export interface EnemyState {
  id: EnemyId
  suppression: number
  maxSuppression: number
  rules: { id: RuleId; revealed: boolean }[]
}

export type Defeat = 'revival' | 'injury'

export interface BattleState {
  seed: number
  rng: number
  nextCardNumber: number
  turn: number
  status: 'active' | 'won' | 'lost'
  defeat: Defeat | null
  player: PlayerState
  enemy: EnemyState
  drawPile: CardInstance[]
  hand: CardInstance[]
  discardPile: CardInstance[]
  exhaustPile: CardInstance[]
  plays: { conspicuous: number; supernatural: number }
  generatedCorruptions: number
  battleLog: string[]
  guardTriggered: boolean
}

export type BattleAction =
  | { type: 'setup'; deck: readonly CardId[] }
  | { type: 'startTurn' }
  | { type: 'playCard'; instanceId: string }
  | { type: 'cardPlayed'; card: CardInstance }
  | { type: 'resolveCard'; card: CardInstance }
  | { type: 'draw'; count: number; extra?: boolean; excludeInstanceId?: string }
  | { type: 'extraDraw' }
  | { type: 'endTurn' }
  | { type: 'corruptHand' }
  | { type: 'resolveCurse'; instanceId: string }
  | { type: 'addCorruption' }
  | { type: 'discardHand' }
  | { type: 'changeRevival'; changes: readonly { id: GhostId; delta: number }[]; source: string }
  | { type: 'increaseHighestRevival'; amount: number; source: string }
  | { type: 'balanceGhosts' }
  | { type: 'equalizeGhosts' }
  | { type: 'changeBlock'; delta: number }
  | { type: 'changeDomain'; delta: number }
  | { type: 'adjustProtection'; protection: 'candle' | 'puppet'; delta: number }
  | { type: 'suppress'; amount: number }
  | { type: 'revealRule' }
  | { type: 'triggerRule'; id: RuleId; effects: readonly BattleAction[] }
  | { type: 'enemyIntent' }
  | { type: 'afterEnemyIntent' }
  | { type: 'attack'; level: number; damage: number; source: string }
  | { type: 'damageHp'; amount: number; source: string }
  | { type: 'restoreHp'; amount: number }
  | { type: 'contain' }
  | { type: 'log'; text: string }

export type GameAction = BattleAction | RunAction

export interface BeforeAction<Action> {
  action?: Action
  cancel?: boolean
  effects?: readonly Action[]
}

export interface RuleInterceptor<State = BattleState, Action = BattleAction> {
  id: string
  priority: number
  before?: (action: Action, state: Readonly<State>) => BeforeAction<Action> | void
  after?: (action: Action, state: Readonly<State>) => readonly Action[] | void
}

export interface EnemyRule extends RuleInterceptor {
  id: RuleId
  name: string
  description: string
}

export interface EnemyDefinition {
  id: EnemyId
  name: string
  subtitle: string
  maxSuppression: number
  intents: readonly [Intent, ...Intent[]]
  rules: readonly EnemyRule[]
  gold: number
}

export interface CardDefinition {
  id: CardId
  name: string
  kind: CardKind
  cost: number | null
  description: string
  trait?: 'retain' | 'exhaust'
  quiet?: boolean
  requiresGhost?: GhostId
  revival?: { id: GhostId; amount: number }
  effect: (state: Readonly<BattleState>) => readonly BattleAction[]
}

export type EventId = 'post' | 'shadow'
export type SupplyId = 'cache' | 'station'
export type MapNodeContent =
  | { kind: 'battle'; enemy: EnemyId }
  | { kind: 'event'; event: EventId }
  | { kind: 'supply'; supply: SupplyId }

export type MapNode = MapNodeContent & {
  id: string
  layer: number
  name: string
  subtitle: string
  x: number
  next: readonly string[]
}

export interface RunMap {
  layers: ReadonlyArray<readonly MapNode[]>
}

export type RunEffect =
  | { type: 'healRun'; amount: number }
  | { type: 'damageRun'; amount: number }
  | { type: 'revivalRun'; amount: number }
  | { type: 'earnGold'; amount: number }
  | { type: 'addCard'; id: CardId }
  | { type: 'bindShadow' }

export interface EventChoice {
  id: string
  title: string
  description: string
  effects: readonly RunEffect[]
}

export interface EventDefinition {
  title: string
  kicker: string
  description: string
  choices: readonly EventChoice[]
}

export type RestService = 'bandage' | 'stabilize'
export type SupplyService = 'cache' | 'purge' | RestService

export type RunAction = RunEffect
  | { type: 'enterNode'; id: string }
  | { type: 'battleAction'; action: { type: 'playCard'; instanceId: string } | { type: 'endTurn' } }
  | { type: 'settleBattle' }
  | { type: 'chooseEvent'; id: string }
  | { type: 'chooseReward'; id: CardId }
  | { type: 'skipReward' }
  | { type: 'buyCard'; id: CardId }
  | { type: 'useSupply'; service: SupplyService }
  | { type: 'leaveSupply' }
  | { type: 'completeNode' }

export type RunCommand = Extract<RunAction, {
  type: 'enterNode' | 'battleAction' | 'chooseEvent' | 'chooseReward'
    | 'skipReward' | 'buyCard' | 'useSupply' | 'leaveSupply'
}>

export interface SupplyOffer {
  id: CardId
  price: number
  bought: boolean
}

export interface SupplyState {
  id: SupplyId
  offers: SupplyOffer[]
  used: Array<'cache' | 'purge'>
  restChoice: RestService | null
}

export interface RunState {
  seed: number
  rng: number
  phase: 'map' | 'battle' | 'event' | 'supply' | 'reward' | 'ending'
  map: RunMap
  completed: string[]
  activeNodeId: string | null
  hp: number
  maxHp: number
  gold: number
  deck: CardId[]
  ghosts: GhostState[]
  battle: BattleState | null
  supply: SupplyState | null
  rewards: CardId[]
  ending: { won: true } | { won: false; reason: Defeat } | null
  lastMessage: string
}
