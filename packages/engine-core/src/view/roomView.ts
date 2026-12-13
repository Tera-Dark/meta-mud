import type { Id, WorldBundle } from '../content/types';
import {
  getRoomStacks,
  requireItemDef,
  requirePlayer,
  requireRoom,
} from '../engine/events';
import type { GameState } from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import {
  type StatModifierView,
  createReadonlyChecker,
  resolveModifierViews,
  resolveRarityView,
} from './helpers';

export interface RoomExitView {
  dir: string;
  to: Id;
  toName?: string;
  locked?: boolean;
}

export interface RoomItemView {
  item: Id;
  name: string;
  count: number;
  description: string;
  equippable: boolean;
  usable: boolean;
  modifiers: StatModifierView[];
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
}

export interface RoomNpcView {
  id: Id;
  name: string;
  description: string;
}

export interface RoomView {
  id: Id;
  name: string;
  areaId: Id;
  areaName: string;
  areaDescription?: string;
  description: string;
  exits: RoomExitView[];
  items: RoomItemView[];
  npcs: RoomNpcView[];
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

  const check = createReadonlyChecker(src, playerId);
  const slotIds = new Set(src.bundle.manifest.equipmentSlots.map((s) => s.id));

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
    if (exit.requires && !check(exit.requires)) {
      exitView.locked = true;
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
      description: def.description,
      equippable: Boolean(def.slot && slotIds.has(def.slot)),
      usable: Boolean(def.use && def.use.length > 0),
      modifiers: resolveModifierViews(src.bundle, def.modifiers),
      ...resolveRarityView(src.bundle, def.rarity),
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
      description: npc.description,
    };
  });

  const view: RoomView = {
    id: room.id,
    name: room.name,
    areaId: area.id,
    areaName: area.name,
    description: room.description,
    exits,
    items,
    npcs,
  };
  if (area.description !== undefined) {
    view.areaDescription = area.description;
  }
  return view;
}
