import type { Id, WorldBundle } from '../content/types';
import { requirePlayer, requireRoom } from '../engine/events';
import type { GameState } from '../state/types';
import { createReadonlyChecker } from '../view/helpers';

export type PathfindResult =
  | { ok: true; dirs: string[]; roomIds: Id[] }
  | { ok: false; reason: string };

/**
 * 仅在玩家已探明地点与当前畅通出口上进行广度优先最短路径规划（无副作用）。
 */
export function findPathToRoom(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
  targetRoomId: Id,
): PathfindResult {
  const player = requirePlayer(src.state, playerId);
  if (!Object.hasOwn(src.bundle.rooms, targetRoomId)) {
    return { ok: false, reason: `未知地点：${targetRoomId}` };
  }
  const revealAll = src.bundle.manifest.mapReveal !== 'fog';
  if (!revealAll && !Object.hasOwn(player.visitedRooms, targetRoomId)) {
    return { ok: false, reason: '该地点尚未探明，无法自动前往。' };
  }
  if (player.room === targetRoomId) {
    return { ok: true, dirs: [], roomIds: [targetRoomId] };
  }

  const check = createReadonlyChecker(src, playerId);
  const visited = new Set<Id>([player.room]);
  const parent = new Map<Id, { prevRoom: Id; dir: string }>();
  const queue: Id[] = [player.room];

  while (queue.length > 0) {
    const curId = queue.shift()!;
    const room = requireRoom(src.bundle, curId);

    for (const exit of room.exits) {
      if (exit.visibleIf && !check(exit.visibleIf)) {
        continue;
      }
      if (exit.requires && !check(exit.requires)) {
        continue;
      }
      if (!revealAll && !Object.hasOwn(player.visitedRooms, exit.to)) {
        continue;
      }
      if (visited.has(exit.to)) {
        continue;
      }

      visited.add(exit.to);
      parent.set(exit.to, { prevRoom: curId, dir: exit.dir });

      if (exit.to === targetRoomId) {
        const dirs: string[] = [];
        const roomIds: Id[] = [];
        let cursor: Id | undefined = targetRoomId;
        while (cursor !== undefined) {
          roomIds.unshift(cursor);
          const step = parent.get(cursor);
          if (!step) {
            break;
          }
          dirs.unshift(step.dir);
          cursor = step.prevRoom;
        }
        return { ok: true, dirs, roomIds };
      }

      queue.push(exit.to);
    }
  }

  return {
    ok: false,
    reason: '当前没有已探明且畅通的路线可直达该地点。',
  };
}
