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
  type PvpBattleState,
} from '../state/types';
import { addToStacks, removeFromStacks } from '../systems/inventory';

export type GameEvent =
  | { type: 'log'; playerId: Id; text: string; style: LogStyle }
  | { type: 'playerMoved'; playerId: Id; from: Id; to: Id }
  | { type: 'roomVisited'; playerId: Id; room: Id }
  | { type: 'itemAdded'; playerId: Id; item: Id; count: number }
  | { type: 'itemRemoved'; playerId: Id; item: Id; count: number }
  | { type: 'roomItemAdded'; room: Id; item: Id; count: number; playerId?: Id }
  | { type: 'roomItemRemoved'; room: Id; item: Id; count: number; playerId?: Id }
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
  | { type: 'propStateSet'; prop: Id; key: string; value: FlagValue; playerId?: Id }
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
  | { type: 'pvpBattleCreated'; battle: PvpBattleState }
  | { type: 'pvpBattleUpdated'; battle: PvpBattleState }
  | { type: 'pvpBattleClosed'; battleId: Id; playerId?: Id }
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
  | { type: 'realmAdvanced'; playerId: Id; fromRealmId?: Id; toRealmId: Id }
  | { type: 'appearanceUnlocked'; playerId: Id; appearanceId: Id }
  | { type: 'appearanceSelected'; playerId: Id; appearanceId: Id }
  | {
      type: 'inventoryExpanded';
      playerId: Id;
      amount: number;
      newCapacity: number;
      maxCapacity: number;
    }
  | {
      type: 'statusApplied';
      playerId: Id;
      statusId: Id;
      appliedAtTick: number;
      expiresAtTick: number;
    }
  | {
      type: 'statusRemoved';
      playerId: Id;
      statusId: Id;
      reason: 'expired' | 'cured';
    }
  | {
      type: 'dungeonEntered';
      playerId: Id;
      dungeonId: Id;
      entryRoom: Id;
      returnRoomId: Id;
      tick: number;
    }
  | {
      type: 'dungeonLeft';
      playerId: Id;
      dungeonId: Id;
      returnRoomId: Id;
    }
  | {
      type: 'dungeonReset';
      playerId: Id;
      dungeonId: Id;
      entryRoom: Id;
      tick: number;
    }
  | {
      type: 'dungeonCleared';
      playerId: Id;
      dungeonId: Id;
      tick: number;
    }
  | {
      type: 'idleStarted';
      playerId: Id;
      activityId: Id;
      tick: number;
    }
  | {
      type: 'idleTicked';
      playerId: Id;
      activityId: Id;
      settledTick: number;
      addedCycles: number;
      addedTicks: number;
      statsDelta: Record<Id, number>;
      skillXpDelta: number;
      itemsDelta: Record<Id, number>;
    }
  | {
      type: 'idleStopped';
      playerId: Id;
      activityId: Id;
    }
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
      realmId?: Id;
      appearanceId?: Id;
      unlockedAppearances?: Id[];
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

export function buildDungeonInstanceState(
  bundle: WorldBundle,
  dungeonId: Id,
  playerId: Id,
  tick: number,
): {
  instanceId: Id;
  roomItems: Record<Id, ItemStack[]>;
  propStates: Record<Id, Record<string, FlagValue>>;
} | null {
  const def = bundle.manifest.dungeons?.find((d) => d.id === dungeonId);
  if (!def) {
    return null;
  }
  const roomItems: Record<Id, ItemStack[]> = {};
  const propStates: Record<Id, Record<string, FlagValue>> = {};
  for (const room of Object.values(bundle.rooms)) {
    if (room.area !== def.areaId) {
      continue;
    }
    roomItems[room.id] = room.items.map((s) => ({
      item: s.item,
      count: s.count,
    }));
    for (const prop of room.props ?? []) {
      propStates[prop.id] = prop.initialState ? { ...prop.initialState } : {};
    }
  }
  return {
    instanceId: `${def.id}#${playerId}#${tick}`,
    roomItems,
    propStates,
  };
}

