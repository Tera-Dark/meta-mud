import type { FlagValue, Id, ItemStack } from '../content/types';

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

export interface PlayerState {
  id: Id;
  name: string;
  room: Id;
  /** 保存 base 属性值与 resource 当前值（derived 不存）。 */
  stats: Record<Id, number>;
  inventory: ItemStack[];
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
  /** 跨周目预留区。 */
  legacy: Record<string, unknown>;
}

export const LOG_LIMIT = 200;
