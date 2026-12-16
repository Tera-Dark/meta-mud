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

describe('M2 纯按钮化交互、右侧侧边栏、脚本预设与系统页签', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('支持 6 底栏、右侧栏搜寻/全图/环顾/脚本、置顶芯片按钮化交互、对话浮层与任务/线索完整闭环', async () => {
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
    for (const label of ['场景', '人物', '行囊', '任务', '线索', '系统']) {
      expect(within(nav).getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
    }
    expect(within(nav).queryByRole('button', { name: '地图' })).not.toBeInTheDocument();

    const rail = screen.getByRole('complementary', { name: '快捷功能栏' });
    for (const railLabel of ['全图', '搜寻', '环顾', '脚本']) {
      expect(within(rail).getByRole('button', { name: new RegExp(railLabel) })).toBeInTheDocument();
    }

    // 1. 广场点击右侧栏「搜寻四周」，并展开「青石古碑」芯片输入口令
    await user.click(within(rail).getByRole('button', { name: '搜寻四周' }));
    expect(screen.getByText(/听松之处，风声作答/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /青石古碑/ }));
    await user.type(screen.getByLabelText('青石古碑口令输入'), '松风');
    await user.click(screen.getByRole('button', { name: '试答' }));
    expect(screen.getAllByText(/浅凹槽中缓缓浮现出“松风”二字真印/).length).toBeGreaterThanOrEqual(1);

    // 切换到线索页检查已收录线索
    await user.click(within(nav).getByRole('button', { name: /线索/ }));
    expect(screen.getByText('石碑“松风”密语')).toBeInTheDocument();

    // 切回场景，北行去客栈，点击「店小二」芯片 -> 「交谈」弹出对话浮层
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '交谈' }));

    const dlgDialog = screen.getByRole('dialog', { name: '人物对话弹窗' });
    await user.click(within(dlgDialog).getByRole('button', { name: /听说这镇上藏着一桩旧镇秘闻/ }));
    await user.click(within(dlgDialog).getByRole('button', { name: '结束交谈' }));
    expect(screen.queryByRole('dialog', { name: '人物对话弹窗' })).not.toBeInTheDocument();

    // 切到任务页核验进行中任务
    await user.click(within(nav).getByRole('button', { name: /任务/ }));
    expect(screen.getByText('旧镇秘闻')).toBeInTheDocument();
    expect(screen.getByText(/进行中（1）/)).toBeInTheDocument();

    // 切回场景，一键拾取火折子并回到广场
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(screen.getByRole('button', { name: '拾取 火折子' }));
    await user.click(screen.getByRole('button', { name: /^南\s/ }));

    // 开启调试模式，通过右侧「脚本」抽屉分别测试单条指令与内置脚本预设
    await user.click(within(nav).getByRole('button', { name: /系统/ }));
    await user.click(screen.getByLabelText(/开启调试模式/));
    expect(session.debug).toBe(true);

    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    await user.click(within(rail).getByRole('button', { name: '脚本' }));

    const scriptDialog = screen.getByRole('dialog', { name: '指令与脚本预设' });
    // 测试单条指令标签页：先测非法命令，再点用火折子开启地窖
    await user.click(within(scriptDialog).getByRole('tab', { name: '单条指令' }));
    const cmdInput = within(scriptDialog).getByLabelText('文字命令行');
    await user.type(cmdInput, '乱输的命令');
    await user.click(within(scriptDialog).getByRole('button', { name: '执行' }));
    expect(within(scriptDialog).getByRole('status')).toHaveTextContent(/未能理解指令/);

    await user.clear(cmdInput);
    await user.type(cmdInput, '用 火折子');
    await user.click(within(scriptDialog).getByRole('button', { name: '执行' }));

    // 切回「脚本预设」标签页，先运行内置「环顾与搜寻」，再新建一条多行脚本运行
    await user.click(within(scriptDialog).getByRole('tab', { name: '脚本预设' }));
    const builtinCard = within(scriptDialog).getByText('环顾与搜寻').closest('li')!;
    await user.click(within(builtinCard).getByRole('button', { name: '运行' }));
    expect(within(scriptDialog).getByRole('status')).toHaveTextContent(/执行完毕（共 2 条）/);

    await user.click(within(scriptDialog).getByRole('button', { name: '新建脚本' }));
    await user.type(within(scriptDialog).getByLabelText('脚本名称'), '取井绳探井');
    await user.type(
      within(scriptDialog).getByLabelText('指令序列'),
      'goto room.smithy\n拿 麻绳井绳\ngoto room.well',
    );
    await user.click(within(scriptDialog).getByRole('button', { name: '保存脚本' }));
    expect(within(scriptDialog).getByRole('status')).toHaveTextContent(/已保存脚本「取井绳探井」/);

    const customCard = within(scriptDialog).getByText('取井绳探井').closest('li')!;
    await user.click(within(customCard).getByRole('button', { name: '运行' }));
    expect(within(scriptDialog).getByRole('status')).toHaveTextContent(/执行完毕（共 3 条）/);
    await user.click(within(scriptDialog).getByRole('button', { name: '关闭' }));

    // 当前在古井院落：展开「六角古井」芯片，直接点击纯按钮「用 麻绳井绳」（无下拉框）
    expect(screen.getByRole('heading', { name: '古井院落' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /六角古井/ }));
    await user.click(screen.getByRole('button', { name: '用 麻绳井绳' }));
    expect(screen.getByText(/青龙 → 白虎 → 朱雀/)).toBeInTheDocument();

    // 东南回广场，点特殊入口「下·地窖」，点击「四象暗格」芯片依序解谜完成任务
    await user.click(screen.getByRole('button', { name: /^东南\s/ }));
    await user.click(screen.getByRole('button', { name: /^下/ }));
    await user.click(screen.getByRole('button', { name: /四象暗格/ }));
    await user.click(screen.getByRole('button', { name: '青龙' }));
    await user.click(screen.getByRole('button', { name: '白虎' }));
    await user.click(screen.getByRole('button', { name: '朱雀' }));

    await user.click(within(nav).getByRole('button', { name: /任务/ }));
    expect(screen.getByText(/已完成（1）/)).toBeInTheDocument();
  }, 20000);

  test('新手引导 8 步自动推进与跳过重启、自定义快捷预设按钮摆放与固定脚本一键执行', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '张无忌',
      seed: 9,
    });
    const session = new GameSession(bundle, state, 2, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    const rail = screen.getByRole('complementary', { name: '快捷功能栏' });
    const nav = screen.getByRole('navigation', { name: '功能页签' });

    // 1/8 搜寻四周 -> 2/8
    const getBanner = () => screen.getByRole('region', { name: '新手引导' });
    expect(within(getBanner()).getByText(/初入江湖 1\/8/)).toBeInTheDocument();
    await user.click(within(rail).getByRole('button', { name: '搜寻四周' }));
    expect(within(getBanner()).getByText(/初入江湖 2\/8/)).toBeInTheDocument();

    // 2/8 破译青石古碑 -> 3/8
    await user.click(screen.getByRole('button', { name: /青石古碑/ }));
    await user.type(screen.getByLabelText('青石古碑口令输入'), '松风');
    await user.click(screen.getByRole('button', { name: '试答' }));
    await user.keyboard('{Escape}');
    expect(within(getBanner()).getByText(/初入江湖 3\/8/)).toBeInTheDocument();

    // 3/8 北行客栈 -> 4/8
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    expect(within(getBanner()).getByText(/初入江湖 4\/8/)).toBeInTheDocument();

    // 4/8 拾取木剑并在行囊装备 -> 5/8
    await user.click(screen.getByRole('button', { name: '拾取 木剑' }));
    await user.click(within(nav).getByRole('button', { name: /行囊/ }));
    await user.click(screen.getByRole('button', { name: '装备' }));
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    expect(within(getBanner()).getByText(/初入江湖 5\/8/)).toBeInTheDocument();

    // 5/8 与店小二交谈接取任务 -> 6/8
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '交谈' }));
    const dlgDialog = screen.getByRole('dialog', { name: '人物对话弹窗' });
    await user.click(within(dlgDialog).getByRole('button', { name: /听说这镇上藏着一桩旧镇秘闻/ }));
    await user.click(within(dlgDialog).getByRole('button', { name: '结束交谈' }));
    expect(within(getBanner()).getByText(/初入江湖 6\/8/)).toBeInTheDocument();

    // 6/8 与店小二切磋胜出获实战 -> 7/8
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    await user.click(screen.getByRole('button', { name: '切磋武艺' }));
    const arena = screen.getByRole('dialog', { name: '比武交手舞台' });
    for (let i = 0; i < 10; i++) {
      const exitBtn = within(arena).queryByRole('button', { name: '收剑离场' });
      if (exitBtn) {
        await user.click(exitBtn);
        break;
      }
      await user.click(within(arena).getByRole('button', { name: '出招过手' }));
    }
    expect(within(getBanner()).getByText(/初入江湖 7\/8/)).toBeInTheDocument();

    // 7/8 武学页潜能参悟升级 -> 8/8
    await user.click(within(nav).getByRole('button', { name: /武学/ }));
    const compBtns = screen.getAllByRole('button', { name: /潜能参悟/ });
    await user.click(compBtns[0]!);
    await user.click(within(nav).getByRole('button', { name: /场景/ }));
    expect(within(getBanner()).getByText(/初入江湖 8\/8/)).toBeInTheDocument();

    // 8/8 点全图完成全套 8 步新手教学
    await user.click(within(rail).getByRole('button', { name: '全图' }));
    await user.click(within(screen.getByRole('dialog', { name: '区域全图浮层' })).getByRole('button', { name: '关闭' }));
    expect(within(getBanner()).getByText(/指引完成 8\/8/)).toBeInTheDocument();
    await user.click(within(getBanner()).getByRole('button', { name: '收起' }));
    expect(screen.queryByRole('region', { name: '新手引导' })).not.toBeInTheDocument();

    // 系统页支持重新开启新手引导
    await user.click(within(nav).getByRole('button', { name: /系统/ }));
    await user.click(screen.getByRole('button', { name: '重新开启新手引导' }));
    expect(screen.getByRole('region', { name: '新手引导' })).toBeInTheDocument();

    // 3. 在脚本抽屉固定内置脚本到左侧精选栏，关闭后一键点击运行
    await user.click(within(rail).getByRole('button', { name: '脚本' }));
    const scriptDlg = screen.getByRole('dialog', { name: '指令与脚本预设' });
    const card = within(scriptDlg).getByText('环顾与搜寻').closest('li')!;
    await user.click(within(card).getByRole('button', { name: '固定到快捷栏' }));
    await user.click(within(scriptDlg).getByRole('button', { name: '关闭' }));

    await user.click(within(rail).getByRole('button', { name: '环顾与搜寻' }));
    expect(screen.getByRole('status')).toHaveTextContent(/执行完毕（共 2 条）/);

    // 4. 在左侧展开面板打开「+ 自定义按钮」，调整按钮排序与精选位置
    await user.click(within(rail).getByRole('button', { name: '展开左侧功能栏' }));
    const expandedPanel = screen.getByRole('region', { name: '左侧展开面板' });
    await user.click(within(expandedPanel).getByRole('button', { name: '+ 自定义按钮' }));
    const editorDlg = screen.getByRole('dialog', { name: '编排快捷按钮' });
    await user.click(within(editorDlg).getByRole('button', { name: '上移 全图' }));
    await user.click(within(editorDlg).getByRole('button', { name: '移出精选 环顾' }));
    await user.click(within(editorDlg).getAllByRole('button', { name: '完成' })[0]!);
    expect(within(rail).queryByRole('button', { name: '环顾' })).not.toBeInTheDocument();
  }, 20000);

  test('NPC 名帖称号、商铺买卖、赠礼涨好感解锁动作与全图点击「前往此处」一键寻路', async () => {
    const user = userEvent.setup();
    const bundle = getSampleTownBundle();
    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '萧峰',
      seed: 15,
    });
    const session = new GameSession(bundle, state, 3, createNoopDeps());

    render(
      <GameScreen
        session={session}
        onBackToTitle={() => {}}
        deps={createNoopDeps()}
      />,
    );

    const rail = screen.getByRole('complementary', { name: '快捷功能栏' });

    // 北行至客栈，查看店小二称号、招呼语并打开商铺买入十年花雕、卖出金创药
    await user.click(screen.getByRole('button', { name: /^北\s/ }));
    await user.click(screen.getByRole('button', { name: /店小二/ }));
    expect(screen.getByText(/悦来客栈伙计/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '买卖交易' }));
    const shopDlg = screen.getByRole('dialog', { name: '店小二商铺' });
    await user.click(within(shopDlg).getByRole('button', { name: '购买 十年花雕' }));
    expect(within(shopDlg).getByRole('status')).toHaveTextContent(/已购入「十年花雕」/);

    await user.click(within(shopDlg).getByRole('tab', { name: /出售/ }));
    await user.click(within(shopDlg).getByRole('button', { name: '出售 金创药' }));
    expect(within(shopDlg).getByRole('status')).toHaveTextContent(/已售出「金创药」/);
    await user.click(within(shopDlg).getByRole('button', { name: '关闭' }));

    // 东行去铁匠铺（已探明相邻节点客栈随后在局部地图显示「商」微标），向老铁匠赠予十年花雕并触发「请教锻体」
    await user.click(screen.getByRole('button', { name: /^东\s/ }));
    expect(screen.getByRole('heading', { name: '铁匠铺' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /老铁匠/ }));
    await user.click(screen.getByRole('button', { name: '赠予 十年花雕' }));
    expect(screen.getByText('相识 20')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '请教锻体' }));
    expect(screen.getAllByText(/永久提升了 1 点/).length).toBeGreaterThanOrEqual(1);

    // 打开全图浮层选中「广场」，点击「前往此处」自动寻路返回广场
    await user.click(within(rail).getByRole('button', { name: '全图' }));
    const mapDlg = screen.getByRole('dialog', { name: '区域全图浮层' });
    await user.click(within(mapDlg).getByRole('button', { name: '广场' }));
    await user.click(within(mapDlg).getByRole('button', { name: '前往此处' }));
    expect(screen.queryByRole('dialog', { name: '区域全图浮层' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '广场' })).toBeInTheDocument();
  }, 20000);
});
