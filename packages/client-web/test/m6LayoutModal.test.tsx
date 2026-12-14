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

describe('M6 三段式清晰分层布局、实体独立弹窗与无嵌套交互', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('场景按「上详情 → 中小地图 → 下日志」三段有序渲染，点击全图按钮可打开全图', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '令狐冲',
      seed: 101,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    const { container } = render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    const detail = container.querySelector('.scene-tier-detail');
    const mapTier = container.querySelector('.scene-tier-map');
    const logTier = container.querySelector('.scene-tier-log');

    expect(detail).toBeInTheDocument();
    expect(mapTier).toBeInTheDocument();
    expect(logTier).toBeInTheDocument();

    // 验证 DOM 垂直顺序：上详情 -> 中小地图 -> 下见闻日志
    expect(
      detail!.compareDocumentPosition(mapTier!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      mapTier!.compareDocumentPosition(logTier!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // 中部小地图自带「全图 ↗」快捷按钮
    await user.click(within(mapTier as HTMLElement).getByRole('button', { name: '打开全图' }));
    expect(screen.getByRole('dialog', { name: '区域全图浮层' })).toBeInTheDocument();
  });

  test('点击人物/机关/物品均弹出独立模态弹窗，切换专题弹窗自动收起不叠窗并支持 Escape 关闭', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '段誉',
      seed: 202,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    const { container } = render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    // 1. 广场点击「青石古碑」：打开机关模态弹窗，且场景卡内无内嵌抽屉，中段小地图不被挤走
    await user.click(screen.getByRole('button', { name: /青石古碑/ }));
    expect(container.querySelector('.entity-drawer-card')).toBeNull();
    expect(container.querySelector('.scene-tier-map')).toBeInTheDocument();
    const propDlg = screen.getByRole('dialog', { name: '青石古碑操作面板' });
    expect(within(propDlg).getByLabelText('青石古碑口令输入')).toBeInTheDocument();

    // Escape 关闭实体弹窗
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: '青石古碑操作面板' })).not.toBeInTheDocument();

    // 2. 前往客栈，点击「店小二」弹出人物详情弹窗
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    const npcDlg = screen.getByRole('dialog', { name: '店小二详情' });
    expect(within(npcDlg).getByText(/肩搭白巾、眉眼精明的客栈店小二/)).toBeInTheDocument();

    // 在人物弹窗内点击「端详」，保持在当前弹窗并给出状态反馈
    await user.click(within(npcDlg).getByRole('button', { name: '端详' }));
    expect(within(npcDlg).getByRole('status')).toHaveTextContent(/已端详「店小二」/);

    // 点击「买卖交易」后自动关闭人物详情弹窗，切入商铺弹窗（不叠双层）
    await user.click(within(npcDlg).getByRole('button', { name: '买卖交易' }));
    expect(screen.queryByRole('dialog', { name: '店小二详情' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: '店小二商铺' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '关闭' }));

    // 3. 点击「木剑」弹出器物详情弹窗，点击「拾取 木剑」完成拾取并自动关闭弹窗
    await user.click(screen.getByRole('button', { name: /^木剑/ }));
    const itemDlg = screen.getByRole('dialog', { name: '木剑详情' });
    await user.click(within(itemDlg).getByRole('button', { name: '拾取 木剑' }));
    expect(screen.queryByRole('dialog', { name: '木剑详情' })).not.toBeInTheDocument();
  });

  test('builtinWorlds 默认忽略 _template 模板目录', () => {
    const worlds = loadBuiltinWorlds();
    expect(worlds.some((w) => w.folder === '_template')).toBe(false);
    expect(worlds.some((w) => w.folder === 'sample-town')).toBe(true);
  });
});
