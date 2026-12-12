import type { ItemStack, WorldBundle } from '../content/types';
import { getStatMax } from '../systems/stats';
import type { GameState, PlayerState, WorldState } from './types';

export interface NewGameOptions {
  playerId: string;
  playerName: string;
  seed: number;
}

function cloneItemStacks(items: readonly ItemStack[]): ItemStack[] {
  return items.map((stack) => ({
    item: stack.item,
    count: stack.count,
  }));
}

function getStartStatOverride(
  startStats: Record<string, number> | undefined,
  statId: string,
): number | undefined {
  if (!startStats || !Object.hasOwn(startStats, statId)) {
    return undefined;
  }
  return startStats[statId];
}

/**
 * 为玩家补齐世界定义中缺失的 base 与 resource 属性默认值（不覆盖已有属性）。
 */
export function fillMissingPlayerStats(
  bundle: WorldBundle,
  player: PlayerState,
  startStats?: Record<string, number>,
): void {
  for (const stat of bundle.manifest.stats) {
    if (stat.kind === 'base' && !Object.hasOwn(player.stats, stat.id)) {
      player.stats[stat.id] =
        getStartStatOverride(startStats, stat.id) ?? stat.default ?? 0;
    }
  }

  for (const stat of bundle.manifest.stats) {
    if (stat.kind === 'resource' && !Object.hasOwn(player.stats, stat.id)) {
      player.stats[stat.id] =
        getStartStatOverride(startStats, stat.id) ??
        getStatMax(bundle, player, stat.id);
    }
  }
}

/**
 * 基于世界包与玩家初始选项创建可 JSON 序列化的全新游戏状态。
 */
export function createNewGame(
  bundle: WorldBundle,
  opts: NewGameOptions,
): GameState {
  const { manifest, rooms } = bundle;
  const startRoom = manifest.start.room;

  const equipment: Record<string, string | null> = {};
  for (const slot of manifest.equipmentSlots) {
    equipment[slot.id] = null;
  }

  const stats: Record<string, number> = {};
  const player: PlayerState = {
    id: opts.playerId,
    name: opts.playerName,
    room: startRoom,
    stats,
    inventory: cloneItemStacks(manifest.start.items ?? []),
    equipment,
    flags: {},
    visitedRooms: {
      [startRoom]: true,
    },
    log: [],
  };

  fillMissingPlayerStats(bundle, player, manifest.start.stats);

  const roomItems: WorldState['roomItems'] = {};
  for (const [roomId, room] of Object.entries(rooms)) {
    roomItems[roomId] = cloneItemStacks(room.items);
  }

  const world: WorldState = {
    tick: manifest.time.startHour * manifest.time.ticksPerHour,
    flags: {},
    roomItems,
  };

  return {
    schemaVersion: 1,
    worldId: manifest.id,
    worldVersion: manifest.version,
    rng: opts.seed >>> 0,
    world,
    players: {
      [opts.playerId]: player,
    },
    legacy: {},
  };
}
