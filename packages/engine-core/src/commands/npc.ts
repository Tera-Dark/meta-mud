import type { Id, NpcDef, WorldBundle } from '../content/types';
import type { CommandContext, CommandHandler } from '../engine/context';
import { requireItemDef } from '../engine/events';
import type { PlayerState } from '../state/types';
import { canFitItems, countItem } from '../systems/inventory';
import { getRoomVisibleNpcs } from '../systems/npcs';
import { getStat } from '../systems/stats';
import { renderTemplate } from '../systems/template';
import { requireCommandPlayer } from './helpers';

function findVisibleNpcInRoom(
  ctx: CommandContext,
  player: PlayerState,
  npcId: Id,
): NpcDef | undefined {
  return getRoomVisibleNpcs(ctx.bundle, ctx.state, player.room, ctx.check).find(
    (n) => n.id === npcId,
  );
}

function resolveCurrency(
  bundle: WorldBundle,
): { id: Id; name: string } | undefined {
  const id = bundle.manifest.currencyStat;
  if (!id) {
    return undefined;
  }
  const def = bundle.manifest.stats.find((s) => s.id === id);
  return { id, name: def?.name ?? id };
}

function readNpcAffinity(player: PlayerState, npcId: Id): number {
  return Object.hasOwn(player.npcAffinity, npcId)
    ? (player.npcAffinity[npcId] ?? 0)
    : 0;
}

export const npcActionCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const npcId = 'npc' in cmd ? cmd.npc : undefined;
  const actionId = 'action' in cmd ? cmd.action : undefined;
  if (typeof npcId !== 'string' || typeof actionId !== 'string') {
    return '这里没有这个人。';
  }

  const npc = findVisibleNpcInRoom(ctx, player, npcId);
  if (!npc) {
    return '这里没有这个人。';
  }

  const action = (npc.actions ?? []).find(
    (a) => a.id === actionId && (!a.visibleIf || ctx.check(a.visibleIf)),
  );
  if (!action) {
    return '无法进行这项互动。';
  }

  if (action.requires && !ctx.check(action.requires)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: action.blockedText
        ? renderTemplate(action.blockedText, ctx)
        : '暂时还不能这么做。',
      style: 'system',
    });
    return;
  }

  ctx.run(action.effects);
};

