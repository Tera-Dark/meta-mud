import type {
  ClueDef,
  DialogueDef,
  FlagValue,
  Id,
  ItemDef,
  ItemStack,
  QuestDef,
  RoomDef,
  SkillDef,
  WorldBundle,
} from '../content/types';
import {
  type CombatState,
  type GameState,
  LOG_LIMIT,
  type LogStyle,
  type PlayerOriginProfile,
  type PlayerSkillRecord,
  type PlayerState,
} from '../state/types';
import { addToStacks, removeFromStacks } from '../systems/inventory';

export type GameEvent =
  | { type: 'log'; playerId: Id; text: string; style: LogStyle }
  | { type: 'playerMoved'; playerId: Id; from: Id; to: Id }
  | { type: 'roomVisited'; playerId: Id; room: Id }
  | { type: 'itemAdded'; playerId: Id; item: Id; count: number }
  | { type: 'itemRemoved'; playerId: Id; item: Id; count: number }
  | { type: 'roomItemAdded'; room: Id; item: Id; count: number }
  | { type: 'roomItemRemoved'; room: Id; item: Id; count: number }
  | { type: 'equipped'; playerId: Id; slot: Id; item: Id }
  | { type: 'unequipped'; playerId: Id; slot: Id; item: Id }
  | { type: 'statSet'; playerId: Id; stat: Id; value: number }
  | {
      type: 'flagSet';
      scope: 'player' | 'world';
      playerId?: Id;
      flag: Id;
      value: FlagValue;
    }
  | { type: 'timeAdvanced'; ticks: number }
  | { type: 'clueAdded'; playerId: Id; clue: Id }
  | { type: 'questStarted'; playerId: Id; quest: Id; stageId: Id }
  | { type: 'questAdvanced'; playerId: Id; quest: Id; stageId: Id }
  | { type: 'questCompleted'; playerId: Id; quest: Id }
  | { type: 'eventTriggered'; playerId: Id; eventId: Id }
  | {
      type: 'dialogueStarted';
      playerId: Id;
      dialogueId: Id;
      nodeId: Id;
      npcId?: Id;
    }
  | { type: 'dialogueMoved'; playerId: Id; nodeId: Id }
  | { type: 'dialogueEnded'; playerId: Id }
  | { type: 'propStateSet'; prop: Id; key: string; value: FlagValue }
  | { type: 'puzzleProgressed'; playerId: Id; prop: Id; steps: string[] }
  | { type: 'roomSearched'; playerId: Id; room: Id }
  | { type: 'npcAffinityChanged'; playerId: Id; npc: Id; value: number }
  | { type: 'skillLearned'; playerId: Id; skill: Id; level: number }
  | { type: 'skillXpAdded'; playerId: Id; skill: Id; level: number; xp: number }
  | { type: 'skillEquipped'; playerId: Id; slot: Id; skill: Id }
  | { type: 'skillUnequipped'; playerId: Id; slot: Id; skill: Id }
  | { type: 'combatStarted'; playerId: Id; combat: CombatState }
  | { type: 'combatUpdated'; playerId: Id; combat: CombatState }
  | { type: 'combatEnded'; playerId: Id; outcome: CombatState['outcome']; npcId: Id }
  | {
      type: 'playerEnteredAfterlife';
      playerId: Id;
      cause: string;
      killerName?: string;
      roomId: Id;
      roomName: string;
      tick: number;
    }
  | { type: 'playerRevived'; playerId: Id; room: Id }
  | {
      type: 'playerReincarnated';
      playerId: Id;
      name: string;
      room: Id;
      stats: Record<Id, number>;
      inventory: ItemStack[];
      equipment: Record<Id, Id | null>;
      flags: Record<Id, FlagValue>;
      skills: Record<Id, PlayerSkillRecord>;
      equippedSkills: Record<Id, Id | null>;
      profile: PlayerOriginProfile;
    };

