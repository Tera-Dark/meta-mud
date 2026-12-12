import {
  Engine,
  SAVE_FORMAT,
  SAVE_FORMAT_VERSION,
  SaveLoadError,
  createNewGame,
  loadSave,
  serializeSave,
  type Command,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';
import { testPlugin } from './fixtures/testPlugin';

function makePlayedState() {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 7,
  });
  const engine = new Engine(bundle, state, {
    plugins: [testPlugin],
    debug: true,
  });

  engine.dispatch({ type: 'look', playerId: 'p1' });
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' });
  engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
  engine.dispatch({
    type: 'test.run',
    playerId: 'p1',
    effects: [{ type: 'setStat', stat: '气血', value: 40 }],
  } as Command);
  engine.dispatch({ type: 'use', playerId: 'p1', item: 'item.pill' });
  engine.dispatch({ type: 'tick', ticks: 45 });
  engine.dispatch({
    type: 'debug.setFlag',
    playerId: 'p1',
    flag: 'town_alarm',
    value: true,
  });

  return { bundle, state, engine };
}

test('导出常量与序列化往返保持状态完全一致且无警告', () => {
  expect(SAVE_FORMAT).toBe('meta-mud-save');
  expect(SAVE_FORMAT_VERSION).toBe(1);

  const { bundle, state } = makePlayedState();
  const json = serializeSave(state, { savedAt: 1700000000 });
  const parsed = JSON.parse(json) as Record<string, unknown>;

  expect(parsed.format).toBe(SAVE_FORMAT);
  expect(parsed.formatVersion).toBe(SAVE_FORMAT_VERSION);
  expect(parsed.savedAt).toBe(1700000000);
  expect(parsed.worldId).toBe('mini-world');
  expect(parsed.worldVersion).toBe('1.0.0');

  const loaded = loadSave(json, bundle);
  expect(loaded.warnings).toEqual([]);
  expect(loaded.savedAt).toBe(1700000000);
  expect(loaded.state).toEqual(state);
  expect(loaded.state).not.toBe(state);
});

