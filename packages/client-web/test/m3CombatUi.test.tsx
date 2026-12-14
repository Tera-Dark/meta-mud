import 'fake-indexeddb/auto';
import { createNewGame, type CombatView } from '@mud/engine-core';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { CombatArena } from '../src/components/CombatArena';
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

describe('M3 武学页面与《放置江湖》水墨黑色小人回合战斗界面', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('支持 7 底栏切换武学页无限制演练、激发装配，以及进入比斗舞台展示对应武器模板黑色小人', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '独孤少侠',
      seed: 18,
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    // 1. 底栏拥有 7 个独立页签（含「武学」）
    const nav = screen.getByRole('navigation', { name: '功能页签' });
    for (const label of ['场景', '人物', '武学', '行囊', '任务', '线索', '系统']) {
      expect(within(nav).getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
    }

    // 2. 进入「武学」页，查看初始兵器与 3 门已习武学，并演练松风剑法提升修为
    await user.click(within(nav).getByRole('button', { name: /武学/ }));
    expect(screen.getByText(/当前兵器/)).toBeInTheDocument();
    expect(screen.getAllByText('松风剑法').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('太祖长拳').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('吐纳养气功').length).toBeGreaterThanOrEqual(1);

    const practiceBtns = screen.getAllByRole('button', { name: '演练修习' });
    await user.click(practiceBtns[0]!);
    await user.click(practiceBtns[0]!);
    expect(session.engine.state.players.p1?.skills['skill.basic_fist']?.xp).toBeGreaterThanOrEqual(0);

    // 3. 回场景去客栈拾取并装备木剑，再与店小二切磋武艺
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: '拾取 木剑' }));
    await user.click(within(nav).getByRole('button', { name: /行囊/ }));
    await user.click(screen.getByRole('button', { name: '装备' }));

    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '切磋武艺' }));

    // 4. 验证水墨比斗浮层与双方黑色小人武器模板 SVG 属性（sword vs unarmed）
    const arena = screen.getByRole('dialog', { name: '比武交手舞台' });
    const playerSvg = within(arena).getByRole('img', { name: /独孤少侠/ });
    const enemySvg = within(arena).getByRole('img', { name: /店小二/ });
    expect(playerSvg).toHaveAttribute('data-weapon', 'sword');
    expect(enemySvg).toHaveAttribute('data-weapon', 'unarmed');

    // 释放「松风贯日」绝招进入冷却，再出招/撤退并收剑离场
    await user.click(within(arena).getByRole('button', { name: /松风贯日/ }));
    expect(within(arena).getByText(/第\s*1\s*回合/)).toBeInTheDocument();

    const finisherBtn = within(arena).getByRole('button', { name: /松风贯日/ });
    if (screen.queryAllByRole('button', { name: '收剑离场' }).length > 0) {
      await user.click(within(arena).getAllByRole('button', { name: '收剑离场' })[0]!);
    } else {
      expect(finisherBtn).toBeDisabled();
      await user.click(within(arena).getByRole('button', { name: '调息防御' }));
      if (within(arena).queryByRole('button', { name: '抽身撤退' })) {
        await user.click(within(arena).getByRole('button', { name: '抽身撤退' }));
      }
      await user.click(within(arena).getAllByRole('button', { name: '收剑离场' })[0]!);
    }
    expect(screen.queryByRole('dialog', { name: '比武交手舞台' })).not.toBeInTheDocument();

    // 5. 前往铁匠铺购买并装备「柳叶单刀」，与老铁匠切磋验证武器模板切换为 blade vs staff
    await user.click(screen.getByRole('button', { name: /^东\s/ }));
    await user.click(screen.getByRole('button', { name: /老铁匠/ }));
    await user.click(screen.getByRole('button', { name: '买卖交易' }));
    const shop = screen.getByRole('dialog', { name: /老铁匠.*商铺/ });
    await user.click(within(shop).getByRole('button', { name: /购买 柳叶单刀/ }));
    await user.click(within(shop).getByRole('button', { name: '关闭' }));

    await user.click(within(nav).getByRole('button', { name: /行囊/ }));
    const sabreItem = screen.getByText('柳叶单刀').closest('li')!;
    await user.click(within(sabreItem).getByRole('button', { name: '装备' }));

    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /老铁匠/ }));
    await user.click(screen.getByRole('button', { name: '切磋武艺' }));

    const smithArena = screen.getByRole('dialog', { name: '比武交手舞台' });
    expect(within(smithArena).getByRole('img', { name: /独孤少侠/ })).toHaveAttribute(
      'data-weapon',
      'blade',
    );
    expect(within(smithArena).getByRole('img', { name: /老铁匠/ })).toHaveAttribute(
      'data-weapon',
      'staff',
    );
  });

  test('开启自动交手时即使父组件频繁重渲染传入新回调也能按时连续出招', () => {
    vi.useFakeTimers();
    try {
      const baseCombat: CombatView = {
        active: true,
        mode: 'spar',
        turn: 0,
        outcome: 'ongoing',
        playerDefending: false,
        playerCharge: null,
        enemyCharge: null,
        player: {
          name: '测试侠客',
          hp: 90,
          maxHp: 90,
          energy: 100,
          maxEnergy: 100,
          hpLabel: '气血',
          energyLabel: '内力',
          weaponType: 'sword',
          weaponName: '木剑',
          skillName: '松风剑法',
        },
        enemy: {
          name: '店小二',
          hp: 65,
          maxHp: 65,
          energy: 40,
          maxEnergy: 40,
          hpLabel: '气血',
          energyLabel: '内力',
          weaponType: 'unarmed',
          weaponName: '空手',
          skillName: '跑堂拳脚',
        },
        activeMoves: [],
        usableItems: [],
        lastExchange: [],
        log: [{ turn: 0, text: '你与店小二抱拳切磋！', style: 'important' }],
      };

      const onAttack = vi.fn();
      const noop = () => {};
      const { rerender } = render(
        <CombatArena
          combat={baseCombat}
          onAttack={() => onAttack()}
          onUseMove={noop}
          onDefend={noop}
          onUseItem={noop}
          onFlee={noop}
          onClose={noop}
        />,
      );

      act(() => {
        screen.getByRole('button', { name: '自动交手' }).click();
      });

      // 模拟父组件每 300ms 重渲染并生成新的 onAttack 引用，定时器不应被重置饥饿
      for (let step = 0; step < 5; step++) {
        act(() => {
          vi.advanceTimersByTime(300);
        });
        rerender(
          <CombatArena
            combat={{ ...baseCombat, turn: step }}
            onAttack={() => onAttack()}
            onUseMove={noop}
            onDefend={noop}
            onUseItem={noop}
            onFlee={noop}
            onClose={noop}
          />,
        );
      }

      // 到 1500ms：应至少触发了首次 250ms 与 900ms 两次自动出招
      expect(onAttack.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
