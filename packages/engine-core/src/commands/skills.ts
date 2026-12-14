import type { CommandHandler } from '../engine/context';
import { requireSkillDef } from '../engine/events';
import { grantSkillXp } from '../systems/skills';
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

  const skillId = 'skill' in cmd ? cmd.skill : undefined;
  if (typeof skillId !== 'string' || !Object.hasOwn(player.skills, skillId)) {
    return '你尚未习得这项技能。';
  }

  const def = requireSkillDef(ctx.bundle, skillId);
  const rec = player.skills[skillId]!;
  if (rec.level >= def.maxLevel) {
    return `「${def.name}」已臻化境（满级 ${def.maxLevel} 重）。`;
  }

  const gain = 10;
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
