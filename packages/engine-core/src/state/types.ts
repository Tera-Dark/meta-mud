import type { FlagValue, Id, ItemStack } from '../content/types';

export type LogStyle = 'normal' | 'system' | 'say' | 'important' | 'error';

export interface LogEntry {
  tick: number;
  text: string;
  style: LogStyle;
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
}

export interface WorldState {
  tick: number;
  flags: Record<Id, FlagValue>;
  roomItems: Record<Id, ItemStack[]>;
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
