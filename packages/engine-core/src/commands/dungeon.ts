import type { CommandHandler } from '../engine/context';
import {
  enterDungeon,
  leaveDungeon,
  resetActiveDungeon,
} from '../systems/dungeon';
import { requireCommandPlayer } from './helpers';

export const enterDungeonCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const dungeonId = 'dungeonId' in cmd ? cmd.dungeonId : undefined;
  if (typeof dungeonId !== 'string' || dungeonId.length === 0) {
    return '请指定要进入的秘境。';
  }
  return enterDungeon(ctx, dungeonId);
};

export const leaveDungeonCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  return leaveDungeon(ctx);
};

export const resetDungeonCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  return resetActiveDungeon(ctx);
};
