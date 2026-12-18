import type {
  FlagValue,
  Id,
  ItemStack,
  WorldBundle,
} from '../content/types';
import { buildDungeonInstanceState } from '../engine/events';
import { fillMissingPlayerStats, seedMissingPropStates } from '../state/newGame';
import { cleanPlayerAppearanceAndRealm } from '../systems/progression';
import type {
  ActiveDialogueState,
  ActiveDungeonState,
  ActiveIdleState,
  AfterlifeState,
  CombatChargeState,
  CombatState,
  DungeonRecord,
  GameState,
  LogEntry,
  LogStyle,
  PlayerClueRecord,
  PlayerOriginProfile,
  PlayerQuestRecord,
  PlayerSkillRecord,
  PlayerState,
  PlayerStatusRecord,
  WorldState,
} from '../state/types';
import { addToStacks } from '../systems/inventory';

export const SAVE_FORMAT = 'meta-mud-save';
export const PLAYER_SAVE_FORMAT = 'meta-mud-player-save';
export const WORLD_SAVE_FORMAT = 'meta-mud-world-save';
export const SAVE_FORMAT_VERSION = 1;

export interface SaveMeta {
  savedAt: number;
}

export interface SplitSaveMeta extends SaveMeta {
  worldId: Id;
  worldVersion: string;
}

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  formatVersion: number;
  savedAt: number;
  worldId: Id;
  worldVersion: string;
  state: GameState;
}

export interface PlayerSaveEnvelope {
  format: typeof PLAYER_SAVE_FORMAT;
  formatVersion: number;
  savedAt: number;
  worldId: Id;
  worldVersion: string;
  player: PlayerState;
}

export interface WorldSaveEnvelope {
  format: typeof WORLD_SAVE_FORMAT;
  formatVersion: number;
  savedAt: number;
  worldId: Id;
  worldVersion: string;
  rng: number;
  world: WorldState;
}

export interface LoadSaveResult {
  state: GameState;
  warnings: string[];
  savedAt: number;
}

export interface LoadPlayerSaveResult {
  player: PlayerState;
  warnings: string[];
  savedAt: number;
}

export interface LoadWorldSaveResult {
  world: WorldState;
  rng: number;
  warnings: string[];
  savedAt: number;
}

/**
 * 存档解析、版本或世界校验失败时抛出的错误。
 */
export class SaveLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveLoadError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function setOwnProp<T>(
  target: Record<string, T>,
  key: string,
  value: T,
): void {
  if (key === '__proto__') {
    Object.defineProperty(target, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
    return;
  }
  target[key] = value;
}

function isFlagValue(value: unknown): value is FlagValue {
  return (
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    typeof value === 'string'
  );
}

function isLogStyle(value: unknown): value is LogStyle {
  return (
    value === 'normal' ||
    value === 'system' ||
    value === 'say' ||
    value === 'important' ||
    value === 'error'
  );
}

function applyRename(id: Id, idRenames: Record<Id, Id>): Id {
  return Object.hasOwn(idRenames, id) ? idRenames[id]! : id;
}

function cloneFlags(rawFlags: Record<string, unknown>): Record<Id, FlagValue> {
  const flags: Record<Id, FlagValue> = {};
  for (const [key, value] of Object.entries(rawFlags)) {
    if (!isFlagValue(value)) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    setOwnProp(flags, key, value);
  }
  return flags;
}

function cloneJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(cloneJsonValue);
  }
  if (isRecord(value)) {
    const cloned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      setOwnProp(cloned, key, cloneJsonValue(entry));
    }
    return cloned;
  }
  return value;
}

function cleanItemStacks(
  rawStacks: unknown,
  bundle: WorldBundle,
  warnRemovedItem: (itemId: Id) => void,
  target: ItemStack[] = [],
): ItemStack[] {
  if (!Array.isArray(rawStacks)) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  const { idRenames } = bundle.manifest;
  for (const rawStack of rawStacks) {
    if (
      !isRecord(rawStack) ||
      typeof rawStack.item !== 'string' ||
      typeof rawStack.count !== 'number' ||
      !Number.isFinite(rawStack.count)
    ) {
      throw new SaveLoadError('不是有效的存档文件');
    }

    const renamedItem = applyRename(rawStack.item, idRenames);
    if (!Object.hasOwn(bundle.items, renamedItem)) {
      warnRemovedItem(renamedItem);
      continue;
    }

    if (rawStack.count > 0) {
      target.push({ item: renamedItem, count: rawStack.count });
    }
  }

  return target;
}

function cleanLog(rawLog: unknown): LogEntry[] {
  if (!Array.isArray(rawLog)) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  const log: LogEntry[] = [];
  for (const entry of rawLog) {
    if (
      !isRecord(entry) ||
      typeof entry.tick !== 'number' ||
      !Number.isFinite(entry.tick) ||
      typeof entry.text !== 'string' ||
      !isLogStyle(entry.style)
    ) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    log.push({
      tick: entry.tick,
      text: entry.text,
      style: entry.style,
    });
  }
  return log;
}

function cleanVisitedRooms(
  rawVisited: Record<string, unknown>,
  bundle: WorldBundle,
): Record<Id, true> {
  const { idRenames } = bundle.manifest;
  const visitedRooms: Record<Id, true> = {};

  for (const [rawRoomId, visited] of Object.entries(rawVisited)) {
    if (typeof visited !== 'boolean') {
      throw new SaveLoadError('不是有效的存档文件');
    }
    if (!visited) {
      continue;
    }
    const renamedRoomId = applyRename(rawRoomId, idRenames);
    if (Object.hasOwn(bundle.rooms, renamedRoomId)) {
      setOwnProp(visitedRooms, renamedRoomId, true);
    }
  }

  return visitedRooms;
}

