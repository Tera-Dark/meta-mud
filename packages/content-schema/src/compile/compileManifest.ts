import type {
  AppearanceDef,
  Condition,
  DungeonDef,
  IdleActivityDef,
  OnboardingDef,
  OnboardingStepDef,
  RealmTierDef,
  WorldManifest,
  WorldProgressionDef,
} from '@mud/engine-core';
import { formatPath, zodIssuesToErrors } from '../errors';
import { parseYamlFile } from '../parse';
import { manifestSchema } from '../schema/manifest';
import {
  type CompileContext,
  createRuleCollector,
  normCond,
  normEffects,
  registerUnique,
} from './helpers';

/**
 * 解析并规范化 `world.yaml` 清单文件（含数值、装备槽、引导与轮回配置）。
 */
export function compileManifestEntries(
  manifestEntries: Array<[string, string]>,
  ctx: CompileContext,
): { file: string; data: WorldManifest } | undefined {
  if (manifestEntries.length === 0) {
    ctx.errors.push({
      file: 'world.yaml',
      path: '',
      message: '缺少 world.yaml',
      severity: 'error',
    });
    return undefined;
  }

  const [primaryFile, primaryText] = manifestEntries[0]!;
  for (let i = 1; i < manifestEntries.length; i++) {
    const [dupFile] = manifestEntries[i]!;
    ctx.errors.push({
      file: dupFile,
      path: '',
      message: `重复的清单文件（另见 ${primaryFile}）`,
      severity: 'error',
    });
  }

  const yamlRes = parseYamlFile(primaryFile, primaryText);
  if (yamlRes.errors.length > 0) {
    ctx.errors.push(...yamlRes.errors);
    return undefined;
  }

  const parsed = manifestSchema.safeParse(yamlRes.data);
  if (!parsed.success) {
    ctx.errors.push(...zodIssuesToErrors(primaryFile, parsed.error));
    return undefined;
  }

  const {
    onboarding: rawOnboarding,
    progression: rawProgression,
    appearances: rawAppearances,
    dungeons: rawDungeons,
    idleActivities: rawIdleActivities,
    ...restManifest
  } = parsed.data;
  const normalizedManifest: WorldManifest = { ...restManifest };
  const manifestCol = createRuleCollector(primaryFile, ctx);

  if (rawOnboarding !== undefined) {
    const col = manifestCol;
    const seenStepIds = new Set<string>();
    const normalizedSteps: OnboardingStepDef[] = [];
    rawOnboarding.steps.forEach((rawStep, stepIdx) => {
      if (seenStepIds.has(rawStep.id)) {
        ctx.errors.push({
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

  if (rawProgression !== undefined) {
    const seenRealms = new Set<string>();
    const realms: RealmTierDef[] = [];
    rawProgression.realms.forEach((rawRealm, rIdx) => {
      if (seenRealms.has(rawRealm.id)) {
        ctx.errors.push({
          file: primaryFile,
          path: formatPath([rIdx, 'id'], 'progression.realms'),
          message: `境界 ID「${rawRealm.id}」重复`,
          severity: 'error',
        });
        return;
      }
      seenRealms.add(rawRealm.id);
      const reqs: Condition[] = [];
      rawRealm.requirements?.forEach((rawReq, reqIdx) => {
        const cond = normCond(
          rawReq,
          formatPath([rIdx, 'requirements', reqIdx], 'progression.realms'),
          manifestCol,
        );
        if (cond !== undefined) {
          reqs.push(cond);
        }
      });
      const onBt =
        rawRealm.onBreakthrough !== undefined
          ? normEffects(
              rawRealm.onBreakthrough,
              formatPath([rIdx, 'onBreakthrough'], 'progression.realms'),
              manifestCol,
            )
          : undefined;
      const tier: RealmTierDef = {
        id: rawRealm.id,
        name: rawRealm.name,
        description: rawRealm.description,
        ...(rawRealm.badge !== undefined ? { badge: rawRealm.badge } : {}),
        ...(rawRealm.title !== undefined ? { title: rawRealm.title } : {}),
        ...(reqs.length > 0 ? { requirements: reqs } : {}),
        ...(rawRealm.requirementHints !== undefined
          ? { requirementHints: rawRealm.requirementHints }
          : {}),
        ...(rawRealm.costStats !== undefined
          ? { costStats: rawRealm.costStats }
          : {}),
        ...(rawRealm.modifiers !== undefined
          ? { modifiers: rawRealm.modifiers }
          : {}),
        ...(onBt !== undefined ? { onBreakthrough: onBt } : {}),
        ...(rawRealm.breakthroughCastMs !== undefined
          ? { breakthroughCastMs: rawRealm.breakthroughCastMs }
          : {}),
      };
      realms.push(tier);
    });
    const prog: WorldProgressionDef = {
      realms,
      ...(rawProgression.label !== undefined ? { label: rawProgression.label } : {}),
      ...(rawProgression.actionLabel !== undefined
        ? { actionLabel: rawProgression.actionLabel }
        : {}),
    };
    normalizedManifest.progression = prog;
  }

  if (rawAppearances !== undefined) {
    const seenApp = new Set<string>();
    const normalizedApps: AppearanceDef[] = [];
    rawAppearances.forEach((rawApp, aIdx) => {
      if (seenApp.has(rawApp.id)) {
        ctx.errors.push({
          file: primaryFile,
          path: formatPath([aIdx, 'id'], 'appearances'),
          message: `容貌 ID「${rawApp.id}」重复`,
          severity: 'error',
        });
        return;
      }
      seenApp.add(rawApp.id);
      const unlockIf =
        rawApp.unlockIf !== undefined
          ? normCond(
              rawApp.unlockIf,
              formatPath([aIdx, 'unlockIf'], 'appearances'),
              manifestCol,
            )
          : undefined;
      normalizedApps.push({
        id: rawApp.id,
        name: rawApp.name,
        preset: rawApp.preset,
        category: rawApp.category,
        description: rawApp.description,
        ...(rawApp.gender !== undefined ? { gender: rawApp.gender } : {}),
        ...(rawApp.beautyTier !== undefined
          ? { beautyTier: rawApp.beautyTier }
          : {}),
        ...(rawApp.beautyLabel !== undefined
          ? { beautyLabel: rawApp.beautyLabel }
          : {}),
        ...(rawApp.image !== undefined ? { image: rawApp.image } : {}),
        ...(rawApp.sourceTag !== undefined
          ? { sourceTag: rawApp.sourceTag }
          : {}),
        ...(rawApp.unlockHint !== undefined
          ? { unlockHint: rawApp.unlockHint }
          : {}),
        ...(unlockIf !== undefined ? { unlockIf } : {}),
        ...(rawApp.accentColor !== undefined
          ? { accentColor: rawApp.accentColor }
          : {}),
        ...(rawApp.badge !== undefined ? { badge: rawApp.badge } : {}),
      });
    });
    normalizedManifest.appearances = normalizedApps;
  }

  if (rawDungeons !== undefined) {
    const seenDungeons = new Set<string>();
    const normalizedDungeons: DungeonDef[] = [];
    rawDungeons.forEach((rawDng, dIdx) => {
      if (seenDungeons.has(rawDng.id)) {
        ctx.errors.push({
          file: primaryFile,
          path: formatPath([dIdx, 'id'], 'dungeons'),
          message: `副本 ID「${rawDng.id}」重复`,
          severity: 'error',
        });
        return;
      }
      seenDungeons.add(rawDng.id);
      const reqs: Condition[] = [];
      rawDng.requires?.forEach((rawReq, reqIdx) => {
        const cond = normCond(
          rawReq,
          formatPath([dIdx, 'requires', reqIdx], 'dungeons'),
          manifestCol,
        );
        if (cond !== undefined) {
          reqs.push(cond);
        }
      });
      const firstClearRewards =
        rawDng.firstClearRewards !== undefined
          ? normEffects(
              rawDng.firstClearRewards,
              formatPath([dIdx, 'firstClearRewards'], 'dungeons'),
              manifestCol,
            )
          : undefined;
      const repeatRewards =
        rawDng.repeatRewards !== undefined
          ? normEffects(
              rawDng.repeatRewards,
              formatPath([dIdx, 'repeatRewards'], 'dungeons'),
              manifestCol,
            )
          : undefined;
      normalizedDungeons.push({
        id: rawDng.id,
        name: rawDng.name,
        description: rawDng.description,
        areaId: rawDng.areaId,
        entryRoom: rawDng.entryRoom,
        difficulty: rawDng.difficulty,
        ...(rawDng.recommendedRealm !== undefined
          ? { recommendedRealm: rawDng.recommendedRealm }
          : {}),
        ...(rawDng.bossNpcId !== undefined ? { bossNpcId: rawDng.bossNpcId } : {}),
        ...(rawDng.clearFlag !== undefined ? { clearFlag: rawDng.clearFlag } : {}),
        ...(rawDng.resetFlags !== undefined
          ? { resetFlags: rawDng.resetFlags }
          : {}),
        ...(reqs.length > 0 ? { requires: reqs } : {}),
        ...(rawDng.requirementHints !== undefined
          ? { requirementHints: rawDng.requirementHints }
          : {}),
        ...(rawDng.cooldownTicks !== undefined
          ? { cooldownTicks: rawDng.cooldownTicks }
          : {}),
        ...(rawDng.dailyLimit !== undefined
          ? { dailyLimit: rawDng.dailyLimit }
          : {}),
        ...(firstClearRewards !== undefined ? { firstClearRewards } : {}),
        ...(rawDng.firstClearSummary !== undefined
          ? { firstClearSummary: rawDng.firstClearSummary }
          : {}),
        ...(repeatRewards !== undefined ? { repeatRewards } : {}),
        ...(rawDng.repeatSummary !== undefined
          ? { repeatSummary: rawDng.repeatSummary }
          : {}),
        ...(rawDng.coverBackdrop !== undefined
          ? { coverBackdrop: rawDng.coverBackdrop }
          : {}),
        ...(rawDng.comingSoon !== undefined
          ? { comingSoon: rawDng.comingSoon }
          : {}),
        ...(rawDng.unlockAppearanceId !== undefined
          ? { unlockAppearanceId: rawDng.unlockAppearanceId }
          : {}),
      });
    });
    normalizedManifest.dungeons = normalizedDungeons;
  }

  if (rawIdleActivities !== undefined) {
    const seenIdle = new Set<string>();
    const normalizedIdle: IdleActivityDef[] = [];
    rawIdleActivities.forEach((rawAct, aIdx) => {
      if (seenIdle.has(rawAct.id)) {
        ctx.errors.push({
          file: primaryFile,
          path: formatPath([aIdx, 'id'], 'idleActivities'),
          message: `挂机活动 ID「${rawAct.id}」重复`,
          severity: 'error',
        });
        return;
      }
      seenIdle.add(rawAct.id);
      const reqs: Condition[] = [];
      rawAct.requires?.forEach((rawReq, reqIdx) => {
        const cond = normCond(
          rawReq,
          formatPath([aIdx, 'requires', reqIdx], 'idleActivities'),
          manifestCol,
        );
        if (cond !== undefined) {
          reqs.push(cond);
        }
      });
      normalizedIdle.push({
        id: rawAct.id,
        name: rawAct.name,
        category: rawAct.category,
        description: rawAct.description,
        cycleTicks: rawAct.cycleTicks,
        rewardSummary: rawAct.rewardSummary,
        rewards: {
          ...(rawAct.rewards.stats !== undefined
            ? { stats: rawAct.rewards.stats }
            : {}),
          ...(rawAct.rewards.skillXp !== undefined
            ? {
                skillXp: {
                  amount: rawAct.rewards.skillXp.amount,
                  ...(rawAct.rewards.skillXp.slot !== undefined
                    ? { slot: rawAct.rewards.skillXp.slot }
                    : {}),
                  ...(rawAct.rewards.skillXp.skillId !== undefined
                    ? { skillId: rawAct.rewards.skillXp.skillId }
                    : {}),
                },
              }
            : {}),
          ...(rawAct.rewards.dropTable !== undefined
            ? {
                dropTable: rawAct.rewards.dropTable.map((d) => ({
                  item: d.item,
                  chance: d.chance,
                  ...(d.count !== undefined ? { count: d.count } : {}),
                })),
              }
            : {}),
        },
        ...(rawAct.allowedRooms !== undefined
          ? { allowedRooms: rawAct.allowedRooms }
          : {}),
        ...(rawAct.recommendedRoom !== undefined
          ? { recommendedRoom: rawAct.recommendedRoom }
          : {}),
        ...(rawAct.allowWhileWeakened !== undefined
          ? { allowWhileWeakened: rawAct.allowWhileWeakened }
          : {}),
        ...(reqs.length > 0 ? { requires: reqs } : {}),
        ...(rawAct.requirementHint !== undefined
          ? { requirementHint: rawAct.requirementHint }
          : {}),
      });
    });
    normalizedManifest.idleActivities = normalizedIdle;
  }

  normalizedManifest.stats.forEach((stat, idx) => {
    registerUnique(
      ctx.stats,
      ctx.seenStats,
      stat.id,
      stat,
      primaryFile,
      formatPath([idx, 'id'], 'stats'),
      ctx.errors,
    );
  });
  normalizedManifest.equipmentSlots.forEach((slot, idx) => {
    registerUnique(
      ctx.slots,
      ctx.seenSlots,
      slot.id,
      slot,
      primaryFile,
      formatPath([idx, 'id'], 'equipmentSlots'),
      ctx.errors,
    );
  });

  return { file: primaryFile, data: normalizedManifest };
}
