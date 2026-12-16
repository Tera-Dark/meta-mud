import 'fake-indexeddb/auto';
import {
  createNewGame,
  type CombatView,
  type PlayerInventoryView,
} from '@mud/engine-core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { CombatArena } from '../src/components/CombatArena';
import { EntityDetailModal } from '../src/components/EntityDetailModal';
import { InventoryPanel } from '../src/components/InventoryPanel';
import { OriginCreationForm } from '../src/components/OriginCreationForm';
import { QuickBarEditor } from '../src/components/QuickBarEditor';
import { GameSession, type SessionDeps } from '../src/game/GameSession';
import { getDefaultQuickBarConfig } from '../src/persistence/quickBarStore';
import { GameScreen } from '../src/screens/GameScreen';
import { WorldSelect } from '../src/screens/WorldSelect';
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

describe('M9-C 00后新手体验清零与交互大清理回归验证', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  test('新手引导步骤单向锁定不因离开场景而倒退，桌面端不重复渲染内联横幅与全图按钮', async () => {
    const restore = mockDesktopViewport(true);
    try {
      const user = userEvent.setup();
      const bundle = getSampleTownBundle();
      const state = createNewGame(bundle, {
        playerId: 'p1',
        playerName: '小陈少侠',
        seed: 7,
      });
      const session = new GameSession(bundle, state, 1, createNoopDeps());

      render(
        <GameScreen
          session={session}
          onBackToTitle={() => {}}
          deps={createNoopDeps()}
        />,
      );

      // 桌面端左侧指挥栏应显示引导，但不应在主场景中间重复出现内联横幅
      expect(screen.queryByRole('region', { name: '新手引导' })).not.toBeInTheDocument();
      const leftRail = screen.getByRole('complementary', { name: '电脑端常驻功架与指引' });
      expect(within(leftRail).getByText(/初入江湖 1\/8/)).toBeInTheDocument();
      expect(within(leftRail).getByRole('button', { name: '跳过引导' })).toBeInTheDocument();

      // 左侧工具条之外的快捷格内不再重复塞入「全图 / 脚本 / 手册」
      const quickGrid = leftRail.querySelector('.desktop-quick-grid') as HTMLElement;
      expect(quickGrid).toBeTruthy();
      expect(within(quickGrid).queryByRole('button', { name: /全图/ })).not.toBeInTheDocument();
      expect(within(quickGrid).queryByRole('button', { name: '脚本' })).not.toBeInTheDocument();
      expect(within(quickGrid).queryByRole('button', { name: /手册/ })).not.toBeInTheDocument();

      // 1) 搜寻 -> 2/8；2) 破译古碑 -> 3/8；3) 去客栈 -> 4/8；4) 回广场不倒退回 3/8
      await user.click(within(leftRail).getByRole('button', { name: /搜寻/ }));
      expect(within(leftRail).getByText(/初入江湖 2\/8/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /青石古碑/ }));
      await user.type(screen.getByLabelText('青石古碑口令输入'), '松风');
      await user.click(screen.getByRole('button', { name: '试答' }));
      await user.keyboard('{Escape}');
      expect(within(leftRail).getByText(/初入江湖 3\/8/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^北\s/ }));
      expect(within(leftRail).getByText(/初入江湖 4\/8/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^南\s/ }));
      expect(within(leftRail).queryByText(/初入江湖 3\/8/)).not.toBeInTheDocument();
      expect(within(leftRail).getByText(/初入江湖 4\/8/)).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  test('QuickBarEditor 支持 Escape 关闭、不重复展示「完成」，且屏蔽未持有剧透道具', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const config = getDefaultQuickBarConfig(bundle);
    const onClose = vi.fn();

    const onlyPillInventory: PlayerInventoryView[] = [
      {
        item: 'item.pill',
        name: '金创药',
        description: '可恢复 30 点气血',
        count: 2,
        modifiers: [],
        value: 20,
        rarity: 'common',
        category: 'consumable',
        tags: ['丹药'],
        usable: true,
        equippable: false,
      },
    ];

    render(
      <QuickBarEditor
        bundle={bundle}
        config={config}
        scripts={[]}
        inventory={onlyPillInventory}
        onChange={() => {}}
        onReset={() => {}}
        onClose={onClose}
      />,
    );

    const dlg = screen.getByRole('dialog', { name: '编排快捷按钮' });
    // 只有标题栏 1 个「完成」按钮
    expect(within(dlg).getAllByRole('button', { name: '完成' })).toHaveLength(1);
    // 已持有的金创药可选，未持有的润喉清茶不出现在编辑器防剧透
    expect(within(dlg).getByRole('button', { name: /\+\s*金创药/ })).toBeInTheDocument();
    expect(within(dlg).queryByRole('button', { name: /\+\s*润喉清茶/ })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('关键道具禁止误丢弃与误赠予', () => {
    const protectedItems: PlayerInventoryView[] = [
      {
        item: 'item.torch',
        name: '火折子',
        description: '照明引路的关键物事',
        count: 1,
        modifiers: [],
        value: 10,
        rarity: 'uncommon',
        category: 'misc',
        tags: ['关键道具'],
        usable: true,
        equippable: false,
      },
      {
        item: 'item.wine',
        name: '十年花雕',
        description: '醇香老酒',
        count: 1,
        modifiers: [],
        value: 18,
        rarity: 'common',
        category: 'consumable',
        tags: ['礼物'],
        usable: false,
        equippable: false,
      },
    ];

    render(
      <div>
        <InventoryPanel
          items={protectedItems}
          onEquip={() => {}}
          onUse={() => {}}
          onDrop={() => {}}
          onExamine={() => {}}
        />
        <EntityDetailModal
          target={{
            kind: 'npc',
            npc: {
              id: 'npc.smith',
              name: '老铁匠',
              description: '铁匠铺老板',
              affinity: 0,
              affinityLabel: '陌生',
              hasDialogue: true,
              hasShop: true,
              canSpar: true,
              canFight: false,
              acceptsItems: false,
              acceptsGifts: true,
              shopItems: [],
              actions: [],
            },
          }}
          inventory={protectedItems}
          onClose={() => {}}
          onExamine={() => {}}
          onTake={() => {}}
          onGift={() => {}}
        />
      </div>,
    );

    const torchRow = screen.getByText('火折子').closest('li')!;
    const wineRow = screen.getByText('十年花雕').closest('li')!;
    expect(within(torchRow).queryByRole('button', { name: '丢弃' })).not.toBeInTheDocument();
    expect(within(wineRow).getByRole('button', { name: '丢弃' })).toBeInTheDocument();

    const modal = screen.getByRole('dialog', { name: '老铁匠详情' });
    expect(within(modal).queryByRole('button', { name: '赠予 火折子' })).not.toBeInTheDocument();
    expect(within(modal).getByRole('button', { name: '赠予 十年花雕' })).toBeInTheDocument();
  });

  test('先天命格支持撤销重掷且展示属性说明，择界卡片内置官方剧本排在自建之前', async () => {
    const restore = mockDesktopViewport(true);
    try {
      const user = userEvent.setup();
      const bundle = getSampleTownBundle();
      const customBundle = {
        ...bundle,
        manifest: {
          ...bundle.manifest,
          id: 'custom-test',
          name: '测试自建天地',
        },
      };

      const { container } = render(
        <div>
          <WorldSelect
            worlds={loadBuiltinWorlds()}
            customWorlds={[{ projectId: 'proj-1', bundle: customBundle }]}
            onPick={() => {}}
          />
          <OriginCreationForm
            bundle={bundle}
            initialSeed={11}
            onSubmit={() => {}}
          />
        </div>,
      );

      // 内置试炼小镇在择界卡片中排在自建世界前面
      const cardTitles = Array.from(
        container.querySelectorAll('.world-card-title'),
      ).map((el) => el.textContent);
      const officialIdx = cardTitles.indexOf('试炼小镇');
      const customIdx = cardTitles.indexOf('测试自建天地');
      expect(officialIdx).toBeGreaterThanOrEqual(0);
      expect(customIdx).toBeGreaterThan(officialIdx);

      // 属性说明默认显示，重掷后可用「撤销重掷」恢复
      expect(screen.getByText(/决定外功劲道与兵器挥击杀伤/)).toBeInTheDocument();
      const rollTitleEl = screen.getByText(/先天命格（总点/);
      const initialSummary = rollTitleEl.textContent;

      await user.click(screen.getByRole('button', { name: '重掷命格' }));
      const undoBtn = screen.getByRole('button', { name: '撤销重掷' });
      expect(undoBtn).toBeInTheDocument();

      await user.click(undoBtn);
      expect(rollTitleEl.textContent).toBe(initialSummary);
      expect(screen.queryByRole('button', { name: '撤销重掷' })).not.toBeInTheDocument();
    } finally {
      restore();
    }
  });

  test('比武调息输出真实内力属性名、结束仅保留单个「收剑离场」，且地窖坐标已移至(-1, 1)', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    expect(bundle.rooms['room.cellar']?.pos).toEqual({ x: -1, y: 1 });

    // 实战通过 GameScreen 触发切磋并执行一次调息防御，验证真实属性名称（绝非「回复资源」）
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '剑客小陈',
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
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '切磋武艺' }));
    const arena = screen.getByRole('dialog', { name: '比武交手舞台' });
    await user.click(within(arena).getByRole('button', { name: '调息防御' }));
    expect(within(arena).getByText(/回复内力/)).toBeInTheDocument();
    expect(within(arena).queryByText(/回复资源/)).not.toBeInTheDocument();

    // 验证战局结束时仅存在 1 个「收剑离场」按钮，且 0 血填充条 width 为 0%
    const endedCombat: CombatView = {
      active: false,
      mode: 'spar',
      turn: 3,
      outcome: 'victory',
      playerDefending: false,
      playerCharge: null,
      enemyCharge: null,
      player: {
        name: '剑客小陈',
        hp: 70,
        maxHp: 90,
        energy: 80,
        maxEnergy: 100,
        hpLabel: '气血',
        energyLabel: '内力',
        weaponType: 'unarmed',
        weaponName: '空手',
        skillName: '太祖长拳',
      },
      enemy: {
        name: '店小二',
        hp: 0,
        maxHp: 65,
        energy: 10,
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
      log: [{ turn: 3, text: '你一拳将店小二击退！', style: 'important' }],
    };

    const { container } = render(
      <CombatArena
        combat={endedCombat}
        onAttack={() => {}}
        onUseMove={() => {}}
        onDefend={() => {}}
        onUseItem={() => {}}
        onFlee={() => {}}
        onClose={() => {}}
      />,
    );
    const endedArena = screen.getAllByRole('dialog', { name: '比武交手舞台' })[1]!;
    expect(within(endedArena).getAllByRole('button', { name: '收剑离场' })).toHaveLength(1);
    const zeroFills = Array.from(
      container.querySelectorAll('.combat-stat-fill'),
    ).filter((el) => (el as HTMLElement).style.width === '0%');
    expect(zeroFills.length).toBeGreaterThanOrEqual(1);
  });
});
