import type { WorldBundle } from '@mud/engine-core';
import { checkRuleExprs, checkStatFormulas } from './checks/formulas';
import { checkCrossRefs, type WorldRegistries } from './checks/refs';
import type { WorldFiles } from './files';
import { mergeRuleSpecs } from './schema/rules';
import { compileManifestEntries } from './compile/compileManifest';
import {
  compileClueEntries,
  compileDialogueEntries,
  compileEventEntries,
  compileQuestEntries,
} from './compile/compileNarrative';
import {
  compileItemEntries,
  compileMapEntries,
  compileNpcEntries,
  compileSkillEntries,
} from './compile/compileWorldEntities';
import {
  type CompileContext,
  type CompileOptions,
  type CompileResult,
  mapToRecord,
} from './compile/helpers';

export type { CompileOptions, CompileResult };

/**
 * 将世界包原始 YAML 文件集合解析、规范化并交叉校验为可运行的 `WorldBundle`。
 */
export function compileWorld(
  files: WorldFiles,
  opts?: CompileOptions,
): CompileResult {
  const ctx: CompileContext = {
    ruleSpecs: mergeRuleSpecs(opts?.plugins),
    errors: [],
    warnings: [],
    ruleRefs: [],
    ruleExprs: [],
    areas: new Map(),
    rooms: new Map(),
    items: new Map(),
    npcs: new Map(),
    stats: new Map(),
    slots: new Map(),
    props: new Map(),
    skills: new Map(),
    dialogues: new Map(),
    events: new Map(),
    quests: new Map(),
    clues: new Map(),
    seenAreas: new Map(),
    seenRooms: new Map(),
    seenItems: new Map(),
    seenNpcs: new Map(),
    seenStats: new Map(),
    seenSlots: new Map(),
    seenProps: new Map(),
    seenSkills: new Map(),
    seenDialogues: new Map(),
    seenEvents: new Map(),
    seenQuests: new Map(),
    seenClues: new Map(),
    parsedMaps: [],
    parsedItems: [],
    parsedNpcs: [],
    parsedSkills: [],
    parsedDialogues: [],
    parsedEvents: [],
    parsedQuests: [],
  };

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
      ctx.warnings.push({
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

  const manifest = compileManifestEntries(manifestEntries, ctx);
  compileMapEntries(mapEntries, ctx);
  compileItemEntries(itemEntries, ctx);
  compileNpcEntries(npcEntries, ctx);
  compileDialogueEntries(dialogueEntries, ctx);
  compileEventEntries(eventEntries, ctx);
  compileQuestEntries(questEntries, ctx);
  compileClueEntries(clueEntries, ctx);
  compileSkillEntries(skillEntries, ctx);

  const registries: WorldRegistries = {
    areas: ctx.areas,
    rooms: ctx.rooms,
    items: ctx.items,
    npcs: ctx.npcs,
    stats: ctx.stats,
    slots: ctx.slots,
    skills: ctx.skills,
    dialogues: ctx.dialogues,
    events: ctx.events,
    quests: ctx.quests,
    clues: ctx.clues,
    props: ctx.props,
  };

  const crossRefRes = checkCrossRefs({
    manifest,
    maps: ctx.parsedMaps,
    items: ctx.parsedItems,
    npcs: ctx.parsedNpcs,
    skills: ctx.parsedSkills,
    dialogues: ctx.parsedDialogues,
    events: ctx.parsedEvents,
    quests: ctx.parsedQuests,
    ruleRefs: ctx.ruleRefs,
    registries,
  });
  ctx.errors.push(...crossRefRes.errors);
  ctx.warnings.push(...crossRefRes.warnings);

  const statIds = manifest ? new Set(ctx.stats.keys()) : undefined;
  if (manifest && statIds) {
    ctx.errors.push(
      ...checkStatFormulas(manifest.file, manifest.data.stats, statIds),
    );
  }
  ctx.errors.push(...checkRuleExprs(ctx.ruleExprs, statIds));

  if (ctx.errors.length > 0 || !manifest) {
    return { ok: false, errors: ctx.errors, warnings: ctx.warnings };
  }

  const bundle: WorldBundle = {
    manifest: manifest.data,
    areas: mapToRecord(ctx.areas),
    rooms: mapToRecord(ctx.rooms),
    items: mapToRecord(ctx.items),
    npcs: mapToRecord(ctx.npcs),
  };
  if (ctx.skills.size > 0) bundle.skills = mapToRecord(ctx.skills);
  if (ctx.dialogues.size > 0) bundle.dialogues = mapToRecord(ctx.dialogues);
  if (ctx.events.size > 0) bundle.events = mapToRecord(ctx.events);
  if (ctx.quests.size > 0) bundle.quests = mapToRecord(ctx.quests);
  if (ctx.clues.size > 0) bundle.clues = mapToRecord(ctx.clues);

  return { ok: true, bundle, warnings: ctx.warnings };
}
