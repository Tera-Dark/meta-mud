import type {
  ConditionalText,
  ExitDef,
  ItemDef,
  NpcActionDef,
  NpcCombatDef,
  NpcDef,
  NpcGiftPrefDef,
  NpcShopDef,
  NpcShopItemDef,
  PropDef,
  RoomDef,
  SkillDef,
} from '@mud/engine-core';
import { formatPath, zodIssuesToErrors } from '../errors';
import { parseYamlFile } from '../parse';
import { itemsFileSchema } from '../schema/items';
import { mapFileSchema } from '../schema/map';
import { npcsFileSchema } from '../schema/npcs';
import { normalizeEffects } from '../schema/rules';
import { skillsFileSchema } from '../schema/skills';
import {
  type CompileContext,
  collectNormalizeDiagnostics,
  createRuleCollector,
  normalizeExit,
  normalizeProp,
  normalizeSkillMoves,
  normalizeUseItemList,
  normCond,
  normEffects,
  registerUnique,
} from './helpers';

export function compileMapEntries(
  mapEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of mapEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = mapFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }

    ctx.parsedMaps.push({ file, data: parsed.data });
    registerUnique(
      ctx.areas,
      ctx.seenAreas,
      parsed.data.area.id,
      parsed.data.area,
      file,
      'area.id',
      ctx.errors,
    );

    const col = createRuleCollector(file, ctx);
    parsed.data.rooms.forEach((rawRoom, roomIdx) => {
      const exits: ExitDef[] = rawRoom.exits.map((rawExit, exitIdx) =>
        normalizeExit(
          rawExit,
          file,
          formatPath([roomIdx, 'exits', exitIdx], 'rooms'),
          ctx.ruleSpecs.conditions,
          ctx.errors,
          ctx.ruleRefs,
          ctx.ruleExprs,
        ),
      );

      const roomDef: RoomDef = {
        id: rawRoom.id,
        area: rawRoom.area,
        name: rawRoom.name,
        description: rawRoom.description,
        exits,
        items: rawRoom.items,
        npcs: rawRoom.npcs,
      };
      if (rawRoom.pos !== undefined) {
        roomDef.pos = rawRoom.pos;
      }
      if (rawRoom.backdrop !== undefined) {
        roomDef.backdrop = rawRoom.backdrop;
      }
      if (rawRoom.behaviors !== undefined) {
        roomDef.behaviors = rawRoom.behaviors;
      }
      if (rawRoom.descriptions !== undefined) {
        const descriptions: ConditionalText[] = rawRoom.descriptions.map((ct, ctIdx) => {
          const out: ConditionalText = { text: ct.text };
          if (ct.when !== undefined) {
            const cond = normCond(
              ct.when,
              formatPath([roomIdx, 'descriptions', ctIdx, 'when'], 'rooms'),
              col,
            );
            if (cond !== undefined) {
              out.when = cond;
            }
          }
          return out;
        });
        roomDef.descriptions = descriptions;
      }
      if (rawRoom.props !== undefined) {
        const normalizedProps: PropDef[] = [];
        rawRoom.props.forEach((rawProp, propIdx) => {
          const propPath = formatPath([roomIdx, 'props', propIdx], 'rooms');
          const propDef = normalizeProp(rawProp, propPath, col);
          registerUnique(
            ctx.props,
            ctx.seenProps,
            propDef.id,
            propDef,
            file,
            formatPath(['id'], propPath),
            ctx.errors,
          );
          normalizedProps.push(propDef);
        });
        roomDef.props = normalizedProps;
      }
      if (rawRoom.searchEffects !== undefined) {
        const se = normEffects(
          rawRoom.searchEffects,
          formatPath([roomIdx, 'searchEffects'], 'rooms'),
          col,
        );
        if (se !== undefined) {
          roomDef.searchEffects = se;
        }
      }
      registerUnique(
        ctx.rooms,
        ctx.seenRooms,
        rawRoom.id,
        roomDef,
        file,
        formatPath([roomIdx, 'id'], 'rooms'),
        ctx.errors,
      );
    });
  }
}

