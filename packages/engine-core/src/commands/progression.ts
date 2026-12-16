import type { CommandHandler } from '../engine/context';
import {
  advancePlayerRealm,
  evaluateBreakthrough,
  isAppearanceUnlocked,
} from '../systems/progression';
import { checkActionBlockedByStatus } from '../systems/status';
import { requireCommandPlayer } from './helpers';

export const breakthroughCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const statusBlock = checkActionBlockedByStatus(
    ctx.bundle,
    player,
    'breakthrough',
  );
  if (statusBlock) {
    return statusBlock;
  }

  const evalRes = evaluateBreakthrough(
    ctx.bundle,
    ctx.state,
    ctx.playerId,
    ctx.check,
  );
  if (!evalRes.current || !evalRes.next) {
    return '你已臻至当前世界的最高境界，暂无更高阶可突破。';
  }

  const failedCheck = evalRes.checks.find((c) => !c.met);
  if (failedCheck) {
    return `境界突破条件尚欠：「${failedCheck.text}」。`;
  }

  const failedCost = evalRes.costs.find((c) => !c.met);
  if (failedCost) {
    return `${failedCost.statName}不足（需 ${failedCost.amount}，当前 ${Math.floor(failedCost.current)}）。`;
  }

  for (const cost of evalRes.costs) {
    ctx.emit({
      type: 'statSet',
      playerId: ctx.playerId,
      stat: cost.statId,
      value: cost.current - cost.amount,
    });
  }

  advancePlayerRealm(ctx, evalRes.next, evalRes.current);
};

export const selectAppearanceCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const appearanceId = 'appearanceId' in cmd ? cmd.appearanceId : undefined;
  const appearances = ctx.bundle.manifest.appearances ?? [];
  if (typeof appearanceId !== 'string' || appearances.length === 0) {
    return '当前世界尚未启用容貌形象系统。';
  }

  const def = appearances.find((a) => a.id === appearanceId);
  if (!def) {
    return `未找到指定容貌形象：${appearanceId}`;
  }

  if (!isAppearanceUnlocked(player, def, ctx.check)) {
    return def.unlockHint
      ? `容貌「${def.name}」尚未解锁：${def.unlockHint}`
      : `容貌「${def.name}」尚未解锁。`;
  }

  if (!player.unlockedAppearances?.includes(def.id)) {
    ctx.emit({
      type: 'appearanceUnlocked',
      playerId: ctx.playerId,
      appearanceId: def.id,
    });
  }

  ctx.emit({
    type: 'appearanceSelected',
    playerId: ctx.playerId,
    appearanceId: def.id,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你整顿衣冠，换作了「${def.name}」容貌。`,
    style: 'system',
  });
};
