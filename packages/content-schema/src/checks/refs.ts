import type {
  AreaDef,
  ClueDef,
  DialogueDef,
  ItemDef,
  NpcDef,
  PropDef,
  QuestDef,
  RoomDef,
  SkillDef,
  SlotDef,
  StatDef,
  WorldEventDef,
  WorldManifest,
} from '@mud/engine-core';
import { formatPath, type WorldError } from '../errors';
import type { AuthorItemsFile } from '../schema/items';
import type { AuthorMapFile } from '../schema/map';
import type { AuthorNpcsFile } from '../schema/npcs';
import type { RefCheck } from '../schema/rules';

const KIND_LABELS: Record<RefCheck['kind'], string> = {
  room: '房间',
  item: '物品',
  stat: '属性',
  npc: 'NPC',
  area: '区域',
  slot: '装备槽',
  clue: '线索',
  quest: '任务',
  dialogue: '对话',
  prop: '物件',
  skill: '技能',
  realm: '境界',
  appearance: '容貌',
  status: '状态',
  dungeon: '副本',
};

export interface WorldRegistries {
  areas: ReadonlyMap<string, AreaDef>;
  rooms: ReadonlyMap<string, RoomDef>;
  items: ReadonlyMap<string, ItemDef>;
  npcs: ReadonlyMap<string, NpcDef>;
  stats: ReadonlyMap<string, StatDef>;
  slots: ReadonlyMap<string, SlotDef>;
  skills?: ReadonlyMap<string, SkillDef>;
  dialogues?: ReadonlyMap<string, DialogueDef>;
  events?: ReadonlyMap<string, WorldEventDef>;
  quests?: ReadonlyMap<string, QuestDef>;
  clues?: ReadonlyMap<string, ClueDef>;
  props?: ReadonlyMap<string, PropDef>;
}

export interface FileRefCheck extends RefCheck {
  file: string;
}

export interface CrossRefInput {
  manifest?: { file: string; data: WorldManifest };
  maps: readonly { file: string; data: AuthorMapFile }[];
  items: readonly { file: string; data: AuthorItemsFile }[];
  npcs?: readonly { file: string; data: AuthorNpcsFile }[];
  skills?: readonly { file: string; pathPrefix: string; data: SkillDef }[];
  dialogues?: readonly { file: string; pathPrefix: string; data: DialogueDef }[];
  events?: readonly { file: string; pathPrefix: string; data: WorldEventDef }[];
  quests?: readonly { file: string; pathPrefix: string; data: QuestDef }[];
  ruleRefs: readonly FileRefCheck[];
  registries: WorldRegistries;
}

function hasId(
  registries: WorldRegistries,
  kind: RefCheck['kind'],
  id: string,
  manifestData?: WorldManifest,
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
    case 'clue':
      return registries.clues?.has(id) ?? false;
    case 'quest':
      return registries.quests?.has(id) ?? false;
    case 'dialogue':
      return registries.dialogues?.has(id) ?? false;
    case 'prop':
      return registries.props?.has(id) ?? false;
    case 'skill':
      return registries.skills?.has(id) ?? false;
    case 'realm':
      return (
        manifestData?.progression?.realms.some((r) => r.id === id) ?? false
      );
    case 'appearance':
      return manifestData?.appearances?.some((a) => a.id === id) ?? false;
    case 'status':
      return manifestData?.statusEffects?.some((s) => s.id === id) ?? false;
    case 'dungeon':
      return manifestData?.dungeons?.some((d) => d.id === id) ?? false;
  }
}

