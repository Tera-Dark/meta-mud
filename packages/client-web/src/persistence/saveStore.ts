import { loadSave, type WorldBundle } from '@mud/engine-core';
import { del, get, set } from 'idb-keyval';

export const SLOT_COUNT = 3;

export interface SlotInfo {
  slot: number;
  status: 'empty' | 'ok' | 'corrupt';
  playerName?: string;
  savedAt?: number;
  roomName?: string;
}

function getSlotKey(worldId: string, slot: number): string {
  return `save:${worldId}:${slot}`;
}

/**
 * 读取指定世界和槽位的原始存档字符串。
 */
export async function readSlot(
  worldId: string,
  slot: number,
): Promise<string | undefined> {
  const raw = await get<unknown>(getSlotKey(worldId, slot));
  if (raw === undefined) {
    return undefined;
  }
  return typeof raw === 'string' ? raw : String(raw);
}

/**
 * 写入指定世界和槽位的存档 JSON 字符串。
 */
export async function writeSlot(
  worldId: string,
  slot: number,
  json: string,
): Promise<void> {
  await set(getSlotKey(worldId, slot), json);
}

/**
 * 删除指定世界和槽位的本地存档。
 */
export async function deleteSlot(worldId: string, slot: number): Promise<void> {
  await del(getSlotKey(worldId, slot));
}

async function inspectSlot(
  bundle: WorldBundle,
  slot: number,
): Promise<SlotInfo> {
  const raw = await readSlot(bundle.manifest.id, slot);
  if (raw === undefined) {
    return { slot, status: 'empty' };
  }

  try {
    const loaded = loadSave(raw, bundle);
    const playerIds = Object.keys(loaded.state.players);
    const primaryId = playerIds[0];
    const player =
      primaryId !== undefined ? loaded.state.players[primaryId] : undefined;
    if (!player) {
      return { slot, status: 'corrupt' };
    }

    const roomName = Object.hasOwn(bundle.rooms, player.room)
      ? bundle.rooms[player.room]?.name
      : undefined;

    return {
      slot,
      status: 'ok',
      playerName: player.name,
      savedAt: loaded.savedAt,
      roomName,
    };
  } catch {
    return { slot, status: 'corrupt' };
  }
}

/**
 * 枚举指定世界包的全部本地存档槽位并检查可读性。
 */
export async function listSlots(bundle: WorldBundle): Promise<SlotInfo[]> {
  const slots = Array.from({ length: SLOT_COUNT }, (_, idx) => idx + 1);
  return Promise.all(slots.map((slot) => inspectSlot(bundle, slot)));
}
