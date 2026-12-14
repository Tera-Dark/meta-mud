import type { PropDef } from '../content/types';
import type { CommandContext, CommandHandler } from '../engine/context';
import { requireRoom } from '../engine/events';
import { readFlag, isGlobalFlag } from '../rules/exprScope';
import { countItem } from '../systems/inventory';
import { getRoomVisibleNpcs } from '../systems/npcs';
import { requireCommandPlayer } from './helpers';

function findVisibleProp(
  ctx: CommandContext,
  roomId: string,
  propId: string,
): PropDef | undefined {
  const room = requireRoom(ctx.bundle, roomId);
  const prop = room.props?.find((p) => p.id === propId);
  if (!prop) {
    return undefined;
  }
  if (prop.visibleIf && !ctx.check(prop.visibleIf)) {
    return undefined;
  }
  return prop;
}

function isPuzzleSolved(
  ctx: CommandContext,
  prop: PropDef,
): boolean {
  const solvedFlag = prop.puzzle?.solvedFlag;
  if (!solvedFlag) {
    return false;
  }
  return Boolean(readFlag(ctx.bundle, ctx.state, ctx.playerId, solvedFlag));
}

function markPuzzleSolvedFlag(
  ctx: CommandContext,
  solvedFlag: string | undefined,
): void {
  if (!solvedFlag) {
    return;
  }
  if (isGlobalFlag(ctx.bundle, solvedFlag)) {
    ctx.emit({
      type: 'flagSet',
      scope: 'world',
      flag: solvedFlag,
      value: true,
    });
  } else {
    ctx.emit({
      type: 'flagSet',
      scope: 'player',
      playerId: ctx.playerId,
      flag: solvedFlag,
      value: true,
    });
  }
}

export const searchCommand: CommandHandler = (_cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const room = requireRoom(ctx.bundle, player.room);
  ctx.emit({
    type: 'roomSearched',
    playerId: ctx.playerId,
    room: room.id,
  });

  if (room.searchEffects && room.searchEffects.length > 0) {
    ctx.run(room.searchEffects);
    return;
  }

  // 若房间无静态搜索效果，触发器若有 search 事件会随后触发；若无相关事件则给温和提示
  const hasSearchEvent = Object.values(ctx.bundle.events ?? {}).some(
    (ev) =>
      ev.trigger.type === 'search' &&
      (ev.trigger.room === undefined || ev.trigger.room === room.id),
  );
  if (!hasSearchEvent) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: '你仔细搜寻了四周，并未发现新的端倪。',
      style: 'system',
    });
  }
};

export const interactCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const propId = 'prop' in cmd ? cmd.prop : undefined;
  const actionId = 'action' in cmd ? cmd.action : undefined;
  if (typeof propId !== 'string' || typeof actionId !== 'string') {
    return '这里没有这个物件。';
  }

  const prop = findVisibleProp(ctx, player.room, propId);
  if (!prop) {
    return '这里没有这个物件。';
  }

  const action = prop.actions.find(
    (a) => a.id === actionId && (!a.visibleIf || ctx.check(a.visibleIf)),
  );
  if (!action) {
    return '无法进行这项操作。';
  }

  if (action.requires && !ctx.check(action.requires)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: action.blockedText ?? '暂时无法这么做。',
      style: 'system',
    });
    return;
  }

  ctx.run(action.effects);
};

export const useOnCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const itemId = 'item' in cmd ? cmd.item : undefined;
  const targetId = 'target' in cmd ? cmd.target : undefined;
  const targetKind = 'targetKind' in cmd ? cmd.targetKind : undefined;

  if (typeof itemId !== 'string' || countItem(player.inventory, itemId) <= 0) {
    return '你身上没有这件东西。';
  }
  if (typeof targetId !== 'string' || targetId.length === 0) {
    return '这里没有这个目标。';
  }

  const visibleProp =
    targetKind !== 'npc' ? findVisibleProp(ctx, player.room, targetId) : undefined;
  const visibleNpc =
    targetKind !== 'prop'
      ? getRoomVisibleNpcs(ctx.bundle, ctx.state, player.room, ctx.check).find(
          (n) => n.id === targetId,
        )
      : undefined;

  if (!visibleProp && !visibleNpc) {
    return '这里没有这个目标。';
  }

  const reactions = visibleProp?.useItem ?? visibleNpc?.useItem ?? [];
  const reaction = reactions.find((r) => r.item === itemId);
  if (!reaction) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: '似乎没有什么反应。',
      style: 'system',
    });
    return;
  }

  if (reaction.requires && !ctx.check(reaction.requires)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: reaction.blockedText ?? '现在还不能这么做。',
      style: 'system',
    });
    return;
  }

  if (reaction.consume) {
    ctx.emit({
      type: 'itemRemoved',
      playerId: ctx.playerId,
      item: itemId,
      count: 1,
    });
  }

  ctx.run(reaction.effects);
};

