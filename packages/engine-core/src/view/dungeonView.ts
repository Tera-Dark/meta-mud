import type { BackdropKind, DungeonDef, Id, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { checkActionBlockedByStatus } from '../systems/status';
import { createReadonlyChecker } from './helpers';

export interface DungeonItemView {
  id: Id;
  name: string;
  description: string;
  areaId: Id;
  entryRoom: Id;
  difficulty: DungeonDef['difficulty'];
  recommendedRealmName?: string;
  requirementHints: string[];
  canEnter: boolean;
  blockedReason?: string;
  clearCount: number;
  comingSoon: boolean;
  cooldownRemainingTicks: number;
  firstClearSummary?: string;
  repeatSummary?: string;
  coverBackdrop?: BackdropKind;
  unlockAppearanceName?: string;
}

export interface ActiveDungeonView {
  dungeonId: Id;
  name: string;
  areaId: Id;
  areaName: string;
  returnRoomId: Id;
  returnRoomName: string;
  enteredAtTick: number;
  clearedInRun: boolean;
  clearCount: number;
}

export interface DungeonView {
  enabled: boolean;
  active: ActiveDungeonView | null;
  dungeons: DungeonItemView[];
}

/**
 * 构建玩家的独立秘境副本列表与当前副本探索状态只读视图（无副作用）。
 */
export function getDungeonView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): DungeonView {
  const player = requirePlayer(src.state, playerId);
  const defs = src.bundle.manifest.dungeons ?? [];
  if (defs.length === 0) {
    return { enabled: false, active: null, dungeons: [] };
  }

  const check = createReadonlyChecker(src, playerId);
  const statusBlock = checkActionBlockedByStatus(src.bundle, player, 'dungeon');
  const nowTick = src.state.world.tick;
  const realms = src.bundle.manifest.progression?.realms ?? [];
  const appearances = src.bundle.manifest.appearances ?? [];

  let active: ActiveDungeonView | null = null;
  if (player.activeDungeon) {
    const def = defs.find((d) => d.id === player.activeDungeon?.dungeonId);
    const areaName =
      (def && src.bundle.areas[def.areaId]?.name) ??
      player.activeDungeon.dungeonId;
    const returnRoomName =
      src.bundle.rooms[player.activeDungeon.returnRoomId]?.name ??
      player.activeDungeon.returnRoomId;
    const clearCount =
      player.dungeonRecords?.[player.activeDungeon.dungeonId]?.clearCount ?? 0;

    active = {
      dungeonId: player.activeDungeon.dungeonId,
      name: def?.name ?? player.activeDungeon.dungeonId,
      areaId: def?.areaId ?? '',
      areaName,
      returnRoomId: player.activeDungeon.returnRoomId,
      returnRoomName,
      enteredAtTick: player.activeDungeon.enteredAtTick,
      clearedInRun: player.activeDungeon.clearedInRun,
      clearCount,
    };
  }

  const dungeons: DungeonItemView[] = defs.map((def) => {
    const rec = player.dungeonRecords?.[def.id];
    const clearCount = rec?.clearCount ?? 0;
    const cooldownRemainingTicks =
      def.cooldownTicks &&
      def.cooldownTicks > 0 &&
      rec?.lastEnteredAtTick !== undefined
        ? Math.max(0, def.cooldownTicks - (nowTick - rec.lastEnteredAtTick))
        : 0;

    let blockedReason: string | undefined;
    if (def.comingSoon) {
      blockedReason = '即将开放，敬请期待';
    } else if (player.activeDungeon) {
      blockedReason = '当前已在秘境中，请先撤离或重置';
    } else if (statusBlock) {
      blockedReason = statusBlock;
    } else if (cooldownRemainingTicks > 0) {
      blockedReason = `冷却中（剩余 ${cooldownRemainingTicks} 秒）`;
    } else if (def.requires && def.requires.length > 0) {
      for (let i = 0; i < def.requires.length; i += 1) {
        if (!check(def.requires[i]!)) {
          blockedReason = def.requirementHints?.[i] ?? '尚未满足进入条件';
          break;
        }
      }
    }

    const recommendedRealmName = def.recommendedRealm
      ? (realms.find((r) => r.id === def.recommendedRealm)?.name ??
        def.recommendedRealm)
      : undefined;

    const unlockAppearanceName = def.unlockAppearanceId
      ? appearances.find((a) => a.id === def.unlockAppearanceId)?.name
      : undefined;

    return {
      id: def.id,
      name: def.name,
      description: def.description,
      areaId: def.areaId,
      entryRoom: def.entryRoom,
      difficulty: def.difficulty,
      ...(recommendedRealmName !== undefined ? { recommendedRealmName } : {}),
      requirementHints: def.requirementHints ? [...def.requirementHints] : [],
      canEnter: !blockedReason,
      ...(blockedReason !== undefined ? { blockedReason } : {}),
      clearCount,
      comingSoon: Boolean(def.comingSoon),
      cooldownRemainingTicks,
      ...(def.firstClearSummary !== undefined
        ? { firstClearSummary: def.firstClearSummary }
        : {}),
      ...(def.repeatSummary !== undefined
        ? { repeatSummary: def.repeatSummary }
        : {}),
      ...(def.coverBackdrop !== undefined
        ? { coverBackdrop: def.coverBackdrop }
        : {}),
      ...(unlockAppearanceName !== undefined ? { unlockAppearanceName } : {}),
    };
  });

  return {
    enabled: true,
    active,
    dungeons,
  };
}
