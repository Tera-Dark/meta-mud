import type { CommandHandler } from '../engine/context';
import { requireItemDef, requireRoom } from '../engine/events';
import { enterAfterlife } from '../systems/lifecycle';
import {
  formatCountedName,
  isPositiveInt,
  requireCommandPlayer,
} from './helpers';

export const debugGotoCommand: CommandHandler = (cmd, ctx) => {
  if (!ctx.debug) {
    return '调试指令未开启。';
  }

  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const roomId = 'room' in cmd ? cmd.room : undefined;
  if (typeof roomId !== 'string' || !Object.hasOwn(ctx.bundle.rooms, roomId)) {
    return `未知房间：${String(roomId)}`;
  }

  const destRoom = requireRoom(ctx.bundle, roomId);
  ctx.run([{ type: 'moveTo', room: roomId }]);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你来到了${destRoom.name}。`,
    style: 'system',
  });
};

export const debugGiveCommand: CommandHandler = (cmd, ctx) => {
  if (!ctx.debug) {
    return '调试指令未开启。';
  }

  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const itemId = 'item' in cmd ? cmd.item : undefined;
  if (typeof itemId !== 'string' || !Object.hasOwn(ctx.bundle.items, itemId)) {
    return `未知物品：${String(itemId)}`;
  }

  const rawCount = 'count' in cmd ? cmd.count : undefined;
  const count = rawCount === undefined ? 1 : rawCount;
  if (!isPositiveInt(count)) {
    return '数量无效。';
  }

  const itemDef = requireItemDef(ctx.bundle, itemId);
  ctx.run([{ type: 'giveItem', item: itemId, count }]);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `[调试] 获得${formatCountedName(itemDef.name, count)}。`,
    style: 'system',
  });
};

export const debugSetFlagCommand: CommandHandler = (cmd, ctx) => {
  if (!ctx.debug) {
    return '调试指令未开启。';
  }

  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const flag = 'flag' in cmd ? cmd.flag : undefined;
  if (typeof flag !== 'string' || flag.length === 0) {
    return '标记名无效。';
  }

  const value = 'value' in cmd ? cmd.value : undefined;
  if (value !== undefined) {
    const valid =
      typeof value === 'boolean' ||
      typeof value === 'string' ||
      (typeof value === 'number' && Number.isFinite(value));
    if (!valid) {
      return '标记值无效。';
    }
  }

  ctx.run([{ type: 'setFlag', flag, value }]);
};

export const debugEnterAfterlifeCommand: CommandHandler = (cmd, ctx) => {
  if (!ctx.debug) {
    return '调试指令未开启。';
  }

  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const rawCause = 'cause' in cmd ? cmd.cause : undefined;
  const cause =
    typeof rawCause === 'string' && rawCause.trim().length > 0
      ? rawCause.trim()
      : '调试推演：力竭试炼陨落';

  enterAfterlife(ctx, cause);
};
