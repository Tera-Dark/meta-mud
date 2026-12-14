import type { Condition, Id, NpcDef, WorldBundle } from '../content/types';
import type { GameState } from '../state/types';
import { getGameTime } from './time';

/**
 * 获取当前游戏时辰与玩家视野下，实际身处指定房间的全部可见 NPC。
 * 支持 NPC `schedule`（日程覆盖默认所在房间）与 `visibleIf` 条件过滤。
 */
export function getRoomVisibleNpcs(
  bundle: WorldBundle,
  state: GameState,
  roomId: Id,
  check: (c: Condition) => boolean,
): NpcDef[] {
  const { hourIndex } = getGameTime(bundle, state.world.tick);
  const room = Object.hasOwn(bundle.rooms, roomId)
    ? bundle.rooms[roomId]
    : undefined;
  if (!room) {
    return [];
  }

  const candidateIds = new Set<Id>();

  // 1. 原本放在该房间的 NPC：若它此刻被日程调度去往别的房间，则不出现在此
  for (const npcId of room.npcs) {
    const npc = Object.hasOwn(bundle.npcs, npcId)
      ? bundle.npcs[npcId]
      : undefined;
    if (!npc) {
      continue;
    }
    const scheduled = npc.schedule?.find((s) => s.hours.includes(hourIndex));
    if (scheduled && scheduled.room !== roomId) {
      continue;
    }
    candidateIds.add(npc.id);
  }

  // 2. 所有当前时辰日程明确指向该房间的 NPC
  for (const npc of Object.values(bundle.npcs)) {
    const scheduled = npc.schedule?.find((s) => s.hours.includes(hourIndex));
    if (scheduled && scheduled.room === roomId) {
      candidateIds.add(npc.id);
    }
  }

  const visible: NpcDef[] = [];
  for (const npcId of candidateIds) {
    const npc = bundle.npcs[npcId];
    if (!npc) {
      continue;
    }
    if (npc.visibleIf && !check(npc.visibleIf)) {
      continue;
    }
    visible.push(npc);
  }

  return visible;
}
