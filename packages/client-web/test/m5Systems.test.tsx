import 'fake-indexeddb/auto';
import { createNewGame } from '@mud/engine-core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { GameSession, type SessionDeps } from '../src/game/GameSession';
import { GameScreen } from '../src/screens/GameScreen';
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

describe('M5 全图地名解锁、通用数值分组、顶部状态栏读条、蓄力破招与快捷台实时预览', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('默认全图及罗盘显示真实地名，人物页支持分组展示与点击查看来源拆解', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '段誉',
      seed: 51,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen session={session} onBackToTitle={() => {}} deps={createNoopDeps()} />,
    );

    // 1. 初始在广场：顶部全局状态栏展示空闲状态，罗盘直接显示真实地名（零「未知」）
    const actBanner = screen.getByRole('region', { name: '当前活动状态' });
    expect(actBanner).toHaveTextContent('闲庭信步 · 小镇·广场');
    expect(screen.getByRole('button', { name: '北 客栈' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '东北 铁匠铺' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /未知/ })).not.toBeInTheDocument();

    // 全图未踏足节点也可直接点击预览与前往
    const leftDock = screen.getByRole('complementary', { name: '快捷功能栏' });
    await user.click(within(leftDock).getByRole('button', { name: '全图' }));
    const mapDlg = screen.getByRole('dialog', { name: '区域全图浮层' });
    await user.click(within(mapDlg).getByRole('button', { name: '铁匠铺' }));
    expect(within(mapDlg).getByText(/炉火昼夜不熄/)).toBeInTheDocument();
    await user.click(within(mapDlg).getByRole('button', { name: '前往此处' }));
    expect(screen.getByRole('heading', { name: '铁匠铺' })).toBeInTheDocument();

    // 2. 拿客栈木剑装备后再进入人物页，验证五组通用属性分组与攻击来源拆解
    await user.click(screen.getByRole('button', { name: /客栈/ }));
    await user.click(screen.getByRole('button', { name: '拾取 木剑' }));
    const nav = screen.getByRole('navigation', { name: '功能页签' });
    await user.click(within(nav).getByRole('button', { name: '行囊' }));
    await user.click(screen.getByRole('button', { name: '装备' }));

    await user.click(within(nav).getByRole('button', { name: '人物' }));
    expect(screen.getByRole('heading', { name: '气血精元' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '基础禀赋' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '战斗攻防' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '成长历练' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '随身财货' })).toBeInTheDocument();

    // 点击「攻击」查看装备来源明细
    await user.click(screen.getByRole('button', { name: /^攻击/ }));
    expect(screen.getByText('[装备] 木剑')).toBeInTheDocument();
  });

  test('开启读条后顶部状态栏实时显示「正在 XXX 中…」并支持取消不消耗道具及自动读完结算', () => {
    vi.useFakeTimers();
    try {
      const bundle = getSampleTownBundle();
      const state = createNewGame(bundle, {
        playerId: 'p1',
        playerName: '萧峰',
        seed: 52,
      });
      // 先扣除一点气血方便直观测试金创药回复效果
      state.players.p1!.stats['气血'] = 50;
      const session = new GameSession(bundle, state, 1, createNoopDeps());

      render(
        <GameScreen
          session={session}
          onBackToTitle={() => {}}
          deps={createNoopDeps()}
          enableActionChannel={true}
        />,
      );

      const leftDock = screen.getByRole('complementary', { name: '快捷功能栏' });
      // 点击「金创药」触发 850ms 读条
      act(() => {
        within(leftDock).getByRole('button', { name: '金创药' }).click();
      });

      const banner = screen.getByRole('region', { name: '当前活动状态' });
      expect(banner).toHaveTextContent('正在使用「金创药」中');
      expect(within(banner).getByRole('progressbar')).toBeInTheDocument();

      // 半途取消不应消耗金创药也不应回血
      act(() => {
        vi.advanceTimersByTime(300);
        within(banner).getByRole('button', { name: '取消' }).click();
      });
      expect(banner).toHaveTextContent('闲庭信步');
      expect(session.engine.state.players.p1?.stats['气血']).toBe(50);

      // 再次点击并等待读条走完
      act(() => {
        within(leftDock).getByRole('button', { name: '金创药' }).click();
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(session.engine.state.players.p1?.stats['气血']).toBe(80);
      expect(banner).toHaveTextContent('闲庭信步');
    } finally {
      vi.useRealTimers();
    }
  });

  test('快捷功能台开启拖动编排后支持移动时实时预览占位并与比斗蓄力条联动', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '郭靖',
      seed: 53,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen session={session} onBackToTitle={() => {}} deps={createNoopDeps()} />,
    );

    // 1. 比斗触发蓄力技「排山倒海」并核查顶部状态栏与舞台蓄力进度
    await user.click(screen.getByRole('button', { name: '北 客栈' }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '切磋武艺' }));

    const arena = screen.getByRole('dialog', { name: '比武交手舞台' });
    await user.click(within(arena).getByRole('button', { name: /排山倒海/ }));

    expect(within(arena).getByLabelText('蓄力 排山倒海')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '当前活动状态' })).toHaveTextContent(
      /正蓄力「排山倒海」中/,
    );
    await user.click(within(arena).getByRole('button', { name: '抽身撤退' }));
    await user.click(within(arena).getAllByRole('button', { name: '收剑离场' })[0]!);

    // 2. 展开左侧「快捷功能台」，测试拖动前先响应 pointerdown -> pointerup 实时占位容器逻辑不报错
    const leftDock = screen.getByRole('complementary', { name: '快捷功能栏' });
    await user.click(within(leftDock).getByRole('button', { name: '展开左侧功能栏' }));
    const overlayPanel = screen.getByRole('region', { name: '左侧展开面板' });
    await user.click(within(overlayPanel).getByRole('button', { name: '拖动编排' }));

    const pinnedSection = overlayPanel.querySelector('[data-drop-zone="pinned"]')!;
    const firstTile = pinnedSection.querySelector('[data-btn-id]') as HTMLElement;
    expect(firstTile).toBeTruthy();

    fireEvent.pointerDown(firstTile, { clientX: 40, clientY: 120, pointerType: 'mouse', button: 0 });
    fireEvent.pointerMove(window, { clientX: 110, clientY: 120 });
    // 超过 6px 后渲染随指针浮空幽灵卡片与虚线占位槽
    expect(overlayPanel.parentElement?.querySelector('.dock-drag-ghost')).toBeInTheDocument();
    expect(pinnedSection.querySelector('.dock-tile-placeholder')).toBeInTheDocument();
    fireEvent.pointerUp(window, { clientX: 110, clientY: 120 });
    expect(overlayPanel.parentElement?.querySelector('.dock-drag-ghost')).not.toBeInTheDocument();
  });
});
