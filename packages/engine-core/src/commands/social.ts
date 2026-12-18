import type { CommandHandler } from '../engine/context';
import { isSameVisibleInstance } from '../systems/dungeon';
import { getCurrentRealmDef } from '../systems/progression';
import { requireCommandPlayer } from './helpers';

const MAX_CHAT_LENGTH = 200;

function sanitizeChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim().replaceAll(/\r?\n/g, ' ');
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.slice(0, MAX_CHAT_LENGTH);
}

/**
 * 同房发言：向当前房间内的自己与其他在线玩家写入对话日志。
 */
export const sayCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const text = sanitizeChatText('text' in cmd ? cmd.text : undefined);
  if (!text) {
    return '发言内容不能为空。';
  }

  for (const other of Object.values(ctx.state.players)) {
    if (
      other.room !== player.room ||
      (other.id !== player.id && !isSameVisibleInstance(player, other))
    ) {
      continue;
    }
    const line =
      other.id === player.id
        ? `你说道：「${text}」`
        : `${player.name}说道：「${text}」`;
    ctx.emit({
      type: 'log',
      playerId: other.id,
      text: line,
      style: 'say',
    });
  }
};

/**
 * 全服传音：向当前世界上全部在线玩家广播消息。
 */
export const worldChatCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const text = sanitizeChatText('text' in cmd ? cmd.text : undefined);
  if (!text) {
    return '传音内容不能为空。';
  }

  for (const target of Object.values(ctx.state.players)) {
    ctx.emit({
      type: 'log',
      playerId: target.id,
      text: `【江湖传音】${player.name}：「${text}」`,
      style: target.id === player.id ? 'say' : 'important',
    });
  }
};

/**
 * 密语传音：向指定在线玩家发送私密消息。
 */
export const whisperCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const targetId =
    'targetPlayerId' in cmd && typeof cmd.targetPlayerId === 'string'
      ? cmd.targetPlayerId
      : '';
  if (!targetId || targetId === player.id) {
    return '请选择要密语的其他在线侠客。';
  }
  const target = Object.hasOwn(ctx.state.players, targetId)
    ? ctx.state.players[targetId]
    : undefined;
  if (!target) {
    return '对方此刻已不在界内，无法传音。';
  }
  const text = sanitizeChatText('text' in cmd ? cmd.text : undefined);
  if (!text) {
    return '密语内容不能为空。';
  }

  ctx.emit({
    type: 'log',
    playerId: player.id,
    text: `【密语 → ${target.name}】「${text}」`,
    style: 'say',
  });
  ctx.emit({
    type: 'log',
    playerId: target.id,
    text: `【密语 ← ${player.name}】「${text}」`,
    style: 'important',
  });
};

/**
 * 端详同房其他在线玩家的身份、境界、容貌与佩戴装备概况。
 */
export const inspectPlayerCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  const targetId =
    'targetPlayerId' in cmd && typeof cmd.targetPlayerId === 'string'
      ? cmd.targetPlayerId
      : '';
  if (!targetId) {
    return '请指定要端详的目标。';
  }
  const target = Object.hasOwn(ctx.state.players, targetId)
    ? ctx.state.players[targetId]
    : undefined;
  if (
    !target ||
    target.room !== player.room ||
    !isSameVisibleInstance(player, target)
  ) {
    return '对方不在此处，无法端详。';
  }

  const realm = getCurrentRealmDef(ctx.bundle, target);
  const appearance = target.appearanceId
    ? ctx.bundle.manifest.appearances?.find(
        (a) => a.id === target.appearanceId,
      )
    : undefined;
  const equippedNames: string[] = [];
  for (const itemId of Object.values(target.equipment)) {
    if (!itemId) {
      continue;
    }
    const itemDef = Object.hasOwn(ctx.bundle.items, itemId)
      ? ctx.bundle.items[itemId]
      : undefined;
    if (itemDef) {
      equippedNames.push(itemDef.name);
    }
  }

  const details: string[] = [];
  if (target.profile?.identity) details.push(target.profile.identity);
  if (target.profile?.originName) details.push(`出身「${target.profile.originName}」`);
  if (realm) details.push(`境界「${realm.name}」`);
  if (appearance) details.push(`容貌「${appearance.name}」`);
  if (equippedNames.length > 0) {
    details.push(`佩戴：${equippedNames.join('、')}`);
  }

  ctx.emit({
    type: 'log',
    playerId: player.id,
    text: `你仔细端详了「${target.name}」：${details.length > 0 ? details.join('，') : '一身布衣，神色沉静'}。`,
    style: 'normal',
  });
};
