import type { Id } from '../content/types';
import type { CommandHandler } from '../engine/context';
import { beginCombatSession, executeCombatTurn } from '../systems/combat';
import { requireCommandPlayer } from './helpers';

export const startCombatCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const npcId = 'npc' in cmd ? cmd.npc : undefined;
  const mode = 'mode' in cmd && cmd.mode === 'real' ? 'real' : 'spar';
  if (typeof npcId !== 'string' || npcId.length === 0) {
    return '请指明要较量的对手。';
  }

  return beginCombatSession(ctx, npcId, mode);
};

export const combatTurnCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const action = 'action' in cmd ? cmd.action : undefined;
  if (
    action !== 'attack' &&
    action !== 'skill' &&
    action !== 'defend' &&
    action !== 'item' &&
    action !== 'flee'
  ) {
    return '无效的战斗行动。';
  }

  const moveId =
    'moveId' in cmd && typeof cmd.moveId === 'string'
      ? (cmd.moveId as Id)
      : undefined;
  const itemId =
    'itemId' in cmd && typeof cmd.itemId === 'string'
      ? (cmd.itemId as Id)
      : undefined;

  return executeCombatTurn(ctx, action, { moveId, itemId });
};

export const closeCombatCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  if (!player.combat) {
    return;
  }
  if (player.combat.outcome === 'ongoing') {
    return '战局尚在进行中，请先分出胜负或尝试撤退。';
  }
  ctx.emit({
    type: 'combatEnded',
    playerId: ctx.playerId,
    outcome: player.combat.outcome,
    npcId: player.combat.npcId,
  });
};
