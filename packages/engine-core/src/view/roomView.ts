import type { Id, WorldBundle } from '../content/types';
import {
  getRoomStacks,
  requireItemDef,
  requirePlayer,
  requireRoom,
} from '../engine/events';
import { readFlag } from '../rules/exprScope';
import type { GameState } from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import { getRoomVisibleNpcs } from '../systems/npcs';
import { renderTemplate, resolveRoomDescription } from '../systems/template';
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
  hasDialogue: boolean;
  acceptsItems: boolean;
}

export interface RoomPropActionView {
  id: Id;
  label: string;
  locked?: boolean;
}

export interface RoomPropPuzzleView {
  kind: 'sequence' | 'code';
  prompt?: string;
  options?: string[];
  progress: string[];
  solved: boolean;
}

export interface RoomPropView {
  id: Id;
  name: string;
  description: string;
  actions: RoomPropActionView[];
  acceptsItems: boolean;
  puzzle?: RoomPropPuzzleView;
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
  props: RoomPropView[];
  searchable: boolean;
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
  const templateCtx = { bundle: src.bundle, state: src.state, playerId };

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
      description: renderTemplate(def.description, templateCtx),
      equippable: Boolean(def.slot && slotIds.has(def.slot)),
      usable: Boolean(def.use && def.use.length > 0),
      modifiers: resolveModifierViews(src.bundle, def.modifiers),
      ...resolveRarityView(src.bundle, def.rarity),
    };
  });

  const npcs: RoomNpcView[] = getRoomVisibleNpcs(
    src.bundle,
    src.state,
    room.id,
    check,
  ).map((npc) => ({
    id: npc.id,
    name: npc.name,
    description: renderTemplate(npc.description, templateCtx),
    hasDialogue: Boolean(npc.dialogue),
    acceptsItems: Boolean(npc.useItem && npc.useItem.length > 0),
  }));

  const props: RoomPropView[] = [];
  for (const prop of room.props ?? []) {
    if (prop.visibleIf && !check(prop.visibleIf)) {
      continue;
    }
    const actions: RoomPropActionView[] = [];
    for (const action of prop.actions) {
      if (action.visibleIf && !check(action.visibleIf)) {
        continue;
      }
      const actionView: RoomPropActionView = {
        id: action.id,
        label: action.label,
      };
      if (action.requires && !check(action.requires)) {
        actionView.locked = true;
      }
      actions.push(actionView);
    }

    const propView: RoomPropView = {
      id: prop.id,
      name: prop.name,
      description: renderTemplate(prop.description, templateCtx),
      actions,
      acceptsItems: Boolean(prop.useItem && prop.useItem.length > 0),
    };

    if (prop.puzzle) {
      const solved = prop.puzzle.solvedFlag
        ? Boolean(
            readFlag(src.bundle, src.state, playerId, prop.puzzle.solvedFlag),
          )
        : false;
      const progress = Object.hasOwn(player.puzzleProgress, prop.id)
        ? [...(player.puzzleProgress[prop.id] ?? [])]
        : [];
      const puzzleView: RoomPropPuzzleView = {
        kind: prop.puzzle.kind,
        progress,
        solved,
      };
      if (prop.puzzle.prompt !== undefined) {
        puzzleView.prompt = renderTemplate(prop.puzzle.prompt, templateCtx);
      }
      if (prop.puzzle.kind === 'sequence') {
        puzzleView.options = [...prop.puzzle.options];
      }
      propView.puzzle = puzzleView;
    }

    props.push(propView);
  }

  const hasSearchEvent = Object.values(src.bundle.events ?? {}).some(
    (ev) =>
      ev.trigger.type === 'search' &&
      (ev.trigger.room === undefined || ev.trigger.room === room.id),
  );
  const searchable = Boolean(
    (room.searchEffects && room.searchEffects.length > 0) || hasSearchEvent,
  );

  const view: RoomView = {
    id: room.id,
    name: room.name,
    areaId: area.id,
    areaName: area.name,
    description: resolveRoomDescription(room, check, templateCtx),
    exits,
    items,
    npcs,
    props,
    searchable,
  };
  if (area.description !== undefined) {
    view.areaDescription = area.description;
  }
  return view;
}