export function compileItemEntries(
  itemEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of itemEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = itemsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }

    ctx.parsedItems.push({ file, data: parsed.data });
    parsed.data.items.forEach((rawItem, itemIdx) => {
      const normalizedUse =
        rawItem.use !== undefined
          ? collectNormalizeDiagnostics(
              normalizeEffects(
                rawItem.use,
                file,
                formatPath([itemIdx, 'use'], 'items'),
                ctx.ruleSpecs.effects,
                ctx.ruleSpecs.conditions,
              ),
              file,
              ctx.errors,
              ctx.ruleRefs,
              ctx.ruleExprs,
            )
          : undefined;

      const itemDef: ItemDef = {
        id: rawItem.id,
        name: rawItem.name,
        description: rawItem.description,
        stackable: rawItem.stackable,
        maxStack: rawItem.maxStack,
        modifiers: rawItem.modifiers,
        consumable: rawItem.consumable,
        value: rawItem.value,
        tags: rawItem.tags,
      };
      if (rawItem.slot !== undefined) itemDef.slot = rawItem.slot;
      if (normalizedUse !== undefined) itemDef.use = normalizedUse;
      if (rawItem.rarity !== undefined) itemDef.rarity = rawItem.rarity;
      if (rawItem.category !== undefined) itemDef.category = rawItem.category;
      if (rawItem.weaponType !== undefined) itemDef.weaponType = rawItem.weaponType;
      if (rawItem.castMs !== undefined) itemDef.castMs = rawItem.castMs;

      registerUnique(
        ctx.items,
        ctx.seenItems,
        rawItem.id,
        itemDef,
        file,
        formatPath([itemIdx, 'id'], 'items'),
        ctx.errors,
      );
    });
  }
}

export function compileNpcEntries(
  npcEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of npcEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = npcsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }

    ctx.parsedNpcs.push({ file, data: parsed.data });
    const col = createRuleCollector(file, ctx);
    parsed.data.npcs.forEach((rawNpc, npcIdx) => {
      const npcDef: NpcDef = {
        id: rawNpc.id,
        name: rawNpc.name,
        description: rawNpc.description,
      };
      if (rawNpc.title !== undefined) npcDef.title = rawNpc.title;
      if (rawNpc.role !== undefined) npcDef.role = rawNpc.role;
      if (rawNpc.greetings !== undefined) {
        npcDef.greetings = rawNpc.greetings.map((ct, ctIdx) => {
          const out: ConditionalText = { text: ct.text };
          if (ct.when !== undefined) {
            const cond = normCond(
              ct.when,
              formatPath([npcIdx, 'greetings', ctIdx, 'when'], 'npcs'),
              col,
            );
            if (cond !== undefined) {
              out.when = cond;
            }
          }
          return out;
        });
      }
      if (rawNpc.dialogue !== undefined) npcDef.dialogue = rawNpc.dialogue;
      if (rawNpc.visibleIf !== undefined) {
        const cond = normCond(
          rawNpc.visibleIf,
          formatPath([npcIdx, 'visibleIf'], 'npcs'),
          col,
        );
        if (cond !== undefined) npcDef.visibleIf = cond;
      }
      if (rawNpc.schedule !== undefined) npcDef.schedule = rawNpc.schedule;
      if (rawNpc.useItem !== undefined) {
        npcDef.useItem = normalizeUseItemList(
          rawNpc.useItem,
          formatPath([npcIdx, 'useItem'], 'npcs'),
          col,
        );
      }
      if (rawNpc.actions !== undefined) {
        npcDef.actions = rawNpc.actions.map((rawAction, actIdx) => {
          const actPath = formatPath([npcIdx, 'actions', actIdx], 'npcs');
          const act: NpcActionDef = {
            id: rawAction.id,
            label: rawAction.label,
            effects:
              normEffects(rawAction.effects, formatPath(['effects'], actPath), col) ?? [],
          };
          if (rawAction.visibleIf !== undefined) {
            const cond = normCond(rawAction.visibleIf, formatPath(['visibleIf'], actPath), col);
            if (cond !== undefined) act.visibleIf = cond;
          }
          if (rawAction.requires !== undefined) {
            const cond = normCond(rawAction.requires, formatPath(['requires'], actPath), col);
            if (cond !== undefined) act.requires = cond;
          }
          if (rawAction.blockedText !== undefined) act.blockedText = rawAction.blockedText;
          return act;
        });
      }
      if (rawNpc.shop !== undefined) {
        const shopItems: NpcShopItemDef[] = rawNpc.shop.items.map((rawItem, sIdx) => {
          const sPath = formatPath([npcIdx, 'shop', 'items', sIdx], 'npcs');
          const out: NpcShopItemDef = {
            item: rawItem.item,
            price: rawItem.price,
          };
          if (rawItem.requires !== undefined) {
            const cond = normCond(rawItem.requires, formatPath(['requires'], sPath), col);
            if (cond !== undefined) out.requires = cond;
          }
          if (rawItem.blockedText !== undefined) out.blockedText = rawItem.blockedText;
          return out;
        });
        const shopDef: NpcShopDef = { items: shopItems };
        if (rawNpc.shop.sellRate !== undefined) shopDef.sellRate = rawNpc.shop.sellRate;
        npcDef.shop = shopDef;
      }
      if (rawNpc.gifts !== undefined) {
        npcDef.gifts = rawNpc.gifts.map((rawGift, gIdx) => {
          const gPath = formatPath([npcIdx, 'gifts', gIdx], 'npcs');
          const gift: NpcGiftPrefDef = {
            item: rawGift.item,
            delta: rawGift.delta,
          };
          if (rawGift.response !== undefined) gift.response = rawGift.response;
          if (rawGift.effects !== undefined) {
            const effs = normEffects(rawGift.effects, formatPath(['effects'], gPath), col);
            if (effs !== undefined) gift.effects = effs;
          }
          return gift;
        });
      }
      if (rawNpc.defaultGiftDelta !== undefined) {
        npcDef.defaultGiftDelta = rawNpc.defaultGiftDelta;
      }
      if (rawNpc.combat !== undefined) {
        const cPath = formatPath([npcIdx, 'combat'], 'npcs');
        const combatDef: NpcCombatDef = {
          hp: rawNpc.combat.hp,
          attack: rawNpc.combat.attack,
          moves: normalizeSkillMoves(
            rawNpc.combat.moves,
            formatPath(['moves'], cPath),
            col,
          ),
        };
        if (rawNpc.combat.energy !== undefined) combatDef.energy = rawNpc.combat.energy;
        if (rawNpc.combat.defense !== undefined) combatDef.defense = rawNpc.combat.defense;
        if (rawNpc.combat.dodge !== undefined) combatDef.dodge = rawNpc.combat.dodge;
        if (rawNpc.combat.weaponType !== undefined) combatDef.weaponType = rawNpc.combat.weaponType;
        if (rawNpc.combat.weaponName !== undefined) combatDef.weaponName = rawNpc.combat.weaponName;
        if (rawNpc.combat.skillName !== undefined) combatDef.skillName = rawNpc.combat.skillName;
        if (rawNpc.combat.sparAllowed !== undefined) combatDef.sparAllowed = rawNpc.combat.sparAllowed;
        if (rawNpc.combat.hostile !== undefined) combatDef.hostile = rawNpc.combat.hostile;
        if (rawNpc.combat.onVictory !== undefined) {
          const effs = normEffects(rawNpc.combat.onVictory, formatPath(['onVictory'], cPath), col);
          if (effs !== undefined) combatDef.onVictory = effs;
        }
        if (rawNpc.combat.onDefeat !== undefined) {
          const effs = normEffects(rawNpc.combat.onDefeat, formatPath(['onDefeat'], cPath), col);
          if (effs !== undefined) combatDef.onDefeat = effs;
        }
        npcDef.combat = combatDef;
      }
      registerUnique(
        ctx.npcs,
        ctx.seenNpcs,
        npcDef.id,
        npcDef,
        file,
        formatPath([npcIdx, 'id'], 'npcs'),
        ctx.errors,
      );
    });
  }
}

