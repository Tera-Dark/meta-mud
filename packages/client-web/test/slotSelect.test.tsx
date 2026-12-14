import 'fake-indexeddb/auto';
import { createNewGame, serializeSave } from '@mud/engine-core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import type { GameSession, SessionDeps } from '../src/game/GameSession';
import { readSlot, writeSlot } from '../src/persistence/saveStore';
import { SlotSelect } from '../src/screens/SlotSelect';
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

function createFakeDeps(): Partial<SessionDeps> {
  return {
    now: () => 1700000000000,
    setInterval: vi.fn(() => 1 as unknown as ReturnType<typeof setInterval>),
    clearInterval: vi.fn(),
    setTimeout: vi.fn(() => 2 as unknown as ReturnType<typeof setTimeout>),
    clearTimeout: vi.fn(),
  };
}

describe('SlotSelect 存档位选择界面', () => {
  beforeEach(async () => {
    await clear();
  });

  test('点击空存档位可输入角色名（默认无名侠客）并新开游戏', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const onStart = vi.fn<(session: GameSession) => void>();

    render(
      <SlotSelect
        bundle={bundle}
        onStart={onStart}
        onBack={vi.fn()}
        deps={createFakeDeps()}
      />,
    );

    const slotButtons = await screen.findAllByRole('button', { name: /存档位/ });
    expect(slotButtons).toHaveLength(3);

    await user.click(slotButtons[0]!);

    const nameInput = screen.getByLabelText(/角色名称/);
    expect(nameInput).toHaveValue('无名侠客');

    await user.clear(nameInput);
    await user.type(nameInput, '令狐冲');
    await user.click(screen.getByRole('button', { name: /确认开始|开始游历|进入江湖/ }));

    await waitFor(() => {
      expect(onStart).toHaveBeenCalledTimes(1);
    });

    const session = onStart.mock.calls[0]?.[0];
    expect(session).toBeDefined();
    expect(session?.slot).toBe(1);
    expect(session?.engine.state.players[session.playerId]?.name).toBe('令狐冲');
    expect(await readSlot('sample-town', 1)).toBeDefined();
  });

  test('损坏槽位显示「存档损坏」和「覆盖新开」，点击后可顺利新开', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    await writeSlot(bundle.manifest.id, 2, '乱码');

    const onStart = vi.fn<(session: GameSession) => void>();

    render(
      <SlotSelect
        bundle={bundle}
        onStart={onStart}
        onBack={vi.fn()}
        deps={createFakeDeps()}
      />,
    );

    expect(await screen.findByText('存档损坏')).toBeInTheDocument();
    const overwriteButton = screen.getByRole('button', { name: '覆盖新开' });
    await user.click(overwriteButton);

    const nameInput = screen.getByLabelText(/角色名称/);
    expect(nameInput).toHaveValue('无名侠客');

    await user.click(screen.getByRole('button', { name: /确认开始|开始游历|进入江湖/ }));

    await waitFor(() => {
      expect(onStart).toHaveBeenCalledTimes(1);
    });
    const session = onStart.mock.calls[0]?.[0];
    expect(session?.slot).toBe(2);
    expect(session?.engine.state.players[session.playerId]?.name).toBe('无名侠客');
  });

  test('存在警告的旧版本存档先展示警告列表，确认后才进入', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const oldState = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '郭靖',
      seed: 9,
    });
    oldState.worldVersion = '0.9.0';
    await writeSlot(
      bundle.manifest.id,
      1,
      serializeSave(oldState, { savedAt: 1700000000000 }),
    );

    const onStart = vi.fn<(session: GameSession) => void>();

    render(
      <SlotSelect
        bundle={bundle}
        onStart={onStart}
        onBack={vi.fn()}
        deps={createFakeDeps()}
      />,
    );

    const slotButton = await screen.findByRole('button', { name: /郭靖/ });
    await user.click(slotButton);

    expect(await screen.findByText(/存档来自世界版本 0\.9\.0/)).toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '确认进入' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  test('无警告的有效存档位点击后直接进入游戏', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '黄蓉',
      seed: 12,
    });
    await writeSlot(
      bundle.manifest.id,
      3,
      serializeSave(state, { savedAt: 1700000000000 }),
    );

    const onStart = vi.fn<(session: GameSession) => void>();

    render(
      <SlotSelect
        bundle={bundle}
        onStart={onStart}
        onBack={vi.fn()}
        deps={createFakeDeps()}
      />,
    );

    const slotButton = await screen.findByRole('button', { name: /黄蓉/ });
    expect(screen.getByText('广场')).toBeInTheDocument();

    await user.click(slotButton);

    await waitFor(() => {
      expect(onStart).toHaveBeenCalledTimes(1);
    });
    expect(onStart.mock.calls[0]?.[0]?.slot).toBe(3);
  });

  test('已有正常存档槽位支持点击「重开」覆盖创建新角色', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '旧侠客',
      seed: 5,
    });
    await writeSlot(
      bundle.manifest.id,
      1,
      serializeSave(state, { savedAt: 1700000000000 }),
    );

    const onStart = vi.fn<(session: GameSession) => void>();

    render(
      <SlotSelect
        bundle={bundle}
        onStart={onStart}
        onBack={vi.fn()}
        deps={createFakeDeps()}
      />,
    );

    const restartBtn = await screen.findByRole('button', { name: '重开槽位 1' });
    await user.click(restartBtn);
    expect(screen.getByText(/将覆盖存档位 1 的现有进度/)).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/角色名称/);
    await user.clear(nameInput);
    await user.type(nameInput, '新少侠');
    await user.click(screen.getByRole('button', { name: /进入江湖/ }));

    await waitFor(() => {
      expect(onStart).toHaveBeenCalledTimes(1);
    });
    const nextSession = onStart.mock.calls[0]?.[0];
    expect(nextSession?.slot).toBe(1);
    expect(nextSession?.engine.state.players[nextSession.playerId]?.name).toBe(
      '新少侠',
    );
  });
});
