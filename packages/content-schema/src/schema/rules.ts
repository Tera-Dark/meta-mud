/**
 * 作者写法规则（供世界创作手册引用）：
 * - 每个条件或效果都是**只有一个键**的映射：`{ 类型: 参数 }`。
 * - 当参数是标量（或非映射简写值）时，自动填入该类型的 `primary` 字段。
 * - 组合条件 `all` / `any` 的值是条件数组；`not` 的值是单个条件。
 * - 分支效果 `if` 的值是 `{ cond, then, else? }`，其中 `cond` 为条件，`then` 与 `else` 为效果数组。
 */

import type { Condition, Effect } from '@mud/engine-core';
import { z } from 'zod';
import { formatPath, zodIssuesToErrors, type WorldError } from '../errors';

export interface RefCheck {
  kind:
    | 'item'
    | 'room'
    | 'stat'
    | 'npc'
    | 'area'
    | 'slot'
    | 'clue'
    | 'quest'
    | 'dialogue'
    | 'prop'
    | 'skill'
    | 'realm'
    | 'appearance'
    | 'status'
    | 'dungeon';
  id: string;
  path: string;
}

export interface RuleSpec {
  primary?: string;
  params: z.ZodType;
  refs?: (p: Record<string, unknown>) => RefCheck[];
}

export interface SchemaPlugin {
  name: string;
  conditions?: Record<string, RuleSpec>;
  effects?: Record<string, RuleSpec>;
}

export interface ExprCheck {
  src: string;
  path: string;
}

export interface NormalizeResult<T> {
  value?: T;
  errors: WorldError[];
  refs: RefCheck[];
  exprs: ExprCheck[];
}

const flagValueSchema = z.union([z.boolean(), z.number(), z.string()]);
const logStyleSchema = z.enum(['normal', 'system', 'say', 'important', 'error']);

export const builtinConditionSpecs: Record<string, RuleSpec> = {
  all: {
    primary: 'conds',
    params: z.strictObject({
      conds: z.array(z.unknown()),
    }),
  },
  any: {
    primary: 'conds',
    params: z.strictObject({
      conds: z.array(z.unknown()),
    }),
  },
  not: {
    primary: 'cond',
    params: z.strictObject({
      cond: z.unknown(),
    }),
  },
  flag: {
    primary: 'flag',
    params: z.strictObject({
      flag: z.string().min(1),
      equals: flagValueSchema.optional(),
    }),
  },
  hasItem: {
    primary: 'item',
    params: z.strictObject({
      item: z.string().min(1),
      count: z.number().int().min(1).default(1),
    }),
    refs: (p) => [{ kind: 'item', id: p.item as string, path: 'item' }],
  },
  stat: {
    params: z.strictObject({
      stat: z.string().min(1),
      gte: z.number().optional(),
      lte: z.number().optional(),
      eq: z.number().optional(),
    }),
    refs: (p) => [{ kind: 'stat', id: p.stat as string, path: 'stat' }],
  },
  hour: {
    primary: 'hours',
    params: z.strictObject({
      hours: z.array(z.number().int().min(0)),
    }),
  },
  chance: {
    primary: 'p',
    params: z.strictObject({
      p: z.number().min(0).max(1),
    }),
  },
  expr: {
    primary: 'expr',
    params: z.strictObject({
      expr: z.string().min(1),
    }),
  },
  inRoom: {
    primary: 'room',
    params: z.strictObject({
      room: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'room', id: p.room as string, path: 'room' }],
  },
  hasClue: {
    primary: 'clue',
    params: z.strictObject({
      clue: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'clue', id: p.clue as string, path: 'clue' }],
  },
  questStatus: {
    params: z.strictObject({
      quest: z.string().min(1),
      status: z.enum(['not_started', 'active', 'completed']),
      stage: z.string().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'quest', id: p.quest as string, path: 'quest' }],
  },
  propState: {
    params: z.strictObject({
      prop: z.string().min(1),
      key: z.string().min(1),
      equals: flagValueSchema.optional(),
    }),
    refs: (p) => [{ kind: 'prop', id: p.prop as string, path: 'prop' }],
  },
  npcAffinity: {
    params: z.strictObject({
      npc: z.string().min(1),
      gte: z.number().optional(),
      lte: z.number().optional(),
    }),
    refs: (p) => [{ kind: 'npc', id: p.npc as string, path: 'npc' }],
  },
  hasSkill: {
    primary: 'skill',
    params: z.strictObject({
      skill: z.string().min(1),
      minLevel: z.number().int().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'skill', id: p.skill as string, path: 'skill' }],
  },
  realmAtLeast: {
    primary: 'realm',
    params: z.strictObject({
      realm: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'realm', id: p.realm as string, path: 'realm' }],
  },
  hasAppearance: {
    primary: 'appearance',
    params: z.strictObject({
      appearance: z.string().min(1),
    }),
    refs: (p) => [
      { kind: 'appearance', id: p.appearance as string, path: 'appearance' },
    ],
  },
  afterlife: {
    params: z.strictObject({
      minDeaths: z.number().int().min(0).optional(),
      minReincarnations: z.number().int().min(1).optional(),
    }),
  },
  hasStatus: {
    primary: 'status',
    params: z.strictObject({
      status: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'status', id: p.status as string, path: 'status' }],
  },
  hasEquipped: {
    primary: 'item',
    params: z.strictObject({
      item: z.string().min(1).optional(),
      slot: z.string().min(1).optional(),
    }),
    refs: (p) => {
      const list: RefCheck[] = [];
      if (typeof p.item === 'string') {
        list.push({ kind: 'item', id: p.item, path: 'item' });
      }
      if (typeof p.slot === 'string') {
        list.push({ kind: 'slot', id: p.slot, path: 'slot' });
      }
      return list;
    },
  },
  dungeonCleared: {
    primary: 'dungeon',
    params: z.strictObject({
      dungeon: z.string().min(1),
      minClears: z.number().int().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'dungeon', id: p.dungeon as string, path: 'dungeon' }],
  },
};

