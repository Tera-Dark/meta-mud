import type { CommandHandler } from '../engine/context';
import { startIdleActivity, stopIdleActivity } from '../systems/idle';
import { requireCommandPlayer } from './helpers';

export const startIdleCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const activityId = 'activityId' in cmd ? cmd.activityId : undefined;
  if (typeof activityId !== 'string' || activityId.length === 0) {
    return '请指定要进行的挂机项目。';
  }
  return startIdleActivity(ctx, activityId);
};

export const stopIdleCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const stopped = stopIdleActivity(ctx, 'manual');
  if (!stopped) {
    return '当前并未进行任何挂机锻炼。';
  }
  return undefined;
};