export const puzzleStepCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const propId = 'prop' in cmd ? cmd.prop : undefined;
  const step = 'step' in cmd ? cmd.step : undefined;
  if (typeof propId !== 'string' || typeof step !== 'string') {
    return '无效的机关操作。';
  }

  const prop = findVisibleProp(ctx, player.room, propId);
  if (!prop || !prop.puzzle || prop.puzzle.kind !== 'sequence') {
    return '这里没有对应的顺序机关。';
  }

  if (isPuzzleSolved(ctx, prop)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: '这座机关已经解开了。',
      style: 'system',
    });
    return;
  }

  const puzzle = prop.puzzle;
  const currentSteps = Object.hasOwn(player.puzzleProgress, prop.id)
    ? (player.puzzleProgress[prop.id] ?? [])
    : [];
  const expected = puzzle.steps[currentSteps.length];

  if (step === expected) {
    const nextSteps = [...currentSteps, step];
    if (nextSteps.length >= puzzle.steps.length) {
      ctx.emit({
        type: 'puzzleProgressed',
        playerId: ctx.playerId,
        prop: prop.id,
        steps: [],
      });
      markPuzzleSolvedFlag(ctx, puzzle.solvedFlag);
      ctx.run(puzzle.solvedEffects);
    } else {
      ctx.emit({
        type: 'puzzleProgressed',
        playerId: ctx.playerId,
        prop: prop.id,
        steps: nextSteps,
      });
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: `你按下了「${step}」，机关发出轻响（${nextSteps.length}/${puzzle.steps.length}）。`,
        style: 'system',
      });
    }
    return;
  }

  if (puzzle.resetOnWrong !== false && currentSteps.length > 0) {
    ctx.emit({
      type: 'puzzleProgressed',
      playerId: ctx.playerId,
      prop: prop.id,
      steps: [],
    });
  }
  if (puzzle.wrongEffects && puzzle.wrongEffects.length > 0) {
    ctx.run(puzzle.wrongEffects);
  } else {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: '机关毫无反应，似乎顺序不对。',
      style: 'system',
    });
  }
};

export const puzzleAnswerCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const propId = 'prop' in cmd ? cmd.prop : undefined;
  const answer = 'answer' in cmd ? cmd.answer : undefined;
  if (typeof propId !== 'string' || typeof answer !== 'string') {
    return '请输入有效的回答。';
  }

  const trimmed = answer.trim();
  if (trimmed.length === 0) {
    return '回答不能为空。';
  }

  const prop = findVisibleProp(ctx, player.room, propId);
  if (!prop || !prop.puzzle || prop.puzzle.kind !== 'code') {
    return '这里没有对应的暗号谜题。';
  }

  if (isPuzzleSolved(ctx, prop)) {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: '这座谜题已经解开了。',
      style: 'system',
    });
    return;
  }

  const puzzle = prop.puzzle;
  const matched = puzzle.answers.some((ans) =>
    puzzle.caseSensitive
      ? ans.trim() === trimmed
      : ans.trim().toLowerCase() === trimmed.toLowerCase(),
  );

  if (matched) {
    markPuzzleSolvedFlag(ctx, puzzle.solvedFlag);
    ctx.run(puzzle.solvedEffects);
  } else if (puzzle.wrongEffects && puzzle.wrongEffects.length > 0) {
    ctx.run(puzzle.wrongEffects);
  } else {
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: '回答似乎不对。',
      style: 'system',
    });
  }
};
