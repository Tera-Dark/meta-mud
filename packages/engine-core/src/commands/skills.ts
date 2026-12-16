import type { CommandHandler } from '../engine/context';
import { requireSkillDef } from '../engine/events';
import {
  grantSkillXp,
  resolveEffectiveSkillMaxLevel,
} from '../systems/skills';
import { getStat } from '../systems/stats';
import { checkActionBlockedByStatus } from '../systems/status';
import { requireCommandPlayer } from './helpers';

export const equipSkillCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const skillId = 'skill' in cmd ? cmd.skill : undefined;
  if (typeof skillId !== 'string' || !Object.hasOwn(player.skills, skillId)) {
    return '你尚未习得这项技能。';
  }

  const def = requireSkillDef(ctx.bundle, skillId);
  const slotDefs = ctx.bundle.manifest.skillSlots ?? [];
  if (!slotDefs.some((s) => s.id === def.slot)) {
    return '当前世界没有对应的技能装配槽。';
  }

  ctx.emit({
    type: 'skillEquipped',
    playerId: ctx.playerId,
    slot: def.slot,
    skill: def.id,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `已将「${def.name}」装配至对应槽位。`,
    style: 'system',
  });
};

export const unequipSkillCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const slotId = 'slot' in cmd ? cmd.slot : undefined;
  if (typeof slotId !== 'string' || !Object.hasOwn(player.equippedSkills, slotId)) {
    return '无效的技能槽位。';
  }
  const currentId = player.equippedSkills[slotId];
  if (!currentId) {
    return '该技能槽尚未装配任何技能。';
  }

  const skillDef = ctx.bundle.skills?.[currentId];
  ctx.emit({
    type: 'skillUnequipped',
    playerId: ctx.playerId,
    slot: slotId,
    skill: currentId,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `已卸下「${skillDef?.name ?? currentId}」。`,
    style: 'system',
  });
};

export const practiceSkillCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const statusBlock = checkActionBlockedByStatus(ctx.bundle, player, 'practice');
  if (statusBlock) {
    return statusBlock;
  }

  const skillId = 'skill' in cmd ? cmd.skill : undefined;
  if (typeof skillId !== 'string' || !Object.hasOwn(player.skills, skillId)) {
    return '你尚未习得这项技能。';
  }

  const def = requireSkillDef(ctx.bundle, skillId);
  const rec = player.skills[skillId]!;
  if (rec.level >= def.maxLevel) {
    return `「${def.name}」已臻化境（满级 ${def.maxLevel} 重）。`;
  }

  const capInfo = resolveEffectiveSkillMaxLevel(ctx.bundle, player, def);
  if (rec.level >= capInfo.effectiveMax) {
    return `「${def.name}」已达当前境界修习上限（${capInfo.effectiveMax} 重），请先突破至「${capInfo.nextRealmName ?? '更高境界'}」后再继续精进！`;
  }

  const gain = Math.max(
    1,
    Math.floor(ctx.bundle.manifest.skillSystem?.practiceXp ?? 10),
  );
  const result = grantSkillXp(ctx.bundle, player, def.id, gain, ctx.emit);
  if (!result.leveledUp) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: `你专心演练「${def.name}」一遍，熟练度提升 +${gain}。`,
      style: 'normal',
    });
  }
};

export const comprehendSkillCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const statusBlock = checkActionBlockedByStatus(
    ctx.bundle,
    player,
    'comprehend',
  );
  if (statusBlock) {
    return statusBlock;
  }

  const skillId = 'skill' in cmd ? cmd.skill : undefined;
  if (typeof skillId !== 'string' || !Object.hasOwn(player.skills, skillId)) {
    return '你尚未习得这项技能。';
  }

  const cfg = ctx.bundle.manifest.skillSystem;
  if (!cfg?.comprehendStat) {
    return '当前世界尚未开启潜能参悟。';
  }

  const def = requireSkillDef(ctx.bundle, skillId);
  const rec = player.skills[skillId]!;
  if (rec.level >= def.maxLevel) {
    return `「${def.name}」已臻化境（满级 ${def.maxLevel} 重）。`;
  }

  const capInfo = resolveEffectiveSkillMaxLevel(ctx.bundle, player, def);
  if (rec.level >= capInfo.effectiveMax) {
    return `「${def.name}」已达当前境界修习上限（${capInfo.effectiveMax} 重），请先突破至「${capInfo.nextRealmName ?? '更高境界'}」后再继续参悟！`;
  }

  const statDef = ctx.bundle.manifest.stats.find(
    (s) => s.id === cfg.comprehendStat,
  );
  const statName = statDef?.name ?? cfg.comprehendStat;
  const cost = Math.max(1, Math.floor(cfg.comprehendCost ?? 10));
  const currentStat = getStat(ctx.bundle, player, cfg.comprehendStat);
  if (currentStat < cost) {
    return `${statName}不足（需要 ${cost}，当前 ${Math.floor(currentStat)}），可通过切磋、历练或完成委托积攒。`;
  }

  const xpGain = Math.max(1, Math.floor(cfg.comprehendXp ?? 48));
  ctx.emit({
    type: 'statSet',
    playerId: ctx.playerId,
    stat: cfg.comprehendStat,
    value: currentStat - cost,
  });

  const actionLabel = cfg.comprehendLabel ?? '参悟贯通';
  const result = grantSkillXp(ctx.bundle, player, def.id, xpGain, ctx.emit);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你消耗 ${cost} 点${statName}${actionLabel}「${def.name}」，修为大进（熟练度 +${xpGain}${result.leveledUp ? `，当前第 ${result.level} 重` : ''}）。`,
    style: result.leveledUp ? 'important' : 'system',
  });
};