export function findPlayer(
  state: GameState,
  playerId: Id,
): PlayerState | undefined {
  if (!Object.hasOwn(state.players, playerId)) {
    return undefined;
  }
  return state.players[playerId];
}

export function requirePlayer(state: GameState, playerId: Id): PlayerState {
  const player = findPlayer(state, playerId);
  if (!player) {
    throw new Error(`玩家不存在：${playerId}`);
  }
  return player;
}

export function requireItemDef(bundle: WorldBundle, itemId: Id): ItemDef {
  if (!Object.hasOwn(bundle.items, itemId)) {
    throw new Error(`未知物品：${itemId}`);
  }
  const def = bundle.items[itemId];
  if (!def) {
    throw new Error(`未知物品：${itemId}`);
  }
  return def;
}

export function requireRoom(bundle: WorldBundle, roomId: Id): RoomDef {
  if (!Object.hasOwn(bundle.rooms, roomId)) {
    throw new Error(`未知房间：${roomId}`);
  }
  const room = bundle.rooms[roomId];
  if (!room) {
    throw new Error(`未知房间：${roomId}`);
  }
  return room;
}

export function requireClueDef(bundle: WorldBundle, clueId: Id): ClueDef {
  const clues = bundle.clues;
  if (!clues || !Object.hasOwn(clues, clueId) || !clues[clueId]) {
    throw new Error(`未知线索：${clueId}`);
  }
  return clues[clueId]!;
}

export function requireQuestDef(bundle: WorldBundle, questId: Id): QuestDef {
  const quests = bundle.quests;
  if (!quests || !Object.hasOwn(quests, questId) || !quests[questId]) {
    throw new Error(`未知任务：${questId}`);
  }
  return quests[questId]!;
}

export function requireSkillDef(bundle: WorldBundle, skillId: Id): SkillDef {
  const skills = bundle.skills;
  if (!skills || !Object.hasOwn(skills, skillId) || !skills[skillId]) {
    throw new Error(`未知技能：${skillId}`);
  }
  return skills[skillId]!;
}

export function requireDialogueDef(
  bundle: WorldBundle,
  dialogueId: Id,
): DialogueDef {
  const dialogues = bundle.dialogues;
  if (
    !dialogues ||
    !Object.hasOwn(dialogues, dialogueId) ||
    !dialogues[dialogueId]
  ) {
    throw new Error(`未知对话：${dialogueId}`);
  }
  return dialogues[dialogueId]!;
}

export function getRoomStacks(
  state: GameState,
  roomId: Id,
): ItemStack[] | undefined {
  return Object.hasOwn(state.world.roomItems, roomId)
    ? state.world.roomItems[roomId]
    : undefined;
}

export function getPropStateValue(
  state: GameState,
  propId: Id,
  key: string,
): FlagValue | undefined {
  if (!Object.hasOwn(state.world.propStates, propId)) {
    return undefined;
  }
  const propMap = state.world.propStates[propId];
  if (!propMap || !Object.hasOwn(propMap, key)) {
    return undefined;
  }
  return propMap[key];
}

/**
 * 将单个事件原地应用到游戏状态；这是唯一允许改变状态的入口（除随机数推进外）。
 */
