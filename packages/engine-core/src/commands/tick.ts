import type { CommandHandler } from '../engine/context';
import { processAllPlayersIdleTick } from '../systems/idle';
import { expirePlayerStatuses } from '../systems/status';
import { isPositiveInt } from './helpers';

export const tickCommand: CommandHandler = (cmd, ctx) => {
  const ticks = 'ticks' in cmd ? cmd.ticks : undefined;
  if (!isPositiveInt(ticks)) {
    return '时间参数无效。';
  }
  ctx.emit({ type: 'timeAdvanced', ticks });
  expirePlayerStatuses(ctx);
  processAllPlayersIdleTick(ctx);
};
