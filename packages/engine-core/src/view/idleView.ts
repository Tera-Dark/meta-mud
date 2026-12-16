import type { Id, IdleActivityDef, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { checkActionBlockedByStatus } from '../systems/status';
import { createReadonlyChecker } from './helpers';

export interface IdleActivityView {
  id: Id;
  name: string;
  category: IdleActivityDef['category'];
  description: string;
  cycleTicks: number;
  rewardSummary: string;
  allowedRoomNames?: string[];
  recommendedRoom?: Id;
  recommendedRoomName?: string;
  inAllowedRoom: boolean;
  allowWhileWeakened: boolean;
  canStart: boolean;
  blockedReason?: string;
  active: boolean;
}

export interface ActiveIdleView {
  activityId: Id;
  name: string;
  category: IdleActivityDef['category'];
  cycleTicks: number;
  rewardSummary: string;
  startedAtTick: number;
  elapsedTicks: number;
  totalCycles: number;
  progressPercent: number;
  ticksToNextCycle: number;
  accumulatedStats: Array<{ id: Id; name: string; amount: number }>;
  accumulatedSkillXp: number;
  accumulatedItems: Array<{ id: Id; name: string; count: number }>;
}

export interface IdleView {
  enabled: boolean;
  active: ActiveIdleView | null;
  activities: IdleActivityView[];
}

/**
 * 构建玩家的挂机锻炼状态与可选挂机项目只读视图（无副作用）。
 */
export function getIdleView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): IdleView {
  const player = requirePlayer(src.state, playerId);
  const defs = src.bundle.manifest.idleActivities ?? [];
  if (defs.length === 0) {
    return { enabled: false, active: null, activities: [] };
  }

  const check = createReadonlyChecker(src, playerId);
  const statusBlock = checkActionBlockedByStatus(
    src.bundle,
    player,
    'idle_train',
  );
  const nowTick = src.state.world.tick;
  const statNameMap = new Map(
    src.bundle.manifest.stats.map((s) => [s.id, s.name]),
  );

  let active: ActiveIdleView | null = null;
  if (player.activeIdle) {
    const rec = player.activeIdle;
    const def = defs.find((a) => a.id === rec.activityId);
    if (def) {
      const cycleTicks = Math.max(1, Math.floor(def.cycleTicks));
      const sinceSettled = Math.max(0, nowTick - rec.lastSettledTick);
      const intoCycle = sinceSettled % cycleTicks;
      const progressPercent = Math.min(
        100,
        Math.round((intoCycle / cycleTicks) * 100),
      );
      const ticksToNextCycle = cycleTicks - intoCycle;

      active = {
        activityId: def.id,
        name: def.name,
        category: def.category,
        cycleTicks,
        rewardSummary: def.rewardSummary,
        startedAtTick: rec.startedAtTick,
        elapsedTicks: Math.max(0, nowTick - rec.startedAtTick),
        totalCycles: rec.totalCycles,
        progressPercent,
        ticksToNextCycle,
        accumulatedStats: Object.entries(rec.accumulatedStats)
          .filter(([, val]) => val > 0)
          .map(([id, amount]) => ({
            id,
            name: statNameMap.get(id) ?? id,
            amount: Math.round(amount),
          })),
        accumulatedSkillXp: rec.accumulatedSkillXp,
        accumulatedItems: Object.entries(rec.accumulatedItems)
          .filter(([, cnt]) => cnt > 0)
          .map(([id, count]) => ({
            id,
            name: src.bundle.items[id]?.name ?? id,
            count,
          })),
      };
    }
  }

  const activities: IdleActivityView[] = defs.map((def) => {
    const allowedRoomNames =
      def.allowedRooms && def.allowedRooms.length > 0
        ? def.allowedRooms.map((rid) => src.bundle.rooms[rid]?.name ?? rid)
        : undefined;
    const inAllowedRoom =
      !def.allowedRooms ||
      def.allowedRooms.length === 0 ||
      def.allowedRooms.includes(player.room);

    let blockedReason: string | undefined;
    if (!inAllowedRoom && allowedRoomNames) {
      blockedReason = `须前往「${allowedRoomNames.join(' / ')}」`;
    } else if (!def.allowWhileWeakened && statusBlock) {
      blockedReason = statusBlock;
    } else if (def.requires && def.requires.length > 0) {
      for (const cond of def.requires) {
        if (!check(cond)) {
          blockedReason = def.requirementHint ?? '尚未达成开启条件';
          break;
        }
      }
    }

    const recommendedRoomName = def.recommendedRoom
      ? (src.bundle.rooms[def.recommendedRoom]?.name ?? def.recommendedRoom)
      : undefined;

    return {
      id: def.id,
      name: def.name,
      category: def.category,
      description: def.description,
      cycleTicks: def.cycleTicks,
      rewardSummary: def.rewardSummary,
      ...(allowedRoomNames !== undefined ? { allowedRoomNames } : {}),
      ...(def.recommendedRoom !== undefined
        ? { recommendedRoom: def.recommendedRoom }
        : {}),
      ...(recommendedRoomName !== undefined ? { recommendedRoomName } : {}),
      inAllowedRoom,
      allowWhileWeakened: Boolean(def.allowWhileWeakened),
      canStart: !blockedReason,
      ...(blockedReason !== undefined ? { blockedReason } : {}),
      active: player.activeIdle?.activityId === def.id,
    };
  });

  return {
    enabled: true,
    active,
    activities,
  };
}
