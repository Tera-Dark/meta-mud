import type { CommandHandler } from '../engine/context';
import {
  getRoomStacks,
  requireItemDef,
} from '../engine/events';
import { canFitItems, countItem } from '../systems/inventory';
import {
  formatCountedName,
  requireCommandPlayer,
  resolveItemCount,
} from './helpers';

export const takeCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const itemId = 'item' in cmd ? cmd.item : undefined;
  if (typeof itemId !== 'string' || itemId.length === 0) {
    return '这里没有这件东西。';
  }

  const roomStacks = getRoomStacks(ctx.state, player.room, ctx.playerId);
  const available = roomStacks ? countItem(roomStacks, itemId) : 0;
  if (available <= 0) {
    return '这里没有这件东西。';
  }

  const rawCount = 'count' in cmd ? cmd.count : undefined;
  const actualCount = resolveItemCount(rawCount, available);
  if (typeof actualCount === 'string') {
    return actualCount;
  }

  const itemDef = requireItemDef(ctx.bundle, itemId);
  const fit = canFitItems(ctx.bundle, player, itemId, actualCount);
  if (!fit.ok) {
    return fit.reason;
  }
  ctx.emit({
    type: 'roomItemRemoved',
    room: player.room,
    item: itemId,
    count: actualCount,
    playerId: ctx.playerId,
  });
  ctx.emit({
    type: 'itemAdded',
    playerId: ctx.playerId,
    item: itemId,
    count: actualCount,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你拾起了${formatCountedName(itemDef.name, actualCount)}。`,
    style: 'system',
  });
};

export const dropCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const itemId = 'item' in cmd ? cmd.item : undefined;
  if (typeof itemId !== 'string' || itemId.length === 0) {
    return '你身上没有这件东西。';
  }

  const owned = countItem(player.inventory, itemId);
  if (owned <= 0) {
    return '你身上没有这件东西。';
  }

  const rawCount = 'count' in cmd ? cmd.count : undefined;
  const actualCount = resolveItemCount(rawCount, owned);
  if (typeof actualCount === 'string') {
    return actualCount;
  }

  const itemDef = requireItemDef(ctx.bundle, itemId);
  const fit = canFitItems(ctx.bundle, player, itemId, actualCount);
  if (!fit.ok) {
    return fit.reason;
  }
  ctx.emit({
    type: 'itemRemoved',
    playerId: ctx.playerId,
    item: itemId,
    count: actualCount,
  });
  ctx.emit({
    type: 'roomItemAdded',
    room: player.room,
    item: itemId,
    count: actualCount,
    playerId: ctx.playerId,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你丢下了${formatCountedName(itemDef.name, actualCount)}。`,
    style: 'system',
  });
};

export const equipCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const itemId = 'item' in cmd ? cmd.item : undefined;
  if (typeof itemId !== 'string' || itemId.length === 0) {
    return '你身上没有这件东西。';
  }

  if (countItem(player.inventory, itemId) <= 0) {
    return '你身上没有这件东西。';
  }

  const itemDef = requireItemDef(ctx.bundle, itemId);
  const slot = itemDef.slot;
  if (
    !slot ||
    !ctx.bundle.manifest.equipmentSlots.some((s) => s.id === slot)
  ) {
    return '这件东西无法装备。';
  }

  const currentEquipped = Object.hasOwn(player.equipment, slot)
    ? player.equipment[slot]
    : null;
  if (currentEquipped) {
    ctx.emit({
      type: 'unequipped',
      playerId: ctx.playerId,
      slot,
      item: currentEquipped,
    });
  }

  ctx.emit({
    type: 'equipped',
    playerId: ctx.playerId,
    slot,
    item: itemId,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你装备了${itemDef.name}。`,
    style: 'system',
  });
};

export const unequipCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const slot = 'slot' in cmd ? cmd.slot : undefined;
  if (typeof slot !== 'string' || slot.length === 0) {
    return '该部位没有装备。';
  }

  const currentEquipped = Object.hasOwn(player.equipment, slot)
    ? player.equipment[slot]
    : null;
  if (!currentEquipped) {
    return '该部位没有装备。';
  }

  const itemDef = requireItemDef(ctx.bundle, currentEquipped);
  ctx.emit({
    type: 'unequipped',
    playerId: ctx.playerId,
    slot,
    item: currentEquipped,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你卸下了${itemDef.name}。`,
    style: 'system',
  });
};

export const useCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const itemId = 'item' in cmd ? cmd.item : undefined;
  if (typeof itemId !== 'string' || itemId.length === 0) {
    return '你身上没有这件东西。';
  }

  if (countItem(player.inventory, itemId) <= 0) {
    return '你身上没有这件东西。';
  }

  const itemDef = requireItemDef(ctx.bundle, itemId);
  if (!itemDef.use || itemDef.use.length === 0) {
    return '这件东西无法使用。';
  }

  if (itemDef.consumable) {
    ctx.emit({
      type: 'itemRemoved',
      playerId: ctx.playerId,
      item: itemId,
      count: 1,
    });
  }

  ctx.run(itemDef.use);
};
