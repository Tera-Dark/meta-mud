import type {
  Condition,
  Effect,
  FlagValue,
  Id,
  StatDef,
  WorldBundle,
} from '../content/types';
import type { EffectContext, EffectHandler } from '../engine/context';
import {
  getPropStateValue,
  requireClueDef,
  requireDialogueDef,
  requirePlayer,
  requireQuestDef,
  requireSkillDef,
} from '../engine/events';
import { nextRandom } from '../rng';
import type { LogStyle } from '../state/types';
import { beginCombatSession } from '../systems/combat';
import { checkAndCompleteActiveDungeon } from '../systems/dungeon';
import { countItem, getInventoryCapacity } from '../systems/inventory';
import {
  advancePlayerRealm,
  getCurrentRealmDef,
  getNextRealmDef,
} from '../systems/progression';
import { grantSkillXp } from '../systems/skills';
import { getStat, getStatMax } from '../systems/stats';
import {
  applyPlayerStatus,
  clearPlayerStatus,
  expirePlayerStatuses,
} from '../systems/status';
import { renderTemplate } from '../systems/template';
import { isGlobalFlag } from './exprScope';

function requireMutableStatDef(bundle: WorldBundle, statId: Id): StatDef {
  const def = bundle.manifest.stats.find((s) => s.id === statId);
  if (!def) {
    throw new Error(`未知属性：${statId}`);
  }
  if (def.kind === 'derived') {
    throw new Error(`派生属性 "${statId}" 不可直接修改`);
  }
  return def;
}

export function completeQuestWithEffects(
  questId: Id,
  ctx: EffectContext,
): void {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const record = Object.hasOwn(player.quests, questId)
    ? player.quests[questId]
    : undefined;
  if (!record || record.status !== 'active') {
    return;
  }
  const quest = requireQuestDef(ctx.bundle, questId);
  ctx.emit({
    type: 'questCompleted',
    playerId: ctx.playerId,
    quest: questId,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `完成任务：${quest.title}`,
    style: 'important',
  });
  if (quest.onComplete && quest.onComplete.length > 0) {
    ctx.run(quest.onComplete);
  }
}

export function advanceQuestStageWithEffects(
  questId: Id,
  targetStageId: Id | undefined,
  ctx: EffectContext,
): void {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const record = Object.hasOwn(player.quests, questId)
    ? player.quests[questId]
    : undefined;
  if (!record || record.status !== 'active') {
    return;
  }
  const quest = requireQuestDef(ctx.bundle, questId);
  const currentStage = quest.stages.find((s) => s.id === record.stageId);

  let nextStageId = targetStageId;
  if (!nextStageId) {
    if (currentStage?.next) {
      nextStageId = currentStage.next;
    } else if (currentStage) {
      const idx = quest.stages.indexOf(currentStage);
      if (idx >= 0 && idx + 1 < quest.stages.length) {
        nextStageId = quest.stages[idx + 1]!.id;
      }
    }
  }

  if (!nextStageId) {
    completeQuestWithEffects(questId, ctx);
    return;
  }

  const nextStage = quest.stages.find((s) => s.id === nextStageId);
  if (!nextStage) {
    throw new Error(`任务「${questId}」不存在阶段：${nextStageId}`);
  }
  ctx.emit({
    type: 'questAdvanced',
    playerId: ctx.playerId,
    quest: questId,
    stageId: nextStage.id,
  });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: `任务进展：${quest.title} — ${nextStage.title}`,
    style: 'system',
  });
}

