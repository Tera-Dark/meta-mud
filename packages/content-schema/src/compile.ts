import type {
  AreaDef,
  ExitDef,
  ItemDef,
  NpcDef,
  RoomDef,
  SlotDef,
  StatDef,
  WorldBundle,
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
import { itemsFileSchema, type AuthorItemsFile } from './schema/items';
import { manifestSchema } from './schema/manifest';
import { mapFileSchema, type AuthorMapFile } from './schema/map';
import { npcsFileSchema } from './schema/npcs';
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

  for (const [file, content] of Object.entries(files)) {
    if (file === 'world.yaml' || file === 'world.yml') {
      manifestEntries.push([file, content]);
    } else if (file.startsWith('maps/')) {
      mapEntries.push([file, content]);
    } else if (file.startsWith('items/')) {
      itemEntries.push([file, content]);
    } else if (file.startsWith('npcs/')) {
      npcEntries.push([file, content]);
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

  const seenAreas = new Map<string, string>();
  const seenRooms = new Map<string, string>();
  const seenItems = new Map<string, string>();
  const seenNpcs = new Map<string, string>();
  const seenStats = new Map<string, string>();
  const seenSlots = new Map<string, string>();

  let manifest: { file: string; data: WorldManifest } | undefined;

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
        manifest = { file: primaryFile, data: parsed.data };
        parsed.data.stats.forEach((stat, idx) => {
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
        parsed.data.equipmentSlots.forEach((slot, idx) => {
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
  const ruleRefs: FileRefCheck[] = [];
  const ruleExprs: FileExprCheck[] = [];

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

    parsed.data.npcs.forEach((npc, npcIdx) => {
      registerUnique(
        npcs,
        seenNpcs,
        npc.id,
        npc,
        file,
        formatPath([npcIdx, 'id'], 'npcs'),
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
  };

  const crossRefRes = checkCrossRefs({
    manifest,
    maps: parsedMaps,
    items: parsedItems,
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

  return { ok: true, bundle, warnings };
}