function cleanRoomItems(
  rawRoomItems: Record<string, unknown>,
  bundle: WorldBundle,
  warnRemovedItem: (itemId: Id) => void,
): Record<Id, ItemStack[]> {
  const { idRenames } = bundle.manifest;
  const roomItems: Record<Id, ItemStack[]> = {};

  for (const [rawRoomId, rawStacks] of Object.entries(rawRoomItems)) {
    if (!Array.isArray(rawStacks)) {
      throw new SaveLoadError('不是有效的存档文件');
    }

    const renamedRoomId = applyRename(rawRoomId, idRenames);
    if (!Object.hasOwn(bundle.rooms, renamedRoomId)) {
      continue;
    }

    const existing = Object.hasOwn(roomItems, renamedRoomId)
      ? roomItems[renamedRoomId]!
      : [];
    cleanItemStacks(rawStacks, bundle, warnRemovedItem, existing);
    setOwnProp(roomItems, renamedRoomId, existing);
  }

  for (const roomId of Object.keys(bundle.rooms)) {
    if (!Object.hasOwn(roomItems, roomId)) {
      setOwnProp(roomItems, roomId, []);
    }
  }

  return roomItems;
}

function cleanEquipment(
  rawEquipment: Record<string, unknown>,
  bundle: WorldBundle,
  slotIds: ReadonlySet<Id>,
  inventory: ItemStack[],
  warnRemovedItem: (itemId: Id) => void,
): Record<Id, Id | null> {
  const { idRenames } = bundle.manifest;
  const equipment: Record<Id, Id | null> = {};
  for (const slot of bundle.manifest.equipmentSlots) {
    setOwnProp(equipment, slot.id, null);
  }

  for (const [slotId, rawItemId] of Object.entries(rawEquipment)) {
    if (rawItemId !== null && typeof rawItemId !== 'string') {
      throw new SaveLoadError('不是有效的存档文件');
    }
    if (rawItemId === null) {
      continue;
    }

    const renamedItemId = applyRename(rawItemId, idRenames);
    const itemDef = Object.hasOwn(bundle.items, renamedItemId)
      ? bundle.items[renamedItemId]
      : undefined;
    if (!itemDef) {
      warnRemovedItem(renamedItemId);
      continue;
    }

    if (slotIds.has(slotId)) {
      setOwnProp(equipment, slotId, renamedItemId);
    } else {
      addToStacks(inventory, itemDef, 1);
    }
  }

  return equipment;
}

