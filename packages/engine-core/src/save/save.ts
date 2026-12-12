import type {
  FlagValue,
  Id,
  ItemStack,
  WorldBundle,
} from '../content/types';
import { fillMissingPlayerStats } from '../state/newGame';
import type {
  GameState,
  LogEntry,
  LogStyle,
  PlayerState,
  WorldState,
} from '../state/types';
import { addToStacks } from '../systems/inventory';

export const SAVE_FORMAT = 'meta-mud-save';
export const SAVE_FORMAT_VERSION = 1;

export interface SaveMeta {
  savedAt: number;
}

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  formatVersion: number;
  savedAt: number;
  worldId: Id;
  worldVersion: string;
  state: GameState;
}

export interface LoadSaveResult {
  state: GameState;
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

function cleanPlayer(
  rawPlayer: unknown,
  bundle: WorldBundle,
  mutableStatIds: ReadonlySet<Id>,
  slotIds: ReadonlySet<Id>,
  warnings: string[],
  warnRemovedItem: (itemId: Id) => void,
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

  const player: PlayerState = {
    id: rawPlayer.id,
    name: rawPlayer.name,
    room,
    stats,
    inventory,
    equipment,
    flags: cloneFlags(rawPlayer.flags),
    visitedRooms,
    log: cleanLog(rawPlayer.log),
  };

  // 在清理完装备之后补默认属性，确保 resource 上限能读取有效装备修正器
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

function parseValidatedSave(json: string, bundle: WorldBundle): ParsedSaveData {
  if (typeof json !== 'string') {
    throw new SaveLoadError('不是有效的存档文件');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new SaveLoadError('不是有效的存档文件');
  }

  if (!isRecord(parsed) || parsed.format !== SAVE_FORMAT) {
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
 * 解析并宽容加载 JSON 存档，套用 ID 改名映射并清理已删除或新增的世界元素。
 */
export function loadSave(json: string, bundle: WorldBundle): LoadSaveResult {
  const { savedAt, envelopeWorldVersion, rawState } = parseValidatedSave(
    json,
    bundle,
  );

  const warnings: string[] = [];
  const warnedRemovedItems = new Set<Id>();
  const warnRemovedItem = (itemId: Id): void => {
    if (warnedRemovedItems.has(itemId)) {
      return;
    }
    warnedRemovedItems.add(itemId);
    warnings.push(`物品「${itemId}」已不存在，已移除`);
  };

  const mutableStatIds = new Set<Id>(
    bundle.manifest.stats
      .filter((stat) => stat.kind !== 'derived')
      .map((stat) => stat.id),
  );
  const slotIds = new Set<Id>(
    bundle.manifest.equipmentSlots.map((slot) => slot.id),
  );

  const players: Record<Id, PlayerState> = {};
  for (const [playerKey, rawPlayer] of Object.entries(rawState.players)) {
    const player = cleanPlayer(
      rawPlayer,
      bundle,
      mutableStatIds,
      slotIds,
      warnings,
      warnRemovedItem,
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