function getPlayerScopedRoomItems(
  state: GameState,
  roomId: Id,
  playerId?: Id,
): Record<Id, ItemStack[]> | undefined {
  if (!playerId || !Object.hasOwn(state.players, playerId)) {
    return undefined;
  }
  const player = state.players[playerId];
  const inst = player?.activeDungeon?.roomItems;
  if (inst && Object.hasOwn(inst, roomId)) {
    return inst;
  }
  return undefined;
}

function getPlayerScopedPropStates(
  state: GameState,
  propId: Id,
  playerId?: Id,
): Record<Id, Record<string, FlagValue>> | undefined {
  if (!playerId || !Object.hasOwn(state.players, playerId)) {
    return undefined;
  }
  const player = state.players[playerId];
  const inst = player?.activeDungeon?.propStates;
  if (inst && Object.hasOwn(inst, propId)) {
    return inst;
  }
  return undefined;
}

export function getRoomStacks(
  state: GameState,
  roomId: Id,
  playerId?: Id,
): ItemStack[] | undefined {
  const scoped = getPlayerScopedRoomItems(state, roomId, playerId);
  if (scoped) {
    return scoped[roomId];
  }
  return Object.hasOwn(state.world.roomItems, roomId)
    ? state.world.roomItems[roomId]
    : undefined;
}

export function getPropStateValue(
  state: GameState,
  propId: Id,
  key: string,
  playerId?: Id,
): FlagValue | undefined {
  const scoped = getPlayerScopedPropStates(state, propId, playerId);
  const mapSource = scoped ?? state.world.propStates;
  if (!Object.hasOwn(mapSource, propId)) {
    return undefined;
  }
  const propMap = mapSource[propId];
  if (!propMap || !Object.hasOwn(propMap, key)) {
    return undefined;
  }
  return propMap[key];
}

