import type {
  BirthOriginDef,
  BirthTalentDef,
  FlagValue,
  Id,
  ItemStack,
  WorldBundle,
} from '../content/types';
import type { EffectContext } from '../engine/context';
import { requirePlayer, requireRoom } from '../engine/events';
import { nextRandom, type RngHolder } from '../rng';
import type { PlayerOriginProfile, PlayerState } from '../state/types';
import {
  resolveInitialAppearance,
  resolveInitialRealmId,
} from './progression';
import { getStatMax } from './stats';
import { applyPlayerStatus } from './status';
import { stopIdleActivity } from './idle';

export interface BirthRollResult {
  stats: Record<Id, number>;
  total: number;
  minPossible: number;
  maxPossible: number;
  grade: string;
}

export interface RebirthInput {
  playerName?: string;
  identity?: string;
  originId?: Id;
  talentIds?: Id[];
  rolledStats?: Record<Id, number>;
  appearanceId?: Id;
}

/**
 * 确定性随机掷骰生成角色先天基础属性，满足单项区间与可选总池上下限。
 */
export function rollBirthStats(bundle: WorldBundle, seed: number): BirthRollResult {
  const birth = bundle.manifest.lifecycle?.birth;
  const rollDefs = birth?.rollStats ?? [];
  const stats: Record<Id, number> = {};

  if (rollDefs.length === 0) {
    return {
      stats,
      total: 0,
      minPossible: 0,
      maxPossible: 0,
      grade: '平平',
    };
  }

  const rng: RngHolder = { rng: (seed >>> 0) || 1 };
  let minPossible = 0;
  let maxPossible = 0;

  for (const entry of rollDefs) {
    const lo = Math.min(entry.min, entry.max);
    const hi = Math.max(entry.min, entry.max);
    minPossible += lo;
    maxPossible += hi;
    const span = hi - lo + 1;
    stats[entry.stat] = lo + Math.floor(nextRandom(rng) * span);
  }

  const poolMin = Math.max(
    minPossible,
    birth?.rollPool?.minTotal ?? minPossible,
  );
  const poolMax = Math.min(
    maxPossible,
    birth?.rollPool?.maxTotal ?? maxPossible,
  );
  const targetMax = Math.max(poolMin, poolMax);

  let total = Object.values(stats).reduce((sum, v) => sum + v, 0);
  let guard = 0;
  while (total < poolMin && guard < 400) {
    guard++;
    const idx = Math.floor(nextRandom(rng) * rollDefs.length);
    const def = rollDefs[idx]!;
    const hi = Math.max(def.min, def.max);
    if ((stats[def.stat] ?? 0) < hi) {
      stats[def.stat] = (stats[def.stat] ?? 0) + 1;
      total += 1;
    }
  }
  while (total > targetMax && guard < 800) {
    guard++;
    const idx = Math.floor(nextRandom(rng) * rollDefs.length);
    const def = rollDefs[idx]!;
    const lo = Math.min(def.min, def.max);
    if ((stats[def.stat] ?? 0) > lo) {
      stats[def.stat] = (stats[def.stat] ?? 0) - 1;
      total -= 1;
    }
  }

  const ratio =
    maxPossible > minPossible
      ? (total - minPossible) / (maxPossible - minPossible)
      : 0.5;
  const grade =
    ratio >= 0.8
      ? '天纵奇才'
      : ratio >= 0.62
        ? '根骨上佳'
        : ratio >= 0.4
          ? '中正平和'
          : '大器晚成';

  return {
    stats,
    total,
    minPossible,
    maxPossible,
    grade,
  };
}

