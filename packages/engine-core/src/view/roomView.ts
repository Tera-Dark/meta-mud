import type { Condition, Id, WorldBundle } from '../content/types';
import {
  getRoomStacks,
  requireItemDef,
  requirePlayer,
  requireRoom,
} from '../engine/events';
import type { RngHolder } from '../rng';
import { builtinConditions, createConditionChecker } from '../rules/conditions';
import type { GameState } from '../state/types';
import { groupStacksByItem } from '../systems/inventory';

export interface RoomExitView {
  dir: string;
  to: Id;
  toName?: string;
}

export interface RoomItemView {
  item: Id;
  name: string;
  count: number;
}

export interface RoomNpcView {
  id: Id;
  name: string;
}

export interface RoomView {
  id: Id;
  name: string;
  areaName: string;
  description: string;
  exits: RoomExitView[];
  items: RoomItemView[];
  npcs: RoomNpcView[];
}

interface ConditionCheckSource {
  checkCondition?: (c: Condition, playerId: Id, rng?: RngHolder) => boolean;
}

/**
 * 构建指定玩家当前所在房间的只读视图（无副作用）。
 */
export function getRoomView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): RoomView {
  const player = requirePlayer(src.state, playerId);
  const room = requireRoom(src.bundle, player.room);
  const area = Object.hasOwn(src.bundle.areas, room.area)
    ? src.bundle.areas[room.area]
    : undefined;
  if (!area) {
    throw new Error(`未知区域：${room.area}`);
  }

  // 使用临时 RNG 副本，确保 visibleIf 含 chance 时也不推进真实 state.rng
  const throwawayRng: RngHolder = { rng: src.state.rng };
  const checkSource = src as ConditionCheckSource;
  const check =
    typeof checkSource.checkCondition === 'function'
      ? (c: Condition) =>
          checkSource.checkCondition!(c, playerId, throwawayRng)
      : createConditionChecker(builtinConditions, {
          bundle: src.bundle,
          state: src.state,
          playerId,
          rng: throwawayRng,
        });

  const exits: RoomExitView[] = [];
  for (const exit of room.exits) {
    if (exit.visibleIf && !check(exit.visibleIf)) {
      continue;
    }
    const destRoom = requireRoom(src.bundle, exit.to);
    const exitView: RoomExitView = {
      dir: exit.dir,
      to: exit.to,
    };
    if (Object.hasOwn(player.visitedRooms, exit.to)) {
      exitView.toName = destRoom.name;
    }
    exits.push(exitView);
  }

  const roomStacks = getRoomStacks(src.state, room.id) ?? [];
  const items: RoomItemView[] = groupStacksByItem(roomStacks).map((stack) => {
    const def = requireItemDef(src.bundle, stack.item);
    return {
      item: def.id,
      name: def.name,
      count: stack.count,
    };
  });

  const npcs: RoomNpcView[] = room.npcs.map((npcId) => {
    const npc = Object.hasOwn(src.bundle.npcs, npcId)
      ? src.bundle.npcs[npcId]
      : undefined;
    if (!npc) {
      throw new Error(`未知 NPC：${npcId}`);
    }
    return {
      id: npc.id,
      name: npc.name,
    };
  });

  return {
    id: room.id,
    name: room.name,
    areaName: area.name,
    description: room.description,
    exits,
    items,
    npcs,
  };
}
