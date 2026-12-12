export type GhostId = 'eye' | 'shadow' | 'hand' | 'rope'
export type EnemyId = 'knock' | 'infant' | 'warden' | 'painting' | 'scissors' | 'starving' | 'echo'
export type RuleId = 'third-play' | 'empty-hand' | 'extra-draw' | 'numbers' | 'ashes' | 'repetition' | 'growth'
export type EnemyPhase = 1 | 2 | 3 | 4
export type CardKind = 'ACTION' | 'SUPERNATURAL' | 'GOLD_ITEM' | 'CORRUPTION'
export type PollutionId = 'corruption' | 'ash'
export type CardId =
  | 'observe' | 'sneak' | 'evacuate' | 'breathe'
  | 'gaze' | 'domain' | 'stack' | 'erode' | 'headless' | 'balance'
  | 'palm' | 'touch' | 'grip' | 'trace'
  | 'knot' | 'weave' | 'tighten' | 'release'
  | 'breach' | 'detox' | 'brace' | 'seal' | 'reserve' | 'iris' | 'offset'
  | 'bullet' | 'bag' | 'candle' | 'puppet' | 'cleaver' | PollutionId

export type RelicId = 'parchment' | 'music-box' | 'porcelain' | 'wardrobe' | 'straw-man' | 'compass'

export interface RelicState {
  id: RelicId
  spent: boolean
}

export interface GhostState {
  id: GhostId
  revival: number
}

export interface CardCopy {
  id: CardId
  upgraded?: boolean
}

export type DeckCard = CardId | CardCopy

export interface CardInstance extends CardCopy {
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
  phase?: EnemyPhase
}

export type Defeat = 'revival' | 'injury'
export type DefeatCause = { reason: 'injury' } | { reason: 'revival'; ghostId: GhostId }
export type DamageDefense = 'domain' | 'candle' | 'puppet' | 'music-box' | 'straw-man' | 'porcelain'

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
  plays: { conspicuous: number; supernatural: number; count: number; lastKind: CardKind | null }
  solo: boolean
  seals: number
  binding: number
  locked: string[]
  castThisTurn: GhostId[]
  itemPlayed: boolean
  tainted: GhostId[]
  surged: GhostId[]
  previousTurnLastKind: CardKind | null
  relics: RelicState[]
  wardrobeDebt: boolean
  musicBoxTurns: number
  parchmentPending: boolean
  generatedCorruptions: number
  generatedAshes: number
  battleLog: string[]
  guardTriggered: boolean
}

export type BattleAction =
  | { type: 'setup'; deck: readonly DeckCard[] }
  | { type: 'battleOpened' }
  | { type: 'startTurn' }
  | { type: 'playCard'; instanceId: string }
  | { type: 'cardPlayed'; card: CardInstance }
  | { type: 'castBonuses'; card: CardInstance }
  | { type: 'resolveCard'; card: CardInstance }
  | { type: 'draw'; count: number; extra?: boolean; excludeInstanceId?: string }
  | { type: 'extraDraw' }
  | { type: 'endTurn' }
  | { type: 'corruptHand' }
  | { type: 'resolveCurse'; instanceId: string }
  | { type: 'addPollution'; id: PollutionId; into: 'discardPile' | 'drawPile' }
  | { type: 'pollutionSpent'; id: PollutionId }
  | { type: 'discardHand' }
  | { type: 'changeRevival'; changes: readonly { id: GhostId; delta: number }[]; source: string }
  | { type: 'increaseHighestRevival'; amount: number; source: string }
  | { type: 'randomRevival'; amount: number; source: string }
  | { type: 'balanceGhosts' }
  | { type: 'equalizeGhosts' }
  | { type: 'changeBlock'; delta: number }
  | { type: 'gainAp'; amount: number }
  | { type: 'changeDomain'; delta: number }
  | { type: 'adjustProtection'; protection: 'candle' | 'puppet'; delta: number }
  | { type: 'suppress'; amount: number }
  | { type: 'addSeal'; amount: number }
  | { type: 'bind'; amount: number }
  | { type: 'settleBinding' }
  | { type: 'lockCard' }
  | { type: 'detox'; amount: number }
  | { type: 'revealRule' }
  | { type: 'triggerRule'; id: RuleId; effects: readonly BattleAction[] }
  | { type: 'enemyIntent' }
  | { type: 'afterEnemyIntent' }
  | { type: 'advanceEnemyPhase'; source: string }
  | { type: 'attack'; level: number; damage: number; source: string; rule?: RuleId }
  | { type: 'damageHp'; amount: number; source: string }
  | { type: 'restoreHp'; amount: number }
  | { type: 'contain' }
  | { type: 'defeat'; cause: DefeatCause; source: string }
  | { type: 'saveWithPorcelain'; cause: DefeatCause }
  | { type: 'activateRelic'; id: RelicId }
  | { type: 'spendRelic'; id: RelicId }
  | { type: 'peekParchment' }
  | { type: 'chooseParchment'; instanceId: string }
  | { type: 'startMusicBox' }
  | { type: 'tickMusicBox' }
  | { type: 'setWardrobeDebt'; owed: boolean }
  | { type: 'log'; text: string; defense?: DamageDefense }