export function resolveBirthSelection(
  bundle: WorldBundle,
  opts: {
    identity?: string;
    originId?: Id;
    talentIds?: readonly Id[];
    rolledStats?: Record<Id, number>;
    reincarnationCount?: number;
    deathCount?: number;
  },
): {
  profile: PlayerOriginProfile;
  origin?: BirthOriginDef;
  talents: BirthTalentDef[];
  extraItems: ItemStack[];
  extraFlags: Record<Id, FlagValue>;
  startRoom: Id;
  statOverrides: Record<Id, number>;
} {
  const birth = bundle.manifest.lifecycle?.birth;
  const origin = opts.originId
    ? birth?.origins?.find((o) => o.id === opts.originId)
    : undefined;

  const maxTalents = birth?.maxTalents ?? 1;
  const pickedTalents: BirthTalentDef[] = [];
  const seenTalentIds = new Set<Id>();
  for (const tid of opts.talentIds ?? []) {
    if (seenTalentIds.has(tid) || pickedTalents.length >= maxTalents) {
      continue;
    }
    const found = birth?.talents?.find((t) => t.id === tid);
    if (found) {
      seenTalentIds.add(tid);
      pickedTalents.push(found);
    }
  }

  const statOverrides: Record<Id, number> = {
    ...(bundle.manifest.start.stats ?? {}),
  };
  const rolledStats: Record<Id, number> = {};
  if (opts.rolledStats) {
    for (const [k, v] of Object.entries(opts.rolledStats)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        rolledStats[k] = v;
        statOverrides[k] = v;
      }
    }
  }

  for (const statDef of bundle.manifest.stats) {
    if (statDef.kind === 'base' && !Object.hasOwn(statOverrides, statDef.id)) {
      statOverrides[statDef.id] = statDef.default ?? 0;
    }
  }

  if (origin?.statBonuses) {
    for (const [statId, add] of Object.entries(origin.statBonuses)) {
      statOverrides[statId] = (statOverrides[statId] ?? 0) + add;
    }
  }
  for (const talent of pickedTalents) {
    if (talent.statBonuses) {
      for (const [statId, add] of Object.entries(talent.statBonuses)) {
        statOverrides[statId] = (statOverrides[statId] ?? 0) + add;
      }
    }
  }

  for (const statDef of bundle.manifest.stats) {
    if (Object.hasOwn(statOverrides, statDef.id)) {
      let val = statOverrides[statDef.id]!;
      if (statDef.min !== undefined) val = Math.max(statDef.min, val);
      if (statDef.maxValue !== undefined) val = Math.min(statDef.maxValue, val);
      statOverrides[statDef.id] = val;
    }
  }

  const extraItems: ItemStack[] = [];
  if (origin?.items) {
    for (const st of origin.items) {
      extraItems.push({ item: st.item, count: st.count });
    }
  }

  const extraFlags: Record<Id, FlagValue> = {};
  if (origin?.flags) {
    Object.assign(extraFlags, origin.flags);
  }
  for (const talent of pickedTalents) {
    if (talent.flags) {
      Object.assign(extraFlags, talent.flags);
    }
  }

  const startRoom =
    origin?.startRoom && Object.hasOwn(bundle.rooms, origin.startRoom)
      ? origin.startRoom
      : bundle.manifest.start.room;

  const profile: PlayerOriginProfile = {
    talentIds: pickedTalents.map((t) => t.id),
    talentNames: pickedTalents.map((t) => t.name),
    rolledStats,
    reincarnationCount: opts.reincarnationCount ?? 1,
    deathCount: opts.deathCount ?? 0,
  };
  if (opts.identity) {
    profile.identity = opts.identity;
  }
  if (origin) {
    profile.originId = origin.id;
    profile.originName = origin.name;
  }

  return {
    profile,
    ...(origin ? { origin } : {}),
    talents: pickedTalents,
    extraItems,
    extraFlags,
    startRoom,
    statOverrides,
  };
}

/**
 * 将角色打入当前世界的往生境（例如幽冥鬼门关）。
 */
