import { fireEvent, render, screen } from '@testing-library/react';
import type { CombatView, PlayerView, PvpReplayFrame, RoomPlayerView, RoomView } from '@mud/engine-core';
import { vi } from 'vitest';
import { CombatArena } from '../src/components/CombatArena';
import { EntityDetailModal } from '../src/components/EntityDetailModal';
import { StatusBar } from '../src/components/StatusBar';

function mockRoomPlayer(): RoomPlayerView {
  return {
    id: 'u_bob',
    name: '独孤求败',
    identity: '青衫剑客',
    realmName: '融会贯通',
    activityLabel: '闲庭信步',
  };
}

function mockCombatView(outcome: CombatView['outcome'] = 'ongoing'): CombatView {
  return {
    active: true,
    mode: 'spar',
    turn: 1,
    outcome,
    playerDefending: false,
    playerCharge: null,
    enemyCharge: null,
    player: {
      name: '令狐冲',
      hp: 100,
      maxHp: 100,
      energy: 60,
      maxEnergy: 60,
      hpLabel: '气血',
      energyLabel: '内力',
      weaponType: 'sword',
      weaponName: '长剑',
      skillName: '独孤九剑',
    },
    enemy: {
      name: '独孤求败',
      hp: outcome === 'victory' ? 0 : 88,
      maxHp: 100,
      energy: 60,
      maxEnergy: 60,
      hpLabel: '气血',
      energyLabel: '内力',
      weaponType: 'sword',
      weaponName: '玄铁重剑',
      skillName: '无招胜有招',
    },
    activeMoves: [
      {
        id: 'move.slash',
        name: '破剑式',
        minLevel: 1,
        cost: 10,
        cooldownLeft: 0,
        unlocked: true,
        affordable: true,
        anim: 'slash',
      },
    ],
    usableItems: [],
    lastExchange: [],
    log: [{ turn: 1, text: '双方摆开架势。', style: 'system' }],
  };
}

function mockPlayerAndRoom(): { player: PlayerView; room: RoomView } {
  const player: PlayerView = {
    name: '令狐冲',
    room: 'room.square',
    time: { day: 1, hourIndex: 0, hourName: '子时' },
    stats: [
      {
        id: 'hp',
        name: '气血',
        kind: 'resource',
        value: 100,
        max: 100,
        group: 'vital',
        format: 'integer',
        baseValue: 100,
        bonusValue: 0,
        sources: [],
      },
    ],
    money: 100,
    inventory: [],
    equipment: [],
    statuses: [],
    afterlife: null,
  };
  const room: RoomView = {
    id: 'room.square',
    areaId: 'area.town',
    areaName: '试炼小镇',
    name: '广场',
    description: '青石广场',
    exits: [],
    npcs: [],
    props: [],
    items: [],
    players: [mockRoomPlayer()],
    searchable: false,
  };
  return { player, room };
}

describe('M15-B 多人 PVP UI 组件交互', () => {
  test('EntityDetailModal 对同房玩家显示「邀请切磋」并回调 challengePlayer', () => {
    const onChallengePlayer = vi.fn();
    const onClose = vi.fn();
    render(
      <EntityDetailModal
        target={{ kind: 'player', player: mockRoomPlayer() }}
        inventory={[]}
        onClose={onClose}
        onExamine={vi.fn()}
        onTake={vi.fn()}
        onChallengePlayer={onChallengePlayer}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '邀请切磋' }));
    expect(onChallengePlayer).toHaveBeenCalledWith('u_bob', 'spar');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('StatusBar 渲染「切磋邀战通知」并保持秘境与状态容器独立', () => {
    const { player, room } = mockPlayerAndRoom();
    const onAcceptPvp = vi.fn();
    const onDeclinePvp = vi.fn();
    render(
      <StatusBar
        player={player}
        room={room}
        activeDungeon={{
          dungeonId: 'd1',
          name: '试炼秘境',
          areaId: 'area.d1',
          areaName: '秘境深处',
          returnRoomId: 'room.square',
          returnRoomName: '广场',
          enteredAtTick: 1,
          clearedInRun: false,
          clearCount: 0,
        }}
        pvpInvites={[
          {
            battleId: 'pvp_1',
            fromPlayerId: 'u_bob',
            fromName: '独孤求败',
            mode: 'spar',
          },
        ]}
        onAcceptPvp={onAcceptPvp}
        onDeclinePvp={onDeclinePvp}
        onOpenMap={vi.fn()}
      />,
    );

    const inviteRegion = screen.getByRole('region', { name: '切磋邀战通知' });
    expect(inviteRegion.textContent).toContain('独孤求败');
    expect(screen.getByLabelText('秘境标识')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '应战' }));
    fireEvent.click(screen.getByRole('button', { name: '婉拒' }));
    expect(onAcceptPvp).toHaveBeenCalledWith('pvp_1');
    expect(onDeclinePvp).toHaveBeenCalledWith('pvp_1');
  });

  test('CombatArena 在 PVP 等待对手时禁用出招，结束后支持展开「战报回放」', () => {
    const { rerender } = render(
      <CombatArena
        combat={mockCombatView('ongoing')}
        pvpMeta={{ waitingForOpponent: true, replay: [] }}
        onAttack={vi.fn()}
        onUseMove={vi.fn()}
        onDefend={vi.fn()}
        onUseItem={vi.fn()}
        onFlee={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /自动交手|暂停自动/ })).toBeNull();
    expect(screen.getByText('等待对手')).toBeTruthy();
    expect(screen.getByText(/已递招静候对手出招/)).toBeTruthy();
    expect((screen.getByRole('button', { name: '出招过手' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    const replayFrames: PvpReplayFrame[] = [
      {
        turn: 1,
        actions: { u_alice: { action: 'attack' }, u_bob: { action: 'defend' } },
        steps: [
          {
            side: 'player',
            actorName: '令狐冲',
            moveName: '破剑式',
            weaponType: 'sword',
            weaponName: '长剑',
            anim: 'slash',
            hit: true,
            crit: false,
            dodged: false,
            damage: 24,
            healed: 0,
            text: '令狐冲一招破剑式刺伤独孤求败！',
          },
        ],
        hpAfter: { u_alice: 100, u_bob: 76 },
      },
    ];

    rerender(
      <CombatArena
        combat={mockCombatView('victory')}
        pvpMeta={{
          waitingForOpponent: false,
          replay: replayFrames,
          outcomeText: '比武获胜！令狐冲力压独孤求败',
        }}
        onAttack={vi.fn()}
        onUseMove={vi.fn()}
        onDefend={vi.fn()}
        onUseItem={vi.fn()}
        onFlee={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('比武获胜！令狐冲力压独孤求败')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '战报回放 (1回)' }));
    const replayPanel = screen.getByLabelText('对决战报回放');
    expect(replayPanel.textContent).toContain('第 1 回合');
    expect(replayPanel.textContent).toContain('令狐冲·破剑式（伤 24）');
  });
});
