import type {
  BackdropDef,
  Id,
  PortraitPresetId,
  WeaponType,
  WorldBundle,
} from '../content/types';
import {
  getRoomStacks,
  requireItemDef,
  requirePlayer,
  requireRoom,
} from '../engine/events';
import { readFlag } from '../rules/exprScope';
import type { GameState, PlayerState } from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import { isSameVisibleInstance } from '../systems/dungeon';
import { getRoomVisibleNpcs } from '../systems/npcs';
import { getCurrentRealmDef } from '../systems/progression';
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
  visited?: boolean;
  locked?: boolean;
  hasShop?: boolean;
  hasPuzzle?: boolean;
  hasItems?: boolean;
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

export interface RoomShopItemView {
  item: Id;
  name: string;
  description: string;
  price: number;
  modifiers: StatModifierView[];
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
  locked?: boolean;
  blockedText?: string;
}

export interface RoomNpcView {
  id: Id;
  name: string;
  title?: string;
  role?: string;
  greeting?: string;
  description: string;
  affinity: number;
  affinityLabel: string;
  hasDialogue: boolean;
  acceptsItems: boolean;
  actions: RoomPropActionView[];
  hasShop: boolean;
  shopItems: RoomShopItemView[];
  sellRate?: number;
  acceptsGifts: boolean;
  canSpar: boolean;
  canFight: boolean;
  enemyWeaponType?: WeaponType;
}

