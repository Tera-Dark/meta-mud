import type { FlagValue, Id, ItemStack, MoveAnimKind, WeaponType } from '../content/types';

export type LogStyle = 'normal' | 'system' | 'say' | 'important' | 'error';

export interface LogEntry {
  tick: number;
  text: string;
  style: LogStyle;
}

export interface PlayerClueRecord {
  discoveredAt: number;
}

export interface PlayerQuestRecord {
  status: 'active' | 'completed';
  stageId: Id;
  startedAt: number;
  completedAt?: number;
}

export interface ActiveDialogueState {
  dialogueId: Id;
  nodeId: Id;
  npcId?: Id;
}

export interface PlayerSkillRecord {
  level: number;
  xp: number;
}

export interface PlayerStatusRecord {
  statusId: Id;
  appliedAtTick: number;
  expiresAtTick: number;
}

export interface ActiveDungeonState {
  dungeonId: Id;
  returnRoomId: Id;
  enteredAtTick: number;
  clearedInRun: boolean;
  instanceId?: Id;
  roomItems?: Record<Id, ItemStack[]>;
  propStates?: Record<Id, Record<string, FlagValue>>;
}

export interface DungeonRecord {
  clearCount: number;
  firstClearedAtTick?: number;
  lastClearedAtTick?: number;
  lastEnteredAtTick?: number;
}

export interface ActiveIdleState {
  activityId: Id;
  startedAtTick: number;
  lastSettledTick: number;
  totalCycles: number;
  totalTicks: number;
  accumulatedStats: Record<Id, number>;
  accumulatedSkillXp: number;
  accumulatedItems: Record<Id, number>;
}

export interface CombatExchangeStep {
  side: 'player' | 'enemy';
  actorName: string;
  moveName: string;
  weaponType: WeaponType;
  weaponName: string;
  anim: MoveAnimKind;
  hit: boolean;
  crit: boolean;
  dodged: boolean;
  damage: number;
  healed: number;
  text: string;
  charging?: boolean;
  interrupted?: boolean;
  staggered?: boolean;
}

export interface CombatChargeState {
  moveId: Id;
  moveName: string;
  anim: MoveAnimKind;
  turnsLeft: number;
  totalTurns: number;
  interruptThreshold: number;
  damageTaken: number;
}

export interface CombatLogEntry {
  turn: number;
  text: string;
  style: 'normal' | 'important' | 'system' | 'error';
}

export interface CombatState {
  npcId: Id;
  enemyName: string;
  enemyTitle?: string;
  enemyWeaponType: WeaponType;
  enemyWeaponName: string;
  enemySkillName?: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemyEnergy: number;
  enemyMaxEnergy: number;
  enemyAttack: number;
  enemyDefense: number;
  enemyDodge: number;
  mode: 'spar' | 'real';
  turn: number;
  cooldowns: Record<Id, number>;
  playerDefending: boolean;
  playerCharge: CombatChargeState | null;
  enemyCharge: CombatChargeState | null;
  outcome: 'ongoing' | 'victory' | 'defeat' | 'fled';
  lastExchange: CombatExchangeStep[];
  log: CombatLogEntry[];
}

export interface PvpActionInput {
  action: 'attack' | 'skill' | 'defend' | 'flee';
  moveId?: Id;
}

export interface PvpFighterSnapshot {
  playerId: Id;
  name: string;
  title?: string;
  weaponType: WeaponType;
  weaponName: string;
  skillName?: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  attack: number;
  defense: number;
  dodge: number;
  critChance: number;
  defending: boolean;
  cooldowns: Record<Id, number>;
}

export interface PvpReplayFrame {
  turn: number;
  actions: Record<Id, PvpActionInput>;
  steps: CombatExchangeStep[];
  hpAfter: Record<Id, number>;
}

export interface PvpBattleState {
  battleId: Id;
  roomId: Id;
  mode: 'spar' | 'real';
  status: 'pending' | 'active' | 'finished';
  challengerId: Id;
  defenderId: Id;
  createdAtTick: number;
  turn: number;
  fighters: Record<Id, PvpFighterSnapshot>;
  pendingActions: Record<Id, PvpActionInput>;
  winnerId?: Id;
  outcomeText?: string;
  lastExchange: CombatExchangeStep[];
  log: CombatLogEntry[];
  replay: PvpReplayFrame[];
}

export interface PlayerOriginProfile {
  identity?: string;
  originId?: Id;
  originName?: string;
  talentIds: Id[];
  talentNames: string[];
  rolledStats: Record<Id, number>;
  reincarnationCount: number;
  deathCount: number;
}

export interface AfterlifeState {
  active: boolean;
  cause: string;
  killerName?: string;
  diedAtRoomId: Id;
  diedAtRoomName: string;
  diedAtTick: number;
}

export interface PlayerState {
  id: Id;
  name: string;
  room: Id;
  /** 保存 base 属性值与 resource 当前值（derived 不存）。 */
  stats: Record<Id, number>;
  inventory: ItemStack[];
  inventoryBonusSlots?: number;
  equipment: Record<Id, Id | null>;
  flags: Record<Id, FlagValue>;
  visitedRooms: Record<Id, true>;
  log: LogEntry[];
  clues: Record<Id, PlayerClueRecord>;
  quests: Record<Id, PlayerQuestRecord>;
  triggeredEvents: Record<Id, true>;
  activeDialogue: ActiveDialogueState | null;
  puzzleProgress: Record<Id, string[]>;
  npcAffinity: Record<Id, number>;
  skills: Record<Id, PlayerSkillRecord>;
  equippedSkills: Record<Id, Id | null>;
  combat: CombatState | null;
  activePvpBattleId?: Id | null;
  profile?: PlayerOriginProfile;
  afterlife?: AfterlifeState | null;
  realmId?: Id;
  appearanceId?: Id;
  unlockedAppearances?: Id[];
  statuses?: Record<Id, PlayerStatusRecord>;
  activeDungeon?: ActiveDungeonState | null;
  dungeonRecords?: Record<Id, DungeonRecord>;
  activeIdle?: ActiveIdleState | null;
}

export interface WorldState {
  tick: number;
  flags: Record<Id, FlagValue>;
  roomItems: Record<Id, ItemStack[]>;
  propStates: Record<Id, Record<string, FlagValue>>;
}

export interface GameState {
  schemaVersion: 1;
  worldId: Id;
  worldVersion: string;
  rng: number;
  world: WorldState;
  players: Record<Id, PlayerState>;
  pvpBattles?: Record<Id, PvpBattleState>;
  /** 跨周目预留区。 */
  legacy: Record<string, unknown>;
}

export const LOG_LIMIT = 200;
