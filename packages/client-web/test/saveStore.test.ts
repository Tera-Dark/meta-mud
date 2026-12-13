import 'fake-indexeddb/auto';
import { createNewGame, serializeSave } from '@mud/engine-core';
import { clear } from 'idb-keyval';
import {
  SLOT_COUNT,
  deleteSlot,
  listSlots,
  readSlot,
  writeSlot,
} from '../src/persistence/saveStore';
import { loadBuiltinWorlds } from '../src/worlds/builtinWorlds';

function getSampleTownBundle() {
  const world = loadBuiltinWorlds().find(
    (entry) => entry.result.ok && entry.result.bundle.manifest.id === 'sample-town',
  );
  if (!world || !world.result.ok) {
    throw new Error('未找到合法的 sample-town 世界包');
  }
  return world.result.bundle;
}

describe('saveStore 本地存档读写与槽位检查', () => {
  beforeEach(async () => {
    await clear();
  });

  test('写入、读取与删除存档槽位', async () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '李寻欢',
      seed: 123,
    });
    const json = serializeSave(state, { savedAt: 1700000000000 });

    await writeSlot('sample-town', 1, json);
    expect(await readSlot('sample-town', 1)).toBe(json);

    await deleteSlot('sample-town', 1);
    expect(await readSlot('sample-town', 1)).toBeUndefined();
  });

  test('listSlots 返回 3 个槽位状态，能识别有效、空与损坏存档', async () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '沈浪',
      seed: 42,
    });
    const json = serializeSave(state, { savedAt: 1700000001234 });

    await writeSlot('sample-town', 1, json);
    await writeSlot('sample-town', 2, '乱码');

    const slots = await listSlots(bundle);
    expect(slots).toHaveLength(SLOT_COUNT);
    expect(slots[0]).toEqual({
      slot: 1,
      status: 'ok',
      playerName: '沈浪',
      savedAt: 1700000001234,
      roomName: '广场',
    });
    expect(slots[1]).toEqual({
      slot: 2,
      status: 'corrupt',
    });
    expect(slots[2]).toEqual({
      slot: 3,
      status: 'empty',
    });
  });

  test('其他世界的存档写入当前世界槽位时标记为 corrupt', async () => {
    const bundle = getSampleTownBundle();
    const otherBundle = {
      ...bundle,
      manifest: {
        ...bundle.manifest,
        id: 'other-world',
      },
    };
    const state = createNewGame(otherBundle, {
      playerId: 'player-1',
      playerName: '外客',
      seed: 7,
    });
    const json = serializeSave(state, { savedAt: 1700000002000 });

    await writeSlot('sample-town', 3, json);

    const slots = await listSlots(bundle);
    expect(slots[2]).toEqual({
      slot: 3,
      status: 'corrupt',
    });
  });
});
