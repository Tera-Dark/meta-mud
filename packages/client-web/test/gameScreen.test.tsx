import 'fake-indexeddb/auto';
import { createNewGame, loadSave, serializeSave } from '@mud/engine-core';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { App } from '../src/App';
import {
  AUTOSAVE_INTERVAL_MS,
  GameSession,
  type SessionDeps,
} from '../src/game/GameSession';
import { GameScreen } from '../src/screens/GameScreen';
import { DEFAULT_THEME_TOKENS, applyTheme } from '../src/theme/applyTheme';
import { type BuiltinWorld, loadBuiltinWorlds } from '../src/worlds/builtinWorlds';

function getSampleTownBundle() {
  const world = loadBuiltinWorlds().find(
    (entry) => entry.result.ok && entry.result.bundle.manifest.id === 'sample-town',
  );
  if (!world || !world.result.ok) {
    throw new Error('未找到合法的 sample-town 世界包');
  }
  return world.result.bundle;
}

interface FakeTimerControls {
  deps: SessionDeps;
  writeMock: ReturnType<typeof vi.fn<(json: string) => Promise<void>>>;
  advanceNow(ms: number): void;
  runAllIntervalsForMs(ms: number): void;
  runPendingTimeouts(): void;
}

function createManualDeps(initialNow = 1700000000000): FakeTimerControls {
  let currentNow = initialNow;
  let nextId = 1;
  const intervals = new Map<number, { fn: () => void; ms: number }>();
  const timeouts = new Map<number, { fn: () => void; ms: number }>();
  const writeMock = vi.fn(async (_json: string) => {});

  const deps: SessionDeps = {
    now: () => currentNow,
    write: writeMock,
    setInterval: (fn, ms) => {
      const id = nextId++;
      intervals.set(id, { fn, ms });
      return id as unknown as ReturnType<typeof setInterval>;
    },
    clearInterval: (id) => {
      intervals.delete(id as unknown as number);
    },
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timeouts.set(id, { fn, ms });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout: (id) => {
      timeouts.delete(id as unknown as number);
    },
  };

  return {
    deps,
    writeMock,
    advanceNow(ms: number) {
      currentNow += ms;
    },
    runAllIntervalsForMs(targetMs: number) {
      for (const entry of [...intervals.values()]) {
        if (entry.ms === targetMs) {
          entry.fn();
        }
      }
    },
    runPendingTimeouts() {
      const entries = [...timeouts.entries()];
      timeouts.clear();
      for (const [, entry] of entries) {
        entry.fn();
      }
    },
  };
}

describe('GameSession 时间循环与本地自动存档', () => {
  test('假 setInterval 推进 3 次 tick 增加 3；onVisibility(false) 立即存档；超长离线最多补 43200 tick', () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '张无忌',
      seed: 1,
    });
    const initialTick = state.world.tick;
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    session.start();
    fake.runAllIntervalsForMs(1000);
    fake.runAllIntervalsForMs(1000);
    fake.runAllIntervalsForMs(1000);
    expect(session.engine.state.world.tick).toBe(initialTick + 3);

    session.onVisibility(false);
    expect(fake.writeMock).toHaveBeenCalledTimes(1);
    const savedJson = fake.writeMock.mock.calls[0]?.[0];
    expect(savedJson).toBeDefined();
    expect(loadSave(savedJson!, bundle).state.world.tick).toBe(initialTick + 3);

    fake.advanceNow(100000 * 1000);
    session.onVisibility(true);
    expect(session.engine.state.world.tick).toBe(initialTick + 3 + 43200);

    session.stop();
  });

  test('非 tick 指令成功后触发 2 秒防抖存档，tick 指令不触发', () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '段誉',
      seed: 2,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    session.dispatch({ type: 'tick', ticks: 5 });
    fake.runPendingTimeouts();
    expect(fake.writeMock).not.toHaveBeenCalled();

    const moveRes = session.dispatch({ type: 'move', playerId: 'player-1', dir: '北' });
    expect(moveRes.ok).toBe(true);
    expect(fake.writeMock).not.toHaveBeenCalled();

    fake.runPendingTimeouts();
    expect(fake.writeMock).toHaveBeenCalledTimes(1);

    session.stop();
  });

  test('30 秒自动存档、防抖重置、失败指令不触发存档且 stop 清理定时器', () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '虚竹',
      seed: 6,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    session.start();
    fake.runAllIntervalsForMs(AUTOSAVE_INTERVAL_MS);
    expect(fake.writeMock).toHaveBeenCalledTimes(1);

    const badRes = session.dispatch({ type: 'move', playerId: 'player-1', dir: '西南' });
    expect(badRes.ok).toBe(false);
    fake.runPendingTimeouts();
    expect(fake.writeMock).toHaveBeenCalledTimes(1);

    session.dispatch({ type: 'move', playerId: 'player-1', dir: '北' });
    session.dispatch({ type: 'move', playerId: 'player-1', dir: '南' });
    fake.runPendingTimeouts();
    expect(fake.writeMock).toHaveBeenCalledTimes(2);

    session.dispatch({ type: 'move', playerId: 'player-1', dir: '北' });
    session.stop();
    fake.runPendingTimeouts();
    fake.runAllIntervalsForMs(1000);
    fake.runAllIntervalsForMs(AUTOSAVE_INTERVAL_MS);
    expect(fake.writeMock).toHaveBeenCalledTimes(2);
    expect(session.engine.state.world.tick).toBe(state.world.tick);
  });
});

