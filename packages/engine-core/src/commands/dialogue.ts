import type { DialogueNodeDef } from '../content/types';
import type { CommandContext, CommandHandler } from '../engine/context';
import { requireDialogueDef } from '../engine/events';
import { getRoomVisibleNpcs } from '../systems/npcs';
import { renderTemplate } from '../systems/template';
import { requireCommandPlayer } from './helpers';

function enterDialogueNode(
  ctx: CommandContext,
  node: DialogueNodeDef,
  fallbackSpeaker?: string,
): void {
  const speaker = node.speaker ?? fallbackSpeaker;
  const rendered = renderTemplate(node.text, ctx);
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: speaker ? `${speaker}：${rendered}` : rendered,
    style: 'say',
  });
  if (node.effects && node.effects.length > 0) {
    ctx.run(node.effects);
  }
}

export const talkCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const npcId = 'npc' in cmd ? cmd.npc : undefined;
  if (typeof npcId !== 'string' || npcId.length === 0) {
    return '这里没有这个人。';
  }

  const visibleNpcs = getRoomVisibleNpcs(
    ctx.bundle,
    ctx.state,
    player.room,
    ctx.check,
  );
  const npc = visibleNpcs.find((n) => n.id === npcId);
  if (!npc) {
    return '这里没有这个人。';
  }

  if (!npc.dialogue) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: renderTemplate(npc.description, ctx),
      style: 'normal',
    });
    return;
  }

  const dlg = requireDialogueDef(ctx.bundle, npc.dialogue);
  const startNode = Object.hasOwn(dlg.nodes, dlg.start)
    ? dlg.nodes[dlg.start]
    : undefined;
  if (!startNode) {
    throw new Error(`对话「${dlg.id}」缺少起始节点：${dlg.start}`);
  }

  ctx.emit({
    type: 'dialogueStarted',
    playerId: ctx.playerId,
    dialogueId: dlg.id,
    nodeId: startNode.id,
    npcId: npc.id,
  });
  enterDialogueNode(ctx, startNode, npc.name);
};

export const chooseCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const choiceId = 'choice' in cmd ? cmd.choice : undefined;
  if (typeof choiceId !== 'string' || !player.activeDialogue) {
    return '当前没有正在进行的对话。';
  }

  const active = player.activeDialogue;
  const dlg = requireDialogueDef(ctx.bundle, active.dialogueId);
  const node = Object.hasOwn(dlg.nodes, active.nodeId)
    ? dlg.nodes[active.nodeId]
    : undefined;
  if (!node) {
    return '对话节点不存在。';
  }

  const choice = node.choices.find(
    (c) => c.id === choiceId && (!c.visibleIf || ctx.check(c.visibleIf)),
  );
  if (!choice) {
    return '没有这个对话选项。';
  }

  if (choice.requires && !ctx.check(choice.requires)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: choice.blockedText ?? '暂时不能选择这项。',
      style: 'system',
    });
    return;
  }

  const npcName =
    active.npcId && Object.hasOwn(ctx.bundle.npcs, active.npcId)
      ? ctx.bundle.npcs[active.npcId]?.name
      : undefined;

  if (choice.effects && choice.effects.length > 0) {
    ctx.run(choice.effects);
  }

  // 若 choice.effects 本身切换到了另一段新对话，则保持新对话不被覆盖
  const stillSameNode =
    player.activeDialogue?.dialogueId === active.dialogueId &&
    player.activeDialogue?.nodeId === active.nodeId;
  if (!stillSameNode) {
    return;
  }

  if (choice.next) {
    const nextNode = Object.hasOwn(dlg.nodes, choice.next)
      ? dlg.nodes[choice.next]
      : undefined;
    if (!nextNode) {
      throw new Error(`对话「${dlg.id}」缺少节点：${choice.next}`);
    }
    ctx.emit({
      type: 'dialogueMoved',
      playerId: ctx.playerId,
      nodeId: nextNode.id,
    });
    enterDialogueNode(ctx, nextNode, npcName);
  } else {
    ctx.emit({
      type: 'dialogueEnded',
      playerId: ctx.playerId,
    });
  }
};

export const closeDialogueCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }
  if (!player.activeDialogue) {
    return '当前没有正在进行的对话。';
  }
  ctx.emit({
    type: 'dialogueEnded',
    playerId: ctx.playerId,
  });
};
