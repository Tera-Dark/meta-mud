import type { Id, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState, PvpReplayFrame } from '../state/types';
import { resolveActiveCombatSkill } from '../systems/skills';
import type { CombatActiveMoveView, CombatView } from './combatView';

export interface PvpInviteView {
  battleId: Id;
  fromPlayerId: Id;
  fromName: string;
  mode: 'spar' | 'real';
}

export interface PvpActiveBattleView {
  battleId: Id;
  opponentId: Id;
  opponentName: string;
  waitingForOpponent: boolean;
  mySubmitted: boolean;
  outcomeText?: string;
  combat: CombatView;
  replay: PvpReplayFrame[];
}

export interface PvpView {
  incomingInvites: PvpInviteView[];
  outgoingInvite?: {
    battleId: Id;
    toPlayerId: Id;
    toName: string;
    mode: 'spar' | 'real';
  };
  activeBattle: PvpActiveBattleView | null;
}

/**
 * 构建指定玩家的 PVP 邀战、活跃对局视图及确定性战报回放序列。
 */
export function getPvpView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): PvpView {
  const player = requirePlayer(src.state, playerId);
  const cfg = src.bundle.manifest.combat;
  const allBattles = Object.values(src.state.pvpBattles ?? {});

  const incomingInvites: PvpInviteView[] = [];
  let outgoingInvite: PvpView['outgoingInvite'];

  for (const battle of allBattles) {
    if (battle.status !== 'pending') {
      continue;
    }
    if (battle.defenderId === playerId) {
      const fromFighter = battle.fighters[battle.challengerId];
      incomingInvites.push({
        battleId: battle.battleId,
        fromPlayerId: battle.challengerId,
        fromName: fromFighter?.name ?? battle.challengerId,
        mode: battle.mode,
      });
    } else if (battle.challengerId === playerId) {
      const toFighter = battle.fighters[battle.defenderId];
      outgoingInvite = {
        battleId: battle.battleId,
        toPlayerId: battle.defenderId,
        toName: toFighter?.name ?? battle.defenderId,
        mode: battle.mode,
      };
    }
  }

  let activeBattle: PvpActiveBattleView | null = null;
  const activeId = player.activePvpBattleId;
  const rawBattle = activeId ? src.state.pvpBattles?.[activeId] : undefined;
  if (rawBattle && cfg && (rawBattle.status === 'active' || rawBattle.status === 'finished')) {
    const opponentId =
      rawBattle.challengerId === playerId
        ? rawBattle.defenderId
        : rawBattle.challengerId;
    const myFighter = rawBattle.fighters[playerId];
    const oppFighter = rawBattle.fighters[opponentId];
    if (myFighter && oppFighter) {
      const hpStatDef = src.bundle.manifest.stats.find((s) => s.id === cfg.hpStat);
      const energyStatDef = cfg.energyStat
        ? src.bundle.manifest.stats.find((s) => s.id === cfg.energyStat)
        : undefined;
      const activeSkill = resolveActiveCombatSkill(src.bundle, player);
      const activeMoves: CombatActiveMoveView[] = (activeSkill.skill?.moves ?? [])
        .filter((m) => m.type === 'active')
        .map((m) => {
          const cost = m.cost ?? 0;
          const cooldownLeft = myFighter.cooldowns[m.id] ?? 0;
          const unlocked = activeSkill.level >= m.minLevel;
          return {
            id: m.id,
            name: m.name,
            cost,
            cooldownLeft,
            unlocked,
            minLevel: m.minLevel,
            affordable: cfg.energyStat ? myFighter.energy >= cost : true,
            anim: m.anim,
            ...(m.chargeTurns !== undefined ? { chargeTurns: m.chargeTurns } : {}),
            ...(m.interruptThreshold !== undefined
              ? { interruptThreshold: m.interruptThreshold }
              : {}),
            ...(m.interruptBonus !== undefined ? { interruptBonus: m.interruptBonus } : {}),
          };
        });

      const outcome: CombatView['outcome'] =
        rawBattle.status === 'active'
          ? 'ongoing'
          : rawBattle.winnerId === playerId
            ? 'victory'
            : 'defeat';

      const mySubmitted = Boolean(rawBattle.pendingActions[playerId]);
      const combat: CombatView = {
        active: true,
        mode: rawBattle.mode,
        turn: rawBattle.turn,
        outcome,
        playerDefending: myFighter.defending,
        playerCharge: null,
        enemyCharge: null,
        player: {
          name: myFighter.name,
          ...(myFighter.title ? { title: myFighter.title } : {}),
          hp: myFighter.hp,
          maxHp: myFighter.maxHp,
          energy: myFighter.energy,
          maxEnergy: myFighter.maxEnergy,
          hpLabel: hpStatDef?.name ?? cfg.hpStat,
          ...(energyStatDef?.name ? { energyLabel: energyStatDef.name } : {}),
          weaponType: myFighter.weaponType,
          weaponName: myFighter.weaponName,
          ...(myFighter.skillName ? { skillName: myFighter.skillName } : {}),
        },
        enemy: {
          name: oppFighter.name,
          ...(oppFighter.title ? { title: oppFighter.title } : {}),
          hp: oppFighter.hp,
          maxHp: oppFighter.maxHp,
          energy: oppFighter.energy,
          maxEnergy: oppFighter.maxEnergy,
          hpLabel: hpStatDef?.name ?? cfg.hpStat,
          ...(energyStatDef?.name ? { energyLabel: energyStatDef.name } : {}),
          weaponType: oppFighter.weaponType,
          weaponName: oppFighter.weaponName,
          ...(oppFighter.skillName ? { skillName: oppFighter.skillName } : {}),
        },
        activeMoves,
        usableItems: [],
        lastExchange: rawBattle.lastExchange,
        log: rawBattle.log,
      };

      activeBattle = {
        battleId: rawBattle.battleId,
        opponentId,
        opponentName: oppFighter.name,
        waitingForOpponent:
          rawBattle.status === 'active' &&
          mySubmitted &&
          !rawBattle.pendingActions[opponentId],
        mySubmitted,
        ...(rawBattle.outcomeText ? { outcomeText: rawBattle.outcomeText } : {}),
        combat,
        replay: rawBattle.replay,
      };
    }
  }

  return {
    incomingInvites,
    ...(outgoingInvite ? { outgoingInvite } : {}),
    activeBattle,
  };
}
