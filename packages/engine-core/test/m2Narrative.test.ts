import {
  Engine,
  createNewGame,
  findPathToRoom,
  getClueView,
  getDialogueView,
  getOnboardingView,
  getQuestView,
  getRoomView,
  loadSave,
  parseTextCommand,
  renderTemplate,
  serializeSave,
} from '../src';
import { miniWorld } from './fixtures/miniWorld';

function createM2World() {
  const bundle = miniWorld();
  bundle.clues = {
    'clue.stele': {
      id: 'clue.stele',
      title: '石碑诗句',
      content: '碑文写道：松风起时见归途，莫忘 {player.name} 今日之约。',
      category: '见闻',
    },
    'clue.well': {
      id: 'clue.well',
      title: '井底暗匣',
      content: '从古井打捞上来的木匣中藏着机关口诀。',
      category: '机关',
    },
  };
  bundle.quests = {
    'quest.mystery': {
      id: 'quest.mystery',
      title: '小镇旧事',
      description: '探明广场石碑与地窖机关的秘密。',
      stages: [
        {
          id: 's1',
          title: '打听线索',
          description: '先在广场搜寻并取得石碑线索。',
          objectives: [
            {
              id: 'obj.clue',
              text: '取得石碑诗句线索',
              doneIf: { type: 'hasClue', clue: 'clue.stele' },
            },
          ],
          next: 's2',
          onComplete: [{ type: 'text', text: '你已经摸清了石碑的来龙去脉。', style: 'important' }],
        },
        {
          id: 's2',
          title: '解开机关',
          description: '对石碑输入正确暗号。',
          objectives: [
            {
              id: 'obj.solve',
              text: '解开石碑暗号',
              doneIf: { type: 'flag', flag: 'stele_solved' },
            },
          ],
        },
      ],
      onComplete: [{ type: 'addStat', stat: '银两', amount: 50 }],
    },
  };
  bundle.dialogues = {
    'dlg.waiter': {
      id: 'dlg.waiter',
      start: 'greet',
      nodes: {
        greet: {
          id: 'greet',
          speaker: '店小二',
          text: '{player.name}客官，第{time.day}日{time.hourName}时了，可要打听些消息？',
          choices: [
            {
              id: 'ask',
              text: '打听广场石碑',
              effects: [{ type: 'startQuest', quest: 'quest.mystery' }],
              next: 'explain',
            },
            {
              id: 'bye',
              text: '告辞',
            },
          ],
        },
        explain: {
          id: 'explain',
          text: '听说对着那石碑念出答案就行。',
          choices: [
            {
              id: 'close',
              text: '多谢相告',
            },
          ],
        },
      },
    },
  };
  bundle.events = {
    'ev.square_search': {
      id: 'ev.square_search',
      trigger: { type: 'search', room: 'room.square' },
      once: true,
      effects: [
        { type: 'addClue', clue: 'clue.stele' },
        { type: 'text', text: '你在槐树根下发现了一块刻字石板！', style: 'important' },
      ],
    },
    'ev.enter_inn_once': {
      id: 'ev.enter_inn_once',
      trigger: { type: 'enterRoom', room: 'room.inn' },
      once: true,
      effects: [{ type: 'text', text: '客栈内茶香袅袅。', style: 'system' }],
    },
  };

  bundle.npcs['npc.waiter'] = {
    ...bundle.npcs['npc.waiter']!,
    dialogue: 'dlg.waiter',
    // 辰时(4)在客栈，巳时(5)调度去城门
    schedule: [{ hours: [5], room: 'room.gate' }],
    useItem: [
      {
        item: 'item.key',
        consume: false,
        effects: [{ type: 'text', text: '店小二盯着铜钥匙点点头。', style: 'say' }],
      },
    ],
  };

  bundle.rooms['room.square'] = {
    ...bundle.rooms['room.square']!,
    descriptions: [
      {
        when: { type: 'flag', flag: 'stele_solved' },
        text: '石碑已然转开，露出下面的暗道入口，{player.name}站在青石板上。',
      },
      {
        text: '清晨的青石广场人来人往，当前银两 {stat.银两}。',
      },
    ],
    props: [
      {
        id: 'prop.stele',
        name: '老槐石碑',
        description: '一块斑驳石碑。',
        initialState: { dust: true },
        actions: [
          {
            id: 'wipe',
            label: '拂去尘土',
            requires: { type: 'propState', prop: 'prop.stele', key: 'dust', equals: true },
            blockedText: '石碑已经擦得很干净了。',
            effects: [
              { type: 'setPropState', prop: 'prop.stele', key: 'dust', value: false },
              { type: 'text', text: '你拂去了石碑上的浮尘。' },
            ],
          },
        ],
        useItem: [
          {
            item: 'item.pill',
            consume: true,
            effects: [{ type: 'addClue', clue: 'clue.well' }],
          },
        ],
        puzzle: {
          kind: 'code',
          answers: ['松风'],
          prompt: '请输入石碑暗号',
          solvedFlag: 'stele_solved',
          solvedEffects: [{ type: 'text', text: '石碑轰然作响！', style: 'important' }],
        },
      },
      {
        id: 'prop.dial',
        name: '青砖机关',
        description: '三块刻字青砖。',
        actions: [],
        puzzle: {
          kind: 'sequence',
          options: ['青龙', '白虎', '朱雀'],
          steps: ['青龙', '白虎', '朱雀'],
          solvedFlag: 'dial_solved',
          solvedEffects: [{ type: 'giveItem', item: 'item.key', count: 1 }],
        },
      },
    ],
  };

  return bundle;
}