export function enterAfterlife(
  ctx: EffectContext,
  cause: string,
  killerName?: string,
): void {
  const player = requirePlayer(ctx.state, ctx.playerId);
  if (player.activeIdle) {
    stopIdleActivity(ctx, 'afterlife');
  }
  const currentRoom = requireRoom(ctx.bundle, player.room);
  const realmName =
    ctx.bundle.manifest.lifecycle?.afterlife?.realmName ?? '幽冥境';

  ctx.emit({
    type: 'playerEnteredAfterlife',
    playerId: ctx.playerId,
    cause,
    ...(killerName !== undefined ? { killerName } : {}),
    roomId: currentRoom.id,
    roomName: currentRoom.name,
    tick: ctx.state.world.tick,
  });

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你魂归「${realmName}」（${cause}），生死簿待你抉择归途。`,
    style: 'error',
  });
}

function resolveAliveBaseSkills(
  bundle: WorldBundle,
  player: PlayerState,
  keepSkills: boolean,
): {
  skills: PlayerState['skills'];
  equippedSkills: PlayerState['equippedSkills'];
} {
  if (keepSkills) {
    return {
      skills: structuredClone(player.skills),
      equippedSkills: structuredClone(player.equippedSkills),
    };
  }
  const equippedSkills: Record<Id, Id | null> = {};
  for (const slot of bundle.manifest.skillSlots ?? []) {
    equippedSkills[slot.id] = null;
  }
  const skills: PlayerState['skills'] = {};
  const bundleSkills = bundle.skills ?? {};
  for (const entry of bundle.manifest.start.skills ?? []) {
    const def = Object.hasOwn(bundleSkills, entry.skill)
      ? bundleSkills[entry.skill]
      : undefined;
    if (!def) continue;
    skills[def.id] = {
      level: Math.max(1, Math.min(def.maxLevel, entry.level ?? 1)),
      xp: 0,
    };
    if (entry.equip && Object.hasOwn(equippedSkills, def.slot)) {
      equippedSkills[def.slot] = def.id;
    }
  }
  return { skills, equippedSkills };
}

/**
 * 结算玩家在往生境的抉择（还魂重返或转世重修）。
 */
export function resolveAfterlifeChoice(
  ctx: EffectContext,
  optionId: Id,
  rebirth?: RebirthInput,
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const afterlife = player.afterlife;
  if (!afterlife || !afterlife.active) {
    return '你此刻并未身处往生境。';
  }
  const cfg = ctx.bundle.manifest.lifecycle?.afterlife;
  if (!cfg) {
    return '当前世界未启用往生系统。';
  }
  const option = cfg.reviveOptions.find((o) => o.id === optionId);
  if (!option) {
    return '未找到对应的往生去向。';
  }

  const combatCfg = ctx.bundle.manifest.combat;
  const hpStat = combatCfg?.hpStat;
  const energyStat = combatCfg?.energyStat;

  if (option.mode === 'revive') {
    const targetRoomId =
      option.room && Object.hasOwn(ctx.bundle.rooms, option.room)
        ? option.room
        : ctx.bundle.manifest.start.room;

    if (option.statPenalties) {
      for (const [statId, penalty] of Object.entries(option.statPenalties)) {
        const def = ctx.bundle.manifest.stats.find((s) => s.id === statId);
        if (!def || def.kind === 'derived') continue;
        const curr = player.stats[statId] ?? 0;
        const minVal = def.min ?? 0;
        const next = Math.max(minVal, curr - Math.abs(penalty));
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: statId,
          value: next,
        });
      }
    }

    if (hpStat) {
      const maxHp = getStatMax(ctx.bundle, player, hpStat);
      const hpRatio = option.hpRatio ?? 0.65;
      ctx.emit({
        type: 'statSet',
        playerId: ctx.playerId,
        stat: hpStat,
        value: Math.max(1, Math.round(maxHp * hpRatio)),
      });
    }
    if (energyStat) {
      const maxEnergy = getStatMax(ctx.bundle, player, energyStat);
      const energyRatio = option.energyRatio ?? 0.5;
      ctx.emit({
        type: 'statSet',
        playerId: ctx.playerId,
        stat: energyStat,
        value: Math.max(0, Math.round(maxEnergy * energyRatio)),
      });
    }

    const destRoom = requireRoom(ctx.bundle, targetRoomId);
    ctx.emit({
      type: 'playerRevived',
      playerId: ctx.playerId,
      room: targetRoomId,
    });
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text:
        option.message ??
        `一缕幽魂还归阳身，你于「${destRoom.name}」苏醒重生。`,
      style: 'important',
    });

    if (option.applyStatus) {
      applyPlayerStatus(
        ctx,
        option.applyStatus.status,
        option.applyStatus.durationTicks,
      );
    }

    const latestAfterRevive = requirePlayer(ctx.state, ctx.playerId);
    for (const app of ctx.bundle.manifest.appearances ?? []) {
      if (
        app.category === 'special' &&
        !latestAfterRevive.unlockedAppearances?.includes(app.id) &&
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
          text: `经历生死轮回，你解锁了全新容貌：「${app.name}」！`,
          style: 'important',
        });
      }
    }
    return undefined;
  }

  // 转世重修（reincarnate）
  const prevProfile = player.profile;
  const nextReincarnationCount = (prevProfile?.reincarnationCount ?? 1) + 1;
  const nextDeathCount = prevProfile?.deathCount ?? 1;

  const resolved = resolveBirthSelection(ctx.bundle, {
    ...(rebirth?.identity
      ? { identity: rebirth.identity }
      : prevProfile?.identity
        ? { identity: prevProfile.identity }
        : {}),
    ...(rebirth?.originId !== undefined
      ? { originId: rebirth.originId }
      : {}),
    ...(rebirth?.talentIds !== undefined
      ? { talentIds: rebirth.talentIds }
      : {}),
    ...(rebirth?.rolledStats !== undefined
      ? { rolledStats: rebirth.rolledStats }
      : {}),
    reincarnationCount: nextReincarnationCount,
    deathCount: nextDeathCount,
  });

  const targetRoom =
    option.room && Object.hasOwn(ctx.bundle.rooms, option.room)
      ? option.room
      : resolved.startRoom;

  const nextName = (rebirth?.playerName?.trim() || player.name).slice(0, 24);
  const baseItems: ItemStack[] = option.keepInventory
    ? structuredClone(player.inventory)
    : [
        ...(ctx.bundle.manifest.start.items ?? []).map((s) => ({
          item: s.item,
          count: s.count,
        })),
        ...resolved.extraItems,
      ];

  const { skills, equippedSkills } = resolveAliveBaseSkills(
    ctx.bundle,
    player,
    Boolean(option.keepSkills),
  );

  const equipment: Record<Id, Id | null> = {};
  for (const slot of ctx.bundle.manifest.equipmentSlots) {
    equipment[slot.id] = option.keepInventory
      ? (player.equipment[slot.id] ?? null)
      : null;
  }

  const nextStats: Record<Id, number> = { ...resolved.statOverrides };
  const tempPlayer: PlayerState = {
    ...player,
    name: nextName,
    room: targetRoom,
    stats: nextStats,
    inventory: baseItems,
    equipment,
    flags: { ...resolved.extraFlags },
    skills,
    equippedSkills,
    profile: resolved.profile,
  };
  for (const statDef of ctx.bundle.manifest.stats) {
    if (statDef.kind === 'resource') {
      nextStats[statDef.id] = getStatMax(ctx.bundle, tempPlayer, statDef.id);
    }
  }

  const initialRealmId = resolveInitialRealmId(ctx.bundle);
  const initialAppearance = resolveInitialAppearance(
    ctx.bundle,
    rebirth?.appearanceId ?? player.appearanceId,
    player.unlockedAppearances,
  );

  ctx.emit({
    type: 'playerReincarnated',
    playerId: ctx.playerId,
    name: nextName,
    room: targetRoom,
    stats: nextStats,
    inventory: baseItems,
    equipment,
    flags: { ...resolved.extraFlags },
    skills,
    equippedSkills,
    profile: resolved.profile,
    ...(initialRealmId ? { realmId: initialRealmId } : {}),
    ...(initialAppearance.appearanceId
      ? { appearanceId: initialAppearance.appearanceId }
      : {}),
    ...(initialAppearance.unlockedAppearances.length > 0
      ? { unlockedAppearances: initialAppearance.unlockedAppearances }
      : {}),
  });

  const destRoom = requireRoom(ctx.bundle, targetRoom);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text:
      option.message ??
      `第 ${nextReincarnationCount} 世开启！「${nextName}」重踏尘世，落足「${destRoom.name}」。`,
    style: 'important',
  });
  return undefined;
}
