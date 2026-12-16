import type {
  Id,
  ModifierDef,
  StatDef,
  WorldBundle,
} from '../content/types';
import { type CompiledExpr, compileExpr, evalExpr } from '../expr';
import type { PlayerState } from '../state/types';

interface BundleStatCache {
  statsSource: readonly StatDef[];
  statsCount: number;
  statsById: Map<Id, StatDef>;
  compiledFormulas: Map<string, CompiledExpr>;
}

interface ModifierTotals {
  add: number;
  mul: number;
}

export interface StatModifierSource {
  sourceKind: 'equipment' | 'skill' | 'realm' | 'status';
  sourceId: Id;
  sourceName: string;
  stat: Id;
  add?: number;
  mul?: number;
}

export interface StatBreakdown {
  baseValue: number;
  finalValue: number;
  bonusValue: number;
  sources: StatModifierSource[];
}

function clampStatValue(value: number, statDef: StatDef): number {
  let out = value;
  if (statDef.min !== undefined && out < statDef.min) {
    out = statDef.min;
  }
  if (statDef.maxValue !== undefined && out > statDef.maxValue) {
    out = statDef.maxValue;
  }
  return out === 0 ? 0 : out;
}

const bundleCache = new WeakMap<WorldBundle, BundleStatCache>();

function buildStatMap(stats: readonly StatDef[]): Map<Id, StatDef> {
  const map = new Map<Id, StatDef>();
  for (const stat of stats) {
    map.set(stat.id, stat);
  }
  return map;
}

function getBundleCache(bundle: WorldBundle): BundleStatCache {
  const stats = bundle.manifest.stats;
  let cache = bundleCache.get(bundle);
  if (!cache) {
    cache = {
      statsSource: stats,
      statsCount: stats.length,
      statsById: buildStatMap(stats),
      compiledFormulas: new Map(),
    };
    bundleCache.set(bundle, cache);
    return cache;
  }

  if (cache.statsSource !== stats || cache.statsCount !== stats.length) {
    cache.statsSource = stats;
    cache.statsCount = stats.length;
    cache.statsById = buildStatMap(stats);
  }

  return cache;
}

function getCompiledExpr(
  cache: BundleStatCache,
  formula: string,
): CompiledExpr {
  let compiled = cache.compiledFormulas.get(formula);
  if (!compiled) {
    compiled = compileExpr(formula);
    cache.compiledFormulas.set(formula, compiled);
  }
  return compiled;
}

function buildModifierTotals(
  bundle: WorldBundle,
  player: PlayerState,
): Map<Id, ModifierTotals> {
  const totals = new Map<Id, ModifierTotals>();
  for (const mod of collectModifiers(bundle, player)) {
    const entry = totals.get(mod.stat);
    if (entry) {
      entry.add += mod.add ?? 0;
      entry.mul += mod.mul ?? 0;
    } else {
      totals.set(mod.stat, {
        add: mod.add ?? 0,
        mul: mod.mul ?? 0,
      });
    }
  }
  return totals;
}

function applyModifiers(
  baseValue: number,
  statId: Id,
  modifierTotals: Map<Id, ModifierTotals>,
): number {
  const mod = modifierTotals.get(statId);
  if (!mod) {
    return baseValue === 0 ? 0 : baseValue;
  }
  const result = (baseValue + mod.add) * (1 + mod.mul);
  return result === 0 ? 0 : result;
}

function formatCyclePath(visiting: Set<string>, nextKey: string): string {
  return [...visiting, nextKey]
    .map((key) =>
      key.startsWith('max:') ? `${key.slice(4)}上限` : key.slice(5),
    )
    .join(' -> ');
}

function evalStatFormula(
  bundle: WorldBundle,
  player: PlayerState,
  formula: string,
  modifierTotals: Map<Id, ModifierTotals>,
  visiting: Set<string>,
): number {
  const cache = getBundleCache(bundle);
  const expr = getCompiledExpr(cache, formula);

  return evalExpr(expr, (path) => {
    // 裸名与 `self.<statId>` 均解析为同一玩家对应属性的最终值
    const targetId = path.startsWith('self.') ? path.slice(5) : path;
    if (!cache.statsById.has(targetId)) {
      return undefined;
    }
    return evalStatInternal(
      bundle,
      player,
      targetId,
      modifierTotals,
      visiting,
    );
  });
}