export const builtinEffects: Record<string, EffectHandler> = {
  text(params, ctx) {
    if (typeof params.text !== 'string') {
      throw new Error('效果 text 缺少 text 字符串');
    }
    const style = (params.style as LogStyle | undefined) ?? 'normal';
    const rendered = renderTemplate(params.text, ctx);
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: rendered,
      style,
    });
  },

  setFlag(params, ctx) {
    if (typeof params.flag !== 'string') {
      throw new Error('效果 setFlag 缺少 flag 字段');
    }
    const value =
      params.value === undefined ? true : (params.value as FlagValue);
    if (isGlobalFlag(ctx.bundle, params.flag)) {
      ctx.emit({
        type: 'flagSet',
        scope: 'world',
        flag: params.flag,
        value,
      });
      return;
    }
    ctx.emit({
      type: 'flagSet',
      scope: 'player',
      playerId: ctx.playerId,
      flag: params.flag,
      value,
    });
    if (ctx.playerId) {
      checkAndCompleteActiveDungeon(ctx);
    }
  },

  giveItem(params, ctx) {
    if (typeof params.item !== 'string') {
      throw new Error('效果 giveItem 缺少 item 字段');
    }
    const count = Math.floor(
      typeof params.count === 'number' ? params.count : 1,
    );
    if (!Number.isFinite(count) || count <= 0) {
      return;
    }
    ctx.emit({
      type: 'itemAdded',
      playerId: ctx.playerId,
      item: params.item,
      count,
    });
  },

  takeItem(params, ctx) {
    if (typeof params.item !== 'string') {
      throw new Error('效果 takeItem 缺少 item 字段');
    }
    const requested = Math.floor(
      typeof params.count === 'number' ? params.count : 1,
    );
    if (!Number.isFinite(requested) || requested <= 0) {
      return;
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const owned = countItem(player.inventory, params.item);
    const actual = Math.min(owned, requested);
    if (actual > 0) {
      ctx.emit({
        type: 'itemRemoved',
        playerId: ctx.playerId,
        item: params.item,
        count: actual,
      });
    }
  },

  addStat(params, ctx) {
    if (
      typeof params.stat !== 'string' ||
      typeof params.amount !== 'number' ||
      !Number.isFinite(params.amount)
    ) {
      throw new Error('效果 addStat 参数无效');
    }
    const statDef = requireMutableStatDef(ctx.bundle, params.stat);
    const player = requirePlayer(ctx.state, ctx.playerId);

    let next: number;
    if (statDef.kind === 'resource') {
      const current = getStat(ctx.bundle, player, params.stat);
      const max = getStatMax(ctx.bundle, player, params.stat);
      next = Math.max(0, Math.min(max, current + params.amount));
    } else {
      const currentRaw = Object.hasOwn(player.stats, params.stat)
        ? (player.stats[params.stat] ?? statDef.default ?? 0)
        : (statDef.default ?? 0);
      next = currentRaw + params.amount;
    }

    ctx.emit({
      type: 'statSet',
      playerId: ctx.playerId,
      stat: params.stat,
      value: next,
    });
  },

  setStat(params, ctx) {
    if (
      typeof params.stat !== 'string' ||
      typeof params.value !== 'number' ||
      !Number.isFinite(params.value)
    ) {
      throw new Error('效果 setStat 参数无效');
    }
    requireMutableStatDef(ctx.bundle, params.stat);
    ctx.emit({
      type: 'statSet',
      playerId: ctx.playerId,
      stat: params.stat,
      value: params.value,
    });
  },

  moveTo(params, ctx) {
    if (typeof params.room !== 'string') {
      throw new Error('效果 moveTo 缺少 room 字段');
    }
    if (!Object.hasOwn(ctx.bundle.rooms, params.room)) {
      throw new Error(`未知房间：${params.room}`);
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const from = player.room;
    ctx.emit({
      type: 'playerMoved',
      playerId: ctx.playerId,
      from,
      to: params.room,
    });
    if (!Object.hasOwn(player.visitedRooms, params.room)) {
      ctx.emit({
        type: 'roomVisited',
        playerId: ctx.playerId,
        room: params.room,
      });
    }
  },

  if(params, ctx) {
    if (
      !params.cond ||
      typeof params.cond !== 'object' ||
      !Array.isArray(params.then)
    ) {
      throw new Error('效果 if 参数无效');
    }
    if (ctx.check(params.cond as Condition)) {
      ctx.run(params.then as Effect[]);
    } else if (Array.isArray(params.else)) {
      ctx.run(params.else as Effect[]);
    }
  },

  addClue(params, ctx) {
    if (typeof params.clue !== 'string') {
      throw new Error('效果 addClue 缺少 clue 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    if (Object.hasOwn(player.clues, params.clue)) {
      return;
    }
    const clueDef = requireClueDef(ctx.bundle, params.clue);
    ctx.emit({
      type: 'clueAdded',
      playerId: ctx.playerId,
      clue: clueDef.id,
    });
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: `发现线索：${clueDef.title}`,
      style: 'important',
    });
  },

  startQuest(params, ctx) {
    if (typeof params.quest !== 'string') {
      throw new Error('效果 startQuest 缺少 quest 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    if (Object.hasOwn(player.quests, params.quest)) {
      return;
    }
    const quest = requireQuestDef(ctx.bundle, params.quest);
    const firstStage = quest.stages[0];
    if (!firstStage) {
      throw new Error(`任务「${quest.id}」缺少阶段定义`);
    }
    ctx.emit({
      type: 'questStarted',
      playerId: ctx.playerId,
      quest: quest.id,
      stageId: firstStage.id,
    });
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: `接取任务：${quest.title}`,
      style: 'important',
    });
  },

  advanceQuest(params, ctx) {
    if (typeof params.quest !== 'string') {
      throw new Error('效果 advanceQuest 缺少 quest 字段');
    }
    const stageId = typeof params.stage === 'string' ? params.stage : undefined;
    advanceQuestStageWithEffects(params.quest, stageId, ctx);
  },

  completeQuest(params, ctx) {
    if (typeof params.quest !== 'string') {
      throw new Error('效果 completeQuest 缺少 quest 字段');
    }
    completeQuestWithEffects(params.quest, ctx);
  },

  startDialogue(params, ctx) {
    if (typeof params.dialogue !== 'string') {
      throw new Error('效果 startDialogue 缺少 dialogue 字段');
    }
    const dlg = requireDialogueDef(ctx.bundle, params.dialogue);
    const nodeId = typeof params.node === 'string' ? params.node : dlg.start;
    const node = Object.hasOwn(dlg.nodes, nodeId) ? dlg.nodes[nodeId] : undefined;
    if (!node) {
      throw new Error(`对话「${dlg.id}」缺少节点：${nodeId}`);
    }
    ctx.emit({
      type: 'dialogueStarted',
      playerId: ctx.playerId,
      dialogueId: dlg.id,
      nodeId: node.id,
    });
    if (node.effects && node.effects.length > 0) {
      ctx.run(node.effects);
    }
  },

  setPropState(params, ctx) {
    if (
      typeof params.prop !== 'string' ||
      typeof params.key !== 'string' ||
      params.value === undefined
    ) {
      throw new Error('效果 setPropState 参数无效');
    }
    ctx.emit({
      type: 'propStateSet',
      prop: params.prop,
      key: params.key,
      value: params.value as FlagValue,
      playerId: ctx.playerId,
    });
  },

  incPropState(params, ctx) {
    if (typeof params.prop !== 'string' || typeof params.key !== 'string') {
      throw new Error('效果 incPropState 参数无效');
    }
    const delta =
      typeof params.delta === 'number' && Number.isFinite(params.delta)
        ? params.delta
        : 1;
    const prev = getPropStateValue(
      ctx.state,
      params.prop,
      params.key,
      ctx.playerId,
    );
    const base = typeof prev === 'number' && Number.isFinite(prev) ? prev : 0;
    ctx.emit({
      type: 'propStateSet',
      prop: params.prop,
      key: params.key,
      value: base + delta,
      playerId: ctx.playerId,
    });
  },

  randomBranch(params, ctx) {
    if (!Array.isArray(params.branches) || params.branches.length === 0) {
      throw new Error('效果 randomBranch 缺少 branches 数组');
    }
    const branches = params.branches as Array<{
      weight?: number;
      effects: Effect[];
    }>;
    const weights = branches.map((b) =>
      typeof b.weight === 'number' && Number.isFinite(b.weight) && b.weight > 0
        ? b.weight
        : 1,
    );
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total <= 0) {
      return;
    }
    let roll = nextRandom(ctx.rng) * total;
    for (let i = 0; i < branches.length; i += 1) {
      roll -= weights[i]!;
      if (roll <= 0 || i === branches.length - 1) {
        const chosen = branches[i]!;
        if (Array.isArray(chosen.effects) && chosen.effects.length > 0) {
          ctx.run(chosen.effects);
        }
        return;
      }
    }
  },

  waitHours(params, ctx) {
    if (
      typeof params.hours !== 'number' ||
      !Number.isFinite(params.hours) ||
      params.hours <= 0
    ) {
      throw new Error('效果 waitHours 参数无效');
    }
    const ticks = Math.max(
      1,
      Math.round(params.hours * ctx.bundle.manifest.time.ticksPerHour),
    );
    ctx.emit({ type: 'timeAdvanced', ticks });
    expirePlayerStatuses(ctx);
  },

  addAffinity(params, ctx) {
    if (
      typeof params.npc !== 'string' ||
      typeof params.amount !== 'number' ||
      !Number.isFinite(params.amount)
    ) {
      throw new Error('效果 addAffinity 参数无效');
    }
    if (!Object.hasOwn(ctx.bundle.npcs, params.npc)) {
      throw new Error(`未知 NPC：${params.npc}`);
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const prev = Object.hasOwn(player.npcAffinity, params.npc)
      ? (player.npcAffinity[params.npc] ?? 0)
      : 0;
    const next = Math.max(-100, Math.min(100, Math.round(prev + params.amount)));
    ctx.emit({
      type: 'npcAffinityChanged',
      playerId: ctx.playerId,
      npc: params.npc,
      value: next,
    });
  },

  learnSkill(params, ctx) {
    if (typeof params.skill !== 'string') {
      throw new Error('效果 learnSkill 缺少 skill 字段');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const def = requireSkillDef(ctx.bundle, params.skill);
    if (!Object.hasOwn(player.skills, def.id)) {
      const level =
        typeof params.level === 'number' && Number.isFinite(params.level)
          ? Math.max(1, Math.min(def.maxLevel, Math.floor(params.level)))
          : 1;
      ctx.emit({
        type: 'skillLearned',
        playerId: ctx.playerId,
        skill: def.id,
        level,
      });
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: `你习得了「${def.name}」！`,
        style: 'important',
      });
      if (params.equip && Object.hasOwn(player.equippedSkills, def.slot)) {
        ctx.emit({
          type: 'skillEquipped',
          playerId: ctx.playerId,
          slot: def.slot,
          skill: def.id,
        });
      }
    }
  },

  addSkillXp(params, ctx) {
    if (
      typeof params.skill !== 'string' ||
      typeof params.amount !== 'number' ||
      !Number.isFinite(params.amount)
    ) {
      throw new Error('效果 addSkillXp 参数无效');
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    if (!Object.hasOwn(player.skills, params.skill)) {
      return;
    }
    grantSkillXp(ctx.bundle, player, params.skill, params.amount, ctx.emit);
  },

  startCombat(params, ctx) {
    if (typeof params.npc !== 'string') {
      throw new Error('效果 startCombat 缺少 npc 字段');
    }
    const mode = params.mode === 'real' ? 'real' : 'spar';
    const err = beginCombatSession(ctx, params.npc, mode);
    if (err) {
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: err,
        style: 'system',
      });
    }
  },

  unlockAppearance(params, ctx) {
    if (typeof params.appearance !== 'string') {
      throw new Error('效果 unlockAppearance 缺少 appearance 字段');
    }
    const appearances = ctx.bundle.manifest.appearances ?? [];
    const def = appearances.find((a) => a.id === params.appearance);
    if (!def) {
      throw new Error(`未知容貌形象：${params.appearance}`);
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    if (def.category !== 'default' && !player.unlockedAppearances?.includes(def.id)) {
      ctx.emit({
        type: 'appearanceUnlocked',
        playerId: ctx.playerId,
        appearanceId: def.id,
      });
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: `恭喜解锁全新人物容貌：「${def.name}」！`,
        style: 'important',
      });
    }
  },

  advanceRealm(params, ctx) {
    const realms = ctx.bundle.manifest.progression?.realms;
    if (!realms || realms.length === 0) {
      return;
    }
    const player = requirePlayer(ctx.state, ctx.playerId);
    const current = getCurrentRealmDef(ctx.bundle, player);
    const target =
      typeof params.realm === 'string'
        ? realms.find((r) => r.id === params.realm)
        : getNextRealmDef(ctx.bundle, player);
    if (!target || target.id === current?.id) {
      return;
    }
    advancePlayerRealm(ctx, target, current);
  },

  expandInventory(params, ctx) {
    const amountRaw = typeof params.amount === 'number' ? params.amount : 1;
    const requested = Math.max(1, Math.floor(amountRaw));
    const player = requirePlayer(ctx.state, ctx.playerId);
    const cap = getInventoryCapacity(ctx.bundle, player);
    if (!cap) {
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: '当前世界未启用行囊容量限制，无需扩容。',
        style: 'system',
      });
      return;
    }
    if (!cap.canExpand) {
      ctx.emit({
        type: 'log',
        playerId: ctx.playerId,
        text: `行囊容量已达最大上限（${cap.maxCapacity} ${cap.slotLabel}），无法继续拓展。`,
        style: 'system',
      });
      return;
    }
    const actualDelta = Math.min(requested, cap.maxCapacity - cap.capacity);
    const newCapacity = cap.capacity + actualDelta;
    ctx.emit({
      type: 'inventoryExpanded',
      playerId: ctx.playerId,
      amount: actualDelta,
      newCapacity,
      maxCapacity: cap.maxCapacity,
    });
    const customMsg =
      typeof params.message === 'string' && params.message.length > 0
        ? renderTemplate(params.message, ctx)
        : `行囊容量拓展了 ${actualDelta} ${cap.slotLabel}（当前 ${newCapacity}/${cap.maxCapacity} ${cap.slotLabel}）！`;
    ctx.emit({
      type: 'log',
      playerId: ctx.playerId,
      text: customMsg,
      style: 'important',
    });
  },

  applyStatus(params, ctx) {
    if (typeof params.status !== 'string') {
      throw new Error('效果 applyStatus 缺少 status 字段');
    }
    const duration =
      typeof params.durationTicks === 'number' &&
      Number.isFinite(params.durationTicks)
        ? params.durationTicks
        : undefined;
    const msg =
      typeof params.message === 'string' ? renderTemplate(params.message, ctx) : undefined;
    applyPlayerStatus(ctx, params.status, duration, msg);
  },

  clearStatus(params, ctx) {
    if (typeof params.status !== 'string') {
      throw new Error('效果 clearStatus 缺少 status 字段');
    }
    const msg =
      typeof params.message === 'string' ? renderTemplate(params.message, ctx) : undefined;
    clearPlayerStatus(ctx, params.status, 'cured', msg);
  },
};
