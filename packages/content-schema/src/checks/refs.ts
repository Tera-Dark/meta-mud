import type {
  AreaDef,
  ItemDef,
  NpcDef,
  RoomDef,
  SlotDef,
  StatDef,
  WorldManifest,
} from '@mud/engine-core';
import { formatPath, type WorldError } from '../errors';
import type { AuthorItemsFile } from '../schema/items';
import type { AuthorMapFile } from '../schema/map';
import type { RefCheck } from '../schema/rules';

const KIND_LABELS: Record<RefCheck['kind'], string> = {
  room: '房间',
  item: '物品',
  stat: '属性',
  npc: 'NPC',
  area: '区域',
  slot: '装备槽',
};

export interface WorldRegistries {
  areas: ReadonlyMap<string, AreaDef>;
  rooms: ReadonlyMap<string, RoomDef>;
  items: ReadonlyMap<string, ItemDef>;
  npcs: ReadonlyMap<string, NpcDef>;
  stats: ReadonlyMap<string, StatDef>;
  slots: ReadonlyMap<string, SlotDef>;
}

export interface FileRefCheck extends RefCheck {
  file: string;
}

export interface CrossRefInput {
  manifest?: { file: string; data: WorldManifest };
  maps: readonly { file: string; data: AuthorMapFile }[];
  items: readonly { file: string; data: AuthorItemsFile }[];
  ruleRefs: readonly FileRefCheck[];
  registries: WorldRegistries;
}

function hasId(
  registries: WorldRegistries,
  kind: RefCheck['kind'],
  id: string,
): boolean {
  switch (kind) {
    case 'room':
      return registries.rooms.has(id);
    case 'item':
      return registries.items.has(id);
    case 'stat':
      return registries.stats.has(id);
    case 'npc':
      return registries.npcs.has(id);
    case 'area':
      return registries.areas.has(id);
    case 'slot':
      return registries.slots.has(id);
  }
}

function hasAnyKnownId(registries: WorldRegistries, id: string): boolean {
  return (
    registries.rooms.has(id) ||
    registries.items.has(id) ||
    registries.stats.has(id) ||
    registries.areas.has(id) ||
    registries.npcs.has(id) ||
    registries.slots.has(id)
  );
}

/**
 * 校验世界包所有实体之间的跨文件引用、时间配置、货币属性以及 `idRenames` 目标。
 */
export function checkCrossRefs(input: CrossRefInput): {
  errors: WorldError[];
  warnings: WorldError[];
} {
  const errors: WorldError[] = [];
  const warnings: WorldError[] = [];
  const { manifest, maps, items, ruleRefs, registries } = input;
  const hasManifest = manifest !== undefined;

  const checkRef = (
    file: string,
    path: string,
    kind: RefCheck['kind'],
    id: string,
  ): void => {
    if (!hasManifest && (kind === 'stat' || kind === 'slot')) {
      return;
    }
    if (!hasId(registries, kind, id)) {
      errors.push({
        file,
        path,
        message: `${KIND_LABELS[kind]}「${id}」不存在`,
        severity: 'error',
      });
    }
  };

  if (manifest) {
    const { file, data } = manifest;
    checkRef(file, 'start.room', 'room', data.start.room);

    data.start.items?.forEach((stack, idx) => {
      checkRef(
        file,
        formatPath([idx, 'item'], 'start.items'),
        'item',
        stack.item,
      );
    });

    if (data.start.stats) {
      for (const statId of Object.keys(data.start.stats)) {
        checkRef(file, formatPath([statId], 'start.stats'), 'stat', statId);
      }
    }

    if (data.currencyStat !== undefined) {
      const currencyDef = registries.stats.get(data.currencyStat);
      if (!currencyDef) {
        errors.push({
          file,
          path: 'currencyStat',
          message: `属性「${data.currencyStat}」不存在`,
          severity: 'error',
        });
      } else if (currencyDef.kind !== 'base') {
        errors.push({
          file,
          path: 'currencyStat',
          message: `currencyStat「${data.currencyStat}」必须是 base 属性`,
          severity: 'error',
        });
      }
    }

    if (data.time.hourNames.length === 0) {
      errors.push({
        file,
        path: 'time.hourNames',
        message: 'time.hourNames 不能为空',
        severity: 'error',
      });
    } else if (
      data.time.startHour < 0 ||
      data.time.startHour >= data.time.hourNames.length
    ) {
      errors.push({
        file,
        path: 'time.startHour',
        message: `time.startHour 超出 hourNames 范围（0～${data.time.hourNames.length - 1}）`,
        severity: 'error',
      });
    }

    for (const [oldId, targetId] of Object.entries(data.idRenames)) {
      if (!hasAnyKnownId(registries, targetId)) {
        warnings.push({
          file,
          path: formatPath([oldId], 'idRenames'),
          message: `idRenames 的目标 ID「${targetId}」不存在`,
          severity: 'warning',
        });
      }
    }
  }

  for (const mapEntry of maps) {
    const { file, data } = mapEntry;
    data.rooms.forEach((room, roomIdx) => {
      checkRef(
        file,
        formatPath([roomIdx, 'area'], 'rooms'),
        'area',
        room.area,
      );

      const seenDirs = new Set<string>();
      room.exits.forEach((exit, exitIdx) => {
        if (seenDirs.has(exit.dir)) {
          errors.push({
            file,
            path: formatPath([roomIdx, 'exits', exitIdx, 'dir'], 'rooms'),
            message: `出口方向「${exit.dir}」重复`,
            severity: 'error',
          });
        } else {
          seenDirs.add(exit.dir);
        }
        checkRef(
          file,
          formatPath([roomIdx, 'exits', exitIdx, 'to'], 'rooms'),
          'room',
          exit.to,
        );
      });

      room.items.forEach((stack, itemIdx) => {
        checkRef(
          file,
          formatPath([roomIdx, 'items', itemIdx, 'item'], 'rooms'),
          'item',
          stack.item,
        );
      });

      room.npcs.forEach((npcId, npcIdx) => {
        checkRef(
          file,
          formatPath([roomIdx, 'npcs', npcIdx], 'rooms'),
          'npc',
          npcId,
        );
      });
    });
  }

  for (const itemsEntry of items) {
    const { file, data } = itemsEntry;
    data.items.forEach((item, itemIdx) => {
      if (item.slot !== undefined) {
        checkRef(
          file,
          formatPath([itemIdx, 'slot'], 'items'),
          'slot',
          item.slot,
        );
      }
      item.modifiers.forEach((mod, modIdx) => {
        checkRef(
          file,
          formatPath([itemIdx, 'modifiers', modIdx, 'stat'], 'items'),
          'stat',
          mod.stat,
        );
      });
    });
  }

  for (const ref of ruleRefs) {
    checkRef(ref.file, ref.path, ref.kind, ref.id);
  }

  return { errors, warnings };
}
