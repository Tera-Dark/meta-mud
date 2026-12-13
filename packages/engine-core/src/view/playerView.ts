import type { Id, StatDef, WorldBundle } from '../content/types';
import { requireItemDef, requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import { getStat, getStatMax } from '../systems/stats';
import { type GameTime, getGameTime } from '../systems/time';
import {
  type StatModifierView,
  resolveModifierViews,
  resolveRarityView,
} from './helpers';

export interface PlayerStatView {
  id: Id;
  name: string;
  kind: StatDef['kind'];
  value: number;
  max?: number;
}

export interface PlayerInventoryView {
  item: Id;
  name: string;
  count: number;
  description: string;
  equippable: boolean;
  usable: boolean;
  slotName?: string;
  modifiers: StatModifierView[];
  tags: string[];
  value: number;
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
}

export interface PlayerEquipmentView {
  slot: Id;
  slotName: string;
  item?: {
    id: Id;
    name: string;
    description: string;
    modifiers: StatModifierView[];
    rarity: string;
    rarityName?: string;
    rarityColor?: string;
  };
}

export interface PlayerView {
  name: string;
  room: Id;
  money?: number;
  time: GameTime;
  stats: PlayerStatView[];
  inventory: PlayerInventoryView[];
  equipment: PlayerEquipmentView[];
}

/**
 * 构建指定玩家的只读状态视图（不含 hidden 属性，无副作用）。
 */
export function getPlayerView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): PlayerView {
  const player = requirePlayer(src.state, playerId);
  const { manifest } = src.bundle;

  const stats: PlayerStatView[] = [];
  for (const statDef of manifest.stats) {
    if (statDef.hidden) {
      continue;
    }
    const entry: PlayerStatView = {
      id: statDef.id,
      name: statDef.name,
      kind: statDef.kind,
      value: getStat(src.bundle, player, statDef.id),
    };
    if (statDef.kind === 'resource') {
      entry.max = getStatMax(src.bundle, player, statDef.id);
    }
    stats.push(entry);
  }

  const slotNames = new Map(
    manifest.equipmentSlots.map((s) => [s.id, s.name]),
  );
  const inventory: PlayerInventoryView[] = groupStacksByItem(
    player.inventory,
  ).map((stack) => {
    const def = requireItemDef(src.bundle, stack.item);
    const slotName = def.slot ? slotNames.get(def.slot) : undefined;
    const itemView: PlayerInventoryView = {
      item: def.id,
      name: def.name,
      count: stack.count,
      description: def.description,
      equippable: Boolean(slotName),
      usable: Boolean(def.use && def.use.length > 0),
      modifiers: resolveModifierViews(src.bundle, def.modifiers),
      tags: [...def.tags],
      value: def.value,
      ...resolveRarityView(src.bundle, def.rarity),
    };
    if (slotName !== undefined) {
      itemView.slotName = slotName;
    }
    return itemView;
  });

  const equipment: PlayerEquipmentView[] = manifest.equipmentSlots.map(
    (slotDef) => {
      const entry: PlayerEquipmentView = {
        slot: slotDef.id,
        slotName: slotDef.name,
      };
      const equippedId = Object.hasOwn(player.equipment, slotDef.id)
        ? player.equipment[slotDef.id]
        : null;
      if (equippedId) {
        const def = requireItemDef(src.bundle, equippedId);
        entry.item = {
          id: def.id,
          name: def.name,
          description: def.description,
          modifiers: resolveModifierViews(src.bundle, def.modifiers),
          ...resolveRarityView(src.bundle, def.rarity),
        };
      }
      return entry;
    },
  );

  const view: PlayerView = {
    name: player.name,
    room: player.room,
    time: getGameTime(src.bundle, src.state.world.tick),
    stats,
    inventory,
    equipment,
  };

  if (
    manifest.currencyStat !== undefined &&
    manifest.currencyStat.length > 0
  ) {
    view.money = getStat(src.bundle, player, manifest.currencyStat);
  }

  return view;
}