export function compileSkillEntries(
  skillEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of skillEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = skillsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col = createRuleCollector(file, ctx);
    parsed.data.skills.forEach((rawSkill, sIdx) => {
      const sPath = formatPath([sIdx], 'skills');
      const skillDef: SkillDef = {
        id: rawSkill.id,
        name: rawSkill.name,
        slot: rawSkill.slot,
        description: rawSkill.description,
        maxLevel: rawSkill.maxLevel,
        moves: normalizeSkillMoves(rawSkill.moves, formatPath(['moves'], sPath), col),
      };
      if (rawSkill.weaponTypes !== undefined) {
        skillDef.weaponTypes = rawSkill.weaponTypes;
      }
      if (rawSkill.rarity !== undefined) {
        skillDef.rarity = rawSkill.rarity;
      }
      if (rawSkill.modifiers !== undefined) {
        skillDef.modifiers = rawSkill.modifiers.map((m) => ({
          stat: m.stat,
          ...(m.addPerTier !== undefined ? { addPerTier: m.addPerTier } : {}),
          ...(m.mulPerTier !== undefined ? { mulPerTier: m.mulPerTier } : {}),
          ...(m.tierLevels !== undefined ? { tierLevels: m.tierLevels } : {}),
        }));
      }
      ctx.parsedSkills.push({ file, pathPrefix: sPath, data: skillDef });
      registerUnique(
        ctx.skills,
        ctx.seenSkills,
        skillDef.id,
        skillDef,
        file,
        formatPath(['id'], sPath),
        ctx.errors,
      );
    });
  }
}
