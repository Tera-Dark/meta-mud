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

describe('M2 独立系统页与叙事解谜交互 UI', () => {
  test('支持 7 个系统页签、NPC 对话接任务、线索记录、搜寻、石碑口令、古井用绳、地窖顺序机关、命令行与调试开关', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '沈浪',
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

    const nav = screen.getByRole('navigation', { name: '功能页签' });
    const tabLabels = ['场景', '地图', '人物', '行囊', '任务', '线索', '系统'];
    for (const label of tabLabels) {
      expect(within(nav).getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
    }

    // 1. 广场搜寻与石碑口令解谜
    await user.click(screen.getByRole('button', { name: '搜寻四周' }));
    expect(screen.getByText(/听松之处，风声作答/)).toBeInTheDocument();

    const codeInput = screen.getByLabelText('青石古碑口令输入');
    await user.type(codeInput, '松风');
    await user.click(screen.getByRole('button', { name: '试答' }));
    expect(screen.getByText(/浅凹槽中缓缓浮现出“松风”二字真印/)).toBeInTheDocument();

    // 切换到线索页检查已收录线索
    await user.click(within(nav).getByRole('button', { name: /线索/ }));
    expect(screen.getByText('石碑“松风”密语')).toBeInTheDocument();

    // 切回场景，移动至客栈与店小二交谈并接取任务
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: '交谈' }));
    const dlgRegion = screen.getByRole('region', { name: '人物对话' });
    await user.click(within(dlgRegion).getByRole('button', { name: /听说这镇上藏着一桩旧年秘闻/ }));
    await user.click(within(dlgRegion).getByRole('button', { name: '结束交谈' }));

    // 切到任务页核验进行中任务
    await user.click(within(nav).getByRole('button', { name: /任务/ }));
    expect(screen.getByText('旧镇秘闻')).toBeInTheDocument();
    expect(screen.getByText(/进行中（1）/)).toBeInTheDocument();

    // 切回场景，在客栈拿火折子并回到广场
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: '拾取 火折子' }));
    await user.click(screen.getByRole('button', { name: /^南\s/ }));

    // 命令行输入：先测无效指令，再测有效指令「用 火折子」打开地窖
    const cmdInput = screen.getByLabelText('文字命令行');
    await user.type(cmdInput, '乱输的命令');
    await user.click(screen.getByRole('button', { name: '执行' }));
    expect(screen.getByRole('status')).toHaveTextContent(/未能理解指令/);

    await user.clear(cmdInput);
    await user.type(cmdInput, '用 火折子');
    await user.click(screen.getByRole('button', { name: '执行' }));
    expect(screen.getByText(/广场角落有一块松动的石板/)).toBeInTheDocument();

    // 到系统页开启调试模式并切换命令行显隐测试
    await user.click(within(nav).getByRole('button', { name: /系统/ }));
    const debugCheckbox = screen.getByLabelText(/开启调试模式/);
    await user.click(debugCheckbox);
    expect(session.debug).toBe(true);

    // 切回场景直接执行 goto room.smithy、取井绳、去古井用绳
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    const cmdInput2 = screen.getByLabelText('文字命令行');
    await user.type(cmdInput2, 'goto room.smithy');
    await user.click(screen.getByRole('button', { name: '执行' }));
    await user.click(screen.getByRole('button', { name: '拾取 麻绳井绳' }));

    await user.type(screen.getByLabelText('文字命令行'), 'goto room.well');
    await user.click(screen.getByRole('button', { name: '执行' }));
    const wellSelect = screen.getByLabelText('对六角古井使用物品');
    await user.selectOptions(wellSelect, 'item.rope');
    await user.click(screen.getByRole('button', { name: '对其使用' }));
    expect(screen.getByText(/青龙 → 白虎 → 朱雀/)).toBeInTheDocument();

    // 进入地窖并依序解开四象暗格完成任务
    await user.type(screen.getByLabelText('文字命令行'), 'goto room.cellar');
    await user.click(screen.getByRole('button', { name: '执行' }));
    await user.click(screen.getByRole('button', { name: '青龙' }));
    await user.click(screen.getByRole('button', { name: '白虎' }));
    await user.click(screen.getByRole('button', { name: '朱雀' }));

    await user.click(within(nav).getByRole('button', { name: /任务/ }));
    expect(screen.getByText(/已完成（1）/)).toBeInTheDocument();
  }, 15000);
});
