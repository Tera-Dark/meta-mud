import 'fake-indexeddb/auto';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createNewGame } from '@mud/engine-core';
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

describe('M9-B 全链路动效与空间移动方向反馈', () => {
  test('八方移动触发方向入场、罗盘镜头推入、到达微标与新增日志滑入，历史日志不重播', async () => {
    const restoreViewport = mockDesktopViewport(true);
    try {
      const user = userEvent.setup();
      const bundle = getSampleTownBundle();
      const state = createNewGame(bundle, {
        playerId: 'player-1',
        playerName: '轻功客',
        seed: 12,
      });
      const session = new GameSession(bundle, state, 1, createNoopDeps());
      session.dispatch({ type: 'look', playerId: 'player-1' });

      const { container } = render(
        <GameScreen
          session={session}
          onBackToTitle={vi.fn()}
          deps={createNoopDeps()}
        />,
      );

      // 初始加载：无方向到达飘带，且历史日志不带 log-entry-new
      expect(container.querySelector('.compass-travel-toast')).toBeNull();
      expect(container.querySelector('.log-entry-new')).toBeNull();

      // 点击罗盘向北前往客栈
      await user.click(screen.getByRole('button', { name: '北 客栈' }));

      const detailMotion = container.querySelector('.scene-detail-motion');
      expect(detailMotion).toHaveClass('scene-detail-enter');
      expect(detailMotion).toHaveAttribute('data-move-dir', '北');

      expect(screen.getByText('↑ 向北 · 抵「客栈」')).toBeInTheDocument();
      expect(container.querySelector('.scene-map-camera')).toHaveClass(
        'compass-camera-glide',
      );
      expect(container.querySelector('.compass-center')).toHaveClass(
        'compass-center-arrive',
      );
      expect(container.querySelector('.status-location-btn')).toHaveClass(
        'status-location-arrive',
      );

      // 新产生的到达日志带 log-entry-new
      const newLogs = container.querySelectorAll('.log-entry-new');
      expect(newLogs.length).toBeGreaterThanOrEqual(1);
      expect(
        Array.from(newLogs).some((el) => el.textContent?.includes('客栈')),
      ).toBe(true);

      // 切换右栏页签保留 panel-swap-wrap 过渡容器
      const inspector = screen.getByRole('complementary', {
        name: '常驻系统功能坞',
      });
      await user.click(within(inspector).getByRole('button', { name: /行囊/ }));
      expect(
        inspector.querySelector('.panel-swap-wrap'),
      ).toBeInTheDocument();
    } finally {
      restoreViewport();
    }
  });

  test('尝试前往上锁受阻出口时，对应罗盘房牌触发 compass-btn-blocked 受阻提示而不切换场景', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '铁锁客',
      seed: 13,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={createNoopDeps()}
      />,
    );

    const eastGateBtn = screen.getByRole('button', { name: '东 城门' });
    await user.click(eastGateBtn);

    expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();
    expect(eastGateBtn).toHaveClass('compass-btn-blocked');
  });
});
