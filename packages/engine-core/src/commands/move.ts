import type { CommandHandler } from '../engine/context';
import { requireRoom } from '../engine/events';
import { isSameVisibleInstance } from '../systems/dungeon';
import { stopIdleActivity } from '../systems/idle';
import { requireCommandPlayer } from './helpers';

export const moveCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const dir = 'dir' in cmd ? cmd.dir : undefined;
  if (typeof dir !== 'string' || dir.length === 0) {
    return '这个方向没有路。';
  }

  const room = requireRoom(ctx.bundle, player.room);
  const exit = room.exits.find(
    (candidate) =>
      candidate.dir === dir &&
      (!candidate.visibleIf || ctx.check(candidate.visibleIf)),
  );
  if (!exit) {
    return '这个方向没有路。';
  }

  if (exit.requires && !ctx.check(exit.requires)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: exit.blockedText ?? '此路不通。',
      style: 'system',
    });
    return;
  }

  if (player.activeIdle) {
    stopIdleActivity(ctx, 'move');
  }

  const originRoom = player.room;
  const destRoom = requireRoom(ctx.bundle, exit.to);
  ctx.run([{ type: 'moveTo', room: exit.to }]);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你来到了${destRoom.name}。`,
    style: 'system',
  });

  for (const other of Object.values(ctx.state.players)) {
    if (other.id === ctx.playerId || !isSameVisibleInstance(player, other)) {
      continue;
    }
    if (other.room === originRoom) {
      ctx.emit({
        type: 'log',
        playerId: other.id,
        text: `「${player.name}」向${dir}离去。`,
        style: 'system',
      });
    } else if (other.room === destRoom.id) {
      ctx.emit({
        type: 'log',
        playerId: other.id,
        text: `「${player.name}」来到了这里。`,
        style: 'system',
      });
    }
  }
};
