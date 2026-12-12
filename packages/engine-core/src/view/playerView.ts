import type { Id, StatDef, WorldBundle } from '../content/types';
import { requireItemDef, requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import { getStat, getStatMax } from '../systems/stats';
import { type GameTime, getGameTime } from '../systems/time';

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
  equippable: boolean;
  usable: boolean;
}

export interface PlayerEquipmentView {
  slot: Id;
  slotName: string;
  item?: { id: Id; name: string };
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

  const slotIds = new Set(manifest.equipmentSlots.map((s) => s.id));
  const inventory: PlayerInventoryView[] = groupStacksByItem(
    player.inventory,
  ).map((stack) => {
    const def = requireItemDef(src.bundle, stack.item);
    return {
      item: def.id,
      name: def.name,
      count: stack.count,
      equippable: Boolean(def.slot && slotIds.has(def.slot)),
      usable: Boolean(def.use && def.use.length > 0),
    };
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
        entry.item = { id: def.id, name: def.name };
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