export const builtinEffectSpecs: Record<string, RuleSpec> = {
  text: {
    primary: 'text',
    params: z.strictObject({
      text: z.string(),
      style: logStyleSchema.optional(),
    }),
  },
  setFlag: {
    primary: 'flag',
    params: z.strictObject({
      flag: z.string().min(1),
      value: flagValueSchema.default(true),
    }),
  },
  giveItem: {
    primary: 'item',
    params: z.strictObject({
      item: z.string().min(1),
      count: z.number().int().min(1).default(1),
    }),
    refs: (p) => [{ kind: 'item', id: p.item as string, path: 'item' }],
  },
  takeItem: {
    primary: 'item',
    params: z.strictObject({
      item: z.string().min(1),
      count: z.number().int().min(1).default(1),
    }),
    refs: (p) => [{ kind: 'item', id: p.item as string, path: 'item' }],
  },
  addStat: {
    params: z.strictObject({
      stat: z.string().min(1),
      amount: z.number(),
    }),
    refs: (p) => [{ kind: 'stat', id: p.stat as string, path: 'stat' }],
  },
  setStat: {
    params: z.strictObject({
      stat: z.string().min(1),
      value: z.number(),
    }),
    refs: (p) => [{ kind: 'stat', id: p.stat as string, path: 'stat' }],
  },
  moveTo: {
    primary: 'room',
    params: z.strictObject({
      room: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'room', id: p.room as string, path: 'room' }],
  },
  if: {
    params: z.strictObject({
      cond: z.unknown(),
      then: z.array(z.unknown()),
      else: z.array(z.unknown()).optional(),
    }),
  },
  addClue: {
    primary: 'clue',
    params: z.strictObject({
      clue: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'clue', id: p.clue as string, path: 'clue' }],
  },
  startQuest: {
    primary: 'quest',
    params: z.strictObject({
      quest: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'quest', id: p.quest as string, path: 'quest' }],
  },
  advanceQuest: {
    primary: 'quest',
    params: z.strictObject({
      quest: z.string().min(1),
      stage: z.string().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'quest', id: p.quest as string, path: 'quest' }],
  },
  completeQuest: {
    primary: 'quest',
    params: z.strictObject({
      quest: z.string().min(1),
    }),
    refs: (p) => [{ kind: 'quest', id: p.quest as string, path: 'quest' }],
  },
  startDialogue: {
    primary: 'dialogue',
    params: z.strictObject({
      dialogue: z.string().min(1),
      node: z.string().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'dialogue', id: p.dialogue as string, path: 'dialogue' }],
  },
  setPropState: {
    params: z.strictObject({
      prop: z.string().min(1),
      key: z.string().min(1),
      value: flagValueSchema,
    }),
    refs: (p) => [{ kind: 'prop', id: p.prop as string, path: 'prop' }],
  },
  incPropState: {
    params: z.strictObject({
      prop: z.string().min(1),
      key: z.string().min(1),
      delta: z.number().finite().optional(),
    }),
    refs: (p) => [{ kind: 'prop', id: p.prop as string, path: 'prop' }],
  },
  randomBranch: {
    primary: 'branches',
    params: z.strictObject({
      branches: z
        .array(
          z.strictObject({
            weight: z.number().positive().optional(),
            effects: z.array(z.unknown()),
          }),
        )
        .min(1),
    }),
  },
  waitHours: {
    primary: 'hours',
    params: z.strictObject({
      hours: z.number().positive(),
    }),
  },
  addAffinity: {
    params: z.strictObject({
      npc: z.string().min(1),
      amount: z.number().finite(),
    }),
    refs: (p) => [{ kind: 'npc', id: p.npc as string, path: 'npc' }],
  },
  learnSkill: {
    primary: 'skill',
    params: z.strictObject({
      skill: z.string().min(1),
      level: z.number().int().min(1).optional(),
      equip: z.boolean().optional(),
    }),
    refs: (p) => [{ kind: 'skill', id: p.skill as string, path: 'skill' }],
  },
  addSkillXp: {
    params: z.strictObject({
      skill: z.string().min(1),
      amount: z.number().finite(),
    }),
    refs: (p) => [{ kind: 'skill', id: p.skill as string, path: 'skill' }],
  },
  startCombat: {
    primary: 'npc',
    params: z.strictObject({
      npc: z.string().min(1),
      mode: z.enum(['spar', 'real']).optional(),
    }),
    refs: (p) => [{ kind: 'npc', id: p.npc as string, path: 'npc' }],
  },
  unlockAppearance: {
    primary: 'appearance',
    params: z.strictObject({
      appearance: z.string().min(1),
    }),
    refs: (p) => [
      { kind: 'appearance', id: p.appearance as string, path: 'appearance' },
    ],
  },
  advanceRealm: {
    primary: 'realm',
    params: z.strictObject({
      realm: z.string().min(1).optional(),
    }),
    refs: (p) =>
      typeof p.realm === 'string'
        ? [{ kind: 'realm', id: p.realm, path: 'realm' }]
        : [],
  },
  expandInventory: {
    primary: 'amount',
    params: z.strictObject({
      amount: z.number().int().min(1),
      message: z.string().min(1).optional(),
    }),
  },
  applyStatus: {
    primary: 'status',
    params: z.strictObject({
      status: z.string().min(1),
      durationTicks: z.number().int().min(1).optional(),
      message: z.string().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'status', id: p.status as string, path: 'status' }],
  },
  clearStatus: {
    primary: 'status',
    params: z.strictObject({
      status: z.string().min(1),
      message: z.string().min(1).optional(),
    }),
    refs: (p) => [{ kind: 'status', id: p.status as string, path: 'status' }],
  },
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripUndefinedValues(
  obj: Record<string, unknown>,
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return clean;
}

function lookupSpec(
  specs: Record<string, RuleSpec>,
  type: string,
): RuleSpec | undefined {
  return Object.hasOwn(specs, type) ? specs[type] : undefined;
}

function parseSingleEntry(
  raw: unknown,
  file: string,
  path: string,
  specs: Record<string, RuleSpec>,
  kindLabel: '条件' | '效果',
):
  | { type: string; rawVal: unknown; spec: RuleSpec }
  | { error: WorldError } {
  if (!isPlainObject(raw)) {
    return {
      error: {
        file,
        path,
        message: `${kindLabel}必须是一个映射对象`,
        severity: 'error',
      },
    };
  }
  const keys = Object.keys(raw);
  if (keys.length === 0) {
    return {
      error: {
        file,
        path,
        message: `${kindLabel}不能为空对象`,
        severity: 'error',
      },
    };
  }
  if (keys.length > 1) {
    return {
      error: {
        file,
        path,
        message: `每个${kindLabel}只能写一个类型`,
        severity: 'error',
      },
    };
  }
  const type = keys[0]!;
  const spec = lookupSpec(specs, type);
  if (!spec) {
    return {
      error: {
        file,
        path,
        message: `未知的${kindLabel}类型「${type}」`,
        severity: 'error',
      },
    };
  }
  return { type, rawVal: raw[type], spec };
}

function parseSpecParams(
  spec: RuleSpec,
  rawVal: unknown,
  file: string,
  rulePath: string,
  forceWrapPrimary = false,
): { params?: Record<string, unknown>; wrapped: boolean; errors: WorldError[] } {
  const wrapped = Boolean(
    spec.primary && (forceWrapPrimary || !isPlainObject(rawVal)),
  );
  const candidate =
    wrapped && spec.primary ? { [spec.primary]: rawVal } : rawVal;
  const parsed = spec.params.safeParse(candidate);
  if (!parsed.success) {
    const adjustedIssues = parsed.error.issues.map((issue) => ({
      path:
        wrapped && spec.primary && issue.path[0] === spec.primary
          ? issue.path.slice(1)
          : issue.path,
      message: issue.message,
    }));
    return {
      wrapped,
      errors: zodIssuesToErrors(file, adjustedIssues, rulePath),
    };
  }
  const data = isPlainObject(parsed.data)
    ? stripUndefinedValues(parsed.data)
    : {};
  return { params: data, wrapped, errors: [] };
}

function collectSpecRefs(
  spec: RuleSpec,
  params: Record<string, unknown>,
  wrapped: boolean,
  rulePath: string,
): RefCheck[] {
  if (!spec.refs) {
    return [];
  }
  return spec.refs(params).map((ref) => {
    let refPath = rulePath;
    if (ref.path && !(wrapped && spec.primary === ref.path)) {
      refPath = formatPath([ref.path], rulePath);
    }
    return {
      kind: ref.kind,
      id: ref.id,
      path: refPath,
    };
  });
}

/**
 * 将插件条件与效果规格合并到内置规则表中。
 */
export function mergeRuleSpecs(plugins: readonly SchemaPlugin[] = []): {
  conditions: Record<string, RuleSpec>;
  effects: Record<string, RuleSpec>;
} {
  const conditions: Record<string, RuleSpec> = { ...builtinConditionSpecs };
  const effects: Record<string, RuleSpec> = { ...builtinEffectSpecs };
  for (const plugin of plugins) {
    if (plugin.conditions) {
      for (const [key, spec] of Object.entries(plugin.conditions)) {
        conditions[key] = spec;
      }
    }
    if (plugin.effects) {
      for (const [key, spec] of Object.entries(plugin.effects)) {
        effects[key] = spec;
      }
    }
  }
  return { conditions, effects };
}

/**
 * 规范化单个作者形态条件，同时收集跨引用与待校验表达式。
 */
export function normalizeCondition(
  raw: unknown,
  file: string,
  path: string,
  specs: Record<string, RuleSpec> = builtinConditionSpecs,
): NormalizeResult<Condition> {
  const entry = parseSingleEntry(raw, file, path, specs, '条件');
  if ('error' in entry) {
    return { errors: [entry.error], refs: [], exprs: [] };
  }

  const { type, rawVal, spec } = entry;
  const rulePath = formatPath([type], path);

  if (type === 'all' || type === 'any') {
    const parsed = parseSpecParams(spec, rawVal, file, rulePath, false);
    if (parsed.errors.length > 0 || !parsed.params) {
      return { errors: parsed.errors, refs: [], exprs: [] };
    }
    const items = parsed.params.conds as unknown[];
    const listBasePath = parsed.wrapped
      ? rulePath
      : formatPath(['conds'], rulePath);
    const errors: WorldError[] = [];
    const refs: RefCheck[] = [];
    const exprs: ExprCheck[] = [];
    const conds: Condition[] = [];

    items.forEach((item, index) => {
      const child = normalizeCondition(
        item,
        file,
        formatPath([index], listBasePath),
        specs,
      );
      errors.push(...child.errors);
      refs.push(...child.refs);
      exprs.push(...child.exprs);
      if (child.value) {
        conds.push(child.value);
      }
    });

    if (errors.length > 0) {
      return { errors, refs, exprs };
    }
    return { value: { type, conds }, errors, refs, exprs };
  }

  if (type === 'not') {
    const parsed = parseSpecParams(spec, rawVal, file, rulePath, true);
    if (parsed.errors.length > 0 || !parsed.params) {
      return { errors: parsed.errors, refs: [], exprs: [] };
    }
    const child = normalizeCondition(parsed.params.cond, file, rulePath, specs);
    if (child.errors.length > 0 || !child.value) {
      return {
        errors: child.errors,
        refs: child.refs,
        exprs: child.exprs,
      };
    }
    return {
      value: { type: 'not', cond: child.value },
      errors: [],
      refs: child.refs,
      exprs: child.exprs,
    };
  }

  const parsed = parseSpecParams(spec, rawVal, file, rulePath, false);
  if (parsed.errors.length > 0 || !parsed.params) {
    return { errors: parsed.errors, refs: [], exprs: [] };
  }

  const refs = collectSpecRefs(spec, parsed.params, parsed.wrapped, rulePath);
  const exprs: ExprCheck[] = [];
  if (type === 'expr' && typeof parsed.params.expr === 'string') {
    exprs.push({ src: parsed.params.expr, path });
  }

  return {
    value: { type, ...parsed.params },
    errors: [],
    refs,
    exprs,
  };
}

function normalizeSingleEffect(
  raw: unknown,
  file: string,
  path: string,
  effectSpecs: Record<string, RuleSpec>,
  conditionSpecs: Record<string, RuleSpec>,
): NormalizeResult<Effect> {
  const entry = parseSingleEntry(raw, file, path, effectSpecs, '效果');
  if ('error' in entry) {
    return { errors: [entry.error], refs: [], exprs: [] };
  }

  const { type, rawVal, spec } = entry;
  const rulePath = formatPath([type], path);

  if (type === 'if') {
    const parsed = parseSpecParams(spec, rawVal, file, rulePath, false);
    if (parsed.errors.length > 0 || !parsed.params) {
      return { errors: parsed.errors, refs: [], exprs: [] };
    }
    const condRes = normalizeCondition(
      parsed.params.cond,
      file,
      formatPath(['cond'], rulePath),
      conditionSpecs,
    );
    const thenRes = normalizeEffects(
      parsed.params.then,
      file,
      formatPath(['then'], rulePath),
      effectSpecs,
      conditionSpecs,
    );
    const elseRes =
      parsed.params.else !== undefined
        ? normalizeEffects(
            parsed.params.else,
            file,
            formatPath(['else'], rulePath),
            effectSpecs,
            conditionSpecs,
          )
        : undefined;

    const errors = [
      ...condRes.errors,
      ...thenRes.errors,
      ...(elseRes ? elseRes.errors : []),
    ];
    const refs = [
      ...condRes.refs,
      ...thenRes.refs,
      ...(elseRes ? elseRes.refs : []),
    ];
    const exprs = [
      ...condRes.exprs,
      ...thenRes.exprs,
      ...(elseRes ? elseRes.exprs : []),
    ];

    if (errors.length > 0 || !condRes.value || !thenRes.value) {
      return { errors, refs, exprs };
    }

    const value: Effect = {
      type: 'if',
      cond: condRes.value,
      then: thenRes.value,
    };
    if (elseRes?.value !== undefined) {
      value.else = elseRes.value;
    }
    return { value, errors, refs, exprs };
  }

  if (type === 'randomBranch') {
    const parsed = parseSpecParams(spec, rawVal, file, rulePath, false);
    if (parsed.errors.length > 0 || !parsed.params) {
      return { errors: parsed.errors, refs: [], exprs: [] };
    }
    const rawBranches = parsed.params.branches as Array<{
      weight?: number;
      effects: unknown[];
    }>;
    const branchesBasePath = parsed.wrapped
      ? rulePath
      : formatPath(['branches'], rulePath);
    const errors: WorldError[] = [];
    const refs: RefCheck[] = [];
    const exprs: ExprCheck[] = [];
    const branches: Array<{ weight?: number; effects: Effect[] }> = [];

    rawBranches.forEach((rawBranch, branchIdx) => {
      const branchPath = formatPath([branchIdx, 'effects'], branchesBasePath);
      const effRes = normalizeEffects(
        rawBranch.effects,
        file,
        branchPath,
        effectSpecs,
        conditionSpecs,
      );
      errors.push(...effRes.errors);
      refs.push(...effRes.refs);
      exprs.push(...effRes.exprs);
      if (effRes.value) {
        const entry: { weight?: number; effects: Effect[] } = {
          effects: effRes.value,
        };
        if (rawBranch.weight !== undefined) {
          entry.weight = rawBranch.weight;
        }
        branches.push(entry);
      }
    });

    if (errors.length > 0) {
      return { errors, refs, exprs };
    }
    return {
      value: { type: 'randomBranch', branches },
      errors,
      refs,
      exprs,
    };
  }

  const parsed = parseSpecParams(spec, rawVal, file, rulePath, false);
  if (parsed.errors.length > 0 || !parsed.params) {
    return { errors: parsed.errors, refs: [], exprs: [] };
  }

  const refs = collectSpecRefs(spec, parsed.params, parsed.wrapped, rulePath);
  return {
    value: { type, ...parsed.params },
    errors: [],
    refs,
    exprs: [],
  };
}

/**
 * 规范化作者形态效果列表，同时收集跨引用与待校验表达式。
 */
export function normalizeEffects(
  raw: unknown,
  file: string,
  path: string,
  effectSpecs: Record<string, RuleSpec> = builtinEffectSpecs,
  conditionSpecs: Record<string, RuleSpec> = builtinConditionSpecs,
): NormalizeResult<Effect[]> {
  if (!Array.isArray(raw)) {
    return {
      errors: [
        {
          file,
          path,
          message: '效果列表必须是数组',
          severity: 'error',
        },
      ],
      refs: [],
      exprs: [],
    };
  }

  const errors: WorldError[] = [];
  const refs: RefCheck[] = [];
  const exprs: ExprCheck[] = [];
  const effects: Effect[] = [];

  raw.forEach((item, index) => {
    const child = normalizeSingleEffect(
      item,
      file,
      formatPath([index], path),
      effectSpecs,
      conditionSpecs,
    );
    errors.push(...child.errors);
    refs.push(...child.refs);
    exprs.push(...child.exprs);
    if (child.value) {
      effects.push(child.value);
    }
  });

  if (errors.length > 0) {
    return { errors, refs, exprs };
  }
  return { value: effects, errors, refs, exprs };
}
