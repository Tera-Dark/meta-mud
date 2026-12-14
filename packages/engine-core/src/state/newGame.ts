import type { FlagValue, ItemStack, WorldBundle } from '../content/types';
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
 * 为世界状态补齐物件初始状态字典（不覆盖已有键）。
 */
export function seedMissingPropStates(
  bundle: WorldBundle,
  propStates: Record<string, Record<string, FlagValue>>,
): void {
  for (const room of Object.values(bundle.rooms)) {
    if (!room.props) {
      continue;
    }
    for (const prop of room.props) {
      if (!prop.initialState) {
        continue;
      }
      if (!Object.hasOwn(propStates, prop.id) || !propStates[prop.id]) {
        propStates[prop.id] = {};
      }
      const target = propStates[prop.id]!;
      for (const [key, val] of Object.entries(prop.initialState)) {
        if (!Object.hasOwn(target, key)) {
          target[key] = val;
        }
      }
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

  const equippedSkills: Record<string, string | null> = {};
  for (const slot of manifest.skillSlots ?? []) {
    equippedSkills[slot.id] = null;
  }

  const skills: PlayerState['skills'] = {};
  const bundleSkills = bundle.skills ?? {};
  for (const entry of manifest.start.skills ?? []) {
    const def = Object.hasOwn(bundleSkills, entry.skill)
      ? bundleSkills[entry.skill]
      : undefined;
    if (!def) {
      continue;
    }
    const lvl = Math.max(1, Math.min(def.maxLevel, entry.level ?? 1));
    skills[def.id] = { level: lvl, xp: 0 };
    if (entry.equip && Object.hasOwn(equippedSkills, def.slot)) {
      equippedSkills[def.slot] = def.id;
    }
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
    log: manifest.onboarding?.introText
      ? [{ tick: 0, text: manifest.onboarding.introText, style: 'important' }]
      : [],
    clues: {},
    quests: {},
    triggeredEvents: {},
    activeDialogue: null,
    puzzleProgress: {},
    npcAffinity: {},
    skills,
    equippedSkills,
    combat: null,
  };

  fillMissingPlayerStats(bundle, player, manifest.start.stats);

  const roomItems: WorldState['roomItems'] = {};
  for (const [roomId, room] of Object.entries(rooms)) {
    roomItems[roomId] = cloneItemStacks(room.items);
  }

  const propStates: WorldState['propStates'] = {};
  seedMissingPropStates(bundle, propStates);

  const world: WorldState = {
    tick: manifest.time.startHour * manifest.time.ticksPerHour,
    flags: {},
    roomItems,
    propStates,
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
