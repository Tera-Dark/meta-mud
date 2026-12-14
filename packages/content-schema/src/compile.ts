import type {
  AreaDef,
  ClueDef,
  Condition,
  ConditionalText,
  DialogueChoiceDef,
  DialogueDef,
  DialogueNodeDef,
  Effect,
  ExitDef,
  ItemDef,
  NpcActionDef,
  NpcCombatDef,
  NpcDef,
  NpcGiftPrefDef,
  NpcShopDef,
  NpcShopItemDef,
  OnboardingDef,
  OnboardingStepDef,
  PropActionDef,
  PropDef,
  PropPuzzleDef,
  QuestDef,
  QuestObjectiveDef,
  QuestStageDef,
  RoomDef,
  SkillDef,
  SkillMoveDef,
  SlotDef,
  StatDef,
  UseItemReactionDef,
  WorldBundle,
  WorldEventDef,
  WorldManifest,
} from '@mud/engine-core';
import {
  checkRuleExprs,
  checkStatFormulas,
  type FileExprCheck,
} from './checks/formulas';
import {
  checkCrossRefs,
  type FileRefCheck,
  type WorldRegistries,
} from './checks/refs';
import { formatPath, zodIssuesToErrors, type WorldError } from './errors';
import type { WorldFiles } from './files';
import { parseYamlFile } from './parse';
import { cluesFileSchema } from './schema/clues';
import { dialoguesFileSchema } from './schema/dialogues';
import { eventsFileSchema } from './schema/events';
import { itemsFileSchema, type AuthorItemsFile } from './schema/items';
import { manifestSchema } from './schema/manifest';
import {
  mapFileSchema,
  type AuthorMapFile,
  type AuthorProp,
  type AuthorUseItemReaction,
} from './schema/map';
import { npcsFileSchema, type AuthorNpcsFile } from './schema/npcs';
import { questsFileSchema } from './schema/quests';
import { skillsFileSchema, type AuthorSkillMove } from './schema/skills';
import {
  mergeRuleSpecs,
  normalizeCondition,
  normalizeEffects,
  type RuleSpec,
  type SchemaPlugin,
} from './schema/rules';

export type CompileResult =
  | { ok: true; bundle: WorldBundle; warnings: WorldError[] }
  | { ok: false; errors: WorldError[]; warnings: WorldError[] };

export interface CompileOptions {
  plugins?: SchemaPlugin[];
}