export function applyEvent(
  state: GameState,
  bundle: WorldBundle,
  ev: GameEvent,
): void {
  switch (ev.type) {
    case 'log': {
      const player = requirePlayer(state, ev.playerId);
      player.log.push({
        tick: state.world.tick,
        text: ev.text,
        style: ev.style,
      });
      if (player.log.length > LOG_LIMIT) {
        player.log.splice(0, player.log.length - LOG_LIMIT);
      }
      return;
    }

    case 'playerMoved': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.to);
      player.room = ev.to;
      return;
    }

    case 'roomVisited': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.room);
      player.visitedRooms[ev.room] = true;
      return;
    }

    case 'itemAdded': {
      const player = requirePlayer(state, ev.playerId);
      const def = requireItemDef(bundle, ev.item);
      addToStacks(player.inventory, def, ev.count);
      return;
    }

    case 'itemRemoved': {
      const player = requirePlayer(state, ev.playerId);
      removeFromStacks(player.inventory, ev.item, ev.count);
      return;
    }

    case 'roomItemAdded': {
      requireRoom(bundle, ev.room);
      const def = requireItemDef(bundle, ev.item);
      let stacks = getRoomStacks(state, ev.room);
      if (!stacks) {
        stacks = [];
        state.world.roomItems[ev.room] = stacks;
      }
      addToStacks(stacks, def, ev.count);
      return;
    }

    case 'roomItemRemoved': {
      requireRoom(bundle, ev.room);
      const stacks = getRoomStacks(state, ev.room);
      if (stacks) {
        removeFromStacks(stacks, ev.item, ev.count);
      }
      return;
    }

    case 'equipped': {
      const player = requirePlayer(state, ev.playerId);
      removeFromStacks(player.inventory, ev.item, 1);
      player.equipment[ev.slot] = ev.item;
      return;
    }

    case 'unequipped': {
      const player = requirePlayer(state, ev.playerId);
      const def = requireItemDef(bundle, ev.item);
      player.equipment[ev.slot] = null;
      addToStacks(player.inventory, def, 1);
      return;
    }

    case 'statSet': {
      const player = requirePlayer(state, ev.playerId);
      player.stats[ev.stat] = ev.value === 0 ? 0 : ev.value;
      return;
    }

    case 'flagSet': {
      if (ev.scope === 'world') {
        state.world.flags[ev.flag] = ev.value;
        return;
      }
      if (ev.playerId === undefined) {
        throw new Error('玩家标记缺少 playerId');
      }
      const player = requirePlayer(state, ev.playerId);
      player.flags[ev.flag] = ev.value;
      return;
    }

    case 'timeAdvanced': {
      state.world.tick += ev.ticks;
      return;
    }

    case 'clueAdded': {
      const player = requirePlayer(state, ev.playerId);
      requireClueDef(bundle, ev.clue);
      if (!Object.hasOwn(player.clues, ev.clue)) {
        player.clues[ev.clue] = { discoveredAt: state.world.tick };
      }
      return;
    }

    case 'questStarted': {
      const player = requirePlayer(state, ev.playerId);
      requireQuestDef(bundle, ev.quest);
      player.quests[ev.quest] = {
        status: 'active',
        stageId: ev.stageId,
        startedAt: state.world.tick,
      };
      return;
    }

    case 'questAdvanced': {
      const player = requirePlayer(state, ev.playerId);
      requireQuestDef(bundle, ev.quest);
      const current = Object.hasOwn(player.quests, ev.quest)
        ? player.quests[ev.quest]
        : undefined;
      if (current) {
        current.stageId = ev.stageId;
      }
      return;
    }

    case 'questCompleted': {
      const player = requirePlayer(state, ev.playerId);
      requireQuestDef(bundle, ev.quest);
      const current = Object.hasOwn(player.quests, ev.quest)
        ? player.quests[ev.quest]
        : undefined;
      if (current) {
        current.status = 'completed';
        current.completedAt = state.world.tick;
      }
      return;
    }

    case 'eventTriggered': {
      const player = requirePlayer(state, ev.playerId);
      player.triggeredEvents[ev.eventId] = true;
      return;
    }

    case 'dialogueStarted': {
      const player = requirePlayer(state, ev.playerId);
      const dlg = requireDialogueDef(bundle, ev.dialogueId);
      if (!Object.hasOwn(dlg.nodes, ev.nodeId)) {
        throw new Error(`未知对话节点：${ev.nodeId}`);
      }
      const next: PlayerState['activeDialogue'] = {
        dialogueId: ev.dialogueId,
        nodeId: ev.nodeId,
      };
      if (ev.npcId !== undefined) {
        next.npcId = ev.npcId;
      }
      player.activeDialogue = next;
      return;
    }

    case 'dialogueMoved': {
      const player = requirePlayer(state, ev.playerId);
      if (player.activeDialogue) {
        const dlg = requireDialogueDef(bundle, player.activeDialogue.dialogueId);
        if (!Object.hasOwn(dlg.nodes, ev.nodeId)) {
          throw new Error(`未知对话节点：${ev.nodeId}`);
        }
        player.activeDialogue.nodeId = ev.nodeId;
      }
      return;
    }

    case 'dialogueEnded': {
      const player = requirePlayer(state, ev.playerId);
      player.activeDialogue = null;
      return;
    }

    case 'propStateSet': {
      let propMap = Object.hasOwn(state.world.propStates, ev.prop)
        ? state.world.propStates[ev.prop]
        : undefined;
      if (!propMap) {
        propMap = {};
        state.world.propStates[ev.prop] = propMap;
      }
      propMap[ev.key] = ev.value;
      return;
    }

    case 'puzzleProgressed': {
      const player = requirePlayer(state, ev.playerId);
      player.puzzleProgress[ev.prop] = [...ev.steps];
      return;
    }

    case 'roomSearched': {
      requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.room);
      return;
    }

    case 'npcAffinityChanged': {
      const player = requirePlayer(state, ev.playerId);
      player.npcAffinity[ev.npc] = ev.value;
      return;
    }

    case 'skillLearned': {
      const player = requirePlayer(state, ev.playerId);
      if (!Object.hasOwn(player.skills, ev.skill)) {
        player.skills[ev.skill] = { level: ev.level, xp: 0 };
      }
      return;
    }

    case 'skillXpAdded': {
      const player = requirePlayer(state, ev.playerId);
      player.skills[ev.skill] = { level: ev.level, xp: ev.xp };
      return;
    }

    case 'skillEquipped': {
      const player = requirePlayer(state, ev.playerId);
      player.equippedSkills[ev.slot] = ev.skill;
      return;
    }

    case 'skillUnequipped': {
      const player = requirePlayer(state, ev.playerId);
      player.equippedSkills[ev.slot] = null;
      return;
    }

    case 'combatStarted': {
      const player = requirePlayer(state, ev.playerId);
      player.combat = structuredClone(ev.combat);
      return;
    }

    case 'combatUpdated': {
      const player = requirePlayer(state, ev.playerId);
      player.combat = structuredClone(ev.combat);
      return;
    }

    case 'combatEnded': {
      const player = requirePlayer(state, ev.playerId);
      player.combat = null;
      return;
    }

    case 'playerEnteredAfterlife': {
      const player = requirePlayer(state, ev.playerId);
      player.afterlife = {
        active: true,
        cause: ev.cause,
        ...(ev.killerName !== undefined ? { killerName: ev.killerName } : {}),
        diedAtRoomId: ev.roomId,
        diedAtRoomName: ev.roomName,
        diedAtTick: ev.tick,
      };
      if (player.profile) {
        player.profile.deathCount += 1;
      } else {
        player.profile = {
          talentIds: [],
          talentNames: [],
          rolledStats: {},
          reincarnationCount: 1,
          deathCount: 1,
        };
      }
      return;
    }

    case 'playerRevived': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.room);
      player.room = ev.room;
      player.visitedRooms[ev.room] = true;
      player.afterlife = null;
      player.combat = null;
      return;
    }

    case 'playerReincarnated': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.room);
      player.name = ev.name;
      player.room = ev.room;
      player.stats = { ...ev.stats };
      player.inventory = ev.inventory.map((s) => ({ item: s.item, count: s.count }));
      player.equipment = { ...ev.equipment };
      player.flags = { ...ev.flags };
      player.visitedRooms = { [ev.room]: true };
      player.clues = {};
      player.quests = {};
      player.triggeredEvents = {};
      player.activeDialogue = null;
      player.puzzleProgress = {};
      player.npcAffinity = {};
      player.skills = structuredClone(ev.skills);
      player.equippedSkills = { ...ev.equippedSkills };
      player.combat = null;
      player.afterlife = null;
      player.profile = structuredClone(ev.profile);
      return;
    }
  }
}