function resetDungeonAreaInState(
  bundle: WorldBundle,
  player: PlayerState,
  dungeonId: Id,
  tick: number,
): ReturnType<typeof buildDungeonInstanceState> {
  const def = bundle.manifest.dungeons?.find((d) => d.id === dungeonId);
  if (!def) {
    return null;
  }
  for (const room of Object.values(bundle.rooms)) {
    if (room.area !== def.areaId) {
      continue;
    }
    for (const prop of room.props ?? []) {
      if (Object.hasOwn(player.puzzleProgress, prop.id)) {
        delete player.puzzleProgress[prop.id];
      }
    }
  }
  if (def.clearFlag && Object.hasOwn(player.flags, def.clearFlag)) {
    delete player.flags[def.clearFlag];
  }
  for (const flagKey of def.resetFlags ?? []) {
    if (Object.hasOwn(player.flags, flagKey)) {
      delete player.flags[flagKey];
    }
  }
  return buildDungeonInstanceState(bundle, dungeonId, player.id, tick);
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
      const scoped = getPlayerScopedRoomItems(state, ev.room, ev.playerId);
      const targetMap = scoped ?? state.world.roomItems;
      let stacks = Object.hasOwn(targetMap, ev.room) ? targetMap[ev.room] : undefined;
      if (!stacks) {
        stacks = [];
        targetMap[ev.room] = stacks;
      }
      addToStacks(stacks, def, ev.count);
      return;
    }

    case 'roomItemRemoved': {
      requireRoom(bundle, ev.room);
      const stacks = getRoomStacks(state, ev.room, ev.playerId);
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
      const scoped = getPlayerScopedPropStates(state, ev.prop, ev.playerId);
      const targetMap = scoped ?? state.world.propStates;
      let propMap = Object.hasOwn(targetMap, ev.prop)
        ? targetMap[ev.prop]
        : undefined;
      if (!propMap) {
        propMap = {};
        targetMap[ev.prop] = propMap;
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

    case 'pvpBattleCreated': {
      if (!state.pvpBattles) {
        state.pvpBattles = {};
      }
      state.pvpBattles[ev.battle.battleId] = structuredClone(ev.battle);
      return;
    }

    case 'pvpBattleUpdated': {
      if (!state.pvpBattles) {
        state.pvpBattles = {};
      }
      const nextBattle = structuredClone(ev.battle);
      state.pvpBattles[nextBattle.battleId] = nextBattle;
      if (nextBattle.status === 'active') {
        const cPlayer = state.players[nextBattle.challengerId];
        const dPlayer = state.players[nextBattle.defenderId];
        if (cPlayer) cPlayer.activePvpBattleId = nextBattle.battleId;
        if (dPlayer) dPlayer.activePvpBattleId = nextBattle.battleId;
      }
      return;
    }

    case 'pvpBattleClosed': {
      if (ev.playerId) {
        const player = Object.hasOwn(state.players, ev.playerId)
          ? state.players[ev.playerId]
          : undefined;
        if (player && player.activePvpBattleId === ev.battleId) {
          player.activePvpBattleId = null;
        }
        const stillReferenced = Object.values(state.players).some(
          (p) => p.activePvpBattleId === ev.battleId,
        );
        if (!stillReferenced && state.pvpBattles) {
          delete state.pvpBattles[ev.battleId];
        }
        return;
      }
      for (const p of Object.values(state.players)) {
        if (p.activePvpBattleId === ev.battleId) {
          p.activePvpBattleId = null;
        }
      }
      if (state.pvpBattles) {
        delete state.pvpBattles[ev.battleId];
      }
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
      if (player.afterlife !== undefined) {
        player.afterlife = null;
      }
      player.combat = null;
      if (player.activeDungeon) {
        const destArea = bundle.rooms[ev.room]?.area;
        const dungeonDef = bundle.manifest.dungeons?.find(
          (d) => d.id === player.activeDungeon?.dungeonId,
        );
        if (!dungeonDef || destArea !== dungeonDef.areaId) {
          player.activeDungeon = null;
        }
      }
      return;
    }

    case 'realmAdvanced': {
      const player = requirePlayer(state, ev.playerId);
      player.realmId = ev.toRealmId;
      return;
    }

    case 'appearanceUnlocked': {
      const player = requirePlayer(state, ev.playerId);
      const list = player.unlockedAppearances ?? [];
      if (!list.includes(ev.appearanceId)) {
        player.unlockedAppearances = [...list, ev.appearanceId];
      }
      return;
    }

    case 'appearanceSelected': {
      const player = requirePlayer(state, ev.playerId);
      player.appearanceId = ev.appearanceId;
      return;
    }

    case 'inventoryExpanded': {
      const player = requirePlayer(state, ev.playerId);
      const invCfg = bundle.manifest.inventory;
      const baseSlots = invCfg?.baseSlots ?? 0;
      const maxSlots = invCfg ? Math.max(baseSlots, invCfg.maxSlots) : Infinity;
      const prevBonus = Math.max(0, player.inventoryBonusSlots ?? 0);
      const nextBonus = prevBonus + Math.max(0, Math.floor(ev.amount));
      const clampedBonus = Number.isFinite(maxSlots)
        ? Math.min(nextBonus, Math.max(0, maxSlots - baseSlots))
        : nextBonus;
      player.inventoryBonusSlots = clampedBonus;
      return;
    }

    case 'statusApplied': {
      const player = requirePlayer(state, ev.playerId);
      if (!player.statuses) {
        player.statuses = {};
      }
      player.statuses[ev.statusId] = {
        statusId: ev.statusId,
        appliedAtTick: ev.appliedAtTick,
        expiresAtTick: ev.expiresAtTick,
      };
      return;
    }

    case 'statusRemoved': {
      const player = requirePlayer(state, ev.playerId);
      if (player.statuses && Object.hasOwn(player.statuses, ev.statusId)) {
        delete player.statuses[ev.statusId];
      }
      return;
    }

    case 'dungeonEntered': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.entryRoom);
      const instance = resetDungeonAreaInState(
        bundle,
        player,
        ev.dungeonId,
        ev.tick,
      );
      player.activeDungeon = {
        dungeonId: ev.dungeonId,
        returnRoomId: ev.returnRoomId,
        enteredAtTick: ev.tick,
        clearedInRun: false,
        ...(instance ? instance : {}),
      };
      if (!player.dungeonRecords) {
        player.dungeonRecords = {};
      }
      const prevRec = player.dungeonRecords[ev.dungeonId];
      player.dungeonRecords[ev.dungeonId] = {
        clearCount: prevRec?.clearCount ?? 0,
        ...(prevRec?.firstClearedAtTick !== undefined
          ? { firstClearedAtTick: prevRec.firstClearedAtTick }
          : {}),
        ...(prevRec?.lastClearedAtTick !== undefined
          ? { lastClearedAtTick: prevRec.lastClearedAtTick }
          : {}),
        lastEnteredAtTick: ev.tick,
      };
      player.room = ev.entryRoom;
      player.visitedRooms[ev.entryRoom] = true;
      return;
    }

    case 'dungeonLeft': {
      const player = requirePlayer(state, ev.playerId);
      const destRoom = Object.hasOwn(bundle.rooms, ev.returnRoomId)
        ? ev.returnRoomId
        : bundle.manifest.start.room;
      player.activeDungeon = null;
      player.room = destRoom;
      player.visitedRooms[destRoom] = true;
      return;
    }

    case 'dungeonReset': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.entryRoom);
      const instance = resetDungeonAreaInState(
        bundle,
        player,
        ev.dungeonId,
        ev.tick,
      );
      if (player.activeDungeon && player.activeDungeon.dungeonId === ev.dungeonId) {
        player.activeDungeon.enteredAtTick = ev.tick;
        player.activeDungeon.clearedInRun = false;
        if (instance) {
          player.activeDungeon.instanceId = instance.instanceId;
          player.activeDungeon.roomItems = instance.roomItems;
          player.activeDungeon.propStates = instance.propStates;
        }
      }
      player.room = ev.entryRoom;
      player.visitedRooms[ev.entryRoom] = true;
      return;
    }

    case 'dungeonCleared': {
      const player = requirePlayer(state, ev.playerId);
      if (player.activeDungeon && player.activeDungeon.dungeonId === ev.dungeonId) {
        player.activeDungeon.clearedInRun = true;
      }
      if (!player.dungeonRecords) {
        player.dungeonRecords = {};
      }
      const prev = player.dungeonRecords[ev.dungeonId];
      player.dungeonRecords[ev.dungeonId] = {
        clearCount: (prev?.clearCount ?? 0) + 1,
        firstClearedAtTick: prev?.firstClearedAtTick ?? ev.tick,
        lastClearedAtTick: ev.tick,
        ...(prev?.lastEnteredAtTick !== undefined
          ? { lastEnteredAtTick: prev.lastEnteredAtTick }
          : {}),
      };
      return;
    }

    case 'idleStarted': {
      const player = requirePlayer(state, ev.playerId);
      player.activeIdle = {
        activityId: ev.activityId,
        startedAtTick: ev.tick,
        lastSettledTick: ev.tick,
        totalCycles: 0,
        totalTicks: 0,
        accumulatedStats: {},
        accumulatedSkillXp: 0,
        accumulatedItems: {},
      };
      return;
    }

    case 'idleTicked': {
      const player = requirePlayer(state, ev.playerId);
      if (!player.activeIdle || player.activeIdle.activityId !== ev.activityId) {
        return;
      }
      const idle = player.activeIdle;
      idle.lastSettledTick = ev.settledTick;
      idle.totalCycles += ev.addedCycles;
      idle.totalTicks += ev.addedTicks;
      idle.accumulatedSkillXp += ev.skillXpDelta;
      for (const [statId, delta] of Object.entries(ev.statsDelta)) {
        idle.accumulatedStats[statId] =
          (idle.accumulatedStats[statId] ?? 0) + delta;
      }
      for (const [itemId, count] of Object.entries(ev.itemsDelta)) {
        idle.accumulatedItems[itemId] =
          (idle.accumulatedItems[itemId] ?? 0) + count;
      }
      return;
    }

    case 'idleStopped': {
      const player = requirePlayer(state, ev.playerId);
      player.activeIdle = null;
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
      player.statuses = {};
      player.activeDungeon = null;
      player.activeIdle = null;
      player.profile = structuredClone(ev.profile);
      if (ev.realmId !== undefined) {
        player.realmId = ev.realmId;
      } else {
        delete player.realmId;
      }
      if (ev.appearanceId !== undefined) {
        player.appearanceId = ev.appearanceId;
      }
      if (ev.unlockedAppearances !== undefined) {
        player.unlockedAppearances = [...ev.unlockedAppearances];
      }
      return;
    }
  }
}