test('套用 manifest.idRenames（物品、房间、属性，单跳不连锁，不改槽位）', () => {
  const oldBundle = miniWorld();
  const state = createNewGame(oldBundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const engine = new Engine(oldBundle, state, { debug: true });

  // 让背包、装备、地上同时存在 item.sword；玩家在 room.inn 且留下 item.pill
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
  engine.dispatch({ type: 'take', playerId: 'p1', item: 'item.sword' });
  engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.sword' });
  engine.dispatch({ type: 'debug.give', playerId: 'p1', item: 'item.sword' });
  engine.dispatch({
    type: 'drop',
    playerId: 'p1',
    item: 'item.pill',
    count: 1,
  });

  const json = serializeSave(state, { savedAt: 100 });

  // 构造新世界：item.sword -> item.woodsword，room.inn -> room.tavern，臂力 -> 力道
  const newBundle = miniWorld();
  const swordDef = newBundle.items['item.sword']!;
  delete newBundle.items['item.sword'];
  newBundle.items['item.woodsword'] = {
    ...swordDef,
    id: 'item.woodsword',
  };

  const innDef = newBundle.rooms['room.inn']!;
  delete newBundle.rooms['room.inn'];
  newBundle.rooms['room.tavern'] = {
    ...innDef,
    id: 'room.tavern',
    items: [{ item: 'item.woodsword', count: 1 }],
  };
  newBundle.rooms['room.square']!.exits[0]!.to = 'room.tavern';

  newBundle.manifest.stats = newBundle.manifest.stats.map((s) =>
    s.id === '臂力'
      ? { ...s, id: '力道', name: '力道' }
      : s.id === '攻击'
        ? { ...s, formula: '力道 * 2 + 身法' }
        : s,
  );

  // 故意附带 weapon -> main_hand，验证装备槽 ID 不会被改名
  newBundle.manifest.idRenames = {
    'item.sword': 'item.woodsword',
    'room.inn': 'room.tavern',
    臂力: '力道',
    weapon: 'main_hand',
  };

  const loaded = loadSave(json, newBundle);
  expect(loaded.warnings).toEqual([]);

  const loadedPlayer = loaded.state.players.p1!;
  expect(loadedPlayer.inventory.some((s) => s.item === 'item.woodsword')).toBe(
    true,
  );
  expect(loadedPlayer.inventory.some((s) => s.item === 'item.sword')).toBe(
    false,
  );
  expect(loadedPlayer.equipment.weapon).toBe('item.woodsword');
  expect(loadedPlayer.room).toBe('room.tavern');
  expect(loadedPlayer.visitedRooms['room.tavern']).toBe(true);
  expect(loadedPlayer.visitedRooms['room.inn']).toBeUndefined();
  expect(loaded.state.world.roomItems['room.tavern']).toEqual([
    { item: 'item.pill', count: 1 },
  ]);
  expect(loaded.state.world.roomItems['room.inn']).toBeUndefined();
  expect(loadedPlayer.stats['力道']).toBe(5);
  expect('臂力' in loadedPlayer.stats).toBe(false);

  // 单跳验证：a -> b, b -> c，但只定义 c 时，a 只跳到 b 后因 b 不存在而移除
  const hopBundle = miniWorld();
  delete hopBundle.items['item.key'];
  hopBundle.items['item.master_key'] = {
    id: 'item.master_key',
    name: '万能钥匙',
    description: '能打开任意门锁。',
    stackable: false,
    maxStack: 1,
    modifiers: [],
    consumable: false,
    value: 0,
    tags: [],
  };
  hopBundle.manifest.idRenames = {
    'item.key': 'item.copper_key',
    'item.copper_key': 'item.master_key',
  };
  const hopSaveState = createNewGame(oldBundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  hopSaveState.players.p1!.inventory.push({ item: 'item.key', count: 1 });
  const hopLoaded = loadSave(
    serializeSave(hopSaveState, { savedAt: 200 }),
    hopBundle,
  );
  expect(
    hopLoaded.state.players.p1!.inventory.some(
      (s) => s.item === 'item.master_key' || s.item === 'item.copper_key',
    ),
  ).toBe(false);
  expect(hopLoaded.warnings).toEqual(['物品「item.copper_key」已不存在，已移除']);
});

test('已删除物品移除并每个 distinct id 仅警告一次（跨背包多堆、装备、地上）', () => {
  const oldBundle = miniWorld();
  oldBundle.items['item.key']!.slot = 'body';
  const state = createNewGame(oldBundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const player = state.players.p1!;
  player.equipment.body = 'item.key';
  player.inventory.push(
    { item: 'item.key', count: 1 },
    { item: 'item.key', count: 1 },
  );
  state.world.roomItems['room.square']!.push({ item: 'item.key', count: 1 });

  const json = serializeSave(state, { savedAt: 10 });

  const newBundle = miniWorld();
  delete newBundle.items['item.key'];

  const loaded = loadSave(json, newBundle);
  const loadedPlayer = loaded.state.players.p1!;
  expect(loadedPlayer.equipment.body).toBeNull();
  expect(
    loadedPlayer.inventory.some((s) => s.item === 'item.key'),
  ).toBe(false);
  expect(loaded.state.world.roomItems['room.square']).toEqual([]);
  expect(loaded.warnings).toEqual(['物品「item.key」已不存在，已移除']);
});

test('玩家所在房间删除时回到起点并警告，已删除房间的 visitedRooms 与 roomItems 静默丢弃', () => {
  const oldBundle = miniWorld();
  const state = createNewGame(oldBundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const engine = new Engine(oldBundle, state, { debug: true });
  engine.dispatch({
    type: 'debug.setFlag',
    playerId: 'p1',
    flag: 'cellar_found',
  });
  engine.dispatch({ type: 'move', playerId: 'p1', dir: '下' });
  expect(state.players.p1!.room).toBe('room.cellar');

  // 在即将被删除的房间放一个也会被删除的物品，验证不会对已删除房间内的物品发警告
  state.world.roomItems['room.cellar']!.push({ item: 'item.key', count: 1 });

  const json = serializeSave(state, { savedAt: 20 });

  const newBundle = miniWorld();
  delete newBundle.rooms['room.cellar'];
  delete newBundle.items['item.key'];
  // 新增一个带初始物品的房间，验证加载时补 [] 而不重刷初始物品
  newBundle.rooms['room.shrine'] = {
    id: 'room.shrine',
    area: 'town',
    name: '古庙',
    description: '一座荒废的古庙。',
    exits: [{ dir: '南', to: 'room.square' }],
    items: [{ item: 'item.pill', count: 3 }],
    npcs: [],
  };

  const loaded = loadSave(json, newBundle);
  expect(loaded.state.players.p1!.room).toBe('room.square');
  expect(loaded.state.players.p1!.visitedRooms['room.cellar']).toBeUndefined();
  expect(loaded.state.world.roomItems['room.cellar']).toBeUndefined();
  expect(loaded.state.world.roomItems['room.shrine']).toEqual([]);
  expect(loaded.warnings).toEqual(['所在地点「room.cellar」已不存在，已回到起点']);
});

test('属性删除/补默认与已删除装备槽物品退回背包，均不产生额外警告', () => {
  const oldBundle = miniWorld();
  oldBundle.manifest.equipmentSlots.push({ id: 'accessory', name: '饰品' });
  oldBundle.items['item.robe'] = {
    id: 'item.robe',
    name: '布衣',
    description: '轻便的布衣。',
    stackable: false,
    maxStack: 1,
    slot: 'body',
    modifiers: [{ stat: '根骨', add: 2 }],
    consumable: false,
    value: 0,
    tags: [],
  };
  oldBundle.items['item.charm'] = {
    id: 'item.charm',
    name: '旧护符',
    description: '即将移除的饰品。',
    stackable: false,
    maxStack: 1,
    slot: 'accessory',
    modifiers: [],
    consumable: false,
    value: 0,
    tags: [],
  };

  const state = createNewGame(oldBundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const engine = new Engine(oldBundle, state, { debug: true });
  engine.dispatch({ type: 'debug.give', playerId: 'p1', item: 'item.robe' });
  engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.robe' });
  engine.dispatch({ type: 'debug.give', playerId: 'p1', item: 'item.charm' });
  engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.charm' });
  const json = serializeSave(state, { savedAt: 30 });

  const newBundle = miniWorld();
  newBundle.items['item.robe'] = { ...oldBundle.items['item.robe']! };
  // 删掉身法、body 槽（物品保留 -> 退回背包）与 accessory 槽（物品也删除 -> 移除并警告）
  newBundle.manifest.stats = [
    ...newBundle.manifest.stats.filter((s) => s.id !== '身法'),
    { id: '福缘', name: '福缘', kind: 'base', default: 6 },
    { id: '精力', name: '精力', kind: 'resource', max: '福缘 * 10' },
  ];
  newBundle.manifest.equipmentSlots = [
    ...newBundle.manifest.equipmentSlots.filter((slot) => slot.id !== 'body'),
    { id: 'ring', name: '指环' },
  ];

  const loaded = loadSave(json, newBundle);
  expect(loaded.warnings).toEqual(['物品「item.charm」已不存在，已移除']);

  const p = loaded.state.players.p1!;
  expect('身法' in p.stats).toBe(false);
  expect('攻击' in p.stats).toBe(false);
  expect(p.stats['福缘']).toBe(6);
  expect(p.stats['精力']).toBe(60);
  expect('body' in p.equipment).toBe(false);
  expect('accessory' in p.equipment).toBe(false);
  expect(p.equipment.ring).toBeNull();
  expect(p.inventory.some((s) => s.item === 'item.robe')).toBe(true);
  expect(p.inventory.some((s) => s.item === 'item.charm')).toBe(false);
});

test('世界版本不同产生警告并更新 state.worldVersion', () => {
  const oldBundle = miniWorld();
  const state = createNewGame(oldBundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const json = serializeSave(state, { savedAt: 40 });

  const newBundle = miniWorld();
  newBundle.manifest.version = '1.2.0';

  const loaded = loadSave(json, newBundle);
  expect(loaded.warnings).toEqual(['存档来自世界版本 1.0.0，当前版本 1.2.0']);
  expect(loaded.state.worldVersion).toBe('1.2.0');
});

test('乱码、版本过新、世界不符、畸形结构抛出 SaveLoadError 且文案精准', () => {
  const bundle = miniWorld();
  const state = createNewGame(bundle, {
    playerId: 'p1',
    playerName: '张三',
    seed: 1,
  });
  const validObj = JSON.parse(serializeSave(state, { savedAt: 1 })) as Record<
    string,
    unknown
  >;

  expect(() => loadSave('不是json{{{', bundle)).toThrow(SaveLoadError);
  expect(() => loadSave('不是json{{{', bundle)).toThrow('不是有效的存档文件');

  expect(() =>
    loadSave(JSON.stringify({ ...validObj, format: 'wrong-format' }), bundle),
  ).toThrow('不是有效的存档文件');

  expect(() =>
    loadSave(
      JSON.stringify({ ...validObj, formatVersion: SAVE_FORMAT_VERSION + 1 }),
      bundle,
    ),
  ).toThrow(new SaveLoadError('存档版本过新，请升级游戏'));

  expect(() =>
    loadSave(JSON.stringify({ ...validObj, worldId: 'other-world' }), bundle),
  ).toThrow(
    new SaveLoadError('存档属于世界「other-world」，当前世界是「mini-world」'),
  );

  expect(() =>
    loadSave(JSON.stringify({ ...validObj, state: { bad: true } }), bundle),
  ).toThrow(new SaveLoadError('不是有效的存档文件'));

  for (const malformed of [
    '[]',
    '123',
    JSON.stringify({ ...validObj, formatVersion: 0 }),
    JSON.stringify({ ...validObj, formatVersion: '1' }),
    JSON.stringify({ ...validObj, savedAt: 'now' }),
    JSON.stringify({
      ...validObj,
      state: { ...(validObj.state as object), players: null },
    }),
    JSON.stringify({
      ...validObj,
      state: { ...(validObj.state as object), world: null },
    }),
  ]) {
    expect(() => loadSave(malformed, bundle)).toThrow(
      new SaveLoadError('不是有效的存档文件'),
    );
  }
});
