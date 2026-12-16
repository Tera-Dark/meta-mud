import type {
  Id,
  ItemCategory,
  PortraitPresetId,
  StatDef,
  StatFormat,
  StatGroupId,
  StatusBlockedAction,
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
import {
  type InventoryCapacityInfo,
  getInventoryCapacity,
  groupStacksByItem,
  resolveItemCategory,
} from '../systems/inventory';
import {
  type RealmCostCheck,
  type RealmRequirementCheck,
  evaluateBreakthrough,
  isAppearanceUnlocked,
  resolveInitialAppearance,
} from '../systems/progression';
import {
  type StatModifierSource,
  getStat,
  getStatBreakdown,
  getStatMax,
} from '../systems/stats';
import { findStatusDef } from '../systems/status';
import { type GameTime, getGameTime } from '../systems/time';
import {
  type StatModifierView,
  createReadonlyChecker,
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
  category: ItemCategory;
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

export interface RealmTierView {
  id: Id;
  name: string;
  badge?: string;
  title?: string;
  description: string;
  modifiers: StatModifierView[];
}

export interface PlayerRealmView {
  systemLabel: string;
  actionLabel: string;
  current: RealmTierView;
  index: number;
  total: number;
  next?: RealmTierView;
  canBreakthrough: boolean;
  checks: RealmRequirementCheck[];
  costs: RealmCostCheck[];
  castMs?: number;
}

export interface AppearanceItemView {
  id: Id;
  name: string;
  preset: PortraitPresetId;
  category: 'default' | 'special';
  description: string;
  gender?: 'male' | 'female' | 'neutral';
  beautyTier?: number;
  beautyLabel?: string;
  image?: string;
  sourceTag?: string;
  unlockHint?: string;
  unlocked: boolean;
  selected: boolean;
  accentColor?: string;
  badge?: string;
}

export interface PlayerAppearanceView {
  current?: AppearanceItemView;
  items: AppearanceItemView[];
  unlockedCount: number;
  totalCount: number;
}

export interface PlayerStatusView {
  id: Id;
  name: string;
  description: string;
  severity: 'debuff' | 'buff';
  remainingTicks: number;
  totalTicks: number;
  cureHint?: string;
  badgeColor?: string;
  blockedActions: StatusBlockedAction[];
  modifiers: StatModifierView[];
}

export interface PlayerView {
  name: string;
  room: Id;
  money?: number;
  time: GameTime;
  stats: PlayerStatView[];
  inventory: PlayerInventoryView[];
  inventoryCapacity?: InventoryCapacityInfo;
  equipment: PlayerEquipmentView[];
  profile?: PlayerOriginProfile;
  afterlife?: AfterlifeState | null;
  realm?: PlayerRealmView;
  appearance?: PlayerAppearanceView;
  statuses: PlayerStatusView[];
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
      category: resolveItemCategory(def),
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

  const check = createReadonlyChecker(src, playerId);

  let realm: PlayerRealmView | undefined;
  const progression = manifest.progression;
  if (progression && progression.realms.length > 0) {
    const bt = evaluateBreakthrough(src.bundle, src.state, playerId, check);
    if (bt.current) {
      const currentView: RealmTierView = {
        id: bt.current.id,
        name: bt.current.name,
        description: bt.current.description,
        modifiers: resolveModifierViews(src.bundle, bt.current.modifiers ?? []),
        ...(bt.current.badge !== undefined ? { badge: bt.current.badge } : {}),
        ...(bt.current.title !== undefined ? { title: bt.current.title } : {}),
      };
      const nextView: RealmTierView | undefined = bt.next
        ? {
            id: bt.next.id,
            name: bt.next.name,
            description: bt.next.description,
            modifiers: resolveModifierViews(src.bundle, bt.next.modifiers ?? []),
            ...(bt.next.badge !== undefined ? { badge: bt.next.badge } : {}),
            ...(bt.next.title !== undefined ? { title: bt.next.title } : {}),
          }
        : undefined;
      realm = {
        systemLabel: progression.label ?? '境界修为',
        actionLabel: progression.actionLabel ?? '闭关突破',
        current: currentView,
        index: bt.index,
        total: bt.total,
        ...(nextView ? { next: nextView } : {}),
        canBreakthrough: bt.canBreakthrough,
        checks: bt.checks,
        costs: bt.costs,
        ...(bt.next?.breakthroughCastMs !== undefined
          ? { castMs: bt.next.breakthroughCastMs }
          : {}),
      };
    }
  }

  let appearance: PlayerAppearanceView | undefined;
  const appDefs = manifest.appearances ?? [];
  if (appDefs.length > 0) {
    const resolvedInit = resolveInitialAppearance(
      src.bundle,
      player.appearanceId,
      player.unlockedAppearances,
    );
    const activeId = resolvedInit.appearanceId ?? appDefs[0]!.id;
    const items: AppearanceItemView[] = appDefs.map((def) => {
      const unlocked = isAppearanceUnlocked(player, def, check);
      return {
        id: def.id,
        name: def.name,
        preset: def.preset,
        category: def.category,
        description: def.description,
        unlocked,
        selected: def.id === activeId,
        ...(def.gender !== undefined ? { gender: def.gender } : {}),
        ...(def.beautyTier !== undefined ? { beautyTier: def.beautyTier } : {}),
        ...(def.beautyLabel !== undefined ? { beautyLabel: def.beautyLabel } : {}),
        ...(def.image !== undefined ? { image: def.image } : {}),
        ...(def.sourceTag !== undefined ? { sourceTag: def.sourceTag } : {}),
        ...(def.unlockHint !== undefined ? { unlockHint: def.unlockHint } : {}),
        ...(def.accentColor !== undefined ? { accentColor: def.accentColor } : {}),
        ...(def.badge !== undefined ? { badge: def.badge } : {}),
      };
    });
    const currentItem = items.find((it) => it.selected) ?? items[0];
    appearance = {
      ...(currentItem ? { current: currentItem } : {}),
      items,
      unlockedCount: items.filter((it) => it.unlocked).length,
      totalCount: items.length,
    };
  }

  const inventoryCapacity = getInventoryCapacity(src.bundle, player);
  const nowTick = src.state.world.tick;
  const statuses: PlayerStatusView[] = [];
  if (player.statuses) {
    for (const rec of Object.values(player.statuses)) {
      if (rec.expiresAtTick <= nowTick) {
        continue;
      }
      const def = findStatusDef(src.bundle, rec.statusId);
      if (!def) {
        continue;
      }
      const remainingTicks = Math.max(0, rec.expiresAtTick - nowTick);
      const totalTicks = Math.max(1, rec.expiresAtTick - rec.appliedAtTick);
      statuses.push({
        id: def.id,
        name: def.name,
        description: def.description,
        severity: def.severity,
        remainingTicks,
        totalTicks,
        ...(def.cureHint !== undefined ? { cureHint: def.cureHint } : {}),
        ...(def.badgeColor !== undefined ? { badgeColor: def.badgeColor } : {}),
        blockedActions: def.blockedActions ? [...def.blockedActions] : [],
        modifiers: resolveModifierViews(src.bundle, def.modifiers ?? []),
      });
    }
  }

  const view: PlayerView = {
    name: player.name,
    room: player.room,
    time: getGameTime(src.bundle, src.state.world.tick),
    stats,
    inventory,
    ...(inventoryCapacity ? { inventoryCapacity } : {}),
    equipment,
    statuses,
    ...(player.profile ? { profile: structuredClone(player.profile) } : {}),
    ...(player.afterlife !== undefined ? { afterlife: player.afterlife ? structuredClone(player.afterlife) : null } : {}),
    ...(realm ? { realm } : {}),
    ...(appearance ? { appearance } : {}),
  };

  if (
    manifest.currencyStat !== undefined &&
    manifest.currencyStat.length > 0
  ) {
    view.money = getStat(src.bundle, player, manifest.currencyStat);
  }

  return view;
}