function hasAnyKnownId(
  registries: WorldRegistries,
  id: string,
  manifestData?: WorldManifest,
): boolean {
  return (
    registries.rooms.has(id) ||
    registries.items.has(id) ||
    registries.stats.has(id) ||
    registries.areas.has(id) ||
    registries.npcs.has(id) ||
    registries.slots.has(id) ||
    (registries.skills?.has(id) ?? false) ||
    (registries.clues?.has(id) ?? false) ||
    (registries.quests?.has(id) ?? false) ||
    (registries.dialogues?.has(id) ?? false) ||
    (registries.props?.has(id) ?? false) ||
    (manifestData?.appearances?.some((a) => a.id === id) ?? false) ||
    (manifestData?.dungeons?.some((d) => d.id === id) ?? false) ||
    (manifestData?.statusEffects?.some((s) => s.id === id) ?? false) ||
    (manifestData?.idleActivities?.some((a) => a.id === id) ?? false)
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
  const {
    manifest,
    maps,
    items,
    npcs = [],
    skills = [],
    dialogues = [],
    events = [],
    quests = [],
    ruleRefs,
    registries,
  } = input;
  const hasManifest = manifest !== undefined;

  const checkRef = (
    file: string,
    path: string,
    kind: RefCheck['kind'],
    id: string,
  ): void => {
      if (
        !hasManifest &&
        (kind === 'stat' ||
          kind === 'slot' ||
          kind === 'realm' ||
          kind === 'appearance' ||
          kind === 'status' ||
          kind === 'dungeon')
      ) {
        return;
      }
    if (!hasId(registries, kind, id, manifest?.data)) {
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

    data.start.skills?.forEach((entry, idx) => {
      checkRef(
        file,
        formatPath([idx, 'skill'], 'start.skills'),
        'skill',
        entry.skill,
      );
    });

    if (data.combat) {
      checkRef(file, 'combat.hpStat', 'stat', data.combat.hpStat);
      checkRef(file, 'combat.attackStat', 'stat', data.combat.attackStat);
      if (data.combat.energyStat !== undefined) {
        checkRef(file, 'combat.energyStat', 'stat', data.combat.energyStat);
      }
      if (data.combat.dodgeStat !== undefined) {
        checkRef(file, 'combat.dodgeStat', 'stat', data.combat.dodgeStat);
      }
      if (data.combat.defenseStat !== undefined) {
        checkRef(file, 'combat.defenseStat', 'stat', data.combat.defenseStat);
      }
      if (data.combat.critStat !== undefined) {
        checkRef(file, 'combat.critStat', 'stat', data.combat.critStat);
      }
      if (data.combat.weaponSlot !== undefined) {
        checkRef(file, 'combat.weaponSlot', 'slot', data.combat.weaponSlot);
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

    if (data.lifecycle?.birth) {
      const birth = data.lifecycle.birth;
      birth.rollStats?.forEach((roll, idx) => {
        checkRef(
          file,
          formatPath([idx, 'stat'], 'lifecycle.birth.rollStats'),
          'stat',
          roll.stat,
        );
      });
      birth.origins?.forEach((origin, oIdx) => {
        if (origin.startRoom !== undefined) {
          checkRef(
            file,
            formatPath([oIdx, 'startRoom'], 'lifecycle.birth.origins'),
            'room',
            origin.startRoom,
          );
        }
        origin.items?.forEach((st, iIdx) => {
          checkRef(
            file,
            formatPath([oIdx, 'items', iIdx, 'item'], 'lifecycle.birth.origins'),
            'item',
            st.item,
          );
        });
        if (origin.statBonuses) {
          for (const statId of Object.keys(origin.statBonuses)) {
            checkRef(
              file,
              formatPath(
                [oIdx, 'statBonuses', statId],
                'lifecycle.birth.origins',
              ),
              'stat',
              statId,
            );
          }
        }
      });
      birth.talents?.forEach((talent, tIdx) => {
        if (talent.statBonuses) {
          for (const statId of Object.keys(talent.statBonuses)) {
            checkRef(
              file,
              formatPath(
                [tIdx, 'statBonuses', statId],
                'lifecycle.birth.talents',
              ),
              'stat',
              statId,
            );
          }
        }
      });
    }

    if (data.lifecycle?.afterlife) {
      data.lifecycle.afterlife.reviveOptions.forEach((opt, idx) => {
        if (opt.room !== undefined) {
          checkRef(
            file,
            formatPath([idx, 'room'], 'lifecycle.afterlife.reviveOptions'),
            'room',
            opt.room,
          );
        }
        if (opt.statPenalties) {
          for (const statId of Object.keys(opt.statPenalties)) {
            checkRef(
              file,
              formatPath(
                [idx, 'statPenalties', statId],
                'lifecycle.afterlife.reviveOptions',
              ),
              'stat',
              statId,
            );
          }
        }
        if (opt.applyStatus) {
          checkRef(
            file,
            formatPath([idx, 'applyStatus', 'status'], 'lifecycle.afterlife.reviveOptions'),
            'status',
            opt.applyStatus.status,
          );
        }
      });
    }

    if (data.progression) {
      data.progression.realms.forEach((realm, rIdx) => {
        if (realm.costStats) {
          for (const statId of Object.keys(realm.costStats)) {
            checkRef(
              file,
              formatPath([rIdx, 'costStats', statId], 'progression.realms'),
              'stat',
              statId,
            );
          }
        }
        realm.modifiers?.forEach((mod, mIdx) => {
          checkRef(
            file,
            formatPath([rIdx, 'modifiers', mIdx, 'stat'], 'progression.realms'),
            'stat',
            mod.stat,
          );
        });
      });
    }

    if (data.skillSystem) {
      if (data.skillSystem.comprehendStat !== undefined) {
        checkRef(
          file,
          'skillSystem.comprehendStat',
          'stat',
          data.skillSystem.comprehendStat,
        );
      }
      if (data.skillSystem.realmLevelCaps) {
        for (const realmId of Object.keys(data.skillSystem.realmLevelCaps)) {
          checkRef(
            file,
            formatPath([realmId], 'skillSystem.realmLevelCaps'),
            'realm',
            realmId,
          );
        }
      }
    }

    if (data.statusEffects) {
      data.statusEffects.forEach((st, sIdx) => {
        st.modifiers?.forEach((mod, mIdx) => {
          checkRef(
            file,
            formatPath([sIdx, 'modifiers', mIdx, 'stat'], 'statusEffects'),
            'stat',
            mod.stat,
          );
        });
      });
    }

    if (data.dungeons) {
      data.dungeons.forEach((dng, dIdx) => {
        checkRef(file, formatPath([dIdx, 'areaId'], 'dungeons'), 'area', dng.areaId);
        checkRef(
          file,
          formatPath([dIdx, 'entryRoom'], 'dungeons'),
          'room',
          dng.entryRoom,
        );
        if (dng.recommendedRealm !== undefined) {
          checkRef(
            file,
            formatPath([dIdx, 'recommendedRealm'], 'dungeons'),
            'realm',
            dng.recommendedRealm,
          );
        }
        if (dng.bossNpcId !== undefined) {
          checkRef(
            file,
            formatPath([dIdx, 'bossNpcId'], 'dungeons'),
            'npc',
            dng.bossNpcId,
          );
        }
        if (dng.unlockAppearanceId !== undefined) {
          checkRef(
            file,
            formatPath([dIdx, 'unlockAppearanceId'], 'dungeons'),
            'appearance',
            dng.unlockAppearanceId,
          );
        }
      });
    }

    if (data.idleActivities) {
      data.idleActivities.forEach((act, aIdx) => {
        act.allowedRooms?.forEach((roomId, rIdx) => {
          checkRef(
            file,
            formatPath([aIdx, 'allowedRooms', rIdx], 'idleActivities'),
            'room',
            roomId,
          );
        });
        if (act.recommendedRoom !== undefined) {
          checkRef(
            file,
            formatPath([aIdx, 'recommendedRoom'], 'idleActivities'),
            'room',
            act.recommendedRoom,
          );
        }
        if (act.rewards.stats) {
          for (const statId of Object.keys(act.rewards.stats)) {
            checkRef(
              file,
              formatPath([aIdx, 'rewards', 'stats', statId], 'idleActivities'),
              'stat',
              statId,
            );
          }
        }
        if (act.rewards.skillXp?.skillId !== undefined) {
          checkRef(
            file,
            formatPath([aIdx, 'rewards', 'skillXp', 'skillId'], 'idleActivities'),
            'skill',
            act.rewards.skillXp.skillId,
          );
        }
        act.rewards.dropTable?.forEach((drop, drIdx) => {
          checkRef(
            file,
            formatPath([aIdx, 'rewards', 'dropTable', drIdx, 'item'], 'idleActivities'),
            'item',
            drop.item,
          );
        });
      });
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
      if (!hasAnyKnownId(registries, targetId, data)) {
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

      room.props?.forEach((prop, propIdx) => {
        prop.useItem?.forEach((reaction, useIdx) => {
          checkRef(
            file,
            formatPath([roomIdx, 'props', propIdx, 'useItem', useIdx, 'item'], 'rooms'),
            'item',
            reaction.item,
          );
        });
      });
    });
  }

  for (const npcsEntry of npcs) {
    const { file, data } = npcsEntry;
    data.npcs.forEach((npc, npcIdx) => {
      if (npc.dialogue !== undefined) {
        checkRef(
          file,
          formatPath([npcIdx, 'dialogue'], 'npcs'),
          'dialogue',
          npc.dialogue,
        );
      }
      npc.schedule?.forEach((entry, schedIdx) => {
        checkRef(
          file,
          formatPath([npcIdx, 'schedule', schedIdx, 'room'], 'npcs'),
          'room',
          entry.room,
        );
        if (manifest && manifest.data.time.hourNames.length > 0) {
          const maxHour = manifest.data.time.hourNames.length - 1;
          for (const h of entry.hours) {
            if (h < 0 || h > maxHour) {
              errors.push({
                file,
                path: formatPath([npcIdx, 'schedule', schedIdx, 'hours'], 'npcs'),
                message: `时辰索引 ${h} 超出 hourNames 范围（0～${maxHour}）`,
                severity: 'error',
              });
            }
          }
        }
      });
      npc.useItem?.forEach((reaction, useIdx) => {
        checkRef(
          file,
          formatPath([npcIdx, 'useItem', useIdx, 'item'], 'npcs'),
          'item',
          reaction.item,
        );
      });
      npc.shop?.items.forEach((shopItem, shopIdx) => {
        checkRef(
          file,
          formatPath([npcIdx, 'shop', 'items', shopIdx, 'item'], 'npcs'),
          'item',
          shopItem.item,
        );
      });
      npc.gifts?.forEach((gift, giftIdx) => {
        checkRef(
          file,
          formatPath([npcIdx, 'gifts', giftIdx, 'item'], 'npcs'),
          'item',
          gift.item,
        );
      });
    });
  }

  for (const dlgEntry of dialogues) {
    const { file, pathPrefix, data } = dlgEntry;
    if (!Object.hasOwn(data.nodes, data.start)) {
      errors.push({
        file,
        path: formatPath(['start'], pathPrefix),
        message: `对话「${data.id}」的起始节点「${data.start}」不存在`,
        severity: 'error',
      });
    }
    for (const node of Object.values(data.nodes)) {
      node.choices.forEach((choice, choiceIdx) => {
        if (choice.next !== undefined && !Object.hasOwn(data.nodes, choice.next)) {
          errors.push({
            file,
            path: formatPath(['nodes', node.id, 'choices', choiceIdx, 'next'], pathPrefix),
            message: `对话「${data.id}」选项指向的节点「${choice.next}」不存在`,
            severity: 'error',
          });
        }
      });
    }
  }

  for (const evtEntry of events) {
    const { file, pathPrefix, data } = evtEntry;
    const tr = data.trigger;
    if (tr.type === 'enterRoom' && tr.room !== undefined) {
      checkRef(file, formatPath(['trigger', 'room'], pathPrefix), 'room', tr.room);
    } else if (tr.type === 'takeItem' && tr.item !== undefined) {
      checkRef(file, formatPath(['trigger', 'item'], pathPrefix), 'item', tr.item);
    } else if (tr.type === 'talk' && tr.npc !== undefined) {
      checkRef(file, formatPath(['trigger', 'npc'], pathPrefix), 'npc', tr.npc);
    } else if (tr.type === 'search' && tr.room !== undefined) {
      checkRef(file, formatPath(['trigger', 'room'], pathPrefix), 'room', tr.room);
    } else if (
      tr.type === 'timeHour' &&
      manifest &&
      manifest.data.time.hourNames.length > 0
    ) {
      const maxHour = manifest.data.time.hourNames.length - 1;
      for (const h of tr.hours) {
        if (h < 0 || h > maxHour) {
          errors.push({
            file,
            path: formatPath(['trigger', 'hours'], pathPrefix),
            message: `事件时辰 ${h} 超出 hourNames 范围（0～${maxHour}）`,
            severity: 'error',
          });
        }
      }
    }
  }

  for (const qEntry of quests) {
    const { file, pathPrefix, data } = qEntry;
    const stageIds = new Set<string>();
    data.stages.forEach((stage, stageIdx) => {
      if (stageIds.has(stage.id)) {
        errors.push({
          file,
          path: formatPath(['stages', stageIdx, 'id'], pathPrefix),
          message: `任务「${data.id}」阶段 ID「${stage.id}」重复`,
          severity: 'error',
        });
      } else {
        stageIds.add(stage.id);
      }
    });
    data.stages.forEach((stage, stageIdx) => {
      if (stage.next !== undefined && !stageIds.has(stage.next)) {
        errors.push({
          file,
          path: formatPath(['stages', stageIdx, 'next'], pathPrefix),
          message: `任务「${data.id}」阶段「${stage.id}」的 next 指向不存在的阶段「${stage.next}」`,
          severity: 'error',
        });
      }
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

  for (const skEntry of skills) {
    const { file, pathPrefix, data } = skEntry;
    if (manifest) {
      const slotIds = new Set((manifest.data.skillSlots ?? []).map((s) => s.id));
      if (!slotIds.has(data.slot)) {
        errors.push({
          file,
          path: formatPath(['slot'], pathPrefix),
          message: `技能「${data.id}」的槽位「${data.slot}」未在 skillSlots 中定义`,
          severity: 'error',
        });
      }
    }
    data.modifiers?.forEach((mod, modIdx) => {
      checkRef(
        file,
        formatPath(['modifiers', modIdx, 'stat'], pathPrefix),
        'stat',
        mod.stat,
      );
    });
  }

  for (const ref of ruleRefs) {
    checkRef(ref.file, ref.path, ref.kind, ref.id);
  }

  return { errors, warnings };
}