function mapToRecord<T>(map: ReadonlyMap<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, value] of map.entries()) {
    Object.defineProperty(out, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out;
}

function registerUnique<T>(
  map: Map<string, T>,
  seenFiles: Map<string, string>,
  id: string,
  value: T,
  file: string,
  path: string,
  errors: WorldError[],
): void {
  const prevFile = seenFiles.get(id);
  if (prevFile !== undefined) {
    errors.push({
      file,
      path,
      message: `重复的 ID「${id}」（另见 ${prevFile}）`,
      severity: 'error',
    });
    return;
  }
  seenFiles.set(id, file);
  map.set(id, value);
}

function collectNormalizeDiagnostics<T>(
  res: {
    value?: T;
    errors: WorldError[];
    refs: { kind: FileRefCheck['kind']; id: string; path: string }[];
    exprs: { src: string; path: string }[];
  },
  file: string,
  errors: WorldError[],
  ruleRefs: FileRefCheck[],
  ruleExprs: FileExprCheck[],
): T | undefined {
  errors.push(...res.errors);
  for (const ref of res.refs) {
    ruleRefs.push({ ...ref, file });
  }
  for (const expr of res.exprs) {
    ruleExprs.push({ ...expr, file });
  }
  return res.value;
}

function normalizeExit(
  rawExit: AuthorMapFile['rooms'][number]['exits'][number],
  file: string,
  exitPath: string,
  conditionSpecs: Record<string, RuleSpec>,
  errors: WorldError[],
  ruleRefs: FileRefCheck[],
  ruleExprs: FileExprCheck[],
): ExitDef {
  const exit: ExitDef = {
    dir: rawExit.dir,
    to: rawExit.to,
  };

  if (rawExit.visibleIf !== undefined) {
    const cond = collectNormalizeDiagnostics(
      normalizeCondition(
        rawExit.visibleIf,
        file,
        formatPath(['visibleIf'], exitPath),
        conditionSpecs,
      ),
      file,
      errors,
      ruleRefs,
      ruleExprs,
    );
    if (cond !== undefined) {
      exit.visibleIf = cond;
    }
  }

  if (rawExit.requires !== undefined) {
    const cond = collectNormalizeDiagnostics(
      normalizeCondition(
        rawExit.requires,
        file,
        formatPath(['requires'], exitPath),
        conditionSpecs,
      ),
      file,
      errors,
      ruleRefs,
      ruleExprs,
    );
    if (cond !== undefined) {
      exit.requires = cond;
    }
  }

  if (rawExit.blockedText !== undefined) {
    exit.blockedText = rawExit.blockedText;
  }

  return exit;
}

interface RuleCollector {
  file: string;
  ruleSpecs: {
    conditions: Record<string, RuleSpec>;
    effects: Record<string, RuleSpec>;
  };
  errors: WorldError[];
  ruleRefs: FileRefCheck[];
  ruleExprs: FileExprCheck[];
}

function normCond(
  raw: unknown,
  path: string,
  col: RuleCollector,
): Condition | undefined {
  return collectNormalizeDiagnostics(
    normalizeCondition(raw, col.file, path, col.ruleSpecs.conditions),
    col.file,
    col.errors,
    col.ruleRefs,
    col.ruleExprs,
  );
}

function normEffects(
  raw: unknown,
  path: string,
  col: RuleCollector,
): Effect[] | undefined {
  return collectNormalizeDiagnostics(
    normalizeEffects(
      raw,
      col.file,
      path,
      col.ruleSpecs.effects,
      col.ruleSpecs.conditions,
    ),
    col.file,
    col.errors,
    col.ruleRefs,
    col.ruleExprs,
  );
}

function normalizeUseItemList(
  rawList: readonly AuthorUseItemReaction[],
  basePath: string,
  col: RuleCollector,
): UseItemReactionDef[] {
  return rawList.map((raw, idx) => {
    const itemPath = formatPath([idx], basePath);
    const out: UseItemReactionDef = {
      item: raw.item,
      effects: normEffects(raw.effects, formatPath(['effects'], itemPath), col) ?? [],
    };
    if (raw.consume !== undefined) {
      out.consume = raw.consume;
    }
    if (raw.requires !== undefined) {
      const cond = normCond(raw.requires, formatPath(['requires'], itemPath), col);
      if (cond !== undefined) {
        out.requires = cond;
      }
    }
    if (raw.blockedText !== undefined) {
      out.blockedText = raw.blockedText;
    }
    return out;
  });
}

function normalizeProp(
  rawProp: AuthorProp,
  propPath: string,
  col: RuleCollector,
): PropDef {
  const actions: PropActionDef[] = rawProp.actions.map((rawAction, actIdx) => {
    const actPath = formatPath(['actions', actIdx], propPath);
    const act: PropActionDef = {
      id: rawAction.id,
      label: rawAction.label,
      effects:
        normEffects(rawAction.effects, formatPath(['effects'], actPath), col) ?? [],
    };
    if (rawAction.visibleIf !== undefined) {
      const cond = normCond(rawAction.visibleIf, formatPath(['visibleIf'], actPath), col);
      if (cond !== undefined) {
        act.visibleIf = cond;
      }
    }
    if (rawAction.requires !== undefined) {
      const cond = normCond(rawAction.requires, formatPath(['requires'], actPath), col);
      if (cond !== undefined) {
        act.requires = cond;
      }
    }
    if (rawAction.blockedText !== undefined) {
      act.blockedText = rawAction.blockedText;
    }
    return act;
  });

  const prop: PropDef = {
    id: rawProp.id,
    name: rawProp.name,
    description: rawProp.description,
    actions,
  };
  if (rawProp.visibleIf !== undefined) {
    const cond = normCond(rawProp.visibleIf, formatPath(['visibleIf'], propPath), col);
    if (cond !== undefined) {
      prop.visibleIf = cond;
    }
  }
  if (rawProp.useItem !== undefined) {
    prop.useItem = normalizeUseItemList(
      rawProp.useItem,
      formatPath(['useItem'], propPath),
      col,
    );
  }
  if (rawProp.initialState !== undefined) {
    prop.initialState = rawProp.initialState;
  }
  if (rawProp.puzzle !== undefined) {
    const pzPath = formatPath(['puzzle'], propPath);
    const solvedEffects =
      normEffects(rawProp.puzzle.solvedEffects, formatPath(['solvedEffects'], pzPath), col) ??
      [];
    const wrongEffects =
      rawProp.puzzle.wrongEffects !== undefined
        ? normEffects(rawProp.puzzle.wrongEffects, formatPath(['wrongEffects'], pzPath), col)
        : undefined;

    let puzzle: PropPuzzleDef;
    if (rawProp.puzzle.kind === 'sequence') {
      puzzle = {
        kind: 'sequence',
        steps: rawProp.puzzle.steps,
        options: rawProp.puzzle.options,
        solvedEffects,
      };
      if (rawProp.puzzle.resetOnWrong !== undefined) {
        puzzle.resetOnWrong = rawProp.puzzle.resetOnWrong;
      }
    } else {
      puzzle = {
        kind: 'code',
        answers: rawProp.puzzle.answers,
        solvedEffects,
      };
      if (rawProp.puzzle.caseSensitive !== undefined) {
        puzzle.caseSensitive = rawProp.puzzle.caseSensitive;
      }
    }
    if (rawProp.puzzle.prompt !== undefined) {
      puzzle.prompt = rawProp.puzzle.prompt;
    }
    if (rawProp.puzzle.solvedFlag !== undefined) {
      puzzle.solvedFlag = rawProp.puzzle.solvedFlag;
    }
    if (wrongEffects !== undefined) {
      puzzle.wrongEffects = wrongEffects;
    }
    prop.puzzle = puzzle;
  }
  return prop;
}

function normalizeSkillMoves(
  rawMoves: readonly AuthorSkillMove[],
  basePath: string,
  col: RuleCollector,
): SkillMoveDef[] {
  return rawMoves.map((raw, idx) => {
    const mPath = formatPath([idx], basePath);
    const out: SkillMoveDef = {
      id: raw.id,
      name: raw.name,
      minLevel: raw.minLevel,
      type: raw.type,
      power: raw.power,
      anim: raw.anim,
      text: raw.text,
    };
    if (raw.hitBonus !== undefined) out.hitBonus = raw.hitBonus;
    if (raw.cost !== undefined) out.cost = raw.cost;
    if (raw.cooldown !== undefined) out.cooldown = raw.cooldown;
    if (raw.chargeTurns !== undefined) out.chargeTurns = raw.chargeTurns;
    if (raw.interruptThreshold !== undefined)
      out.interruptThreshold = raw.interruptThreshold;
    if (raw.castMs !== undefined) out.castMs = raw.castMs;
    if (raw.healRatio !== undefined) out.healRatio = raw.healRatio;
    if (raw.effects !== undefined) {
      const effs = normEffects(raw.effects, formatPath(['effects'], mPath), col);
      if (effs !== undefined) {
        out.effects = effs;
      }
    }
    return out;
  });
}

/**
 * 将世界包原始 YAML 文件集合解析、规范化并交叉校验为可运行的 `WorldBundle`。
 */
export function compileWorld(
  files: WorldFiles,
  opts?: CompileOptions,
): CompileResult {
  const ruleSpecs = mergeRuleSpecs(opts?.plugins);
  const errors: WorldError[] = [];
  const warnings: WorldError[] = [];

  const manifestEntries: Array<[string, string]> = [];
  const mapEntries: Array<[string, string]> = [];
  const itemEntries: Array<[string, string]> = [];
  const npcEntries: Array<[string, string]> = [];
  const dialogueEntries: Array<[string, string]> = [];
  const eventEntries: Array<[string, string]> = [];
  const questEntries: Array<[string, string]> = [];
  const clueEntries: Array<[string, string]> = [];
  const skillEntries: Array<[string, string]> = [];

  for (const [file, content] of Object.entries(files)) {
    if (file === 'world.yaml' || file === 'world.yml') {
      manifestEntries.push([file, content]);
    } else if (file.startsWith('maps/')) {
      mapEntries.push([file, content]);
    } else if (file.startsWith('items/')) {
      itemEntries.push([file, content]);
    } else if (file.startsWith('npcs/')) {
      npcEntries.push([file, content]);
    } else if (file.startsWith('skills/')) {
      skillEntries.push([file, content]);
    } else if (file.startsWith('dialogues/')) {
      dialogueEntries.push([file, content]);
    } else if (file.startsWith('events/')) {
      eventEntries.push([file, content]);
    } else if (file.startsWith('quests/')) {
      questEntries.push([file, content]);
    } else if (file.startsWith('clues/')) {
      clueEntries.push([file, content]);
    } else {
      warnings.push({
        file,
        path: '',
        message: '未识别的文件，已忽略',
        severity: 'warning',
      });
    }
  }

  // 同时存在 world.yaml 与 world.yml 时以 world.yaml 为主并在后者报错
  manifestEntries.sort(([a], [b]) =>
    a === 'world.yaml' ? -1 : b === 'world.yaml' ? 1 : 0,
  );

  const areas = new Map<string, AreaDef>();
  const rooms = new Map<string, RoomDef>();
  const items = new Map<string, ItemDef>();
  const npcs = new Map<string, NpcDef>();
  const stats = new Map<string, StatDef>();
  const slots = new Map<string, SlotDef>();
  const props = new Map<string, PropDef>();
  const dialogues = new Map<string, DialogueDef>();
  const events = new Map<string, WorldEventDef>();
  const quests = new Map<string, QuestDef>();
  const clues = new Map<string, ClueDef>();

  const seenAreas = new Map<string, string>();
  const seenRooms = new Map<string, string>();
  const seenItems = new Map<string, string>();
  const seenNpcs = new Map<string, string>();
  const seenStats = new Map<string, string>();
  const seenSlots = new Map<string, string>();
  const seenProps = new Map<string, string>();
  const seenSkills = new Map<string, string>();
  const seenDialogues = new Map<string, string>();
  const seenEvents = new Map<string, string>();
  const seenQuests = new Map<string, string>();
  const seenClues = new Map<string, string>();
  const skills = new Map<string, SkillDef>();

  let manifest: { file: string; data: WorldManifest } | undefined;
  const ruleRefs: FileRefCheck[] = [];
  const ruleExprs: FileExprCheck[] = [];

  if (manifestEntries.length === 0) {
    errors.push({
      file: 'world.yaml',
      path: '',
      message: '缺少 world.yaml',
      severity: 'error',
    });
  } else {
    const [primaryFile, primaryText] = manifestEntries[0]!;
    for (let i = 1; i < manifestEntries.length; i++) {
      const [dupFile] = manifestEntries[i]!;
      errors.push({
        file: dupFile,
        path: '',
        message: `重复的清单文件（另见 ${primaryFile}）`,
        severity: 'error',
      });
    }

    const yamlRes = parseYamlFile(primaryFile, primaryText);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
    } else {
      const parsed = manifestSchema.safeParse(yamlRes.data);
      if (!parsed.success) {
        errors.push(...zodIssuesToErrors(primaryFile, parsed.error));
      } else {
        const { onboarding: rawOnboarding, ...restManifest } = parsed.data;
        const normalizedManifest: WorldManifest = { ...restManifest };
        if (rawOnboarding !== undefined) {
          const col: RuleCollector = {
            file: primaryFile,
            ruleSpecs,
            errors,
            ruleRefs,
            ruleExprs,
          };
          const seenStepIds = new Set<string>();
          const normalizedSteps: OnboardingStepDef[] = [];
          rawOnboarding.steps.forEach((rawStep, stepIdx) => {
            if (seenStepIds.has(rawStep.id)) {
              errors.push({
                file: primaryFile,
                path: formatPath([stepIdx, 'id'], 'onboarding.steps'),
                message: `新手引导步骤 ID「${rawStep.id}」重复`,
                severity: 'error',
              });
              return;
            }
            seenStepIds.add(rawStep.id);
            const stepDef: OnboardingStepDef = {
              id: rawStep.id,
              title: rawStep.title,
              hint: rawStep.hint,
            };
            if (rawStep.highlight !== undefined) {
              stepDef.highlight = rawStep.highlight;
            }
            if (rawStep.doneIf !== undefined) {
              const cond = normCond(
                rawStep.doneIf,
                formatPath([stepIdx, 'doneIf'], 'onboarding.steps'),
                col,
              );
              if (cond !== undefined) {
                stepDef.doneIf = cond;
              }
            }
            normalizedSteps.push(stepDef);
          });
          const onboardingDef: OnboardingDef = { steps: normalizedSteps };
          if (rawOnboarding.introText !== undefined) {
            onboardingDef.introText = rawOnboarding.introText;
          }
          if (rawOnboarding.completionText !== undefined) {
            onboardingDef.completionText = rawOnboarding.completionText;
          }
          normalizedManifest.onboarding = onboardingDef;
        }
        manifest = { file: primaryFile, data: normalizedManifest };
        normalizedManifest.stats.forEach((stat, idx) => {
          registerUnique(
            stats,
            seenStats,
            stat.id,
            stat,
            primaryFile,
            formatPath([idx, 'id'], 'stats'),
            errors,
          );
        });
        normalizedManifest.equipmentSlots.forEach((slot, idx) => {
          registerUnique(
            slots,
            seenSlots,
            slot.id,
            slot,
            primaryFile,
            formatPath([idx, 'id'], 'equipmentSlots'),
            errors,
          );
        });
      }
    }
  }

  const parsedMaps: Array<{ file: string; data: AuthorMapFile }> = [];
  const parsedItems: Array<{ file: string; data: AuthorItemsFile }> = [];
  const parsedNpcs: Array<{ file: string; data: AuthorNpcsFile }> = [];
  const parsedSkills: Array<{ file: string; pathPrefix: string; data: SkillDef }> = [];
  const parsedDialogues: Array<{ file: string; pathPrefix: string; data: DialogueDef }> = [];
  const parsedEvents: Array<{ file: string; pathPrefix: string; data: WorldEventDef }> = [];
  const parsedQuests: Array<{ file: string; pathPrefix: string; data: QuestDef }> = [];

  for (const [file, text] of mapEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = mapFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }

    parsedMaps.push({ file, data: parsed.data });
    registerUnique(
      areas,
      seenAreas,
      parsed.data.area.id,
      parsed.data.area,
      file,
      'area.id',
      errors,
    );

    parsed.data.rooms.forEach((rawRoom, roomIdx) => {
      const exits: ExitDef[] = rawRoom.exits.map((rawExit, exitIdx) =>
        normalizeExit(
          rawExit,
          file,
          formatPath([roomIdx, 'exits', exitIdx], 'rooms'),
          ruleSpecs.conditions,
          errors,
          ruleRefs,
          ruleExprs,
        ),
      );

      const col: RuleCollector = { file, ruleSpecs, errors, ruleRefs, ruleExprs };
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
            props,
            seenProps,
            propDef.id,
            propDef,
            file,
            formatPath(['id'], propPath),
            errors,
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
        rooms,
        seenRooms,
        rawRoom.id,
        roomDef,
        file,
        formatPath([roomIdx, 'id'], 'rooms'),
        errors,
      );
    });
  }

  for (const [file, text] of itemEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = itemsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }

    parsedItems.push({ file, data: parsed.data });
    parsed.data.items.forEach((rawItem, itemIdx) => {
      const normalizedUse =
        rawItem.use !== undefined
          ? collectNormalizeDiagnostics(
              normalizeEffects(
                rawItem.use,
                file,
                formatPath([itemIdx, 'use'], 'items'),
                ruleSpecs.effects,
                ruleSpecs.conditions,
              ),
              file,
              errors,
              ruleRefs,
              ruleExprs,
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
      if (rawItem.slot !== undefined) {
        itemDef.slot = rawItem.slot;
      }
      if (normalizedUse !== undefined) {
        itemDef.use = normalizedUse;
      }
      if (rawItem.rarity !== undefined) {
        itemDef.rarity = rawItem.rarity;
      }
      if (rawItem.weaponType !== undefined) {
        itemDef.weaponType = rawItem.weaponType;
      }
      if (rawItem.castMs !== undefined) {
        itemDef.castMs = rawItem.castMs;
      }

      registerUnique(
        items,
        seenItems,
        rawItem.id,
        itemDef,
        file,
        formatPath([itemIdx, 'id'], 'items'),
        errors,
      );
    });
  }

  for (const [file, text] of npcEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = npcsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }

    parsedNpcs.push({ file, data: parsed.data });
    const col: RuleCollector = { file, ruleSpecs, errors, ruleRefs, ruleExprs };
    parsed.data.npcs.forEach((rawNpc, npcIdx) => {
      const npcDef: NpcDef = {
        id: rawNpc.id,
        name: rawNpc.name,
        description: rawNpc.description,
      };
      if (rawNpc.title !== undefined) {
        npcDef.title = rawNpc.title;
      }
      if (rawNpc.role !== undefined) {
        npcDef.role = rawNpc.role;
      }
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
      if (rawNpc.dialogue !== undefined) {
        npcDef.dialogue = rawNpc.dialogue;
      }
      if (rawNpc.visibleIf !== undefined) {
        const cond = normCond(
          rawNpc.visibleIf,
          formatPath([npcIdx, 'visibleIf'], 'npcs'),
          col,
        );
        if (cond !== undefined) {
          npcDef.visibleIf = cond;
        }
      }
      if (rawNpc.schedule !== undefined) {
        npcDef.schedule = rawNpc.schedule;
      }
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
            if (cond !== undefined) {
              act.visibleIf = cond;
            }
          }
          if (rawAction.requires !== undefined) {
            const cond = normCond(rawAction.requires, formatPath(['requires'], actPath), col);
            if (cond !== undefined) {
              act.requires = cond;
            }
          }
          if (rawAction.blockedText !== undefined) {
            act.blockedText = rawAction.blockedText;
          }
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
            if (cond !== undefined) {
              out.requires = cond;
            }
          }
          if (rawItem.blockedText !== undefined) {
            out.blockedText = rawItem.blockedText;
          }
          return out;
        });
        const shopDef: NpcShopDef = { items: shopItems };
        if (rawNpc.shop.sellRate !== undefined) {
          shopDef.sellRate = rawNpc.shop.sellRate;
        }
        npcDef.shop = shopDef;
      }
      if (rawNpc.gifts !== undefined) {
        npcDef.gifts = rawNpc.gifts.map((rawGift, gIdx) => {
          const gPath = formatPath([npcIdx, 'gifts', gIdx], 'npcs');
          const gift: NpcGiftPrefDef = {
            item: rawGift.item,
            delta: rawGift.delta,
          };
          if (rawGift.response !== undefined) {
            gift.response = rawGift.response;
          }
          if (rawGift.effects !== undefined) {
            const effs = normEffects(
              rawGift.effects,
              formatPath(['effects'], gPath),
              col,
            );
            if (effs !== undefined) {
              gift.effects = effs;
            }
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
        npcs,
        seenNpcs,
        npcDef.id,
        npcDef,
        file,
        formatPath([npcIdx, 'id'], 'npcs'),
        errors,
      );
    });
  }

  for (const [file, text] of dialogueEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = dialoguesFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col: RuleCollector = { file, ruleSpecs, errors, ruleRefs, ruleExprs };
    parsed.data.dialogues.forEach((rawDlg, dlgIdx) => {
      const nodes: Record<string, DialogueNodeDef> = {};
      rawDlg.nodes.forEach((rawNode, nodeIdx) => {
        const nodePath = formatPath([dlgIdx, 'nodes', nodeIdx], 'dialogues');
        if (Object.hasOwn(nodes, rawNode.id)) {
          errors.push({
            file,
            path: formatPath(['id'], nodePath),
            message: `对话「${rawDlg.id}」节点 ID「${rawNode.id}」重复`,
            severity: 'error',
          });
          return;
        }
        const choices: DialogueChoiceDef[] = rawNode.choices.map((rawChoice, cIdx) => {
          const cPath = formatPath(['choices', cIdx], nodePath);
          const choice: DialogueChoiceDef = {
            id: rawChoice.id,
            text: rawChoice.text,
          };
          if (rawChoice.visibleIf !== undefined) {
            const cond = normCond(rawChoice.visibleIf, formatPath(['visibleIf'], cPath), col);
            if (cond !== undefined) {
              choice.visibleIf = cond;
            }
          }
          if (rawChoice.requires !== undefined) {
            const cond = normCond(rawChoice.requires, formatPath(['requires'], cPath), col);
            if (cond !== undefined) {
              choice.requires = cond;
            }
          }
          if (rawChoice.blockedText !== undefined) {
            choice.blockedText = rawChoice.blockedText;
          }
          if (rawChoice.effects !== undefined) {
            const effs = normEffects(rawChoice.effects, formatPath(['effects'], cPath), col);
            if (effs !== undefined) {
              choice.effects = effs;
            }
          }
          if (rawChoice.next !== undefined) {
            choice.next = rawChoice.next;
          }
          return choice;
        });

        const node: DialogueNodeDef = {
          id: rawNode.id,
          text: rawNode.text,
          choices,
        };
        if (rawNode.speaker !== undefined) {
          node.speaker = rawNode.speaker;
        }
        if (rawNode.effects !== undefined) {
          const effs = normEffects(rawNode.effects, formatPath(['effects'], nodePath), col);
          if (effs !== undefined) {
            node.effects = effs;
          }
        }
        Object.defineProperty(nodes, node.id, {
          value: node,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      });

      const dlgDef: DialogueDef = {
        id: rawDlg.id,
        start: rawDlg.start,
        nodes,
      };
      const dlgPath = formatPath([dlgIdx], 'dialogues');
      parsedDialogues.push({ file, pathPrefix: dlgPath, data: dlgDef });
      registerUnique(
        dialogues,
        seenDialogues,
        dlgDef.id,
        dlgDef,
        file,
        formatPath(['id'], dlgPath),
        errors,
      );
    });
  }

  for (const [file, text] of eventEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = eventsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col: RuleCollector = { file, ruleSpecs, errors, ruleRefs, ruleExprs };
    parsed.data.events.forEach((rawEvt, evtIdx) => {
      const evtPath = formatPath([evtIdx], 'events');
      const evtDef: WorldEventDef = {
        id: rawEvt.id,
        trigger: rawEvt.trigger,
        effects:
          normEffects(rawEvt.effects, formatPath(['effects'], evtPath), col) ?? [],
      };
      if (rawEvt.once !== undefined) {
        evtDef.once = rawEvt.once;
      }
      if (rawEvt.cond !== undefined) {
        const cond = normCond(rawEvt.cond, formatPath(['cond'], evtPath), col);
        if (cond !== undefined) {
          evtDef.cond = cond;
        }
      }
      parsedEvents.push({ file, pathPrefix: evtPath, data: evtDef });
      registerUnique(
        events,
        seenEvents,
        evtDef.id,
        evtDef,
        file,
        formatPath(['id'], evtPath),
        errors,
      );
    });
  }

  for (const [file, text] of questEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = questsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col: RuleCollector = { file, ruleSpecs, errors, ruleRefs, ruleExprs };
    parsed.data.quests.forEach((rawQuest, qIdx) => {
      const qPath = formatPath([qIdx], 'quests');
      const stages: QuestStageDef[] = rawQuest.stages.map((rawStage, sIdx) => {
        const sPath = formatPath(['stages', sIdx], qPath);
        const stage: QuestStageDef = {
          id: rawStage.id,
          title: rawStage.title,
          description: rawStage.description,
        };
        if (rawStage.objectives !== undefined) {
          const objectives: QuestObjectiveDef[] = [];
          rawStage.objectives.forEach((rawObj, objIdx) => {
            const cond = normCond(
              rawObj.doneIf,
              formatPath(['objectives', objIdx, 'doneIf'], sPath),
              col,
            );
            if (cond !== undefined) {
              objectives.push({ id: rawObj.id, text: rawObj.text, doneIf: cond });
            }
          });
          stage.objectives = objectives;
        }
        if (rawStage.next !== undefined) {
          stage.next = rawStage.next;
        }
        if (rawStage.onComplete !== undefined) {
          const effs = normEffects(
            rawStage.onComplete,
            formatPath(['onComplete'], sPath),
            col,
          );
          if (effs !== undefined) {
            stage.onComplete = effs;
          }
        }
        return stage;
      });

      const questDef: QuestDef = {
        id: rawQuest.id,
        title: rawQuest.title,
        description: rawQuest.description,
        stages,
      };
      if (rawQuest.onComplete !== undefined) {
        const effs = normEffects(
          rawQuest.onComplete,
          formatPath(['onComplete'], qPath),
          col,
        );
        if (effs !== undefined) {
          questDef.onComplete = effs;
        }
      }
      parsedQuests.push({ file, pathPrefix: qPath, data: questDef });
      registerUnique(
        quests,
        seenQuests,
        questDef.id,
        questDef,
        file,
        formatPath(['id'], qPath),
        errors,
      );
    });
  }

  for (const [file, text] of clueEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = cluesFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    parsed.data.clues.forEach((rawClue, cIdx) => {
      const clueDef: ClueDef = {
        id: rawClue.id,
        title: rawClue.title,
        content: rawClue.content,
      };
      if (rawClue.category !== undefined) {
        clueDef.category = rawClue.category;
      }
      registerUnique(
        clues,
        seenClues,
        clueDef.id,
        clueDef,
        file,
        formatPath([cIdx, 'id'], 'clues'),
        errors,
      );
    });
  }

  for (const [file, text] of skillEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = skillsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col: RuleCollector = { file, ruleSpecs, errors, ruleRefs, ruleExprs };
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
      parsedSkills.push({ file, pathPrefix: sPath, data: skillDef });
      registerUnique(
        skills,
        seenSkills,
        skillDef.id,
        skillDef,
        file,
        formatPath(['id'], sPath),
        errors,
      );
    });
  }

  const registries: WorldRegistries = {
    areas,
    rooms,
    items,
    npcs,
    stats,
    slots,
    skills,
    dialogues,
    events,
    quests,
    clues,
    props,
  };

  const crossRefRes = checkCrossRefs({
    manifest,
    maps: parsedMaps,
    items: parsedItems,
    npcs: parsedNpcs,
    skills: parsedSkills,
    dialogues: parsedDialogues,
    events: parsedEvents,
    quests: parsedQuests,
    ruleRefs,
    registries,
  });
  errors.push(...crossRefRes.errors);
  warnings.push(...crossRefRes.warnings);

  const statIds = manifest ? new Set(stats.keys()) : undefined;
  if (manifest && statIds) {
    errors.push(
      ...checkStatFormulas(manifest.file, manifest.data.stats, statIds),
    );
  }
  errors.push(...checkRuleExprs(ruleExprs, statIds));

  if (errors.length > 0 || !manifest) {
    return { ok: false, errors, warnings };
  }

  const bundle: WorldBundle = {
    manifest: manifest.data,
    areas: mapToRecord(areas),
    rooms: mapToRecord(rooms),
    items: mapToRecord(items),
    npcs: mapToRecord(npcs),
  };
  if (skills.size > 0) {
    bundle.skills = mapToRecord(skills);
  }
  if (dialogues.size > 0) {
    bundle.dialogues = mapToRecord(dialogues);
  }
  if (events.size > 0) {
    bundle.events = mapToRecord(events);
  }
  if (quests.size > 0) {
    bundle.quests = mapToRecord(quests);
  }
  if (clues.size > 0) {
    bundle.clues = mapToRecord(clues);
  }

  return { ok: true, bundle, warnings };
}
