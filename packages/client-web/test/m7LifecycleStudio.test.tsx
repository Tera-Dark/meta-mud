import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { App } from '../src/App';
import { listCustomProjects } from '../src/persistence/worldProjectStore';
import { GameScreen } from '../src/screens/GameScreen';
import { SlotSelect } from '../src/screens/SlotSelect';
import { GameSession, type SessionDeps } from '../src/game/GameSession';
import { createNewGame } from '@mud/engine-core';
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

describe('M7 地府轮回诞生/死亡系统与网页创世工坊全链路', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  test('SlotSelect 轮回司支持重掷先天命格、选择出身天赋并写入人物身世页', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    let capturedSession: GameSession | undefined;

    const slotRender = render(
      <SlotSelect
        bundle={bundle}
        onStart={(s) => {
          capturedSession = s;
        }}
        onBack={vi.fn()}
        deps={createNoopDeps()}
      />,
    );

    const slotButtons = await screen.findAllByRole('button', { name: /存档位/ });
    await user.click(slotButtons[0]!);

    // 确认展示幽冥轮回司面板与孟婆台词
    const originForm = screen.getByRole('form', { name: '幽冥地府 · 轮回司' });
    expect(within(originForm).getByText(/「孟婆」/)).toBeInTheDocument();

    // 重掷先天命格并选择出身「书香寒门」
    await user.click(within(originForm).getByRole('button', { name: '重掷命格' }));
    await user.click(within(originForm).getByRole('button', { name: /书香寒门/ }));

    const nameInput = within(originForm).getByLabelText('角色名称');
    await user.clear(nameInput);
    await user.type(nameInput, '顾惜朝');

    await user.click(within(originForm).getByRole('button', { name: /饮孟婆汤，进入江湖/ }));

    await waitFor(() => {
      expect(capturedSession).toBeDefined();
    });
    slotRender.unmount();

    // 渲染游戏界面，切到「人物」验证显示第 1 世与出身
    render(
      <GameScreen
        session={capturedSession!}
        onBackToTitle={vi.fn()}
        deps={createNoopDeps()}
      />,
    );
    await user.click(
      within(screen.getByRole('navigation', { name: '功能页签' })).getByRole('button', {
        name: '人物',
      }),
    );
    expect(screen.getByText('第 1 世')).toBeInTheDocument();
    expect(screen.getByText(/出身：书香寒门/)).toBeInTheDocument();
  });

  test('系统调试模拟陨落进入鬼门关弹窗，支持借尸还魂与转世重修（第 2 世）', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '陆小凤',
      seed: 33,
      originId: 'origin.escort',
      talentIds: ['talent.mighty'],
      rolledStats: { 臂力: 11, 根骨: 10, 身法: 11, 悟性: 10, 福缘: 10 },
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={createNoopDeps()}
      />,
    );

    const nav = screen.getByRole('navigation', { name: '功能页签' });
    await user.click(within(nav).getByRole('button', { name: '系统' }));
    await user.click(screen.getByLabelText(/开启调试模式/));
    await user.click(screen.getByRole('button', { name: '模拟陨落（测试地府）' }));

    // 弹出幽冥鬼门关往生弹窗
    const afterDlg = screen.getByRole('dialog', { name: '幽冥地府 · 鬼门关' });
    expect(within(afterDlg).getByText(/陆小凤/)).toBeInTheDocument();

    // 1) 选择借尸还魂重返小镇
    await user.click(within(afterDlg).getByRole('button', { name: /借尸还魂/ }));
    expect(screen.queryByRole('dialog', { name: '幽冥地府 · 鬼门关' })).not.toBeInTheDocument();

    // 2) 再次模拟陨落，选择「转世重修」开启第 2 世
    await user.click(within(nav).getByRole('button', { name: '系统' }));
    await user.click(screen.getByRole('button', { name: '模拟陨落（测试地府）' }));

    const afterDlg2 = screen.getByRole('dialog', { name: '幽冥地府 · 鬼门关' });
    await user.click(within(afterDlg2).getByRole('button', { name: /转世重修/ }));

    expect(within(afterDlg2).getByText('第 2 世')).toBeInTheDocument();
    const rebirthName = within(afterDlg2).getByLabelText('角色名称');
    await user.clear(rebirthName);
    await user.type(rebirthName, '花满楼');
    await user.click(within(afterDlg2).getByRole('button', { name: '确认转世，开启新世' }));

    await user.click(within(nav).getByRole('button', { name: '人物' }));
    expect(screen.getByText('第 2 世')).toBeInTheDocument();
    expect(screen.getAllByText(/花满楼/).length).toBeGreaterThanOrEqual(1);
  });

  test('创世工坊完整闭环：新建项目→可视扩展地图与物品→新建扩展YAML→本地持久化→一键试玩', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 进入网页创世工坊
    await user.click(screen.getByRole('button', { name: '创世工坊' }));
    const studio = await screen.findByRole('main', { name: '创世工坊' });

    const newWorldInput = within(studio).getByLabelText('新世界名称');
    await user.clear(newWorldInput);
    await user.type(newWorldInput, '星海修真界');
    await user.click(within(studio).getByRole('button', { name: '立即创建并打开' }));

    expect(await within(studio).findByText(/校验通过/)).toBeInTheDocument();

    // 1) 在「地图拓扑」向东新建并双向相连新房间「玄天阁」
    const sideNav = within(studio).getByRole('navigation', { name: '工坊模块导航' });
    await user.click(within(sideNav).getByRole('button', { name: '地图拓扑' }));
    await user.type(within(studio).getByLabelText('相连新房间名称'), '玄天阁');
    await user.click(within(studio).getByRole('button', { name: '+ 新建并双向相连' }));
    expect(within(studio).getByRole('button', { name: '玄天阁' })).toBeInTheDocument();

    // 2) 在「物品装备」新增自定义兵器
    await user.click(within(sideNav).getByRole('button', { name: '物品装备' }));
    await user.click(within(studio).getByRole('button', { name: '+ 兵器' }));
    expect(within(studio).getByLabelText('编辑物品名称')).toHaveValue('新锻神兵');

    // 3) 在「YAML扩展」新建扩展文件并确认校验仍通过
    await user.click(within(sideNav).getByRole('button', { name: 'YAML扩展' }));
    await user.type(within(studio).getByLabelText('新建 YAML 文件路径'), 'items/dlc.yaml');
    await user.click(within(studio).getByRole('button', { name: '+ 扩展文件' }));
    expect(within(studio).getByRole('button', { name: 'items/dlc.yaml' })).toBeInTheDocument();
    expect(within(studio).getByText(/校验通过/)).toBeInTheDocument();

    // 4) 立即保存并验证 IndexedDB 持久化
    await user.click(within(studio).getByRole('button', { name: '立即保存' }));
    await waitFor(async () => {
      const saved = await listCustomProjects();
      expect(saved).toHaveLength(1);
      expect(Object.keys(saved[0]!.files)).toContain('items/dlc.yaml');
    });

    // 5) 点击「一键试玩 ▶」直接进入自建世界「星海修真界」存档选择与轮回台！
    await user.click(within(studio).getByRole('button', { name: /一键试玩/ }));
    expect(await screen.findByRole('heading', { name: '星海修真界' })).toBeInTheDocument();
  });
});
