import type {
  AppearanceDef,
  Condition,
  Id,
  RealmTierDef,
  WorldBundle,
} from '../content/types';
import type { EffectContext } from '../engine/context';
import { requirePlayer } from '../engine/events';
import type { GameState, PlayerState } from '../state/types';
import { getStat, getStatMax } from './stats';

export interface RealmRequirementCheck {
  text: string;
  met: boolean;
}

export interface RealmCostCheck {
  statId: Id;
  statName: string;
  amount: number;
  current: number;
  met: boolean;
}

export interface BreakthroughEvaluation {
  current?: RealmTierDef;
  next?: RealmTierDef;
  index: number;
  total: number;
  canBreakthrough: boolean;
  checks: RealmRequirementCheck[];
  costs: RealmCostCheck[];
}

export function resolveInitialRealmId(bundle: WorldBundle): Id | undefined {
  const realms = bundle.manifest.progression?.realms;
  if (!realms || realms.length === 0) {
    return undefined;
  }
  return realms[0]!.id;
}

export function getRealmIndex(bundle: WorldBundle, realmId?: Id): number {
  const realms = bundle.manifest.progression?.realms;
  if (!realms || realms.length === 0) {
    return -1;
  }
  if (!realmId) {
    return 0;
  }
  const idx = realms.findIndex((r) => r.id === realmId);
  return idx >= 0 ? idx : 0;
}

export function getCurrentRealmDef(
  bundle: WorldBundle,
  player: Pick<PlayerState, 'realmId'>,
): RealmTierDef | undefined {
  const realms = bundle.manifest.progression?.realms;
  if (!realms || realms.length === 0) {
    return undefined;
  }
  const idx = getRealmIndex(bundle, player.realmId);
  return realms[idx >= 0 ? idx : 0];
}

export function getNextRealmDef(
  bundle: WorldBundle,
  player: Pick<PlayerState, 'realmId'>,
): RealmTierDef | undefined {
  const realms = bundle.manifest.progression?.realms;
  if (!realms || realms.length === 0) {
    return undefined;
  }
  const idx = getRealmIndex(bundle, player.realmId);
  return idx + 1 < realms.length ? realms[idx + 1] : undefined;
}

export function describeConditionHint(
  bundle: WorldBundle,
  cond: Condition,
): string {
  switch (cond.type) {
    case 'stat': {
      const statId = typeof cond.stat === 'string' ? cond.stat : '';
      const name =
        bundle.manifest.stats.find((s) => s.id === statId)?.name ?? statId;
      if (typeof cond.gte === 'number') {
        return `${name}达到 ${cond.gte}`;
      }
      if (typeof cond.eq === 'number') {
        return `${name}等于 ${cond.eq}`;
      }
      if (typeof cond.lte === 'number') {
        return `${name}不超过 ${cond.lte}`;
      }
      return `${name}满足条件`;
    }
    case 'questStatus': {
      const qId = typeof cond.quest === 'string' ? cond.quest : '';
      const title = bundle.quests?.[qId]?.title ?? qId;
      const status = typeof cond.status === 'string' ? cond.status : 'completed';
      return status === 'completed'
        ? `完成经历「${title}」`
        : `进行经历「${title}」`;
    }
    case 'hasSkill': {
      const sId = typeof cond.skill === 'string' ? cond.skill : '';
      const name = bundle.skills?.[sId]?.name ?? sId;
      const lvl = typeof cond.minLevel === 'number' ? cond.minLevel : 1;
      return `「${name}」修至第 ${lvl} 重`;
    }
    case 'hasItem': {
      const iId = typeof cond.item === 'string' ? cond.item : '';
      const name = bundle.items[iId]?.name ?? iId;
      return `持有「${name}」`;
    }
    case 'hasClue': {
      const cId = typeof cond.clue === 'string' ? cond.clue : '';
      const title = bundle.clues?.[cId]?.title ?? cId;
      return `获取线索「${title}」`;
    }
    case 'realmAtLeast': {
      const rId = typeof cond.realm === 'string' ? cond.realm : '';
      const rName =
        bundle.manifest.progression?.realms.find((r) => r.id === rId)?.name ??
        rId;
      return `境界达到「${rName}」`;
    }
    case 'flag': {
      const f = typeof cond.flag === 'string' ? cond.flag : '';
      return `达成历练印记「${f}」`;
    }
    default:
      return '达成指定前置历程';
  }
}

export function evaluateBreakthrough(
  bundle: WorldBundle,
  state: GameState,
  playerId: Id,
  check: (c: Condition) => boolean,
): BreakthroughEvaluation {
  const realms = bundle.manifest.progression?.realms ?? [];
  const player = requirePlayer(state, playerId);
  if (realms.length === 0) {
    return {
      index: -1,
      total: 0,
      canBreakthrough: false,
      checks: [],
      costs: [],
    };
  }

  const index = getRealmIndex(bundle, player.realmId);
  const current = realms[index]!;
  const next = index + 1 < realms.length ? realms[index + 1] : undefined;
  if (!next) {
    return {
      current,
      index,
      total: realms.length,
      canBreakthrough: false,
      checks: [],
      costs: [],
    };
  }

  const checks: RealmRequirementCheck[] = (next.requirements ?? []).map(
    (cond, i) => ({
      text: next.requirementHints?.[i] ?? describeConditionHint(bundle, cond),
      met: check(cond),
    }),
  );

  const costs: RealmCostCheck[] = Object.entries(next.costStats ?? {}).map(
    ([statId, amount]) => {
      const statDef = bundle.manifest.stats.find((s) => s.id === statId);
      const statName = statDef?.name ?? statId;
      const curVal = getStat(bundle, player, statId);
      return {
        statId,
        statName,
        amount,
        current: curVal,
        met: curVal >= amount,
      };
    },
  );

  const canBreakthrough =
    checks.every((c) => c.met) && costs.every((c) => c.met);

  return {
    current,
    next,
    index,
    total: realms.length,
    canBreakthrough,
    checks,
    costs,
  };
}

