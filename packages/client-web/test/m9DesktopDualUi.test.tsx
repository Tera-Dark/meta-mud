import 'fake-indexeddb/auto';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { createNewGame } from '@mud/engine-core';
import { App } from '../src/App';
import { OriginCreationForm } from '../src/components/OriginCreationForm';
import { GameSession, type SessionDeps } from '../src/game/GameSession';
import { GameScreen } from '../src/screens/GameScreen';
import { loadBuiltinWorlds } from '../src/worlds/builtinWorlds';

function getSampleTownBundle() {
  const world = loadBuiltinWorlds().find(
    (entry) =>
      entry.result.ok && entry.result.bundle.manifest.id === 'sample-town',
  );
  if (!world || !world.result.ok) {
    throw new Error('未找到合法的 sample-town 世界包');
  }
  return world.result.bundle;
}

function createNoopDeps(): SessionDeps {
  return {
    now: () => 1700000000000,
    write: async () => {},
    setInterval: (() => 1) as unknown as SessionDeps['setInterval'],
    clearInterval: () => {},
    setTimeout: (() => 1) as unknown as SessionDeps['setTimeout'],
    clearTimeout: () => {},
  };
}

function mockDesktopViewport(matches = true) {
  const original = window.matchMedia;
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
  return () => {
    window.matchMedia = original;
  };
}

describe('M9-A 双端响应式大屏 UI、电脑端三栏指挥台与先天天赋单选', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  test('先天天赋池收紧为单选模式，点击切换且引擎仅生效 1 项天赋', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    let submitted: { talentIds: string[] } | undefined;

    render(
      <OriginCreationForm
        bundle={bundle}
        initialSeed={42}
        onSubmit={(res) => {
          submitted = { talentIds: res.talentIds };
        }}
      />,
    );

    expect(screen.getByText('先天天赋（池中单选 · 择一入世）')).toBeInTheDocument();
    const group = screen.getByRole('radiogroup', { name: '先天天赋' });
    const mighty = within(group).getByRole('radio', { name: /天生神力/ });
    const quickWit = within(group).getByRole('radio', { name: /玲珑心窍/ });

    expect(mighty).toHaveAttribute('aria-checked', 'true');
    expect(quickWit).toHaveAttribute('aria-checked', 'false');

    await user.click(quickWit);
    expect(mighty).toHaveAttribute('aria-checked', 'false');
    expect(quickWit).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('button', { name: /饮孟婆汤，进入江湖/ }));
    expect(submitted?.talentIds).toEqual(['talent.quick_wit']);

    // 引擎兜底校验：即使直接传入多个天赋 ID，也最多仅生效 1 个
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '侠客',
      seed: 1,
      talentIds: ['talent.mighty', 'talent.quick_wit'],
    });
    expect(state.players.p1?.profile?.talentNames).toEqual(['天生神力']);
  });

  test('电脑宽屏下展示择界横屏书架、存档左右分栏与三栏常驻游戏指挥台', async () => {
    const restoreViewport = mockDesktopViewport(true);
    try {
      const user = userEvent.setup();
      render(<App />);

      // 1) 择界而入：宽屏渲染横屏书架而非手机轮播
      const gallery = screen.getByRole('region', { name: '世界书架列表' });
      expect(within(gallery).getByRole('button', { name: /踏入「试炼小镇」/ })).toBeInTheDocument();

      await user.click(within(gallery).getByRole('button', { name: /踏入「试炼小镇」/ }));

      // 2) 存档选择：宽屏左右分栏显示世界简介与轮回司指引
      expect(screen.getByRole('region', { name: '世界简介' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: '轮回司指引' })).toBeInTheDocument();

      const slots = await screen.findAllByRole('button', { name: /存档位/ });
      await user.click(slots[0]!);
      await user.click(screen.getByRole('button', { name: /饮孟婆汤，进入江湖/ }));

      // 3) 进入三栏指挥台：左快捷与指引、中主场景三段式、右常驻面板同屏显示
      expect(await screen.findByRole('complementary', { name: '电脑端常驻功架与指引' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: '主场景操作台' })).toBeInTheDocument();
      const inspector = screen.getByRole('complementary', { name: '常驻系统功能坞' });

      expect(within(inspector).getByRole('heading', { name: '基础禀赋' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();

      // 切换右栏为「行囊」时，中间场景「广场」依然常驻可见
      await user.click(within(inspector).getByRole('button', { name: /行囊/ }));
      expect(within(inspector).getByText(/金创药/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();
    } finally {
      restoreViewport();
    }
  });

  test('电脑端支持键盘快捷键走图、搜寻、全图切换与右栏秒切且弹窗期间不穿透', async () => {
    const restoreViewport = mockDesktopViewport(true);
    try {
      const user = userEvent.setup();
      const bundle = getSampleTownBundle();
      const state = createNewGame(bundle, {
        playerId: 'player-1',
        playerName: '令狐冲',
        seed: 7,
      });
      const session = new GameSession(bundle, state, 1, createNoopDeps());

      render(
        <GameScreen
          session={session}
          onBackToTitle={vi.fn()}
          deps={createNoopDeps()}
        />,
      );

      expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();

      // ArrowUp / w 向北走到客栈
      await user.keyboard('{ArrowUp}');
      expect(screen.getByRole('heading', { name: '客栈' })).toBeInTheDocument();

      // s 向南返回广场
      await user.keyboard('s');
      expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();

      // f 触发搜寻四周（jsdom 默认无计时读条，立即执行）
      await user.keyboard('f');
      expect(screen.getAllByText(/听松之处，风声作答/).length).toBeGreaterThanOrEqual(1);

      // 4 秒切右栏至「任务」
      await user.keyboard('4');
      const inspector = screen.getByRole('complementary', { name: '常驻系统功能坞' });
      expect(within(inspector).getByRole('heading', { name: /任务卷宗/ })).toBeInTheDocument();

      // m 打开全图弹窗；弹窗打开期间按 ArrowUp 不穿透走图，Escape 可关闭全图
      await user.keyboard('m');
      expect(screen.getByRole('dialog', { name: '区域全图浮层' })).toBeInTheDocument();
      await user.keyboard('{ArrowUp}');
      const centerStage = screen.getByRole('region', { name: '主场景操作台' });
      expect(within(centerStage).getByRole('heading', { name: '广场' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', { name: '区域全图浮层' })).not.toBeInTheDocument();
    } finally {
      restoreViewport();
    }
  });
});
