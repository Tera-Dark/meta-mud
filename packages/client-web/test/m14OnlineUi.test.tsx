import 'fake-indexeddb/auto';
import { createNewGame } from '@mud/engine-core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { vi } from 'vitest';
import { App } from '../src/App';
import { MessageLog } from '../src/components/MessageLog';
import { GameSession, type SessionDeps } from '../src/game/GameSession';
import { ScenePage } from '../src/pages/ScenePage';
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
    setInterval: () => 1 as unknown as ReturnType<typeof setInterval>,
    clearInterval: () => {},
    setTimeout: () => 1 as unknown as ReturnType<typeof setTimeout>,
    clearTimeout: () => {},
  };
}

describe('M14 联机大厅、同房在线侠客弹窗与聊天输入栏 UI', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('择界而入显示「联机江湖」按钮，点击弹出联机大厅并拉取开放世界列表与注册登录', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({
            ok: true,
            worlds: [
              {
                id: 'sample-town',
                name: '试炼小镇',
                version: '1.0.0',
                description: '武侠联机服',
                onlineCount: 3,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/auth/register')) {
        return new Response(
          JSON.stringify({
            ok: true,
            username: '侠客甲',
            token: 'tok-123',
            expiresAt: 9999999999999,
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    const onlineBtn = await screen.findByRole('button', { name: '联机江湖' });
    await user.click(onlineBtn);

    const dialog = await screen.findByRole('dialog', { name: '联机江湖大厅' });
    expect(within(dialog).getByText('试炼小镇')).toBeInTheDocument();
    expect(within(dialog).getByText('3 人在线')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('tab', { name: '注册新号' }));
    await user.type(within(dialog).getByLabelText('联机账号'), '侠客甲');
    await user.type(within(dialog).getByLabelText('联机密码'), '123456');
    await user.click(within(dialog).getByRole('button', { name: '注册并登录' }));

    expect(await within(dialog).findByText('已登录 · 侠客甲')).toBeInTheDocument();
  });

  test('ScenePage 渲染同房在线侠客芯片并支持弹窗端详与密语，MessageLog 区分单机/联机聊天条', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '阿青',
      seed: 1,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());
    const snap = session.getSnapshot();

    const onInspectPlayer = vi.fn();
    const onWhisper = vi.fn();
    const onSendChat = vi.fn(() => ({ ok: true }));

    // 1. 联机模式：有同房玩家 + 聊天输入条
    const { rerender } = render(
      <ScenePage
        room={{
          ...snap.room,
          players: [
            {
              id: 'u_bob',
              name: '段云飞',
              identity: '游侠',
              originName: '名门之后',
              realmName: '小有所成',
              portraitPreset: 'male_09',
              activityLabel: '挂机中',
            },
          ],
        }}
        log={snap.log}
        onlineStatus={{
          connectionState: 'connected',
          onlineCount: 2,
          serverUrl: 'http://localhost:3001',
          username: 'bob',
        }}
        onMove={() => {}}
        onLook={() => {}}
        onExamine={() => {}}
        onTake={() => {}}
        onInspectPlayer={onInspectPlayer}
        onWhisper={onWhisper}
        onSendChat={onSendChat}
      />,
    );

    const playerChip = screen.getByRole('button', { name: /段云飞/ });
    expect(playerChip).toBeInTheDocument();
    await user.click(playerChip);

    const modal = await screen.findByRole('dialog', { name: '段云飞详情' });
    expect(within(modal).getByText('身份：游侠')).toBeInTheDocument();
    expect(within(modal).getByText('状态：挂机中')).toBeInTheDocument();

    await user.click(within(modal).getByRole('button', { name: '端详仪容与装束' }));
    expect(onInspectPlayer).toHaveBeenCalledWith('u_bob');

    await user.type(within(modal).getByLabelText('密语段云飞'), '切磋一下？');
    await user.click(within(modal).getByRole('button', { name: '密语传音' }));
    expect(onWhisper).toHaveBeenCalledWith('u_bob', '切磋一下？');

    await user.click(within(modal).getByRole('button', { name: '关闭' }));

    // 切换全服频道发江湖传音
    await user.click(screen.getByRole('button', { name: '江湖' }));
    await user.type(screen.getByLabelText('联机发言输入'), '各位好汉安好');
    await user.click(screen.getByRole('button', { name: '发送' }));
    expect(onSendChat).toHaveBeenCalledWith('world', '各位好汉安好');
    expect(screen.getByText('● 联机 · 2人')).toBeInTheDocument();

    // 2. 单机模式（local）：不应出现联机发言输入条
    rerender(<MessageLog entries={snap.log} />);
    expect(screen.queryByLabelText('联机发言输入')).not.toBeInTheDocument();
  });
});