function cleanClues(
  rawClues: unknown,
  bundle: WorldBundle,
  warnings: string[],
): Record<Id, PlayerClueRecord> {
  if (rawClues === undefined) {
    return {};
  }
  if (!isRecord(rawClues)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const result: Record<Id, PlayerClueRecord> = {};
  const clueDefs = bundle.clues ?? {};
  const idRenames = bundle.manifest.idRenames;
  for (const [rawId, val] of Object.entries(rawClues)) {
    if (!isRecord(val) || typeof val.discoveredAt !== 'number' || !Number.isFinite(val.discoveredAt)) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const clueId = applyRename(rawId, idRenames);
    if (!Object.hasOwn(clueDefs, clueId)) {
      warnings.push(`线索「${clueId}」已不存在，已移除`);
      continue;
    }
    setOwnProp(result, clueId, { discoveredAt: val.discoveredAt });
  }
  return result;
}

function cleanQuests(
  rawQuests: unknown,
  bundle: WorldBundle,
  warnings: string[],
): Record<Id, PlayerQuestRecord> {
  if (rawQuests === undefined) {
    return {};
  }
  if (!isRecord(rawQuests)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const result: Record<Id, PlayerQuestRecord> = {};
  const questDefs = bundle.quests ?? {};
  const idRenames = bundle.manifest.idRenames;
  for (const [rawId, val] of Object.entries(rawQuests)) {
    if (
      !isRecord(val) ||
      (val.status !== 'active' && val.status !== 'completed') ||
      typeof val.stageId !== 'string' ||
      typeof val.startedAt !== 'number' ||
      !Number.isFinite(val.startedAt) ||
      (val.completedAt !== undefined &&
        (typeof val.completedAt !== 'number' || !Number.isFinite(val.completedAt)))
    ) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const questId = applyRename(rawId, idRenames);
    const def = Object.hasOwn(questDefs, questId) ? questDefs[questId] : undefined;
    if (!def || def.stages.length === 0) {
      warnings.push(`任务「${questId}」已不存在，已移除`);
      continue;
    }
    const validStage = def.stages.some((s) => s.id === val.stageId)
      ? val.stageId
      : def.stages[0]!.id;
    const rec: PlayerQuestRecord = {
      status: val.status,
      stageId: validStage,
      startedAt: val.startedAt,
    };
    if (val.completedAt !== undefined) {
      rec.completedAt = val.completedAt;
    }
    setOwnProp(result, questId, rec);
  }
  return result;
}

function cleanTriggeredEvents(
  rawTriggered: unknown,
  bundle: WorldBundle,
): Record<Id, true> {
  if (rawTriggered === undefined) {
    return {};
  }
  if (!isRecord(rawTriggered)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const result: Record<Id, true> = {};
  const eventDefs = bundle.events ?? {};
  const idRenames = bundle.manifest.idRenames;
  for (const [rawId, val] of Object.entries(rawTriggered)) {
    if (val !== true) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const eventId = applyRename(rawId, idRenames);
    if (Object.hasOwn(eventDefs, eventId)) {
      setOwnProp(result, eventId, true);
    }
  }
  return result;
}

function cleanActiveDialogue(
  rawDialogue: unknown,
  bundle: WorldBundle,
): ActiveDialogueState | null {
  if (rawDialogue === undefined || rawDialogue === null) {
    return null;
  }
  if (
    !isRecord(rawDialogue) ||
    typeof rawDialogue.dialogueId !== 'string' ||
    typeof rawDialogue.nodeId !== 'string' ||
    (rawDialogue.npcId !== undefined && typeof rawDialogue.npcId !== 'string')
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const idRenames = bundle.manifest.idRenames;
  const dialogueId = applyRename(rawDialogue.dialogueId, idRenames);
  const dialogues = bundle.dialogues ?? {};
  const def = Object.hasOwn(dialogues, dialogueId) ? dialogues[dialogueId] : undefined;
  if (!def || !Object.hasOwn(def.nodes, rawDialogue.nodeId)) {
    return null;
  }
  const next: ActiveDialogueState = {
    dialogueId,
    nodeId: rawDialogue.nodeId,
  };
  if (rawDialogue.npcId !== undefined) {
    next.npcId = applyRename(rawDialogue.npcId, idRenames);
  }
  return next;
}

function cleanPuzzleProgress(
  rawProgress: unknown,
  bundle: WorldBundle,
): Record<Id, string[]> {
  if (rawProgress === undefined) {
    return {};
  }
  if (!isRecord(rawProgress)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const validPropIds = new Set<Id>();
  for (const room of Object.values(bundle.rooms)) {
    for (const prop of room.props ?? []) {
      validPropIds.add(prop.id);
    }
  }
  const result: Record<Id, string[]> = {};
  const idRenames = bundle.manifest.idRenames;
  for (const [rawId, steps] of Object.entries(rawProgress)) {
    if (!Array.isArray(steps) || !steps.every((s) => typeof s === 'string')) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const propId = applyRename(rawId, idRenames);
    if (validPropIds.has(propId)) {
      setOwnProp(result, propId, [...steps]);
    }
  }
  return result;
}

function cleanPropStates(
  rawPropStates: unknown,
  bundle: WorldBundle,
): Record<Id, Record<string, FlagValue>> {
  const result: Record<Id, Record<string, FlagValue>> = {};
  if (rawPropStates !== undefined) {
    if (!isRecord(rawPropStates)) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const validPropIds = new Set<Id>();
    for (const room of Object.values(bundle.rooms)) {
      for (const prop of room.props ?? []) {
        validPropIds.add(prop.id);
      }
    }
    const idRenames = bundle.manifest.idRenames;
    for (const [rawId, rawStateMap] of Object.entries(rawPropStates)) {
      if (!isRecord(rawStateMap)) {
        throw new SaveLoadError('不是有效的存档文件');
      }
      const propId = applyRename(rawId, idRenames);
      if (validPropIds.has(propId)) {
        setOwnProp(result, propId, cloneFlags(rawStateMap));
      }
    }
  }
  seedMissingPropStates(bundle, result);
  return result;
}

function cleanNpcAffinity(
  rawAffinity: unknown,
  bundle: WorldBundle,
): Record<Id, number> {
  if (rawAffinity === undefined) {
    return {};
  }
  if (!isRecord(rawAffinity)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const result: Record<Id, number> = {};
  const idRenames = bundle.manifest.idRenames;
  for (const [rawId, val] of Object.entries(rawAffinity)) {
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const npcId = applyRename(rawId, idRenames);
    if (Object.hasOwn(bundle.npcs, npcId)) {
      setOwnProp(result, npcId, Math.max(-100, Math.min(100, Math.round(val))));
    }
  }
  return result;
}

function cleanSkills(
  rawSkills: unknown,
  bundle: WorldBundle,
  warnings: string[],
): Record<Id, PlayerSkillRecord> {
  if (rawSkills === undefined) {
    return {};
  }
  if (!isRecord(rawSkills)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const skillDefs = bundle.skills ?? {};
  const idRenames = bundle.manifest.idRenames;
  const result: Record<Id, PlayerSkillRecord> = {};
  for (const [rawId, val] of Object.entries(rawSkills)) {
    if (
      !isRecord(val) ||
      typeof val.level !== 'number' ||
      !Number.isFinite(val.level) ||
      typeof val.xp !== 'number' ||
      !Number.isFinite(val.xp)
    ) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const skillId = applyRename(rawId, idRenames);
    const def = Object.hasOwn(skillDefs, skillId)
      ? skillDefs[skillId]
      : undefined;
    if (!def) {
      warnings.push(`技能「${skillId}」已不存在，已移除`);
      continue;
    }
    setOwnProp(result, skillId, {
      level: Math.max(1, Math.min(def.maxLevel, Math.floor(val.level))),
      xp: Math.max(0, Math.floor(val.xp)),
    });
  }
  return result;
}

function cleanEquippedSkills(
  rawEquipped: unknown,
  bundle: WorldBundle,
  skills: Record<Id, PlayerSkillRecord>,
): Record<Id, Id | null> {
  const result: Record<Id, Id | null> = {};
  const slots = bundle.manifest.skillSlots ?? [];
  for (const slot of slots) {
    setOwnProp(result, slot.id, null);
  }
  if (rawEquipped === undefined) {
    return result;
  }
  if (!isRecord(rawEquipped)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const idRenames = bundle.manifest.idRenames;
  const skillDefs = bundle.skills ?? {};
  for (const [rawSlot, rawSkillId] of Object.entries(rawEquipped)) {
    const slotId = applyRename(rawSlot, idRenames);
    if (!Object.hasOwn(result, slotId)) {
      continue;
    }
    if (rawSkillId === null) {
      setOwnProp(result, slotId, null);
      continue;
    }
    if (typeof rawSkillId !== 'string') {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const skillId = applyRename(rawSkillId, idRenames);
    const def = Object.hasOwn(skillDefs, skillId)
      ? skillDefs[skillId]
      : undefined;
    if (def && def.slot === slotId && Object.hasOwn(skills, skillId)) {
      setOwnProp(result, slotId, skillId);
    }
  }
  return result;
}

function cleanProfile(
  rawProfile: unknown,
  bundle: WorldBundle,
): PlayerOriginProfile | undefined {
  if (rawProfile === undefined || rawProfile === null) {
    return undefined;
  }
  if (!isRecord(rawProfile)) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const talentIds = Array.isArray(rawProfile.talentIds)
    ? rawProfile.talentIds.filter((x): x is string => typeof x === 'string')
    : [];
  const talentNames = Array.isArray(rawProfile.talentNames)
    ? rawProfile.talentNames.filter((x): x is string => typeof x === 'string')
    : [];
  const rolledStats: Record<Id, number> = {};
  if (isRecord(rawProfile.rolledStats)) {
    const idRenames = bundle.manifest.idRenames;
    for (const [k, v] of Object.entries(rawProfile.rolledStats)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        setOwnProp(rolledStats, applyRename(k, idRenames), v);
      }
    }
  }
  const profile: PlayerOriginProfile = {
    talentIds,
    talentNames,
    rolledStats,
    reincarnationCount:
      typeof rawProfile.reincarnationCount === 'number' &&
      Number.isFinite(rawProfile.reincarnationCount)
        ? Math.max(1, Math.floor(rawProfile.reincarnationCount))
        : 1,
    deathCount:
      typeof rawProfile.deathCount === 'number' &&
      Number.isFinite(rawProfile.deathCount)
        ? Math.max(0, Math.floor(rawProfile.deathCount))
        : 0,
  };
  if (typeof rawProfile.identity === 'string') {
    profile.identity = rawProfile.identity;
  }
  if (typeof rawProfile.originId === 'string') {
    profile.originId = rawProfile.originId;
  }
  if (typeof rawProfile.originName === 'string') {
    profile.originName = rawProfile.originName;
  }
  return profile;
}

function cleanAfterlife(
  rawAfterlife: unknown,
  bundle: WorldBundle,
): AfterlifeState | null {
  if (rawAfterlife === undefined || rawAfterlife === null) {
    return null;
  }
  if (!isRecord(rawAfterlife) || rawAfterlife.active !== true) {
    return null;
  }
  if (
    typeof rawAfterlife.cause !== 'string' ||
    typeof rawAfterlife.diedAtRoomId !== 'string' ||
    typeof rawAfterlife.diedAtRoomName !== 'string'
  ) {
    return null;
  }
  const renamedRoom = applyRename(
    rawAfterlife.diedAtRoomId,
    bundle.manifest.idRenames,
  );
  return {
    active: true,
    cause: rawAfterlife.cause,
    ...(typeof rawAfterlife.killerName === 'string'
      ? { killerName: rawAfterlife.killerName }
      : {}),
    diedAtRoomId: Object.hasOwn(bundle.rooms, renamedRoom)
      ? renamedRoom
      : bundle.manifest.start.room,
    diedAtRoomName: rawAfterlife.diedAtRoomName,
    diedAtTick:
      typeof rawAfterlife.diedAtTick === 'number' &&
      Number.isFinite(rawAfterlife.diedAtTick)
        ? rawAfterlife.diedAtTick
        : 0,
  };
}

function cleanCombat(
  rawCombat: unknown,
  bundle: WorldBundle,
): CombatState | null {
  if (rawCombat === undefined || rawCombat === null) {
    return null;
  }
  if (
    !isRecord(rawCombat) ||
    typeof rawCombat.npcId !== 'string' ||
    typeof rawCombat.enemyName !== 'string' ||
    typeof rawCombat.enemyHp !== 'number' ||
    typeof rawCombat.enemyMaxHp !== 'number' ||
    typeof rawCombat.turn !== 'number' ||
    (rawCombat.outcome !== 'ongoing' &&
      rawCombat.outcome !== 'victory' &&
      rawCombat.outcome !== 'defeat' &&
      rawCombat.outcome !== 'fled')
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }
  const npcId = applyRename(rawCombat.npcId, bundle.manifest.idRenames);
  if (!Object.hasOwn(bundle.npcs, npcId)) {
    return null;
  }
  const cloned = structuredClone(rawCombat) as unknown as CombatState;
  cloned.playerCharge = isRecord(rawCombat.playerCharge)
    ? (structuredClone(rawCombat.playerCharge) as unknown as CombatChargeState)
    : null;
  cloned.enemyCharge = isRecord(rawCombat.enemyCharge)
    ? (structuredClone(rawCombat.enemyCharge) as unknown as CombatChargeState)
    : null;
  return cloned;
}

function cleanStatuses(
  rawStatuses: unknown,
  bundle: WorldBundle,
  worldTick: number,
): Record<Id, PlayerStatusRecord> {
  if (!isRecord(rawStatuses)) {
    return {};
  }
  const defs = bundle.manifest.statusEffects ?? [];
  const validIds = new Set(defs.map((d) => d.id));
  const out: Record<Id, PlayerStatusRecord> = {};
  for (const [key, raw] of Object.entries(rawStatuses)) {
    const id = applyRename(key, bundle.manifest.idRenames);
    if (!validIds.has(id) || !isRecord(raw)) {
      continue;
    }
    const appliedAt =
      typeof raw.appliedAtTick === 'number' && Number.isFinite(raw.appliedAtTick)
        ? Math.max(0, Math.floor(raw.appliedAtTick))
        : 0;
    const expiresAt =
      typeof raw.expiresAtTick === 'number' && Number.isFinite(raw.expiresAtTick)
        ? Math.max(0, Math.floor(raw.expiresAtTick))
        : 0;
    if (expiresAt > worldTick) {
      setOwnProp(out, id, {
        statusId: id,
        appliedAtTick: appliedAt,
        expiresAtTick: expiresAt,
      });
    }
  }
  return out;
}

function cleanActiveDungeon(
  raw: unknown,
  bundle: WorldBundle,
  playerId: Id,
  warnRemovedItem: (itemId: Id) => void,
): ActiveDungeonState | null {
  if (!isRecord(raw) || typeof raw.dungeonId !== 'string') {
    return null;
  }
  const dungeonId = applyRename(raw.dungeonId, bundle.manifest.idRenames);
  const def = bundle.manifest.dungeons?.find((d) => d.id === dungeonId);
  if (!def) {
    return null;
  }
  const rawReturn =
    typeof raw.returnRoomId === 'string'
      ? applyRename(raw.returnRoomId, bundle.manifest.idRenames)
      : bundle.manifest.start.room;
  const enteredAtTick =
    typeof raw.enteredAtTick === 'number' && Number.isFinite(raw.enteredAtTick)
      ? Math.max(0, Math.floor(raw.enteredAtTick))
      : 0;
  const instance = buildDungeonInstanceState(
    bundle,
    def.id,
    playerId,
    enteredAtTick,
  );
  const { idRenames } = bundle.manifest;
  if (instance) {
    if (typeof raw.instanceId === 'string' && raw.instanceId.length > 0) {
      instance.instanceId = raw.instanceId;
    }
    if (isRecord(raw.roomItems)) {
      for (const [rawRoomId, rawStacks] of Object.entries(raw.roomItems)) {
        const roomId = applyRename(rawRoomId, idRenames);
        if (!Object.hasOwn(instance.roomItems, roomId) || !Array.isArray(rawStacks)) {
          continue;
        }
        const cleaned: ItemStack[] = [];
        cleanItemStacks(rawStacks, bundle, warnRemovedItem, cleaned);
        setOwnProp(instance.roomItems, roomId, cleaned);
      }
    }
    if (isRecord(raw.propStates)) {
      for (const [rawPropId, rawMap] of Object.entries(raw.propStates)) {
        const propId = applyRename(rawPropId, idRenames);
        if (!Object.hasOwn(instance.propStates, propId) || !isRecord(rawMap)) {
          continue;
        }
        setOwnProp(instance.propStates, propId, cloneFlags(rawMap));
      }
    }
  }
  return {
    dungeonId: def.id,
    returnRoomId: Object.hasOwn(bundle.rooms, rawReturn)
      ? rawReturn
      : bundle.manifest.start.room,
    enteredAtTick,
    clearedInRun: raw.clearedInRun === true,
    ...(instance ? instance : {}),
  };
}

function cleanDungeonRecords(
  raw: unknown,
  bundle: WorldBundle,
): Record<Id, DungeonRecord> {
  if (!isRecord(raw)) {
    return {};
  }
  const validIds = new Set(
    (bundle.manifest.dungeons ?? []).map((d) => d.id),
  );
  const out: Record<Id, DungeonRecord> = {};
  for (const [key, entry] of Object.entries(raw)) {
    const dungeonId = applyRename(key, bundle.manifest.idRenames);
    if (!validIds.has(dungeonId) || !isRecord(entry)) {
      continue;
    }
    const clearCount =
      typeof entry.clearCount === 'number' && Number.isFinite(entry.clearCount)
        ? Math.max(0, Math.floor(entry.clearCount))
        : 0;
    const rec: DungeonRecord = { clearCount };
    if (
      typeof entry.firstClearedAtTick === 'number' &&
      Number.isFinite(entry.firstClearedAtTick)
    ) {
      rec.firstClearedAtTick = entry.firstClearedAtTick;
    }
    if (
      typeof entry.lastClearedAtTick === 'number' &&
      Number.isFinite(entry.lastClearedAtTick)
    ) {
      rec.lastClearedAtTick = entry.lastClearedAtTick;
    }
    if (
      typeof entry.lastEnteredAtTick === 'number' &&
      Number.isFinite(entry.lastEnteredAtTick)
    ) {
      rec.lastEnteredAtTick = entry.lastEnteredAtTick;
    }
    setOwnProp(out, dungeonId, rec);
  }
  return out;
}

function cleanActiveIdle(
  raw: unknown,
  bundle: WorldBundle,
  worldTick: number,
): ActiveIdleState | null {
  if (!isRecord(raw) || typeof raw.activityId !== 'string') {
    return null;
  }
  const activityId = applyRename(raw.activityId, bundle.manifest.idRenames);
  const def = bundle.manifest.idleActivities?.find((a) => a.id === activityId);
  if (!def) {
    return null;
  }
  const accumulatedStats: Record<Id, number> = {};
  if (isRecord(raw.accumulatedStats)) {
    for (const [k, v] of Object.entries(raw.accumulatedStats)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        setOwnProp(accumulatedStats, applyRename(k, bundle.manifest.idRenames), v);
      }
    }
  }
  const accumulatedItems: Record<Id, number> = {};
  if (isRecord(raw.accumulatedItems)) {
    for (const [k, v] of Object.entries(raw.accumulatedItems)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        setOwnProp(accumulatedItems, applyRename(k, bundle.manifest.idRenames), v);
      }
    }
  }
  return {
    activityId: def.id,
    startedAtTick:
      typeof raw.startedAtTick === 'number' && Number.isFinite(raw.startedAtTick)
        ? Math.max(0, Math.floor(raw.startedAtTick))
        : worldTick,
    lastSettledTick:
      typeof raw.lastSettledTick === 'number' &&
      Number.isFinite(raw.lastSettledTick)
        ? Math.max(0, Math.floor(raw.lastSettledTick))
        : worldTick,
    totalCycles:
      typeof raw.totalCycles === 'number' && Number.isFinite(raw.totalCycles)
        ? Math.max(0, Math.floor(raw.totalCycles))
        : 0,
    totalTicks:
      typeof raw.totalTicks === 'number' && Number.isFinite(raw.totalTicks)
        ? Math.max(0, Math.floor(raw.totalTicks))
        : 0,
    accumulatedStats,
    accumulatedSkillXp:
      typeof raw.accumulatedSkillXp === 'number' &&
      Number.isFinite(raw.accumulatedSkillXp)
        ? Math.max(0, Math.floor(raw.accumulatedSkillXp))
        : 0,
    accumulatedItems,
  };
}

function cleanPlayer(
  rawPlayer: unknown,
  bundle: WorldBundle,
  mutableStatIds: ReadonlySet<Id>,
  slotIds: ReadonlySet<Id>,
  warnings: string[],
  warnRemovedItem: (itemId: Id) => void,
  worldTick: number,
): PlayerState {
  if (
    !isRecord(rawPlayer) ||
    typeof rawPlayer.id !== 'string' ||
    typeof rawPlayer.name !== 'string' ||
    typeof rawPlayer.room !== 'string' ||
    !isRecord(rawPlayer.stats) ||
    !isRecord(rawPlayer.equipment) ||
    !isRecord(rawPlayer.flags) ||
    !isRecord(rawPlayer.visitedRooms)
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  const { idRenames } = bundle.manifest;
  const inventory = cleanItemStacks(
    rawPlayer.inventory,
    bundle,
    warnRemovedItem,
  );
  const equipment = cleanEquipment(
    rawPlayer.equipment,
    bundle,
    slotIds,
    inventory,
    warnRemovedItem,
  );

  const stats: Record<Id, number> = {};
  for (const [rawStatId, value] of Object.entries(rawPlayer.stats)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new SaveLoadError('不是有效的存档文件');
    }
    const renamedStatId = applyRename(rawStatId, idRenames);
    if (mutableStatIds.has(renamedStatId)) {
      setOwnProp(stats, renamedStatId, value === 0 ? 0 : value);
    }
  }

  const visitedRooms = cleanVisitedRooms(rawPlayer.visitedRooms, bundle);
  const renamedRoom = applyRename(rawPlayer.room, idRenames);
  const roomExists = Object.hasOwn(bundle.rooms, renamedRoom);
  const room = roomExists ? renamedRoom : bundle.manifest.start.room;
  if (!roomExists) {
    warnings.push(`所在地点「${renamedRoom}」已不存在，已回到起点`);
    if (Object.hasOwn(bundle.rooms, room)) {
      setOwnProp(visitedRooms, room, true);
    }
  }

  const skills = cleanSkills(rawPlayer.skills, bundle, warnings);
  const equippedSkills = cleanEquippedSkills(rawPlayer.equippedSkills, bundle, skills);

  const profile = cleanProfile(rawPlayer.profile, bundle);
  const afterlife = cleanAfterlife(rawPlayer.afterlife, bundle);
  const realmId =
    typeof rawPlayer.realmId === 'string'
      ? applyRename(rawPlayer.realmId, idRenames)
      : undefined;
  const appearanceId =
    typeof rawPlayer.appearanceId === 'string'
      ? applyRename(rawPlayer.appearanceId, idRenames)
      : undefined;
  const unlockedAppearances = Array.isArray(rawPlayer.unlockedAppearances)
    ? rawPlayer.unlockedAppearances
        .filter((x): x is string => typeof x === 'string')
        .map((x) => applyRename(x, idRenames))
    : undefined;

  const inventoryBonusSlots =
    typeof rawPlayer.inventoryBonusSlots === 'number' &&
    Number.isFinite(rawPlayer.inventoryBonusSlots)
      ? Math.max(0, Math.floor(rawPlayer.inventoryBonusSlots))
      : 0;
  const statuses = cleanStatuses(rawPlayer.statuses, bundle, worldTick);
  const activeDungeon = cleanActiveDungeon(
    rawPlayer.activeDungeon,
    bundle,
    rawPlayer.id,
    warnRemovedItem,
  );
  const dungeonRecords = cleanDungeonRecords(rawPlayer.dungeonRecords, bundle);
  const activeIdle = cleanActiveIdle(rawPlayer.activeIdle, bundle, worldTick);

  const player: PlayerState = {
    id: rawPlayer.id,
    name: rawPlayer.name,
    room,
    stats,
    inventory,
    inventoryBonusSlots,
    equipment,
    flags: cloneFlags(rawPlayer.flags),
    visitedRooms,
    log: cleanLog(rawPlayer.log),
    clues: cleanClues(rawPlayer.clues, bundle, warnings),
    quests: cleanQuests(rawPlayer.quests, bundle, warnings),
    triggeredEvents: cleanTriggeredEvents(rawPlayer.triggeredEvents, bundle),
    activeDialogue: cleanActiveDialogue(rawPlayer.activeDialogue, bundle),
    puzzleProgress: cleanPuzzleProgress(rawPlayer.puzzleProgress, bundle),
    npcAffinity: cleanNpcAffinity(rawPlayer.npcAffinity, bundle),
    skills,
    equippedSkills,
    combat: cleanCombat(rawPlayer.combat, bundle),
    statuses,
    activeDungeon,
    dungeonRecords,
    activeIdle,
    ...(profile ? { profile } : {}),
    ...(realmId ? { realmId } : {}),
    ...(appearanceId ? { appearanceId } : {}),
    ...(unlockedAppearances ? { unlockedAppearances } : {}),
    afterlife,
  };

  cleanPlayerAppearanceAndRealm(player, bundle);

  // 在清理完装备与境界之后补默认属性，确保 resource 上限能读取有效修正器
  fillMissingPlayerStats(bundle, player);
  return player;
}

interface ParsedSaveData {
  savedAt: number;
  envelopeWorldVersion: string;
  rawState: Record<string, unknown> & {
    worldVersion: string;
    rng: number;
    world: Record<string, unknown> & {
      tick: number;
      flags: Record<string, unknown>;
      roomItems: Record<string, unknown>;
    };
    players: Record<string, unknown>;
    legacy?: Record<string, unknown>;
  };
}

function parseEnvelopeHeader(
  json: string,
  expectedFormat: string,
  bundle: WorldBundle,
): Record<string, unknown> & {
  savedAt: number;
  worldId: string;
  worldVersion: string;
} {
  if (typeof json !== 'string') {
    throw new SaveLoadError('不是有效的存档文件');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new SaveLoadError('不是有效的存档文件');
  }

  if (!isRecord(parsed) || parsed.format !== expectedFormat) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  if (
    typeof parsed.formatVersion !== 'number' ||
    !Number.isInteger(parsed.formatVersion) ||
    parsed.formatVersion < 1
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  if (parsed.formatVersion > SAVE_FORMAT_VERSION) {
    throw new SaveLoadError('存档版本过新，请升级游戏');
  }

  if (typeof parsed.worldId !== 'string' || parsed.worldId.length === 0) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  if (parsed.worldId !== bundle.manifest.id) {
    throw new SaveLoadError(
      `存档属于世界「${parsed.worldId}」，当前世界是「${bundle.manifest.id}」`,
    );
  }

  if (
    typeof parsed.savedAt !== 'number' ||
    !Number.isFinite(parsed.savedAt) ||
    typeof parsed.worldVersion !== 'string'
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  return parsed as Record<string, unknown> & {
    savedAt: number;
    worldId: string;
    worldVersion: string;
  };
}

function parseValidatedSave(json: string, bundle: WorldBundle): ParsedSaveData {
  const parsed = parseEnvelopeHeader(json, SAVE_FORMAT, bundle);

  const rawState = parsed.state;
  if (
    !isRecord(rawState) ||
    rawState.schemaVersion !== 1 ||
    typeof rawState.worldId !== 'string' ||
    rawState.worldId !== parsed.worldId ||
    typeof rawState.worldVersion !== 'string' ||
    typeof rawState.rng !== 'number' ||
    !Number.isFinite(rawState.rng) ||
    !isRecord(rawState.world) ||
    !isRecord(rawState.players) ||
    typeof rawState.world.tick !== 'number' ||
    !Number.isFinite(rawState.world.tick) ||
    !isRecord(rawState.world.flags) ||
    !isRecord(rawState.world.roomItems) ||
    (rawState.legacy !== undefined && !isRecord(rawState.legacy))
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  return {
    savedAt: parsed.savedAt,
    envelopeWorldVersion: parsed.worldVersion,
    rawState: rawState as ParsedSaveData['rawState'],
  };
}

function createWarningTracker(warnings: string[]): (itemId: Id) => void {
  const warnedRemovedItems = new Set<Id>();
  return (itemId: Id): void => {
    if (warnedRemovedItems.has(itemId)) {
      return;
    }
    warnedRemovedItems.add(itemId);
    warnings.push(`物品「${itemId}」已不存在，已移除`);
  };
}

function getCleanPlayerContext(bundle: WorldBundle): {
  mutableStatIds: ReadonlySet<Id>;
  slotIds: ReadonlySet<Id>;
} {
  return {
    mutableStatIds: new Set<Id>(
      bundle.manifest.stats
        .filter((stat) => stat.kind !== 'derived')
        .map((stat) => stat.id),
    ),
    slotIds: new Set<Id>(bundle.manifest.equipmentSlots.map((slot) => slot.id)),
  };
}

/**
 * 将游戏状态序列化为 JSON 存档字符串（时间由调用方显式传入）。
 */
export function serializeSave(state: GameState, meta: SaveMeta): string {
  const envelope: SaveEnvelope = {
    format: SAVE_FORMAT,
    formatVersion: SAVE_FORMAT_VERSION,
    savedAt: meta.savedAt,
    worldId: state.worldId,
    worldVersion: state.worldVersion,
    state,
  };
  return JSON.stringify(envelope);
}

/**
 * 将单个玩家状态序列化为独立的云端存档 JSON（时间与世界标识由调用方显式传入）。
 */
export function serializePlayerSave(
  player: PlayerState,
  meta: SplitSaveMeta,
): string {
  const envelope: PlayerSaveEnvelope = {
    format: PLAYER_SAVE_FORMAT,
    formatVersion: SAVE_FORMAT_VERSION,
    savedAt: meta.savedAt,
    worldId: meta.worldId,
    worldVersion: meta.worldVersion,
    player,
  };
  return JSON.stringify(envelope);
}

/**
 * 将公共世界状态与随机数序列化为独立的云端世界存档 JSON。
 */
export function serializeWorldSave(
  world: WorldState,
  rng: number,
  meta: SplitSaveMeta,
): string {
  const envelope: WorldSaveEnvelope = {
    format: WORLD_SAVE_FORMAT,
    formatVersion: SAVE_FORMAT_VERSION,
    savedAt: meta.savedAt,
    worldId: meta.worldId,
    worldVersion: meta.worldVersion,
    rng: rng >>> 0,
    world,
  };
  return JSON.stringify(envelope);
}

/**
 * 宽容加载单玩家云端存档 JSON，复用意图与全量存档一致的字段清洗逻辑。
 */
export function loadPlayerSave(
  json: string,
  bundle: WorldBundle,
  worldTick = 0,
): LoadPlayerSaveResult {
  const parsed = parseEnvelopeHeader(json, PLAYER_SAVE_FORMAT, bundle);
  const warnings: string[] = [];
  const warnRemovedItem = createWarningTracker(warnings);
  const { mutableStatIds, slotIds } = getCleanPlayerContext(bundle);
  const player = cleanPlayer(
    parsed.player,
    bundle,
    mutableStatIds,
    slotIds,
    warnings,
    warnRemovedItem,
    worldTick,
  );
  if (parsed.worldVersion !== bundle.manifest.version) {
    warnings.push(
      `玩家存档来自世界版本 ${parsed.worldVersion}，当前版本 ${bundle.manifest.version}`,
    );
  }
  return {
    player,
    warnings,
    savedAt: parsed.savedAt,
  };
}

/**
 * 宽容加载独立公共世界状态 JSON。
 */
export function loadWorldSave(
  json: string,
  bundle: WorldBundle,
): LoadWorldSaveResult {
  const parsed = parseEnvelopeHeader(json, WORLD_SAVE_FORMAT, bundle);
  const rawWorld = parsed.world;
  if (
    typeof parsed.rng !== 'number' ||
    !Number.isFinite(parsed.rng) ||
    !isRecord(rawWorld) ||
    typeof rawWorld.tick !== 'number' ||
    !Number.isFinite(rawWorld.tick) ||
    !isRecord(rawWorld.flags) ||
    !isRecord(rawWorld.roomItems)
  ) {
    throw new SaveLoadError('不是有效的存档文件');
  }

  const warnings: string[] = [];
  const warnRemovedItem = createWarningTracker(warnings);
  const world: WorldState = {
    tick: rawWorld.tick,
    flags: cloneFlags(rawWorld.flags),
    roomItems: cleanRoomItems(rawWorld.roomItems, bundle, warnRemovedItem),
    propStates: cleanPropStates(rawWorld.propStates, bundle),
  };
  if (parsed.worldVersion !== bundle.manifest.version) {
    warnings.push(
      `世界存档来自版本 ${parsed.worldVersion}，当前版本 ${bundle.manifest.version}`,
    );
  }
  return {
    world,
    rng: parsed.rng >>> 0,
    warnings,
    savedAt: parsed.savedAt,
  };
}

/**
 * 解析并宽容加载 JSON 存档，套用 ID 改名映射并清理已删除或新增的世界元素。
 */
export function loadSave(json: string, bundle: WorldBundle): LoadSaveResult {
  const { savedAt, envelopeWorldVersion, rawState } = parseValidatedSave(
    json,
    bundle,
  );

  const warnings: string[] = [];
  const warnRemovedItem = createWarningTracker(warnings);
  const { mutableStatIds, slotIds } = getCleanPlayerContext(bundle);

  const players: Record<Id, PlayerState> = {};
  for (const [playerKey, rawPlayer] of Object.entries(rawState.players)) {
    const player = cleanPlayer(
      rawPlayer,
      bundle,
      mutableStatIds,
      slotIds,
      warnings,
      warnRemovedItem,
      rawState.world.tick,
    );
    setOwnProp(players, playerKey, player);
  }

  const world: WorldState = {
    tick: rawState.world.tick,
    flags: cloneFlags(rawState.world.flags),
    roomItems: cleanRoomItems(
      rawState.world.roomItems,
      bundle,
      warnRemovedItem,
    ),
    propStates: cleanPropStates(rawState.world.propStates, bundle),
  };

  const oldWorldVersion =
    envelopeWorldVersion !== bundle.manifest.version
      ? envelopeWorldVersion
      : rawState.worldVersion;
  if (oldWorldVersion !== bundle.manifest.version) {
    warnings.push(
      `存档来自世界版本 ${oldWorldVersion}，当前版本 ${bundle.manifest.version}`,
    );
  }

  const state: GameState = {
    schemaVersion: 1,
    worldId: bundle.manifest.id,
    worldVersion: bundle.manifest.version,
    rng: rawState.rng >>> 0,
    world,
    players,
    legacy:
      rawState.legacy !== undefined
        ? (cloneJsonValue(rawState.legacy) as Record<string, unknown>)
        : {},
  };

  return {
    state,
    warnings,
    savedAt,
  };
}
