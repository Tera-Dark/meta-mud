import 'fake-indexeddb/auto';
import {
  createNewGame,
  type PlayerInventoryView,
  type RoomNpcView,
} from '@mud/engine-core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { OriginCreationForm } from '../src/components/OriginCreationForm';
import { ShopModal } from '../src/components/ShopModal';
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

describe('M10 境界晋升、容貌头像、淡出背景、商铺 Esc 修正与镇外支线界面验证', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  test('ShopModal 支持 Escape 关闭且出售列表过滤关键道具（如麻绳井绳、火折子）', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const npc: RoomNpcView = {
      id: 'npc.waiter',
      name: '店小二',
      description: '客栈伙计',
      affinity: 0,
      affinityLabel: '陌生',
      hasDialogue: true,
      acceptsItems: false,
      actions: [],
      hasShop: true,
      shopItems: [],
      acceptsGifts: true,
      canSpar: true,
      canFight: false,
    };
    const inventory: PlayerInventoryView[] = [
      {
        item: 'item.rope',
        name: '麻绳井绳',
        count: 1,
        description: '关键打捞井绳',
        equippable: false,
        usable: false,
        modifiers: [],
        tags: ['工具', '关键道具'],
        value: 18,
        category: 'misc',
        rarity: 'uncommon',
      },
      {
        item: 'item.wine',
        name: '十年花雕',
        count: 1,
        description: '可售美酒',
        equippable: false,
        usable: false,
        modifiers: [],
        tags: ['礼物'],
        value: 25,
        category: 'consumable',
        rarity: 'common',
      },
    ];

    render(
      <ShopModal
        npc={npc}
        inventory={inventory}
        money={100}
        onBuy={() => null}
        onSell={() => null}
        onClose={onClose}
      />,
    );

    const dlg = screen.getByRole('dialog', { name: '店小二商铺' });
    await user.click(within(dlg).getByRole('tab', { name: /出售/ }));
    expect(within(dlg).queryByText('麻绳井绳')).not.toBeInTheDocument();
    expect(within(dlg).getByText('十年花雕')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('OriginCreationForm 支持预览并选择男女十档国风容貌传递 appearanceId', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    let submittedAppearance: string | undefined;

    render(
      <OriginCreationForm
        bundle={bundle}
        initialSeed={42}
        onSubmit={(res) => {
          submittedAppearance = res.appearanceId;
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: '女十档' }));
    const group = screen.getByRole('radiogroup', { name: '初始容貌选择' });
    const femaleBtn = within(group).getByRole('radio', { name: /明眸皓齿/ });
    await user.click(femaleBtn);
    await user.click(screen.getByRole('button', { name: /饮孟婆汤，进入江湖/ }));
    expect(submittedAppearance).toBe('app.female_06');
  });

  test('主界面展示头像、境界徽章、淡出氛围背景、人物页闭关突破与易容切换，且可东出城门进入松风演武坪', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '云中鹤',
      seed: 12,
      appearanceId: 'app.male_06',
    });
    // 预设满足「小有所成」门槛并模拟击退路霸＋持钥匙与旧令，覆盖突破、易容与出镇主线联动
    state.players.p1!.stats['实战'] = 25;
    state.players.p1!.stats['潜能'] = 40;
    state.players.p1!.flags['bandit_defeated'] = true;
    state.players.p1!.inventory.push(
      { item: 'item.key', count: 1 },
      { item: 'item.medallion', count: 1 },
    );

    const session = new GameSession(bundle, state, 1, createNoopDeps());
    const { container } = render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    // 1. 状态栏有小头像切换按钮与初始境界徽章「初窥门径」，场景区渲染淡出氛围背景
    expect(screen.getByRole('button', { name: '切换容貌形象' })).toBeInTheDocument();
    expect(screen.getByText('初窥门径')).toBeInTheDocument();
    expect(container.querySelector('.scene-backdrop')).toBeInTheDocument();

    // 2. 切到人物页执行「闭关突破」升至「小有所成」并更新顶栏境界徽章
    const nav = screen.getByRole('navigation', { name: '功能页签' });
    await user.click(within(nav).getByRole('button', { name: /人物/ }));
    expect(screen.getByText('武道境界')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '闭关突破' }));
    expect(screen.getAllByText('小有所成').length).toBeGreaterThanOrEqual(1);

    // 3. 打开容貌易容弹窗：切换到「玉树临风」，可见特殊限定解锁提示
    await user.click(screen.getByRole('button', { name: /易容切换/ }));
    const appModal = screen.getByRole('dialog', { name: '人物容貌与头像' });
    expect(within(appModal).getByText('松风传人')).toBeInTheDocument();
    expect(within(appModal).getByText(/完成镇中主线「旧镇秘闻」/)).toBeInTheDocument();

    const scholarCard = within(appModal).getByText('玉树临风').closest('.appearance-card') as HTMLElement;
    await user.click(within(scholarCard).getByRole('button', { name: '换上此容貌' }));
    await user.keyboard('{Escape}');
    expect(screen.getByText(/容貌：玉树临风/)).toBeInTheDocument();

    // 4. 回场景往东经过城门进入镇外新场景「松风演武坪」，拜会守山隐士接取「松风传薪」
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /^东\s/ }));
    await user.click(screen.getByRole('button', { name: /^东\s/ }));
    expect(screen.getByRole('heading', { name: '松风演武坪' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /松风守山隐士/ }));
    await user.click(screen.getByRole('button', { name: '交谈' }));
    const dlg = screen.getByRole('dialog', { name: '人物对话弹窗' });
    await user.click(within(dlg).getByRole('button', { name: /松风旧令/ }));
    await user.click(within(dlg).getByRole('button', { name: /谨记前辈教诲/ }));

    await user.click(within(nav).getByRole('button', { name: /任务/ }));
    expect(screen.getByText('松风传薪')).toBeInTheDocument();
  });
});