export function resolveDefaultAppearances(bundle: WorldBundle): Id[] {
  return (bundle.manifest.appearances ?? [])
    .filter((a) => a.category === 'default')
    .map((a) => a.id);
}

export function resolveInitialAppearance(
  bundle: WorldBundle,
  preferredId?: Id,
  inheritedUnlocked?: readonly Id[],
): { appearanceId?: Id; unlockedAppearances: Id[] } {
  const list = bundle.manifest.appearances ?? [];
  if (list.length === 0) {
    return { unlockedAppearances: [] };
  }
  const byId = new Set(list.map((a) => a.id));
  const unlockedSet = new Set<Id>(resolveDefaultAppearances(bundle));
  for (const id of inheritedUnlocked ?? []) {
    if (byId.has(id)) {
      unlockedSet.add(id);
    }
  }
  const unlockedAppearances = list
    .filter((a) => unlockedSet.has(a.id))
    .map((a) => a.id);

  let appearanceId =
    preferredId && unlockedSet.has(preferredId) ? preferredId : undefined;
  if (!appearanceId) {
    appearanceId = unlockedAppearances[0] ?? list[0]!.id;
  }
  return { appearanceId, unlockedAppearances };
}

export function isAppearanceUnlocked(
  player: Pick<PlayerState, 'unlockedAppearances'>,
  appearance: AppearanceDef,
  check: (c: Condition) => boolean,
): boolean {
  if (appearance.category === 'default') {
    return true;
  }
  if (player.unlockedAppearances?.includes(appearance.id)) {
    return true;
  }
  if (appearance.unlockIf && check(appearance.unlockIf)) {
    return true;
  }
  return false;
}

export function advancePlayerRealm(
  ctx: EffectContext,
  targetRealm: RealmTierDef,
  fromRealm?: RealmTierDef,
): void {
  const player = requirePlayer(ctx.state, ctx.playerId);
  ctx.emit({
    type: 'realmAdvanced',
    playerId: ctx.playerId,
    ...(fromRealm ? { fromRealmId: fromRealm.id } : {}),
    toRealmId: targetRealm.id,
  });

  // 晋升后同步检测并适度充盈资源上限提升部分（保持比例或补足增量）
  const updatedPlayer = requirePlayer(ctx.state, ctx.playerId);
  for (const statDef of ctx.bundle.manifest.stats) {
    if (statDef.kind === 'resource') {
      const nextMax = getStatMax(ctx.bundle, updatedPlayer, statDef.id);
      const cur = Object.hasOwn(updatedPlayer.stats, statDef.id)
        ? (updatedPlayer.stats[statDef.id] ?? 0)
        : nextMax;
      if (cur > nextMax) {
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: statDef.id,
          value: nextMax,
        });
      }
    }
  }

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `历经沉淀，你的境界稳步晋升至「${targetRealm.name}」${targetRealm.title ? `（${targetRealm.title}）` : ''}！`,
    style: 'important',
  });

  if (targetRealm.onBreakthrough && targetRealm.onBreakthrough.length > 0) {
    ctx.run(targetRealm.onBreakthrough);
  }

  // 若世界配置中某些特殊容貌通过 realmAtLeast 解锁，立即固化收藏
  const appearances = ctx.bundle.manifest.appearances ?? [];
  const latestPlayer = requirePlayer(ctx.state, ctx.playerId);
  for (const app of appearances) {
    if (
      app.category === 'special' &&
      !latestPlayer.unlockedAppearances?.includes(app.id) &&
      app.unlockIf &&
      ctx.check(app.unlockIf)
    ) {
      ctx.emit({
        type: 'appearanceUnlocked',
        playerId: ctx.playerId,
        appearanceId: app.id,
      });
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: `恭喜解锁全新人物容貌：「${app.name}」！`,
        style: 'important',
      });
    }
  }
}

export function cleanPlayerAppearanceAndRealm(
  player: PlayerState,
  bundle: WorldBundle,
): void {
  const realms = bundle.manifest.progression?.realms;
  if (realms && realms.length > 0) {
    if (!player.realmId || !realms.some((r) => r.id === player.realmId)) {
      player.realmId = realms[0]!.id;
    }
  } else {
    delete player.realmId;
  }

  const appearances = bundle.manifest.appearances ?? [];
  if (appearances.length > 0) {
    const resolved = resolveInitialAppearance(
      bundle,
      player.appearanceId,
      player.unlockedAppearances,
    );
    player.unlockedAppearances = resolved.unlockedAppearances;
    if (resolved.appearanceId) {
      player.appearanceId = resolved.appearanceId;
    }
  } else {
    delete player.appearanceId;
    delete player.unlockedAppearances;
  }
}
