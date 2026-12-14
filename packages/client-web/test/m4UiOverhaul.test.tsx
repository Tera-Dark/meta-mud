import 'fake-indexeddb/auto';
import { createNewGame } from '@mud/engine-core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

describe('M4 左侧上覆盖侧边栏、App 式拖动编排、自定义按钮与全面指令手册', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('左侧栏平时展示精选并可收窄，展开覆于主画面上方支持拖动编排置顶与新增自定义按钮', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '东方不败',
      seed: 21,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    const { unmount } = render(
      <GameScreen session={session} onBackToTitle={() => {}} deps={createNoopDeps()} />,
    );

    // 1. 主界面已消除旧中间横排快捷栏，仅左侧保留精选功能条
    expect(screen.queryByRole('region', { name: '快捷预设按钮栏' })).not.toBeInTheDocument();
    const leftDock = screen.getByRole('complementary', { name: '快捷功能栏' });
    expect(within(leftDock).getByRole('button', { name: '全图' })).toBeInTheDocument();
    expect(within(leftDock).getByRole('button', { name: '搜寻四周' })).toBeInTheDocument();

    // 支持极简收窄侧边栏，再恢复精选快捷栏
    await user.click(within(leftDock).getByRole('button', { name: '收窄快捷栏' }));
    expect(within(leftDock).queryByRole('button', { name: '全图' })).not.toBeInTheDocument();
    await user.click(within(leftDock).getByRole('button', { name: '显示精选快捷栏' }));
    expect(within(leftDock).getByRole('button', { name: '全图' })).toBeInTheDocument();

    // 2. 展开左侧上覆盖面板，开启「拖动编排」将「指令手册」置顶至精选栏并调整顺序
    await user.click(within(leftDock).getByRole('button', { name: '展开左侧功能栏' }));
    const overlayPanel = screen.getByRole('region', { name: '左侧展开面板' });
    await user.click(within(overlayPanel).getByRole('button', { name: '拖动编排' }));
    await user.click(within(overlayPanel).getByRole('button', { name: '置顶精选 指令手册' }));
    await user.click(within(overlayPanel).getByRole('button', { name: '移出精选 环顾' }));
    await user.click(within(overlayPanel).getByRole('button', { name: '前移 指令手册' }));
    await user.click(within(overlayPanel).getByRole('button', { name: '完成拖动' }));

    // 新增一个自定义指令按钮「练剑 -> 演练 松风剑法」
    await user.click(within(overlayPanel).getByRole('button', { name: '+ 自定义按钮' }));
    const editor = screen.getByRole('dialog', { name: '编排快捷按钮' });
    await user.type(within(editor).getByLabelText('快捷按钮名称'), '练剑');
    await user.type(within(editor).getByLabelText('快捷按钮指令'), '演练 松风剑法');
    await user.click(within(editor).getByRole('button', { name: '添加按钮' }));
    await user.click(within(editor).getAllByRole('button', { name: '完成' })[0]!);

    // 左侧精选栏应已包含「指令手册」和「练剑」，点击「练剑」真实增长松风剑法经验
    expect(within(leftDock).getByRole('button', { name: '指令手册' })).toBeInTheDocument();
    const xpBefore = session.engine.state.players.p1?.skills['skill.songfeng_sword']?.xp ?? 0;
    await user.click(within(leftDock).getByRole('button', { name: '练剑' }));
    expect(session.engine.state.players.p1?.skills['skill.songfeng_sword']?.xp).toBeGreaterThan(
      xpBefore,
    );

    // 卸载重建应从 localStorage 保留编排与自定义按钮配置
    unmount();
    render(
      <GameScreen session={session} onBackToTitle={() => {}} deps={createNoopDeps()} />,
    );
    const reloadedDock = screen.getByRole('complementary', { name: '快捷功能栏' });
    expect(within(reloadedDock).getByRole('button', { name: '练剑' })).toBeInTheDocument();
    expect(within(reloadedDock).getByRole('button', { name: '指令手册' })).toBeInTheDocument();
  });

  test('全面指令手册支持分类筛选、关键词搜索、一键试跑示例指令与设为快捷按钮', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '令狐冲',
      seed: 33,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen session={session} onBackToTitle={() => {}} deps={createNoopDeps()} />,
    );

    const leftDock = screen.getByRole('complementary', { name: '快捷功能栏' });
    await user.click(within(leftDock).getByRole('button', { name: '展开左侧功能栏' }));
    const overlayPanel = screen.getByRole('region', { name: '左侧展开面板' });
    await user.click(
      within(overlayPanel).getAllByRole('button', { name: '指令手册' })[0]!,
    );

    const docsDlg = screen.getByRole('dialog', { name: '指令参考手册' });
    // 筛选「武学修习」并搜索「演练」
    await user.click(within(docsDlg).getByRole('tab', { name: '武学修习' }));
    await user.type(within(docsDlg).getByLabelText('搜索指令'), '演练');
    expect(within(docsDlg).getByText('演练修习（无限制）')).toBeInTheDocument();

    // 一键试跑「演练 松风剑法」并确认修为确实增加
    await user.click(within(docsDlg).getByRole('button', { name: '试跑 演练 松风剑法' }));
    expect(within(docsDlg).getByRole('status')).toHaveTextContent(/已执行示例指令/);
    expect(session.engine.state.players.p1?.skills['skill.songfeng_sword']?.xp).toBeGreaterThan(0);

    // 切换到「回合战斗」，将「切磋 店小二」一键设为快捷按钮并关闭手册验证生效
    await user.clear(within(docsDlg).getByLabelText('搜索指令'));
    await user.click(within(docsDlg).getByRole('tab', { name: '回合战斗' }));
    await user.click(within(docsDlg).getByRole('button', { name: '设为快捷 切磋 店小二' }));
    await user.click(within(docsDlg).getByRole('button', { name: '关闭' }));

    expect(within(leftDock).getByRole('button', { name: '切磋点到' })).toBeInTheDocument();
  });
});
