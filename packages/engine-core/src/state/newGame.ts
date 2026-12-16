import type { FlagValue, ItemStack, WorldBundle } from '../content/types';
import { resolveBirthSelection } from '../systems/lifecycle';
import {
  resolveInitialAppearance,
  resolveInitialRealmId,
} from '../systems/progression';
import { getStatMax } from '../systems/stats';
import type { GameState, PlayerState, WorldState } from './types';

export interface NewGameOptions {
  playerId: string;
  playerName: string;
  seed: number;
  identity?: string;
  originId?: string;
  talentIds?: string[];
  rolledStats?: Record<string, number>;
  appearanceId?: string;
  reincarnationCount?: number;
  deathCount?: number;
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

  const hasBirthChoices =
    Boolean(manifest.lifecycle?.birth) ||
    Boolean(opts.originId) ||
    Boolean(opts.talentIds && opts.talentIds.length > 0) ||
    Boolean(opts.rolledStats && Object.keys(opts.rolledStats).length > 0) ||
    Boolean(opts.identity);

  const birth = hasBirthChoices
    ? resolveBirthSelection(bundle, {
        ...(opts.identity !== undefined ? { identity: opts.identity } : {}),
        ...(opts.originId !== undefined ? { originId: opts.originId } : {}),
        ...(opts.talentIds !== undefined ? { talentIds: opts.talentIds } : {}),
        ...(opts.rolledStats !== undefined ? { rolledStats: opts.rolledStats } : {}),
        ...(opts.reincarnationCount !== undefined
          ? { reincarnationCount: opts.reincarnationCount }
          : {}),
        ...(opts.deathCount !== undefined ? { deathCount: opts.deathCount } : {}),
      })
    : undefined;

  const startRoom = birth?.startRoom ?? manifest.start.room;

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

  const initialItems = [
    ...cloneItemStacks(manifest.start.items ?? []),
    ...cloneItemStacks(birth?.extraItems ?? []),
  ];

  const stats: Record<string, number> = {};
  const initialLogs: PlayerState['log'] = [];
  if (birth?.profile.originName || (birth?.profile.talentNames.length ?? 0) > 0) {
    const parts: string[] = [];
    if (birth?.profile.identity) parts.push(birth.profile.identity);
    if (birth?.profile.originName) parts.push(`出身「${birth.profile.originName}」`);
    if (birth && birth.profile.talentNames.length > 0) {
      parts.push(`携带命格：${birth.profile.talentNames.join('、')}`);
    }
    initialLogs.push({
      tick: 0,
      text: `第 ${birth?.profile.reincarnationCount ?? 1} 世「${opts.playerName}」降世（${parts.join('，')}）。`,
      style: 'important',
    });
  }
  if (manifest.onboarding?.introText) {
    initialLogs.push({
      tick: 0,
      text: manifest.onboarding.introText,
      style: 'important',
    });
  }

  const initialRealmId = resolveInitialRealmId(bundle);
  const initialAppearance = resolveInitialAppearance(bundle, opts.appearanceId);

  const player: PlayerState = {
    id: opts.playerId,
    name: opts.playerName,
    room: startRoom,
    stats,
    inventory: initialItems,
    inventoryBonusSlots: 0,
    equipment,
    flags: { ...(birth?.extraFlags ?? {}) },
    visitedRooms: {
      [startRoom]: true,
    },
    log: initialLogs,
    clues: {},
    quests: {},
    triggeredEvents: {},
    activeDialogue: null,
    puzzleProgress: {},
    npcAffinity: {},
    skills,
    equippedSkills,
    combat: null,
    ...(birth ? { profile: birth.profile } : {}),
    ...(initialRealmId ? { realmId: initialRealmId } : {}),
    ...(initialAppearance.appearanceId
      ? { appearanceId: initialAppearance.appearanceId }
      : {}),
    ...(initialAppearance.unlockedAppearances.length > 0
      ? { unlockedAppearances: initialAppearance.unlockedAppearances }
      : {}),
    statuses: {},
    activeDungeon: null,
    dungeonRecords: {},
    activeIdle: null,
    afterlife: null,
  };

  fillMissingPlayerStats(
    bundle,
    player,
    birth ? birth.statOverrides : manifest.start.stats,
  );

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