function formatAffinityLabel(affinity: number): string {
  if (affinity < 0) return '冷淡';
  if (affinity < 15) return '陌生';
  if (affinity < 40) return '相识';
  if (affinity < 70) return '友善';
  return '莫逆';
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

export interface RoomPlayerView {
  id: Id;
  name: string;
  identity?: string;
  originName?: string;
  realmName?: string;
  realmTitle?: string;
  appearanceId?: Id;
  appearanceName?: string;
  portraitPreset?: PortraitPresetId;
  activityLabel?: string;
}

function resolvePlayerActivityLabel(player: PlayerState): string | undefined {
  if (player.afterlife?.active) return '往生境';
  if (player.combat?.outcome === 'ongoing') return '切磋中';
  if (player.activeDungeon) return '秘境中';
  if (player.activeIdle) return '挂机中';
  if (player.activeDialogue) return '交谈中';
  return undefined;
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
  players: RoomPlayerView[];
  props: RoomPropView[];
  searchable: boolean;
  backdrop?: BackdropDef;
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

  const revealAll = src.bundle.manifest.mapReveal !== 'fog';
  const exits: RoomExitView[] = [];
  for (const exit of room.exits) {
    if (exit.visibleIf && !check(exit.visibleIf)) {
      continue;
    }
    const destRoom = requireRoom(src.bundle, exit.to);
    const destVisited = Object.hasOwn(player.visitedRooms, exit.to);
    const exitView: RoomExitView = {
      dir: exit.dir,
      to: exit.to,
    };
    if (revealAll || destVisited) {
      exitView.toName = destRoom.name;
      exitView.visited = destVisited;
      const destHasShop = getRoomVisibleNpcs(
        src.bundle,
        src.state,
        destRoom.id,
        check,
      ).some((npc) => Boolean(npc.shop && npc.shop.items.length > 0));
      if (destHasShop) {
        exitView.hasShop = true;
      }
      const destHasPuzzle = (destRoom.props ?? []).some((prop) => {
        if (prop.visibleIf && !check(prop.visibleIf)) {
          return false;
        }
        if (!prop.puzzle) {
          return false;
        }
        const solved = prop.puzzle.solvedFlag
          ? Boolean(
              readFlag(src.bundle, src.state, playerId, prop.puzzle.solvedFlag),
            )
          : false;
        return !solved;
      });
      if (destHasPuzzle) {
        exitView.hasPuzzle = true;
      }
      if ((getRoomStacks(src.state, destRoom.id, playerId) ?? []).length > 0) {
        exitView.hasItems = true;
      }
    }
    if (exit.requires && !check(exit.requires)) {
      exitView.locked = true;
    }
    exits.push(exitView);
  }

  const roomStacks = getRoomStacks(src.state, room.id, playerId) ?? [];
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
  ).map((npc) => {
    const affinity = Object.hasOwn(player.npcAffinity, npc.id)
      ? (player.npcAffinity[npc.id] ?? 0)
      : 0;
    const matchedGreeting = npc.greetings?.find(
      (g) => !g.when || check(g.when),
    );
    const actions: RoomPropActionView[] = [];
    for (const action of npc.actions ?? []) {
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

    const shopItems: RoomShopItemView[] = (npc.shop?.items ?? []).map(
      (entry) => {
        const itemDef = requireItemDef(src.bundle, entry.item);
        const locked = Boolean(entry.requires && !check(entry.requires));
        const itemView: RoomShopItemView = {
          item: itemDef.id,
          name: itemDef.name,
          description: renderTemplate(itemDef.description, templateCtx),
          price: entry.price,
          modifiers: resolveModifierViews(src.bundle, itemDef.modifiers),
          ...resolveRarityView(src.bundle, itemDef.rarity),
        };
        if (locked) {
          itemView.locked = true;
          if (entry.blockedText !== undefined) {
            itemView.blockedText = renderTemplate(
              entry.blockedText,
              templateCtx,
            );
          }
        }
        return itemView;
      },
    );

    const npcView: RoomNpcView = {
      id: npc.id,
      name: npc.name,
      description: renderTemplate(npc.description, templateCtx),
      affinity,
      affinityLabel: formatAffinityLabel(affinity),
      hasDialogue: Boolean(npc.dialogue),
      acceptsItems: Boolean(npc.useItem && npc.useItem.length > 0),
      actions,
      hasShop: Boolean(npc.shop && npc.shop.items.length > 0),
      shopItems,
      acceptsGifts: Boolean(
        (npc.gifts && npc.gifts.length > 0) ||
          npc.defaultGiftDelta !== undefined,
      ),
      canSpar: Boolean(npc.combat && npc.combat.sparAllowed !== false),
      canFight: Boolean(npc.combat && npc.combat.hostile),
    };
    if (npc.combat?.weaponType !== undefined) {
      npcView.enemyWeaponType = npc.combat.weaponType;
    }
    if (npc.title !== undefined) {
      npcView.title = npc.title;
    }
    if (npc.role !== undefined) {
      npcView.role = npc.role;
    }
    if (matchedGreeting !== undefined) {
      npcView.greeting = renderTemplate(matchedGreeting.text, templateCtx);
    }
    if (npc.shop?.sellRate !== undefined) {
      npcView.sellRate = npc.shop.sellRate;
    }
    return npcView;
  });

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

  const players: RoomPlayerView[] = Object.values(src.state.players)
    .filter(
      (other) =>
        other.id !== playerId &&
        other.room === room.id &&
        isSameVisibleInstance(player, other),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .map((other) => {
      const realm = getCurrentRealmDef(src.bundle, other);
      const appearance = other.appearanceId
        ? src.bundle.manifest.appearances?.find(
            (a) => a.id === other.appearanceId,
          )
        : undefined;
      const activityLabel = resolvePlayerActivityLabel(other);
      return {
        id: other.id,
        name: other.name,
        ...(other.profile?.identity ? { identity: other.profile.identity } : {}),
        ...(other.profile?.originName
          ? { originName: other.profile.originName }
          : {}),
        ...(realm ? { realmName: realm.name } : {}),
        ...(realm?.title ? { realmTitle: realm.title } : {}),
        ...(other.appearanceId ? { appearanceId: other.appearanceId } : {}),
        ...(appearance ? { appearanceName: appearance.name } : {}),
        ...(appearance ? { portraitPreset: appearance.preset } : {}),
        ...(activityLabel ? { activityLabel } : {}),
      };
    });

  const backdrop = room.backdrop ?? area.backdrop;
  const view: RoomView = {
    id: room.id,
    name: room.name,
    areaId: area.id,
    areaName: area.name,
    description: resolveRoomDescription(room, check, templateCtx),
    exits,
    items,
    npcs,
    players,
    props,
    searchable,
    ...(backdrop ? { backdrop } : {}),
  };
  if (area.description !== undefined) {
    view.areaDescription = area.description;
  }
  return view;
}
