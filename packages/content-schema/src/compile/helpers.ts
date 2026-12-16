import type {
  AreaDef,
  ClueDef,
  Condition,
  DialogueDef,
  Effect,
  ExitDef,
  ItemDef,
  NpcDef,
  PropActionDef,
  PropDef,
  PropPuzzleDef,
  QuestDef,
  RoomDef,
  SkillDef,
  SkillMoveDef,
  SlotDef,
  StatDef,
  UseItemReactionDef,
  WorldBundle,
  WorldEventDef,
} from '@mud/engine-core';
import type { FileExprCheck } from '../checks/formulas';
import type { FileRefCheck } from '../checks/refs';
import { formatPath, type WorldError } from '../errors';
import type { AuthorItemsFile } from '../schema/items';
import type {
  AuthorMapFile,
  AuthorProp,
  AuthorUseItemReaction,
} from '../schema/map';
import type { AuthorNpcsFile } from '../schema/npcs';
import {
  normalizeCondition,
  normalizeEffects,
  type RuleSpec,
  type SchemaPlugin,
} from '../schema/rules';
import type { AuthorSkillMove } from '../schema/skills';

export type CompileResult =
  | { ok: true; bundle: WorldBundle; warnings: WorldError[] }
  | { ok: false; errors: WorldError[]; warnings: WorldError[] };

export interface CompileOptions {
  plugins?: SchemaPlugin[];
}

export interface RuleCollector {
  file: string;
  ruleSpecs: {
    conditions: Record<string, RuleSpec>;
    effects: Record<string, RuleSpec>;
  };
  errors: WorldError[];
  ruleRefs: FileRefCheck[];
  ruleExprs: FileExprCheck[];
}

export interface CompileContext {
  ruleSpecs: {
    conditions: Record<string, RuleSpec>;
    effects: Record<string, RuleSpec>;
  };
  errors: WorldError[];
  warnings: WorldError[];
  ruleRefs: FileRefCheck[];
  ruleExprs: FileExprCheck[];
  areas: Map<string, AreaDef>;
  rooms: Map<string, RoomDef>;
  items: Map<string, ItemDef>;
  npcs: Map<string, NpcDef>;
  stats: Map<string, StatDef>;
  slots: Map<string, SlotDef>;
  props: Map<string, PropDef>;
  skills: Map<string, SkillDef>;
  dialogues: Map<string, DialogueDef>;
  events: Map<string, WorldEventDef>;
  quests: Map<string, QuestDef>;
  clues: Map<string, ClueDef>;
  seenAreas: Map<string, string>;
  seenRooms: Map<string, string>;
  seenItems: Map<string, string>;
  seenNpcs: Map<string, string>;
  seenStats: Map<string, string>;
  seenSlots: Map<string, string>;
  seenProps: Map<string, string>;
  seenSkills: Map<string, string>;
  seenDialogues: Map<string, string>;
  seenEvents: Map<string, string>;
  seenQuests: Map<string, string>;
  seenClues: Map<string, string>;
  parsedMaps: Array<{ file: string; data: AuthorMapFile }>;
  parsedItems: Array<{ file: string; data: AuthorItemsFile }>;
  parsedNpcs: Array<{ file: string; data: AuthorNpcsFile }>;
  parsedSkills: Array<{ file: string; pathPrefix: string; data: SkillDef }>;
  parsedDialogues: Array<{ file: string; pathPrefix: string; data: DialogueDef }>;
  parsedEvents: Array<{ file: string; pathPrefix: string; data: WorldEventDef }>;
  parsedQuests: Array<{ file: string; pathPrefix: string; data: QuestDef }>;
}

export function createRuleCollector(
  file: string,
  ctx: Pick<CompileContext, 'ruleSpecs' | 'errors' | 'ruleRefs' | 'ruleExprs'>,
): RuleCollector {
  return {
    file,
    ruleSpecs: ctx.ruleSpecs,
    errors: ctx.errors,
    ruleRefs: ctx.ruleRefs,
    ruleExprs: ctx.ruleExprs,
  };
}

export function mapToRecord<T>(map: ReadonlyMap<string, T>): Record<string, T> {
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

export function registerUnique<T>(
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

export function collectNormalizeDiagnostics<T>(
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

export function normCond(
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

export function normEffects(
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

export function normalizeExit(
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

export function normalizeUseItemList(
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

export function normalizeProp(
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

export function normalizeSkillMoves(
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
    if (raw.interruptThreshold !== undefined) {
      out.interruptThreshold = raw.interruptThreshold;
    }
    if (raw.interruptBonus !== undefined) {
      out.interruptBonus = raw.interruptBonus;
    }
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