describe('GameScreen 游戏界面交互', () => {
  test('试炼小镇核心流程：移动、查看 NPC、拾取木剑、切到行囊装备、切到人物检查兵器槽', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '令狐冲',
      seed: 1,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);
    session.engine.dispatch({ type: 'look', playerId: 'player-1' });

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();
    expect(screen.getByText('令狐冲')).toBeInTheDocument();
    expect(screen.getByText('90/90')).toBeInTheDocument();
    expect(screen.getByText('银两 100')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '北 客栈' }));

    expect(screen.getByRole('heading', { name: '客栈' })).toBeInTheDocument();
    expect(screen.getByText('你来到了客栈。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '拾取 木剑' }));
    expect(screen.getByText('你拾起了木剑。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '行囊' }));
    expect(screen.getByText('木剑')).toBeInTheDocument();

    const equipButtons = screen.getAllByRole('button', { name: '装备' });
    expect(equipButtons.length).toBeGreaterThanOrEqual(1);
    await user.click(equipButtons[0]!);

    await user.click(screen.getByRole('button', { name: '人物' }));
    expect(screen.getByText('兵器')).toBeInTheDocument();
    expect(screen.getByText('木剑')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '卸下' })).toBeInTheDocument();
  });

  test('SystemMenu 支持导入存档提示、失败报错与返回标题', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '杨过',
      seed: 3,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);
    const onBackToTitle = vi.fn();

    render(
      <GameScreen
        session={session}
        onBackToTitle={onBackToTitle}
        deps={fake.deps}
      />,
    );

    await user.click(screen.getByRole('button', { name: /系统/ }));
    expect(screen.getByRole('button', { name: '导出存档' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '返回标题' })).toBeInTheDocument();

    const badFile = new File(['不是JSON'], 'bad.json', { type: 'application/json' });
    const fileInput = screen.getByLabelText('导入存档');
    await user.upload(fileInput, badFile);
    expect(await screen.findByText('不是有效的存档文件')).toBeInTheDocument();

    const importedState = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '小龙女',
      seed: 4,
    });
    const goodFile = new File(
      [serializeSave(importedState, { savedAt: 1700000005000 })],
      'good.json',
      { type: 'application/json' },
    );
    await user.upload(screen.getByLabelText('导入存档'), goodFile);

    await waitForLoadedName('小龙女');

    await user.click(screen.getByRole('button', { name: /系统/ }));
    await user.click(screen.getByRole('button', { name: '返回标题' }));
    expect(onBackToTitle).toHaveBeenCalledTimes(1);
  });

  test('假 setInterval 推进时界面时辰随之更新且不触发渲染循环', () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '乔峰',
      seed: 5,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    expect(screen.getByText(/辰时/)).toBeInTheDocument();

    act(() => {
      for (let i = 0; i < 60; i += 1) {
        fake.runAllIntervalsForMs(1000);
      }
    });

    expect(screen.getByText(/巳时/)).toBeInTheDocument();
  });

  test('试炼小镇完整游玩路线：取火折子、探地窖拿钥匙开城门，并支持条件按钮、卸下、术语覆盖与带警告导入', async () => {
    const user = userEvent.setup();
    const baseBundle = getSampleTownBundle();
    const customBundle = {
      ...baseBundle,
      manifest: {
        ...baseBundle.manifest,
        terms: {
          scene: '天地',
          character: '侠客',
          inventory: '百宝囊',
        },
      },
    };
    const state = createNewGame(customBundle, {
      playerId: 'player-1',
      playerName: '郭靖',
      seed: 10,
    });
    const fake = createManualDeps();
    const session = new GameSession(customBundle, state, 1, fake.deps);

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    expect(screen.getByRole('button', { name: '天地' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '侠客' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '百宝囊' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '北 客栈' }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '端详' }));
    expect(
      within(screen.getByLabelText('消息日志')).getByText(/客栈店小二/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '拾取 木剑' }));
    await user.click(screen.getByRole('button', { name: '拾取 火折子' }));
    await user.click(screen.getByRole('button', { name: '南 广场' }));

    await user.click(screen.getByRole('button', { name: '百宝囊' }));
    expect(screen.getAllByRole('button', { name: '使用' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '装备' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: '装备' }));
    await user.click(screen.getByRole('button', { name: '侠客' }));
    await user.click(screen.getByRole('button', { name: '卸下' }));
    expect(screen.getAllByText('空')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: '卸下' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '百宝囊' }));
    const useButtons = screen.getAllByRole('button', { name: '使用' });
    await user.click(useButtons[1]!);

    await user.click(screen.getByRole('button', { name: '天地' }));
    expect(screen.getByText('火光中，你发现广场角落有一块松动的石板。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^下/ }));
    expect(screen.getByRole('heading', { name: '地窖' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '拾取 铜钥匙' }));
    await user.click(screen.getByRole('button', { name: '上·广场' }));
    await user.click(screen.getByRole('button', { name: '东 城门' }));

    expect(screen.getByRole('heading', { name: '城门' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '拾取 金创药' })).toBeInTheDocument();
    expect(screen.getByText('×3')).toBeInTheDocument();

    const oldState = createNewGame(customBundle, {
      playerId: 'player-1',
      playerName: '老顽童',
      seed: 11,
    });
    oldState.worldVersion = '0.5.0';
    const warnFile = new File(
      [serializeSave(oldState, { savedAt: 1700000009000 })],
      'warn.json',
      { type: 'application/json' },
    );

    await user.click(screen.getByRole('button', { name: /系统/ }));
    await user.upload(screen.getByLabelText('导入存档'), warnFile);
    expect(await screen.findByText(/存档来自世界版本 0\.5\.0/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '确认导入' }));

    await waitForLoadedName('老顽童');
  });

  test('App 全流程：选择世界 → 新开存档 → 进游戏移动 → 返回标题重置主题 → 再进入可读出存档', async () => {
    await clear();
    applyTheme();
    const user = userEvent.setup();
    const baseBundle = getSampleTownBundle();
    const themedBundle = {
      ...baseBundle,
      manifest: {
        ...baseBundle.manifest,
        theme: {
          colors: {
            paper: '#121820',
            accent: '#2563eb',
          },
        },
      },
    };
    const themedWorld: BuiltinWorld = {
      folder: 'sample-town',
      result: {
        ok: true,
        bundle: themedBundle,
        warnings: [],
      },
    };

    try {
      render(<App worlds={[themedWorld]} />);

      await user.click(screen.getByRole('button', { name: /试炼小镇/ }));
      expect(document.documentElement.style.getPropertyValue('--paper')).toBe('#121820');
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#2563eb');

      const slots = await screen.findAllByRole('button', { name: /存档位/ });
      await user.click(slots[0]!);

      await user.click(screen.getByRole('button', { name: /进入江湖/ }));
      expect(await screen.findByRole('heading', { name: '广场' })).toBeInTheDocument();
      expect(document.documentElement.style.getPropertyValue('--paper')).toBe('#121820');
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#2563eb');

      await user.click(screen.getByRole('button', { name: '北 客栈' }));
      expect(screen.getByRole('heading', { name: '客栈' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /系统/ }));
      await user.click(screen.getByRole('button', { name: '返回标题' }));

      expect(await screen.findByRole('button', { name: /试炼小镇/ })).toBeInTheDocument();
      expect(document.documentElement.style.getPropertyValue('--paper')).toBe(
        DEFAULT_THEME_TOKENS.paper,
      );
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe(
        DEFAULT_THEME_TOKENS.accent,
      );

      await user.click(screen.getByRole('button', { name: /试炼小镇/ }));
      expect(await screen.findByText('无名侠客')).toBeInTheDocument();
      expect(screen.getByText('客栈')).toBeInTheDocument();
    } finally {
      applyTheme();
    }
  });

  test('直接挂载 GameScreen 时进入自动应用 manifest.theme，返回标题重置默认主题', async () => {
    applyTheme();
    const user = userEvent.setup();
    const baseBundle = getSampleTownBundle();
    const themedBundle = {
      ...baseBundle,
      manifest: {
        ...baseBundle.manifest,
        theme: {
          colors: {
            paper: '#1b222c',
            accent: '#c04851',
          },
        },
      },
    };
    const state = createNewGame(themedBundle, {
      playerId: 'player-1',
      playerName: '周芷若',
      seed: 14,
    });
    const fake = createManualDeps();
    const session = new GameSession(themedBundle, state, 1, fake.deps);
    const onBackToTitle = vi.fn();

    try {
      render(
        <GameScreen
          session={session}
          onBackToTitle={onBackToTitle}
          deps={fake.deps}
        />,
      );

      expect(document.documentElement.style.getPropertyValue('--paper')).toBe('#1b222c');
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#c04851');

      await user.click(screen.getByRole('button', { name: /系统/ }));
      await user.click(screen.getByRole('button', { name: '返回标题' }));

      expect(onBackToTitle).toHaveBeenCalledTimes(1);
      expect(document.documentElement.style.getPropertyValue('--paper')).toBe('#f3ecdc');
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#a8322d');
    } finally {
      applyTheme();
    }
  });

  test('GameScreen 监听 visibilitychange 并在切后台存档、切回时补算 tick', () => {
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '张敏',
      seed: 13,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);
    const initialTick = session.engine.state.world.tick;

    const { unmount } = render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    const descriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    try {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(fake.writeMock).toHaveBeenCalledTimes(1);

      fake.advanceNow(120 * 1000);
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(session.engine.state.world.tick).toBe(initialTick + 120);
      expect(screen.getByText(/午时/)).toBeInTheDocument();
    } finally {
      if (descriptor) {
        Object.defineProperty(document, 'visibilityState', descriptor);
      } else {
        delete (document as { visibilityState?: DocumentVisibilityState }).visibilityState;
      }
      unmount();
    }
  });

  test('八方向罗盘布局支持斜向移动、中心环顾、禁用空方位与特殊通道', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '令狐冲',
      seed: 21,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    const compass = screen.getByLabelText('八方向移动罗盘');
    expect(compass).toBeInTheDocument();
    // 《放置江湖》局部连线地图：无出口方位完全留白隐藏，不渲染禁用空按钮
    expect(screen.queryByRole('button', { name: /西南/ })).not.toBeInTheDocument();

    // 验证双行结构：上行小字方位 + 下行地图名（默认解锁真实地名）
    const northBtn = screen.getByRole('button', { name: '北 客栈' });
    expect(northBtn.querySelector('.compass-dir-sub')?.textContent).toContain('北');
    expect(northBtn.querySelector('.compass-room-name')?.textContent).toBe('客栈');

    await user.click(screen.getByRole('button', { name: '当前 广场' }));
    expect(screen.getByText('【广场】')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '东北 铁匠铺' }));
    expect(screen.getByRole('heading', { name: '铁匠铺' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /老铁匠/ }));
    expect(screen.getByText(/袒露半肩古铜臂膀的老铁匠/)).toBeInTheDocument();

    const backSquareBtn = screen.getByRole('button', { name: '西南 广场' });
    expect(backSquareBtn.querySelector('.compass-dir-sub')?.textContent).toContain('西南');
    expect(backSquareBtn.querySelector('.compass-hint-puzzle')?.textContent).toBe('谜');
    expect(backSquareBtn.querySelector('.compass-room-name')?.textContent).toBe('广场');
    await user.click(backSquareBtn);
    expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();
  });

  test('独立地图页展示全图非隐藏拓扑、迷雾节点、探索进度与选中房间详情', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '郭靖',
      seed: 22,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    // 在客栈时点击侧边栏「全图」展开浮层，全部 8 个非隐藏房间均显示真实地名，地窖未解锁不显示
    await user.click(screen.getByRole('button', { name: '北 客栈' }));
    await user.click(
      within(screen.getByRole('complementary', { name: '快捷功能栏' })).getByRole(
        'button',
        { name: '全图' },
      ),
    );

    const mapDialog = screen.getByRole('dialog', { name: '区域全图浮层' });
    expect(within(mapDialog).getByRole('heading', { name: /小镇/ })).toBeInTheDocument();
    expect(within(mapDialog).getByText(/已探索 2\/12 · 17%/)).toBeInTheDocument();
    expect(within(mapDialog).queryByRole('button', { name: '地窖' })).not.toBeInTheDocument();
    expect(within(mapDialog).getByRole('button', { name: '铁匠铺' })).toBeInTheDocument();
    expect(within(mapDialog).getByRole('button', { name: '城门' })).toBeInTheDocument();

    await user.click(within(mapDialog).getByRole('button', { name: '广场' }));
    expect(within(mapDialog).getByText(/镇心是一片被岁月磨得发亮的青石广场/)).toBeInTheDocument();

    await user.click(within(mapDialog).getByRole('button', { name: '关闭' }));
    expect(screen.queryByRole('dialog', { name: '区域全图浮层' })).not.toBeInTheDocument();
  });

  test('六大系统页签切换、置顶芯片详情展开、物品稀有度与装备属性展示', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '段誉',
      seed: 23,
    });
    const fake = createManualDeps();
    const session = new GameSession(bundle, state, 1, fake.deps);

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={fake.deps}
      />,
    );

    const nav = screen.getByRole('navigation', { name: '功能页签' });
    for (const tabName of ['场景', '人物', '行囊', '任务', '线索', '系统']) {
      expect(within(nav).getByRole('button', { name: tabName })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: '北 客栈' }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    const waiterDlg = screen.getByRole('dialog', { name: '店小二详情' });
    expect(
      within(waiterDlg).getByText(/肩搭白巾、眉眼精明的客栈店小二/),
    ).toBeInTheDocument();
    await user.click(within(waiterDlg).getByRole('button', { name: '关闭' }));

    await user.click(screen.getByRole('button', { name: /^木剑/ }));
    const swordDlg = screen.getByRole('dialog', { name: '木剑详情' });
    expect(
      within(swordDlg).getByText(/一柄以硬木削成的练功木剑/),
    ).toBeInTheDocument();
    expect(within(swordDlg).getAllByText('精品').length).toBeGreaterThanOrEqual(1);

    await user.click(
      within(swordDlg).getByRole('button', {
        name: '拾取 木剑',
      }),
    );
    expect(screen.queryByRole('dialog', { name: '木剑详情' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '行囊' }));

    expect(screen.getByText(/一柄以硬木削成的练功木剑/)).toBeInTheDocument();
    expect(screen.getByText('凡品')).toBeInTheDocument();
    expect(screen.getByText('精品')).toBeInTheDocument();
    expect(screen.getByText(/臂力 \+2/)).toBeInTheDocument();
    expect(screen.getByText(/攻击 \+10%/)).toBeInTheDocument();

    const viewButtons = screen.getAllByRole('button', { name: '查看' });
    await user.click(viewButtons[0]!);
    expect(screen.getByRole('region', { name: '物品详览' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '装备' }));
    await user.click(screen.getByRole('button', { name: '人物' }));
    expect(screen.getByText(/一柄以硬木削成的练功木剑/)).toBeInTheDocument();
    expect(screen.getByText('精品')).toBeInTheDocument();
    expect(screen.getByText(/臂力 \+2/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '系统' }));
    expect(screen.getByText(/江湖边陲的一座清幽小镇/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '立即存档' })).toBeInTheDocument();
  });
});

async function waitForLoadedName(name: string) {
  expect(await screen.findByText(name)).toBeInTheDocument();
}
