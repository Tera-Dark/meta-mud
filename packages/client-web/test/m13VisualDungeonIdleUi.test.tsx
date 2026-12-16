import 'fake-indexeddb/auto';
import { createNewGame } from '@mud/engine-core';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear } from 'idb-keyval';
import { AppearanceModal } from '../src/components/AppearanceModal';
import { OriginCreationForm } from '../src/components/OriginCreationForm';
import { PortraitAvatar } from '../src/components/PortraitAvatar';
import { SceneBackdrop } from '../src/components/SceneBackdrop';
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
    setInterval: () => 1 as unknown as ReturnType<typeof setInterval>,
    clearInterval: () => {},
    setTimeout: () => 1 as unknown as ReturnType<typeof setTimeout>,
    clearTimeout: () => {},
  };
}

describe('M13 水墨立绘头像、虚化背景、独立秘境与挂机界面交互测试', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  test('SceneBackdrop 与 PortraitAvatar 完全使用静态 WebP 图片，不含 SVG 节点', () => {
    const { container } = render(
      <div>
        <SceneBackdrop backdrop={{ kind: 'town_square', intensity: 0.6 }} />
        <PortraitAvatar preset="male_10" name="谪仙绝世" size="lg" />
        <PortraitAvatar preset="female_08" name="国色天香" size="md" />
      </div>,
    );

    expect(container.querySelectorAll('svg')).toHaveLength(0);
    const backdropImg = container.querySelector('.scene-backdrop-img') as HTMLImageElement;
    expect(backdropImg).not.toBeNull();
    expect(backdropImg.getAttribute('src')).toContain('assets/backdrops/town_square.webp');

    const portraitImgs = container.querySelectorAll('.portrait-avatar-img');
    expect(portraitImgs).toHaveLength(2);
    expect(portraitImgs[0]!.getAttribute('src')).toContain('assets/portraits/male_10.webp');
    expect(portraitImgs[1]!.getAttribute('src')).toContain('assets/portraits/female_08.webp');
  });

  test('OriginCreationForm 与 AppearanceModal 支持男女十档颜值分类与特殊限定（含活动预留）', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    let pickedAppearance: string | undefined;

    render(
      <OriginCreationForm
        bundle={bundle}
        initialSeed={7}
        onSubmit={(res) => {
          pickedAppearance = res.appearanceId;
        }}
      />,
    );

    expect(screen.getByText(/初始容貌（男女十档颜值）/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '女十档' }));
    const group = screen.getByRole('radiogroup', { name: '初始容貌选择' });
    expect(within(group).getAllByRole('radio')).toHaveLength(10);
    await user.click(within(group).getByRole('radio', { name: /仙姿玉骨/ }));
    await user.click(screen.getByRole('button', { name: /饮孟婆汤，进入江湖/ }));
    expect(pickedAppearance).toBe('app.female_10');

    // 验证容貌图鉴四分类与特殊头像展示
    render(
      <AppearanceModal
        appearance={{
          items: bundle.manifest.appearances!.map((a, idx) => ({
            ...a,
            unlocked: a.category === 'default',
            selected: idx === 0,
          })),
          unlockedCount: 20,
          totalCount: 26,
        }}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: '人物容貌与头像' });
    await user.click(within(dialog).getByRole('tab', { name: /特殊限定/ }));
    expect(within(dialog).getByText('古刹禅心')).toBeInTheDocument();
    expect(within(dialog).getByText('星河夜行')).toBeInTheDocument();
    expect(within(dialog).getByText(/活动\/绝世奇遇预留/)).toBeInTheDocument();
  });

  test('GameScreen 完整闭环：挂机打坐与状态栏实时进退 + 进入秘境与撤离回镇', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'player-1',
      playerName: '司空摘星',
      seed: 21,
      appearanceId: 'app.male_07',
    });
    const session = new GameSession(bundle, state, 1, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={vi.fn()}
        deps={createNoopDeps()}
      />,
    );

    // 1. 点击左侧精选快捷「挂机」，开启「打坐吐纳」并推进 tick 检查状态栏挂机提示与收功按钮
    await user.click(screen.getByRole('button', { name: /挂机/ }));
    const idleDialog = screen.getByRole('dialog', { name: '挂机修炼与营生' });
    const idleList = idleDialog.querySelector('.idle-list') as HTMLElement;
    const medCard = within(idleList).getByText('打坐吐纳').closest('.idle-card') as HTMLElement;
    await user.click(within(medCard).getByRole('button', { name: '开始挂机' }));
    await user.keyboard('{Escape}');

    act(() => {
      session.dispatch({ type: 'tick', ticks: 24 });
    });
    expect(screen.getByText(/挂机中：「打坐吐纳」· 已结 2 轮/)).toBeInTheDocument();

    // 2. 点击「秘境」，踏入「荒村古刹秘境」，验证进入副本新房间、顶栏秘境条，并撤离回广场
    await user.click(screen.getByRole('button', { name: /秘境/ }));
    const dungeonDialog = screen.getByRole('dialog', { name: '秘境副本大厅' });
    const templeCard = within(dungeonDialog).getByText('荒村古刹秘境').closest('.dungeon-card') as HTMLElement;
    await user.click(within(templeCard).getByRole('button', { name: '踏入秘境' }));

    expect(screen.getByRole('heading', { name: '破败山门' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /秘境：荒村古刹秘境/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '撤离' }));
    expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();
  });
});
