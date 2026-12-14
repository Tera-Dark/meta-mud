import type {
  Id,
  StatDef,
  StatFormat,
  StatGroupId,
  WorldBundle,
} from '../content/types';
import { requireItemDef, requirePlayer } from '../engine/events';
import type {
  ActiveDialogueState,
  AfterlifeState,
  PlayerOriginProfile,
} from '../state/types';
import {
  type GameState,
} from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import {
  type StatModifierSource,
  getStat,
  getStatBreakdown,
  getStatMax,
} from '../systems/stats';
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
  group: StatGroupId;
  groupLabel?: string;
  description?: string;
  format: StatFormat;
  baseValue: number;
  bonusValue: number;
  sources: StatModifierSource[];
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
  castMs?: number;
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
  profile?: PlayerOriginProfile;
  afterlife?: AfterlifeState | null;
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

  const orderedStatDefs = manifest.stats
    .filter((s) => !s.hidden)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const stats: PlayerStatView[] = [];
  for (const statDef of orderedStatDefs) {
    const breakdown = getStatBreakdown(src.bundle, player, statDef.id);
    const defaultGroup: StatGroupId =
      statDef.kind === 'resource'
        ? 'vital'
        : statDef.kind === 'derived'
          ? 'combat'
          : statDef.id === manifest.currencyStat
            ? 'economy'
            : 'primary';

    const entry: PlayerStatView = {
      id: statDef.id,
      name: statDef.name,
      kind: statDef.kind,
      value: breakdown.finalValue,
      group: statDef.group ?? defaultGroup,
      format: statDef.format ?? 'integer',
      baseValue: breakdown.baseValue,
      bonusValue: breakdown.bonusValue,
      sources: breakdown.sources,
    };
    if (statDef.groupLabel !== undefined) {
      entry.groupLabel = statDef.groupLabel;
    }
    if (statDef.description !== undefined) {
      entry.description = statDef.description;
    }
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
    if (def.castMs !== undefined) {
      itemView.castMs = def.castMs;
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
    ...(player.profile ? { profile: structuredClone(player.profile) } : {}),
    ...(player.afterlife !== undefined ? { afterlife: player.afterlife ? structuredClone(player.afterlife) : null } : {}),
  };

  if (
    manifest.currencyStat !== undefined &&
    manifest.currencyStat.length > 0
  ) {
    view.money = getStat(src.bundle, player, manifest.currencyStat);
  }

  return view;
}
