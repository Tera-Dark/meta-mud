import 'fake-indexeddb/auto';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { CombatView, PlayerView, SkillView } from '@mud/engine-core';
import { CombatArena } from '../src/components/CombatArena';
import { InventoryPanel } from '../src/components/InventoryPanel';
import { StickFighterSvg } from '../src/components/StickFighterSvg';
import { SkillsPage } from '../src/pages/SkillsPage';

describe('M11 行囊分类搜索容量、武学阶级参悟、自动交手及圆体水墨小人 UI', () => {
  test('InventoryPanel 支持分类页签筛选、关键词搜索与软硬容量条提示', async () => {
    const user = userEvent.setup();
    const items: PlayerView['inventory'] = [
      {
        item: 'item.sword',
        name: '精铁长剑',
        count: 1,
        description: '百炼长剑',
        equippable: true,
        usable: false,
        slotName: '兵器',
        modifiers: [],
        tags: [],
        value: 120,
        category: 'equipment',
        rarity: 'epic',
      },
      {
        item: 'item.pill',
        name: '金创药',
        count: 3,
        description: '恢复气血',
        equippable: false,
        usable: true,
        modifiers: [],
        tags: [],
        value: 15,
        category: 'consumable',
        rarity: 'common',
      },
      {
        item: 'item.pouch',
        name: '行军百宝囊',
        count: 1,
        description: '拓展随身行囊',
        equippable: false,
        usable: true,
        modifiers: [],
        tags: ['扩容'],
        value: 60,
        category: 'misc',
        rarity: 'rare',
      },
    ];

    render(
      <InventoryPanel
        items={items}
        capacity={{
          used: 10,
          capacity: 10,
          baseCapacity: 10,
          bonusSlots: 0,
          maxCapacity: 24,
          remaining: 0,
          isFull: true,
          canExpand: true,
          slotLabel: '格',
        }}
        onEquip={() => {}}
        onUse={() => {}}
        onDrop={() => {}}
        onExamine={() => {}}
      />,
    );

    expect(screen.getByLabelText('行囊容量')).toHaveTextContent('10/10 格');
    expect(screen.getByLabelText('行囊容量')).toHaveTextContent('硬上限 24 格');

    // 切换分类到「装备」
    await user.click(screen.getByRole('tab', { name: /装备/ }));
    expect(screen.getByText('精铁长剑')).toBeInTheDocument();
    expect(screen.queryByText('金创药')).not.toBeInTheDocument();

    // 切回「全部」并用搜索框过滤「百宝囊」
    await user.click(screen.getByRole('tab', { name: /全部/ }));
    await user.type(screen.getByRole('searchbox', { name: '搜索行囊物品' }), '扩容');
    expect(screen.getByText('行军百宝囊')).toBeInTheDocument();
    expect(screen.queryByText('精铁长剑')).not.toBeInTheDocument();
  });

  test('SkillsPage 展示武学评价阶级、潜能参悟按钮与境界上限提示', async () => {
    const user = userEvent.setup();
    const onComprehend = vi.fn();
    const skillView: SkillView = {
      enabled: true,
      currentWeaponType: 'sword',
      currentWeaponName: '木剑',
      activeCombatSkillName: '松风剑法',
      comprehendResource: { statId: '潜能', statName: '潜能', value: 45 },
      slots: [
        {
          slot: 'weapon',
          slotName: '兵器武学',
          kind: 'weapon',
          skill: {
            id: 'skill.sword',
            name: '松风剑法',
            level: 20,
            tierName: '略知一二',
            tierColor: '#2b5c8f',
          },
        },
      ],
      learned: [
        {
          id: 'skill.sword',
          name: '松风剑法',
          slot: 'weapon',
          slotName: '兵器武学',
          description: '清灵剑路',
          level: 20,
          maxLevel: 100,
          effectiveMaxLevel: 20,
          cappedByRealm: true,
          nextRealmName: '小有所成',
          xp: 0,
          nextXp: 0,
          tierName: '略知一二',
          tierColor: '#2b5c8f',
          tierPowerBonus: 0.16,
          nextTierName: '融会贯通',
          nextTierLevel: 35,
          equipped: true,
          weaponTypes: ['sword'],
          matchesCurrentWeapon: true,
          rarity: 'rare',
          activeModifiers: [],
          moves: [],
          comprehend: {
            label: '潜能参悟',
            statName: '潜能',
            cost: 10,
            currentStat: 45,
            xpGain: 48,
            affordable: true,
          },
        },
      ],
    };

    render(
      <SkillsPage
        skills={skillView}
        onEquip={() => {}}
        onUnequip={() => {}}
        onPractice={() => {}}
        onComprehend={onComprehend}
      />,
    );

    expect(screen.getByText('可用潜能')).toBeInTheDocument();
    expect(screen.getAllByText('略知一二').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/小有所成/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '境界已满' })).toBeDisabled();

    // 若未到境界上限，参悟可点击触发
    skillView.learned[0]!.level = 12;
    skillView.learned[0]!.nextXp = 240;
    render(
      <SkillsPage
        skills={skillView}
        onEquip={() => {}}
        onUnequip={() => {}}
        onPractice={() => {}}
        onComprehend={onComprehend}
      />,
    );
    const compBtns = screen.getAllByRole('button', { name: /潜能参悟/ });
    const enabledBtn = compBtns.find((b) => !(b as HTMLButtonElement).disabled)!;
    await user.click(enabledBtn);
    expect(onComprehend).toHaveBeenCalledWith('skill.sword');
  });

  test('CombatArena 支持默认自动交手、破招警示、手动插招及新版圆体尖锐水墨小人', () => {
    vi.useFakeTimers();
    try {
      const onAttack = vi.fn();
      const onUseMove = vi.fn();
      const combat: CombatView = {
        active: true,
        mode: 'real',
        turn: 1,
        outcome: 'ongoing',
        playerDefending: false,
        playerCharge: null,
        enemyCharge: {
          moveId: 'boss_charge',
          moveName: '开山裂石',
          anim: 'heavy',
          turnsLeft: 1,
          totalTurns: 1,
          interruptThreshold: 18,
          damageTaken: 0,
        },
        player: {
          name: '少侠',
          hp: 100,
          maxHp: 100,
          energy: 80,
          maxEnergy: 100,
          hpLabel: '气血',
          energyLabel: '内力',
          weaponType: 'sword',
          weaponName: '铁剑',
          skillName: '松风剑法',
        },
        enemy: {
          name: '蒙面路霸',
          hp: 90,
          maxHp: 105,
          energy: 60,
          maxEnergy: 80,
          hpLabel: '气血',
          energyLabel: '内力',
          weaponType: 'blade',
          weaponName: '鬼头单刀',
        },
        activeMoves: [
          {
            id: 'move.sword_sun',
            name: '松风贯日',
            cost: 20,
            cooldownLeft: 0,
            unlocked: true,
            minLevel: 1,
            affordable: true,
            anim: 'thrust',
            interruptBonus: 1.8,
          },
        ],
        usableItems: [],
        lastExchange: [
          {
            side: 'player',
            actorName: '少侠',
            moveName: '平刺松枝',
            weaponType: 'sword',
            weaponName: '铁剑',
            anim: 'thrust',
            hit: true,
            crit: false,
            dodged: false,
            damage: 15,
            healed: 0,
            text: '命中',
          },
        ],
        log: [{ turn: 1, text: '交手开始', style: 'normal' }],
      };

      render(
        <CombatArena
          combat={combat}
          autoFightDefault={true}
          onAttack={onAttack}
          onUseMove={onUseMove}
          onDefend={() => {}}
          onUseItem={() => {}}
          onFlee={() => {}}
          onClose={() => {}}
        />,
      );

      // 破招提示与圆体水墨小人渲染验证
      expect(screen.getByText(/破招时机/)).toBeInTheDocument();
      const playerSvg = screen.getByRole('img', { name: /少侠/ });
      expect(playerSvg).toHaveAttribute('data-style', 'tapered-ink');
      expect(screen.getByRole('button', { name: '暂停自动' })).toBeInTheDocument();

      // 绝招携带破招倍率且高亮
      const moveBtn = screen.getByRole('button', { name: /松风贯日/ });
      expect(moveBtn).toHaveClass('combat-move-btn-break-ready');
      act(() => {
        moveBtn.click();
      });
      expect(onUseMove).toHaveBeenCalledWith('move.sword_sun');

      // 自动交手节拍推进
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(onAttack.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      vi.useRealTimers();
    }

    // 确认实战胜出文案区分 Spar vs Real
    const victoryCombat: CombatView = {
      active: true,
      mode: 'real',
      turn: 3,
      outcome: 'victory',
      playerDefending: false,
      playerCharge: null,
      enemyCharge: null,
      player: {
        name: '少侠',
        hp: 80,
        maxHp: 100,
        energy: 60,
        maxEnergy: 100,
        hpLabel: '气血',
        weaponType: 'sword',
        weaponName: '铁剑',
      },
      enemy: {
        name: '蒙面路霸',
        hp: 0,
        maxHp: 105,
        energy: 40,
        maxEnergy: 80,
        hpLabel: '气血',
        weaponType: 'blade',
        weaponName: '鬼头单刀',
      },
      activeMoves: [],
      usableItems: [],
      lastExchange: [],
      log: [],
    };
    render(
      <CombatArena
        combat={victoryCombat}
        onAttack={() => {}}
        onUseMove={() => {}}
        onDefend={() => {}}
        onUseItem={() => {}}
        onFlee={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('激战告捷！你击败了蒙面路霸')).toBeInTheDocument();

    const { container } = render(
      <StickFighterSvg weaponType="spear" pose="flurry" facing="left" />,
    );
    expect(container.querySelector('svg')).toHaveAttribute('data-weapon', 'spear');
  });
});
