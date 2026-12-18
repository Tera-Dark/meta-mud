import type { CommandHandler } from '../engine/context';
import {
  acceptPvpChallenge,
  closePvpBattle,
  createPvpChallenge,
  declinePvpChallenge,
  submitPvpAction,
} from '../systems/pvp';
import { requireCommandPlayer } from './helpers';

export const challengePlayerCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') return player;
  const targetPlayerId =
    'targetPlayerId' in cmd && typeof cmd.targetPlayerId === 'string'
      ? cmd.targetPlayerId
      : '';
  const mode =
    'mode' in cmd && cmd.mode === 'real' ? 'real' : 'spar';
  return createPvpChallenge(ctx, targetPlayerId, mode);
};

export const acceptChallengeCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') return player;
  const battleId =
    'battleId' in cmd && typeof cmd.battleId === 'string' ? cmd.battleId : '';
  return acceptPvpChallenge(ctx, battleId);
};

export const declineChallengeCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') return player;
  const battleId =
    'battleId' in cmd && typeof cmd.battleId === 'string' ? cmd.battleId : '';
  return declinePvpChallenge(ctx, battleId);
};

export const pvpActionCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') return player;
  const action = 'action' in cmd ? cmd.action : undefined;
  if (
    action !== 'attack' &&
    action !== 'skill' &&
    action !== 'defend' &&
    action !== 'flee'
  ) {
    return '未知的切磋动作。';
  }
  const moveId = 'moveId' in cmd && typeof cmd.moveId === 'string' ? cmd.moveId : undefined;
  return submitPvpAction(ctx, { action, ...(moveId ? { moveId } : {}) });
};

export const closePvpCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') return player;
  void cmd;
  return closePvpBattle(ctx);
};