export type BattleCommand = Extract<BattleAction, {
  type: 'playCard' | 'endTurn' | 'activateRelic' | 'chooseParchment'
}>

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
  phaseIntents?: Readonly<Record<EnemyPhase, Intent>>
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
  requiresPair?: boolean
  revival?: { id: GhostId; amount: number }
  pollutionRevival?: { id: PollutionId; amount: number }
  effect: (state: Readonly<BattleState>) => readonly BattleAction[]
}

export interface RelicDefinition {
  id: RelicId
  name: string
  benefit: string
  drawback: string
  activate?: {
    restriction?: (state: Readonly<BattleState>) => string | null
    effects: readonly BattleAction[]
  }
  rules?: readonly RuleInterceptor[]
}

export type EventId = 'post' | 'shadow' | 'bus'
export type SupplyId = 'cache' | 'station'
export type MapNodeContent =
  | { kind: 'battle'; enemy: EnemyId }
  | { kind: 'elite'; enemy: EnemyId }
  | { kind: 'event'; event: EventId }
  | { kind: 'shop'; supply: 'cache' }
  | { kind: 'supply'; supply: 'station' }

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
  | { type: 'highestRevivalRun'; amount: number }
  | { type: 'earnRelic' }
  | { type: 'earnGold'; amount: number }
  | { type: 'addCard'; id: CardId }
  | { type: 'bindGhost'; id: Exclude<GhostId, 'eye'> }
  | { type: 'goSolo' }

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
export type SupplyService = 'cache' | 'purge' | 'relic' | RestService

export type RunAction = RunEffect
  | { type: 'enterNode'; id: string }
  | { type: 'battleAction'; action: BattleCommand }
  | { type: 'settleBattle' }
  | { type: 'chooseEvent'; id: string }
  | { type: 'chooseReward'; id: CardId }
  | { type: 'skipReward' }
  | { type: 'buyCard'; id: CardId }
  | { type: 'useSupply'; service: SupplyService }
  | { type: 'upgradeCard'; index: number }
  | { type: 'removeCard'; index: number }
  | { type: 'leaveSupply' }
  | { type: 'completeNode' }

export type RunCommand = Extract<RunAction, {
  type: 'enterNode' | 'battleAction' | 'chooseEvent' | 'chooseReward'
    | 'skipReward' | 'buyCard' | 'useSupply' | 'upgradeCard' | 'removeCard' | 'leaveSupply'
}>

export interface SupplyOffer {
  id: CardId
  price: number
  bought: boolean
}

export interface SupplyState {
  id: SupplyId
  offers: SupplyOffer[]
  used: Array<'cache' | 'purge' | 'relic' | 'remove'>
  restChoice: RestService | 'upgrade' | null
}

export interface RunState {
  seed: number
  rng: number
  phase: 'map' | 'battle' | 'event' | 'supply' | 'reward' | 'ending'
  solo: boolean
  map: RunMap
  completed: string[]
  activeNodeId: string | null
  hp: number
  maxHp: number
  gold: number
  deck: DeckCard[]
  ghosts: GhostState[]
  relics: RelicState[]
  porcelainShattered: boolean
  wardrobeDebt: boolean
  battle: BattleState | null
  supply: SupplyState | null
  rewards: CardId[]
  ending: { won: true } | { won: false; reason: Defeat } | null
  lastMessage: string
}
