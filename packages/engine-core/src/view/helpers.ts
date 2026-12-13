import type { Condition, Id, ModifierDef, WorldBundle } from '../content/types';
import type { RngHolder } from '../rng';
import { builtinConditions, createConditionChecker } from '../rules/conditions';
import type { GameState } from '../state/types';

export interface StatModifierView {
  stat: Id;
  statName: string;
  add?: number;
  mul?: number;
}

export interface RarityView {
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
}

/**
 * 解析物品稀有度标识及世界清单里定义的名称与颜色。
 */
export function resolveRarityView(
  bundle: WorldBundle,
  rarity?: string,
): RarityView {
  const key = rarity ?? 'common';
  const rarities = bundle.manifest.rarities;
  const def =
    rarities && Object.hasOwn(rarities, key) ? rarities[key] : undefined;
  const view: RarityView = { rarity: key };
  if (def) {
    view.rarityName = def.name;
    if (def.color !== undefined) {
      view.rarityColor = def.color;
    }
  }
  return view;
}

interface ConditionCheckSource {
  checkCondition?: (c: Condition, playerId: Id, rng?: RngHolder) => boolean;
}

/**
 * 创建无副作用的条件检查器：当输入包含 Engine.checkCondition 时保留插件支持，
 * 同时通过临时 RNG 副本保证不会推进真实 state.rng。
 */
export function createReadonlyChecker(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): (c: Condition) => boolean {
  const throwawayRng: RngHolder = { rng: src.state.rng };
  const checkSource = src as ConditionCheckSource;
  if (typeof checkSource.checkCondition === 'function') {
    return (c: Condition) =>
      checkSource.checkCondition!(c, playerId, throwawayRng);
  }
  return createConditionChecker(builtinConditions, {
    bundle: src.bundle,
    state: src.state,
    playerId,
    rng: throwawayRng,
  });
}

/**
 * 将属性修正器列表解析为附带属性中文显示名的视图结构。
 */
export function resolveModifierViews(
  bundle: WorldBundle,
  modifiers: readonly ModifierDef[],
): StatModifierView[] {
  const statNames = new Map(bundle.manifest.stats.map((s) => [s.id, s.name]));
  return modifiers.map((mod) => {
    const view: StatModifierView = {
      stat: mod.stat,
      statName: statNames.get(mod.stat) ?? mod.stat,
    };
    if (mod.add !== undefined) {
      view.add = mod.add;
    }
    if (mod.mul !== undefined) {
      view.mul = mod.mul;
    }
    return view;
  });
}
