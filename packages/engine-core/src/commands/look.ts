import type { CommandHandler } from '../engine/context';
import {
  getRoomStacks,
  requireItemDef,
  requireRoom,
} from '../engine/events';
import { countItem } from '../systems/inventory';
import { requireCommandPlayer } from './helpers';

export const lookCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const room = requireRoom(ctx.bundle, player.room);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `【${room.name}】`,
    style: 'important',
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: room.description,
    style: 'normal',
  });
};

export const examineCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const target = 'target' in cmd ? cmd.target : undefined;
  if (typeof target !== 'string' || target.length === 0) {
    return '这里没有这个目标。';
  }

  const room = requireRoom(ctx.bundle, player.room);
  if (room.npcs.includes(target) && Object.hasOwn(ctx.bundle.npcs, target)) {
    const npc = ctx.bundle.npcs[target];
    if (npc) {
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: npc.description,
        style: 'normal',
      });
      return;
    }
  }

  const roomStacks = getRoomStacks(ctx.state, player.room);
  const onGround = roomStacks ? countItem(roomStacks, target) > 0 : false;
  const inInventory = countItem(player.inventory, target) > 0;
  const isEquipped = Object.values(player.equipment).includes(target);

  if (onGround || inInventory || isEquipped) {
    const itemDef = requireItemDef(ctx.bundle, target);
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: itemDef.description,
      style: 'normal',
    });
    return;
  }

  return '这里没有这个目标。';
};