export const buyCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const npcId = 'npc' in cmd ? cmd.npc : undefined;
  const itemId = 'item' in cmd ? cmd.item : undefined;
  const rawCount = 'count' in cmd ? cmd.count : undefined;
  const count = rawCount === undefined ? 1 : rawCount;
  if (
    typeof npcId !== 'string' ||
    typeof itemId !== 'string' ||
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count < 1
  ) {
    return '购买参数无效。';
  }

  const npc = findVisibleNpcInRoom(ctx, player, npcId);
  if (!npc) {
    return '这里没有这个人。';
  }
  if (!npc.shop || npc.shop.items.length === 0) {
    return `${npc.name}并没有摆摊做买卖。`;
  }

  const shopItem = npc.shop.items.find((entry) => entry.item === itemId);
  if (!shopItem) {
    return `${npc.name}这里并不出售这件物品。`;
  }

  if (shopItem.requires && !ctx.check(shopItem.requires)) {
    return shopItem.blockedText
      ? renderTemplate(shopItem.blockedText, ctx)
      : '你尚未满足购买此物的条件。';
  }

  const currency = resolveCurrency(ctx.bundle);
  if (!currency) {
    return '此世界未设置流通货币。';
  }

  const itemDef = requireItemDef(ctx.bundle, itemId);
  const fit = canFitItems(ctx.bundle, player, itemId, count);
  if (!fit.ok) {
    return fit.reason;
  }
  const totalCost = Math.max(0, Math.floor(shopItem.price)) * count;
  const balance = getStat(ctx.bundle, player, currency.id);
  if (balance < totalCost) {
    return `${currency.name}不足（需要 ${totalCost}，当前 ${Math.floor(balance)}）。`;
  }

  if (totalCost > 0) {
    ctx.emit({
      type: 'statSet',
      playerId: ctx.playerId,
      stat: currency.id,
      value: balance - totalCost,
    });
  }

  ctx.emit({
    type: 'itemAdded',
    playerId: ctx.playerId,
    item: itemDef.id,
    count,
  });

  const qtyText = count > 1 ? `×${count}` : '';
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你向${npc.name}花费 ${totalCost} ${currency.name}买下了${itemDef.name}${qtyText}。`,
    style: 'important',
  });
};

export const sellCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const npcId = 'npc' in cmd ? cmd.npc : undefined;
  const itemId = 'item' in cmd ? cmd.item : undefined;
  const rawCount = 'count' in cmd ? cmd.count : undefined;
  const count = rawCount === undefined ? 1 : rawCount;
  if (
    typeof npcId !== 'string' ||
    typeof itemId !== 'string' ||
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count < 1
  ) {
    return '出售参数无效。';
  }

  const npc = findVisibleNpcInRoom(ctx, player, npcId);
  if (!npc) {
    return '这里没有这个人。';
  }
  if (!npc.shop) {
    return `${npc.name}不收购物品。`;
  }

  const itemDef = Object.hasOwn(ctx.bundle.items, itemId)
    ? ctx.bundle.items[itemId]
    : undefined;
  if (!itemDef) {
    return '未知物品。';
  }

  if (countItem(player.inventory, itemId) < count) {
    return `行囊中的${itemDef.name}数量不足。`;
  }

  if (itemDef.value <= 0) {
    return `${itemDef.name}不宜变卖，${npc.name}不敢收。`;
  }

  const currency = resolveCurrency(ctx.bundle);
  if (!currency) {
    return '此世界未设置流通货币。';
  }

  const sellRate = npc.shop.sellRate ?? 0.5;
  const unitPrice = Math.max(1, Math.floor(itemDef.value * sellRate));
  const totalGain = unitPrice * count;
  const balance = getStat(ctx.bundle, player, currency.id);

  ctx.emit({
    type: 'itemRemoved',
    playerId: ctx.playerId,
    item: itemDef.id,
    count,
  });

  ctx.emit({
    type: 'statSet',
    playerId: ctx.playerId,
    stat: currency.id,
    value: balance + totalGain,
  });

  const qtyText = count > 1 ? `×${count}` : '';
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `你将${itemDef.name}${qtyText}卖给了${npc.name}，得款 ${totalGain} ${currency.name}。`,
    style: 'important',
  });
};

export const giftCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const npcId = 'npc' in cmd ? cmd.npc : undefined;
  const itemId = 'item' in cmd ? cmd.item : undefined;
  if (typeof npcId !== 'string' || typeof itemId !== 'string') {
    return '赠送参数无效。';
  }

  const npc = findVisibleNpcInRoom(ctx, player, npcId);
  if (!npc) {
    return '这里没有这个人。';
  }

  const acceptsGifts = Boolean(
    (npc.gifts && npc.gifts.length > 0) || npc.defaultGiftDelta !== undefined,
  );
  if (!acceptsGifts) {
    return `${npc.name}婉言谢绝了你的馈赠。`;
  }

  const itemDef = Object.hasOwn(ctx.bundle.items, itemId)
    ? ctx.bundle.items[itemId]
    : undefined;
  if (!itemDef || countItem(player.inventory, itemId) < 1) {
    return '你行囊里并没有这件物品。';
  }

  const pref = (npc.gifts ?? []).find((g) => g.item === itemId);
  const delta = pref ? pref.delta : (npc.defaultGiftDelta ?? 0);

  ctx.emit({
    type: 'itemRemoved',
    playerId: ctx.playerId,
    item: itemDef.id,
    count: 1,
  });

  const prev = readNpcAffinity(player, npc.id);
  const next = Math.max(-100, Math.min(100, Math.round(prev + delta)));
  if (next !== prev) {
    ctx.emit({
      type: 'npcAffinityChanged',
      playerId: ctx.playerId,
      npc: npc.id,
      value: next,
    });
  }

  const deltaHint =
    delta > 0
      ? `好感 +${delta}`
      : delta < 0
        ? `好感 ${delta}`
        : '好感不变';
  const responseText = pref?.response
    ? renderTemplate(pref.response, ctx)
    : `${npc.name}收下了你的${itemDef.name}（${deltaHint}）。`;

  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: responseText,
    style: delta >= 10 ? 'important' : 'say',
  });

  if (pref?.effects && pref.effects.length > 0) {
    ctx.run(pref.effects);
  }
};