describe('M2 叙事、探索、解谜、任务与命令行', () => {
  test('文本模板与条件房间描述渲染正确，未知占位符保持原样', () => {
    const bundle = createM2World();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '令狐冲', seed: 1 });
    expect(renderTemplate('{player.name}-{stat.银两}-{unknown}', { bundle, state, playerId: 'p1' })).toBe(
      '令狐冲-100-{unknown}',
    );
    const rv = getRoomView({ bundle, state }, 'p1');
    expect(rv.description).toBe('清晨的青石广场人来人往，当前银两 100。');
  });

  test('NPC 日程随时间推进迁移位置', () => {
    const bundle = createM2World();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '令狐冲', seed: 1 });
    const engine = new Engine(bundle, state);

    engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
    expect(getRoomView(engine, 'p1').npcs.some((n) => n.id === 'npc.waiter')).toBe(true);

    // 推进 60 ticks 从辰时(4)到巳时(5)，店小二按日程去城门
    engine.dispatch({ type: 'tick', ticks: 60 });
    expect(getRoomView(engine, 'p1').npcs.some((n) => n.id === 'npc.waiter')).toBe(false);
    expect(engine.dispatch({ type: 'talk', playerId: 'p1', npc: 'npc.waiter' }).ok).toBe(false);
  });

  test('对话树、事件触发器、自动任务阶段推进、线索本与解谜完整闭环', () => {
    const bundle = createM2World();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '郭靖', seed: 7 });
    const engine = new Engine(bundle, state);

    // 1. 进客栈触发 enterRoom once 事件并交谈店小二接取任务
    const enterRes = engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
    expect(enterRes.ok).toBe(true);
    if (enterRes.ok) {
      expect(enterRes.events.some((e) => e.type === 'eventTriggered' && e.eventId === 'ev.enter_inn_once')).toBe(true);
    }

    expect(engine.dispatch({ type: 'talk', playerId: 'p1', npc: 'npc.waiter' }).ok).toBe(true);
    expect(getDialogueView(engine, 'p1')?.speaker).toBe('店小二');
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'ask' }).ok).toBe(true);
    expect(getQuestView(engine, 'p1').active).toHaveLength(1);
    expect(engine.dispatch({ type: 'choose', playerId: 'p1', choice: 'close' }).ok).toBe(true);
    expect(getDialogueView(engine, 'p1')).toBeNull();

    // 2. 回广场搜索 → 触发 ev.square_search → 获得 clue.stele → 任务自动从 s1 推进到 s2
    engine.dispatch({ type: 'move', playerId: 'p1', dir: '南' });
    expect(engine.dispatch({ type: 'search', playerId: 'p1' }).ok).toBe(true);
    expect(getClueView(engine, 'p1').clues[0]?.id).toBe('clue.stele');
    expect(getClueView(engine, 'p1').clues[0]?.content).toContain('郭靖');
    expect(getQuestView(engine, 'p1').active[0]?.stageId).toBe('s2');

    // 3. 物件动作与对物用物
    expect(engine.dispatch({ type: 'interact', playerId: 'p1', prop: 'prop.stele', action: 'wipe' }).ok).toBe(true);
    expect(state.world.propStates['prop.stele']?.dust).toBe(false);
    // 再次擦拭触发 blockedText
    const wipeAgain = engine.dispatch({ type: 'interact', playerId: 'p1', prop: 'prop.stele', action: 'wipe' });
    expect(wipeAgain.ok).toBe(true);
    if (wipeAgain.ok) {
      expect(wipeAgain.events.some((e) => e.type === 'log' && e.text === '石碑已经擦得很干净了。')).toBe(true);
    }

    // 对物件使用物品（消耗金创药得到 clue.well）
    expect(engine.dispatch({ type: 'useOn', playerId: 'p1', item: 'item.pill', target: 'prop.stele' }).ok).toBe(true);
    expect(getClueView(engine, 'p1').clues.some((c) => c.id === 'clue.well')).toBe(true);

    // 4. 暗号解谜 → stele_solved → 任务自动完成 + 奖励银两 50 + 房间描述切换
    engine.dispatch({ type: 'puzzleAnswer', playerId: 'p1', prop: 'prop.stele', answer: '错' });
    expect(state.players.p1?.flags.stele_solved).toBeUndefined();
    engine.dispatch({ type: 'puzzleAnswer', playerId: 'p1', prop: 'prop.stele', answer: ' 松风 ' });
    expect(state.players.p1?.flags.stele_solved).toBe(true);
    expect(getQuestView(engine, 'p1').completed).toHaveLength(1);
    expect(state.players.p1?.stats['银两']).toBe(150);
    expect(getRoomView(engine, 'p1').description).toContain('石碑已然转开');

    // 5. 顺序解谜（错一步会重置，按顺序点完解锁并给铜钥匙）
    engine.dispatch({ type: 'puzzleStep', playerId: 'p1', prop: 'prop.dial', step: '青龙' });
    expect(state.players.p1?.puzzleProgress['prop.dial']).toEqual(['青龙']);
    engine.dispatch({ type: 'puzzleStep', playerId: 'p1', prop: 'prop.dial', step: '朱雀' });
    expect(state.players.p1?.puzzleProgress['prop.dial']).toEqual([]);
    for (const step of ['青龙', '白虎', '朱雀']) {
      engine.dispatch({ type: 'puzzleStep', playerId: 'p1', prop: 'prop.dial', step });
    }
    expect(state.players.p1?.flags.dial_solved).toBe(true);
    expect(state.players.p1?.inventory.some((s) => s.item === 'item.key')).toBe(true);
  });

  test('旧版 M1 存档（不含 M2 字段）可零警告平滑加载', () => {
    const bundle = createM2World();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '张三', seed: 1 });
    const rawEnvelope = JSON.parse(serializeSave(state, { savedAt: 100 })) as {
      state: {
        world: Record<string, unknown>;
        players: Record<string, Record<string, unknown>>;
      };
    };
    delete rawEnvelope.state.world.propStates;
    const p1 = rawEnvelope.state.players.p1!;
    delete p1.clues;
    delete p1.quests;
    delete p1.triggeredEvents;
    delete p1.activeDialogue;
    delete p1.puzzleProgress;

    const loaded = loadSave(JSON.stringify(rawEnvelope), bundle);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.players.p1?.clues).toEqual({});
    expect(loaded.state.players.p1?.quests).toEqual({});
    expect(loaded.state.players.p1?.activeDialogue).toBeNull();
    expect(loaded.state.world.propStates['prop.stele']?.dust).toBe(true);
  });

  test('parseTextCommand 解析中英文经典指令并保留 debug 守卫', () => {
    const bundle = createM2World();
    const state = createNewGame(bundle, { playerId: 'p1', playerName: '张三', seed: 1 });
    const engine = new Engine(bundle, state);

    expect(parseTextCommand('北', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'move', playerId: 'p1', dir: '北' },
    });
    expect(parseTextCommand('搜索', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'search', playerId: 'p1' },
    });
    expect(
      parseTextCommand('对 老槐石碑 使用 金创药', { bundle, state, playerId: 'p1' }),
    ).toEqual({
      ok: true,
      command: {
        type: 'useOn',
        playerId: 'p1',
        item: 'item.pill',
        target: 'prop.stele',
      },
    });
    const gotoCmd = parseTextCommand('goto room.inn', {
      bundle,
      state,
      playerId: 'p1',
    });
    expect(gotoCmd.ok).toBe(true);
    if (gotoCmd.ok) {
      expect(engine.dispatch(gotoCmd.command).ok).toBe(false);
      engine.setDebug(true);
      expect(engine.dispatch(gotoCmd.command).ok).toBe(true);
    }

    // 中文单字简写指令
    expect(parseTextCommand('搜', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'search', playerId: 'p1' },
    });
    expect(parseTextCommand('谈 店小二', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'talk', playerId: 'p1', npc: 'npc.waiter' },
    });
    expect(parseTextCommand('拾 金创药', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'take', playerId: 'p1', item: '金创药' },
    });
    expect(parseTextCommand('装 木剑', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'equip', playerId: 'p1', item: '木剑' },
    });
    expect(parseTextCommand('卸 兵器', { bundle, state, playerId: 'p1' })).toEqual({
      ok: true,
      command: { type: 'unequip', playerId: 'p1', slot: 'weapon' },
    });
  });

  test('onboarding 开局引子写入初始日志且 getOnboardingView 按条件与手动集合自动推进', () => {
    const bundle = createM2World();
    bundle.manifest.onboarding = {
      introText: '初入江湖，且看广场风物。',
      steps: [
        {
          id: 's_search',
          title: '搜寻四周',
          hint: '点一下搜寻。',
          highlight: 'search',
          doneIf: { type: 'hasClue', clue: 'clue.stele' },
        },
        {
          id: 's_manual',
          title: '查看全图',
          hint: '打开全图看看。',
          highlight: 'map',
        },
      ],
      completionText: '新手引导圆满完成！',
    };

    const state = createNewGame(bundle, { playerId: 'p1', playerName: '郭靖', seed: 1 });
    expect(state.players.p1?.log[0]).toMatchObject({
      tick: 0,
      text: '初入江湖，且看广场风物。',
      style: 'important',
    });

    const engine = new Engine(bundle, state);
    let view = getOnboardingView(engine, 'p1');
    expect(view.enabled).toBe(true);
    expect(view.completedCount).toBe(0);
    expect(view.currentStep?.id).toBe('s_search');

    // 搜索广场触发 clue.stele，自动进入第二步
    engine.dispatch({ type: 'search', playerId: 'p1' });
    view = getOnboardingView(engine, 'p1');
    expect(view.completedCount).toBe(1);
    expect(view.currentStep?.id).toBe('s_manual');
    expect(view.allDone).toBe(false);

    // 传入手动完成集合后全部完成
    view = getOnboardingView(engine, 'p1', new Set(['s_manual']));
    expect(view.completedCount).toBe(2);
    expect(view.allDone).toBe(true);
    expect(view.completionText).toBe('新手引导圆满完成！');
  });

  test('NPC 称号/动态招呼/好感度、商店买卖、赠礼、特色动作与旧档 npcAffinity 兼容', () => {
    const bundle = createM2World();
    bundle.items['item.wine'] = {
      id: 'item.wine',
      name: '花雕',
      description: '陈酿。',
      stackable: true,
      maxStack: 99,
      modifiers: [],
      consumable: true,
      value: 20,
      tags: [],
    };
    bundle.items['item.key']!.value = 0;
    bundle.npcs['npc.waiter'] = {
      ...bundle.npcs['npc.waiter']!,
      title: '客栈伙计',
      role: '掌柜',
      greetings: [
        {
          when: { type: 'npcAffinity', npc: 'npc.waiter', gte: 15 },
          text: '老熟人{player.name}回来啦！',
        },
        { text: '客官里面请！' },
      ],
      shop: {
        sellRate: 0.5,
        items: [{ item: 'item.wine', price: 20 }],
      },
      gifts: [{ item: 'item.wine', delta: 15, response: '好酒！多谢客官！' }],
      actions: [
        {
          id: 'secret_tip',
          label: '打听密语',
          requires: { type: 'npcAffinity', npc: 'npc.waiter', gte: 15 },
          blockedText: '还不够熟络。',
          effects: [{ type: 'setFlag', flag: 'got_tip', value: true }],
        },
      ],
    };

    const state = createNewGame(bundle, { playerId: 'p1', playerName: '令狐冲', seed: 1 });
    const engine = new Engine(bundle, state);
    engine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });

    let rv = getRoomView(engine, 'p1');
    expect(rv.npcs[0]?.title).toBe('客栈伙计');
    expect(rv.npcs[0]?.greeting).toBe('客官里面请！');
    expect(rv.npcs[0]?.affinity).toBe(0);
    expect(rv.npcs[0]?.affinityLabel).toBe('陌生');

    // 好感不足触发 blockedText
    engine.dispatch({ type: 'npcAction', playerId: 'p1', npc: 'npc.waiter', action: 'secret_tip' });
    expect(state.players.p1?.flags.got_tip).toBeUndefined();

    // 购买花雕再出售/赠礼
    expect(engine.dispatch({ type: 'buy', playerId: 'p1', npc: 'npc.waiter', item: 'item.wine', count: 2 }).ok).toBe(true);
    expect(state.players.p1?.stats['银两']).toBe(60);

    // 卖回 1 瓶得半价 10 两
    expect(engine.dispatch({ type: 'sell', playerId: 'p1', npc: 'npc.waiter', item: 'item.wine', count: 1 }).ok).toBe(true);
    expect(state.players.p1?.stats['银两']).toBe(70);

    // 赠礼 1 瓶涨好感至 15 并切换动态招呼语与解锁特色动作
    expect(engine.dispatch({ type: 'gift', playerId: 'p1', npc: 'npc.waiter', item: 'item.wine' }).ok).toBe(true);
    expect(state.players.p1?.npcAffinity['npc.waiter']).toBe(15);

    rv = getRoomView(engine, 'p1');
    expect(rv.npcs[0]?.greeting).toBe('老熟人令狐冲回来啦！');
    expect(rv.npcs[0]?.affinityLabel).toBe('相识');

    engine.dispatch({ type: 'npcAction', playerId: 'p1', npc: 'npc.waiter', action: 'secret_tip' });
    expect(state.players.p1?.flags.got_tip).toBe(true);

    // 旧存档缺 npcAffinity 可零警告加载
    const raw = JSON.parse(serializeSave(state, { savedAt: 1 })) as {
      state: { players: { p1: Record<string, unknown> } };
    };
    delete raw.state.players.p1.npcAffinity;
    const loaded = loadSave(JSON.stringify(raw), bundle);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.players.p1?.npcAffinity).toEqual({});
  });

  test('findPathToRoom 仅在已探明且未受阻的道路上做 BFS 最短路径寻路', () => {
    const fogBundle = createM2World();
    fogBundle.manifest.mapReveal = 'fog';
    const fogState = createNewGame(fogBundle, { playerId: 'p1', playerName: '张无忌', seed: 1 });
    const fogEngine = new Engine(fogBundle, fogState);

    // 迷雾模式下未探明客栈时不可寻路
    expect(findPathToRoom(fogEngine, 'p1', 'room.inn').ok).toBe(false);

    // 探明客栈并回广场后可寻路前往客栈，但受阻城门仍不可达
    fogEngine.dispatch({ type: 'move', playerId: 'p1', dir: '北' });
    fogEngine.dispatch({ type: 'move', playerId: 'p1', dir: '南' });
    expect(findPathToRoom(fogEngine, 'p1', 'room.inn')).toEqual({
      ok: true,
      dirs: ['北'],
      roomIds: ['room.square', 'room.inn'],
    });
    expect(findPathToRoom(fogEngine, 'p1', 'room.gate').ok).toBe(false);

    // 默认 mapReveal ('all') 允许沿未锁定可见出口直达未踏足房间，仍拦阻锁定路口
    const openBundle = createM2World();
    const openState = createNewGame(openBundle, { playerId: 'p1', playerName: '张无忌', seed: 1 });
    const openEngine = new Engine(openBundle, openState);
    expect(findPathToRoom(openEngine, 'p1', 'room.inn')).toEqual({
      ok: true,
      dirs: ['北'],
      roomIds: ['room.square', 'room.inn'],
    });
    expect(findPathToRoom(openEngine, 'p1', 'room.gate').ok).toBe(false);
  });
});
