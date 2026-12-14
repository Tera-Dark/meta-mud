import type { Id, WorldEventDef } from '../content/types';
import type { EffectContext } from '../engine/context';
import type { GameEvent } from '../engine/events';
import {
  advanceQuestStageWithEffects,
  completeQuestWithEffects,
} from '../rules/effects';

const MAX_TRIGGER_PASSES = 8;

function matchesTrigger(
  eventDef: WorldEventDef,
  emitted: readonly GameEvent[],
  tickBefore: number,
  ticksPerHour: number,
  hourCount: number,
): boolean {
  const tr = eventDef.trigger;
  switch (tr.type) {
    case 'enterRoom':
      return emitted.some(
        (ev) =>
          ev.type === 'playerMoved' &&
          (tr.room === undefined || ev.to === tr.room),
      );
    case 'takeItem':
      return emitted.some(
        (ev) =>
          ev.type === 'itemAdded' &&
          (tr.item === undefined || ev.item === tr.item),
      );
    case 'flagChanged':
      return emitted.some(
        (ev) => ev.type === 'flagSet' && ev.flag === tr.flag,
      );
    case 'talk':
      return emitted.some(
        (ev) =>
          ev.type === 'dialogueStarted' &&
          (tr.npc === undefined || ev.npcId === tr.npc),
      );
    case 'search':
      return emitted.some(
        (ev) =>
          ev.type === 'roomSearched' &&
          (tr.room === undefined || ev.room === tr.room),
      );
    case 'timeHour': {
      let tickCursor = tickBefore;
      for (const ev of emitted) {
        if (ev.type === 'timeAdvanced' && ev.ticks > 0) {
          const prevHour =
            Math.floor(tickCursor / ticksPerHour) % hourCount;
          tickCursor += ev.ticks;
          const nextHour =
            Math.floor(tickCursor / ticksPerHour) % hourCount;
          if (nextHour !== prevHour && tr.hours.includes(nextHour)) {
            return true;
          }
        }
      }
      return false;
    }
  }
}

function resolveTargetPlayerIds(
  initialPlayerId: Id,
  allPlayerIds: Id[],
): Id[] {
  if (initialPlayerId.length > 0) {
    return [initialPlayerId];
  }
  return allPlayerIds;
}

/**
 * 指令执行完毕后，处理世界事件触发器与进行中任务的阶段目标自动推进（带循环深度上限）。
 */
export function processPostDispatchTriggers(opts: {
  initialPlayerId: Id;
  events: GameEvent[];
  tickBeforeCommand: number;
  createEffectContext(playerId: Id): EffectContext;
}): void {
  if (opts.events.length === 0) {
    return;
  }

  const probeCtx = opts.createEffectContext(opts.initialPlayerId);
  const { bundle, state } = probeCtx;
  const allPlayerIds = Object.keys(state.players);
  const targetPlayers = resolveTargetPlayerIds(
    opts.initialPlayerId,
    allPlayerIds,
  );
  if (targetPlayers.length === 0) {
    return;
  }

  const tph = bundle.manifest.time.ticksPerHour;
  const hourCount = Math.max(1, bundle.manifest.time.hourNames.length);
  const worldEvents = Object.values(bundle.events ?? {});

  let pendingStart = 0;
  let pendingEnd = opts.events.length;
  let passTickStart = opts.tickBeforeCommand;

  for (let pass = 0; pass < MAX_TRIGGER_PASSES; pass += 1) {
    const pendingEvents = opts.events.slice(pendingStart, pendingEnd);
    if (pendingEvents.length === 0) {
      break;
    }
    const tickAtPassEnd = state.world.tick;

    for (const playerId of targetPlayers) {
      const player = state.players[playerId];
      if (!player) {
        continue;
      }
      const ctx = opts.createEffectContext(playerId);

      if (worldEvents.length > 0) {
        for (const evDef of worldEvents) {
          const once = evDef.once !== false;
          if (once && Object.hasOwn(player.triggeredEvents, evDef.id)) {
            continue;
          }
          if (
            !matchesTrigger(
              evDef,
              pendingEvents,
              passTickStart,
              tph,
              hourCount,
            )
          ) {
            continue;
          }
          if (evDef.cond && !ctx.check(evDef.cond)) {
            continue;
          }
          if (once) {
            ctx.emit({
              type: 'eventTriggered',
              playerId,
              eventId: evDef.id,
            });
          }
          if (evDef.effects.length > 0) {
            ctx.run(evDef.effects);
          }
        }
      }

      const quests = bundle.quests ?? {};
      for (const [questId, record] of Object.entries(player.quests)) {
        if (record.status !== 'active') {
          continue;
        }
        const questDef = Object.hasOwn(quests, questId)
          ? quests[questId]
          : undefined;
        if (!questDef) {
          continue;
        }
        const stage = questDef.stages.find((s) => s.id === record.stageId);
        if (!stage || !stage.objectives || stage.objectives.length === 0) {
          continue;
        }
        const allDone = stage.objectives.every((obj) => ctx.check(obj.doneIf));
        if (!allDone) {
          continue;
        }
        if (stage.onComplete && stage.onComplete.length > 0) {
          ctx.run(stage.onComplete);
        }
        if (stage.next) {
          advanceQuestStageWithEffects(questId, stage.next, ctx);
        } else {
          const idx = questDef.stages.indexOf(stage);
          if (idx >= 0 && idx + 1 < questDef.stages.length) {
            advanceQuestStageWithEffects(
              questId,
              questDef.stages[idx + 1]!.id,
              ctx,
            );
          } else {
            completeQuestWithEffects(questId, ctx);
          }
        }
      }
    }

    if (opts.events.length === pendingEnd) {
      break;
    }
    pendingStart = pendingEnd;
    pendingEnd = opts.events.length;
    passTickStart = tickAtPassEnd;
  }
}