function evalStatMaxInternal(
  bundle: WorldBundle,
  player: PlayerState,
  statId: Id,
  modifierTotals: Map<Id, ModifierTotals>,
  visiting: Set<string>,
): number {
  const cache = getBundleCache(bundle);
  const statDef = cache.statsById.get(statId);
  if (!statDef) {
    throw new Error(`未知属性 "${statId}"`);
  }
  if (statDef.kind !== 'resource') {
    throw new Error(`属性 "${statId}" 不是资源类型，无法获取上限`);
  }

  const visitKey = `max:${statId}`;
  if (visiting.has(visitKey)) {
    throw new Error(
      `属性公式存在循环依赖：${formatCyclePath(visiting, visitKey)}`,
    );
  }

  visiting.add(visitKey);
  try {
    const rawMax =
      statDef.max !== undefined
        ? evalStatFormula(
            bundle,
            player,
            statDef.max,
            modifierTotals,
            visiting,
          )
        : (statDef.default ?? 0);

    // 针对资源属性 id 的修正器统一作用于其上限；当前值以原始数值保存在 player.stats 中
    return applyModifiers(rawMax, statId, modifierTotals);
  } finally {
    visiting.delete(visitKey);
  }
}

function evalStatInternal(
  bundle: WorldBundle,
  player: PlayerState,
  statId: Id,
  modifierTotals: Map<Id, ModifierTotals>,
  visiting: Set<string>,
): number {
  const cache = getBundleCache(bundle);
  const statDef = cache.statsById.get(statId);
  if (!statDef) {
    throw new Error(`未知属性 "${statId}"`);
  }

  const visitKey = `stat:${statId}`;
  if (visiting.has(visitKey)) {
    throw new Error(
      `属性公式存在循环依赖：${formatCyclePath(visiting, visitKey)}`,
    );
  }

  visiting.add(visitKey);
  try {
    if (statDef.kind === 'base') {
      const raw = Object.hasOwn(player.stats, statId)
        ? player.stats[statId]
        : undefined;
      return clampStatValue(
        applyModifiers(raw ?? statDef.default ?? 0, statId, modifierTotals),
        statDef,
      );
    }

    if (statDef.kind === 'derived') {
      if (statDef.formula === undefined) {
        throw new Error(`派生属性 "${statId}" 缺少公式`);
      }
      const computed = evalStatFormula(
        bundle,
        player,
        statDef.formula,
        modifierTotals,
        visiting,
      );
      return clampStatValue(
        applyModifiers(computed, statId, modifierTotals),
        statDef,
      );
    }

    const max = evalStatMaxInternal(
      bundle,
      player,
      statId,
      modifierTotals,
      visiting,
    );
    const raw = Object.hasOwn(player.stats, statId)
      ? player.stats[statId]
      : undefined;
    const current = raw ?? statDef.default ?? max;
    return clampStatValue(Math.min(current, max), statDef);
  } finally {
    visiting.delete(visitKey);
  }
}

/**
 * 收集玩家当前生效的带来源信息的属性修正器。
 */
