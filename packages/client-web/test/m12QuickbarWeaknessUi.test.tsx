import 'fake-indexeddb/auto';
import { clear } from 'idb-keyval';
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
    throw new Error('未找到 sample-town 世界包');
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

describe('M12 行囊直设快捷按钮、死亡虚弱惩罚倒计时与郎中付费治疗闭环 UI', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  test('可在行囊直接点击「设为快捷」将火折子置顶到快捷功架，再次点击移出', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '令狐冲',
      seed: 12,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    const rail = screen.getByRole('complementary', { name: '快捷功能栏' });
    const nav = screen.getByRole('navigation', { name: '功能页签' });

    // 高频按钮（搜寻四周、金创药、全图、武学）在默认快捷栏显眼可见
    expect(within(rail).getByRole('button', { name: '搜寻四周' })).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: '武学' })).toBeInTheDocument();

    // 去客栈拾取火折子，然后在行囊中直接点击「设为快捷」
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: '拾取 火折子' }));
    await user.click(within(nav).getByRole('button', { name: /行囊/ }));

    const torchRow = screen.getByText('火折子').closest('li')!;
    const pinBtn = within(torchRow).getByRole('button', { name: '设为快捷' });
    await user.click(pinBtn);

    expect(within(torchRow).getByRole('button', { name: '已置快捷 ★' })).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: /火折/ })).toBeInTheDocument();

    // 再次点击取消快捷
    await user.click(within(torchRow).getByRole('button', { name: '已置快捷 ★' }));
    expect(within(torchRow).getByRole('button', { name: '设为快捷' })).toBeInTheDocument();
  });

  test('借尸还魂触发重伤虚弱后在状态栏与人物页展示 10 分钟倒计时，前往回春药铺花钱诊治即刻痊愈', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '郭靖',
      seed: 15,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    const nav = screen.getByRole('navigation', { name: '功能页签' });
    await user.click(within(nav).getByRole('button', { name: /系统/ }));
    await user.click(screen.getByLabelText(/开启调试模式/));
    await user.click(screen.getByRole('button', { name: '模拟陨落（测试地府）' }));

    const afterDlg = screen.getByRole('dialog', { name: '幽冥地府 · 鬼门关' });
    await user.click(within(afterDlg).getByRole('button', { name: /借尸还魂/ }));

    // 顶部状态栏显示重伤虚弱 10:00 倒计时按钮，点击跳转人物页查看异常详情
    const statusStrip = screen.getByLabelText('异常与增益状态');
    const weakChip = within(statusStrip).getByRole('button', { name: /重伤虚弱/ });
    expect(weakChip).toHaveTextContent('10:00');
    await user.click(weakChip);

    expect(screen.getByText('当前状态异常')).toBeInTheDocument();
    expect(screen.getByText(/剩余 10:00/)).toBeInTheDocument();
    expect(screen.getByText(/花费 30 两银子诊治可立即痊愈/)).toBeInTheDocument();

    // 尝试在虚弱期间参悟武学应失败并弹出提醒，同时保留虚弱状态
    await user.click(within(nav).getByRole('button', { name: /武学/ }));
    await user.click(screen.getAllByRole('button', { name: /潜能参悟/ })[0]!);
    expect(screen.getByRole('status')).toHaveTextContent(/重伤虚弱/);
    expect(screen.getByLabelText('异常与增益状态')).toBeInTheDocument();

    // 返回场景向西进入「回春药铺」找坐堂郎中诊治痊愈
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /^西\s/ }));
    await user.click(screen.getByRole('button', { name: /坐堂郎中/ }));
    const npcDlg = screen.getByRole('dialog', { name: /坐堂郎中/ });
    await user.click(within(npcDlg).getByRole('button', { name: '诊治重伤虚弱（30两）' }));
    await user.keyboard('{Escape}');

    // 虚弱状态清除，银两从 100 扣减至 70
    expect(screen.queryByLabelText('异常与增益状态')).not.toBeInTheDocument();
    expect(session.engine.state.players.p1?.stats['银两']).toBe(70);
  });
});