export function collectModifierSources(
  bundle: WorldBundle,
  player: PlayerState,
): StatModifierSource[] {
  const sources: StatModifierSource[] = [];
  for (const itemId of Object.values(player.equipment)) {
    if (!itemId || !Object.hasOwn(bundle.items, itemId)) {
      continue;
    }
    const itemDef = bundle.items[itemId];
    if (itemDef) {
      for (const mod of itemDef.modifiers) {
        sources.push({
          sourceKind: 'equipment',
          sourceId: itemDef.id,
          sourceName: itemDef.name,
          stat: mod.stat,
          ...(mod.add !== undefined ? { add: mod.add } : {}),
          ...(mod.mul !== undefined ? { mul: mod.mul } : {}),
        });
      }
    }
  }

  const skillDefs = bundle.skills ?? {};
  for (const skillId of Object.values(player.equippedSkills)) {
    if (!skillId || !Object.hasOwn(skillDefs, skillId)) {
      continue;
    }
    const skillDef = skillDefs[skillId];
    const rec = Object.hasOwn(player.skills, skillId)
      ? player.skills[skillId]
      : undefined;
    if (!skillDef || !rec || !skillDef.modifiers) {
      continue;
    }
    for (const mod of skillDef.modifiers) {
      const tierLevels = Math.max(1, mod.tierLevels ?? 10);
      const tiers = Math.floor(rec.level / tierLevels);
      if (tiers <= 0) {
        continue;
      }
      sources.push({
        sourceKind: 'skill',
        sourceId: skillDef.id,
        sourceName: skillDef.name,
        stat: mod.stat,
        ...(mod.addPerTier !== undefined ? { add: mod.addPerTier * tiers } : {}),
        ...(mod.mulPerTier !== undefined ? { mul: mod.mulPerTier * tiers } : {}),
      });
    }
  }

  const realms = bundle.manifest.progression?.realms;
  if (realms && realms.length > 0) {
    const realmIdx = player.realmId
      ? realms.findIndex((r) => r.id === player.realmId)
      : 0;
    const realmDef = realms[realmIdx >= 0 ? realmIdx : 0];
    if (realmDef?.modifiers) {
      for (const mod of realmDef.modifiers) {
        sources.push({
          sourceKind: 'realm',
          sourceId: realmDef.id,
          sourceName: `境界 · ${realmDef.name}`,
          stat: mod.stat,
          ...(mod.add !== undefined ? { add: mod.add } : {}),
          ...(mod.mul !== undefined ? { mul: mod.mul } : {}),
        });
      }
    }
  }

  const statusDefs = bundle.manifest.statusEffects ?? [];
  if (player.statuses && statusDefs.length > 0) {
    for (const rec of Object.values(player.statuses)) {
      const def = statusDefs.find((s) => s.id === rec.statusId);
      if (!def?.modifiers) {
        continue;
      }
      for (const mod of def.modifiers) {
        sources.push({
          sourceKind: 'status',
          sourceId: def.id,
          sourceName: def.name,
          stat: mod.stat,
          ...(mod.add !== undefined ? { add: mod.add } : {}),
          ...(mod.mul !== undefined ? { mul: mod.mul } : {}),
        });
      }
    }
  }

  return sources;
}

/**
 * 收集玩家当前生效的所有属性修正器（来自已装备物品与已装配技能的阶段加成）。
 */
export function collectModifiers(
  bundle: WorldBundle,
  player: PlayerState,
): ModifierDef[] {
  return collectModifierSources(bundle, player).map((s) => ({
    stat: s.stat,
    ...(s.add !== undefined ? { add: s.add } : {}),
    ...(s.mul !== undefined ? { mul: s.mul } : {}),
  }));
}

/**
 * 计算属性的基础值、最终值、加成总量及各修正器来源拆解。
 */
export function getStatBreakdown(
  bundle: WorldBundle,
  player: PlayerState,
  statId: Id,
): StatBreakdown {
  const cache = getBundleCache(bundle);
  const statDef = cache.statsById.get(statId);
  if (!statDef) {
    throw new Error(`未知属性 "${statId}"`);
  }

  const allSources = collectModifierSources(bundle, player);
  const modifierTotals = buildModifierTotals(bundle, player);
  const finalValue = evalStatInternal(
    bundle,
    player,
    statId,
    modifierTotals,
    new Set(),
  );

  let baseValue: number;
  if (statDef.kind === 'base') {
    const raw = Object.hasOwn(player.stats, statId)
      ? player.stats[statId]
      : undefined;
    baseValue = raw ?? statDef.default ?? 0;
  } else if (statDef.kind === 'derived') {
    baseValue = evalStatFormula(
      bundle,
      player,
      statDef.formula ?? '0',
      modifierTotals,
      new Set([`stat:${statId}`]),
    );
  } else {
    baseValue = finalValue;
  }

  const sources = allSources.filter((s) => s.stat === statId);
  return {
    baseValue: baseValue === 0 ? 0 : baseValue,
    finalValue,
    bonusValue:
      statDef.kind === 'resource'
        ? 0
        : Number((finalValue - baseValue).toFixed(4)),
    sources,
  };
}

/**
 * 计算玩家指定属性的最终值。
 */
export function getStat(
  bundle: WorldBundle,
  player: PlayerState,
  statId: Id,
): number {
  const modifierTotals = buildModifierTotals(bundle, player);
  return evalStatInternal(bundle, player, statId, modifierTotals, new Set());
}

/**
 * 计算玩家指定资源属性的上限值；非资源属性或未知属性将抛出错误。
 */
export function getStatMax(
  bundle: WorldBundle,
  player: PlayerState,
  statId: Id,
): number {
  const modifierTotals = buildModifierTotals(bundle, player);
  return evalStatMaxInternal(bundle, player, statId, modifierTotals, new Set());
}
