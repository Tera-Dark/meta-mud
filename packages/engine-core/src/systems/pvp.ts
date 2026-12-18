import type { Id, SkillMoveDef, WorldBundle } from '../content/types';
import type { EffectContext } from '../engine/context';
import { type GameEvent, applyEvent, requirePlayer, requireRoom } from '../engine/events';
import type {
  CombatExchangeStep,
  GameState,
  PvpActionInput,
  PvpBattleState,
  PvpFighterSnapshot,
} from '../state/types';
import {
  FALLBACK_MOVE,
  formatMoveText,
  pickRandomMove,
  readCombatResource,
  resolveStrike,
} from './combat';
import { isSameVisibleInstance } from './dungeon';
import { stopIdleActivity } from './idle';
import { enterAfterlife } from './lifecycle';
import {
  grantSkillXp,
  resolveActiveCombatSkill,
  resolveSkillTier,
} from './skills';
import {
  checkActionBlockedByStatus,
  computeStatusDamageMultiplier,
  computeStatusReflectRatio,
} from './status';

function buildFighterSnapshot(
  bundle: WorldBundle,
  state: GameState,
  playerId: Id,
): PvpFighterSnapshot {
  const player = requirePlayer(state, playerId);
  const res = readCombatResource(bundle, playerId, { state });
  const activeSkill = resolveActiveCombatSkill(bundle, player);
  return {
    playerId,
    name: player.name,
    ...(player.profile?.identity ? { title: player.profile.identity } : {}),
    weaponType: activeSkill.weaponType,
    weaponName: activeSkill.weaponName,
    ...(activeSkill.skill?.name ? { skillName: activeSkill.skill.name } : {}),
    hp: res.hp,
    maxHp: res.maxHp,
    energy: res.energy,
    maxEnergy: res.maxEnergy,
    attack: res.attack,
    defense: res.defense,
    dodge: res.dodge,
    critChance: res.critChance,
    defending: false,
    cooldowns: {},
  };
}

function appendPvpLog(
  battle: PvpBattleState,
  turn: number,
  text: string,
  style: 'normal' | 'important' | 'system' | 'error' = 'normal',
): void {
  battle.log.push({ turn, text, style });
  if (battle.log.length > 60) {
    battle.log.splice(0, battle.log.length - 60);
  }
}

export function createPvpChallenge(
  ctx: EffectContext,
  targetPlayerId: Id,
  mode: 'spar' | 'real' = 'spar',
): string | undefined {
  const challenger = requirePlayer(ctx.state, ctx.playerId);
  if (!ctx.bundle.manifest.combat) {
    return '当前世界未启用较量系统。';
  }
  if (!targetPlayerId || targetPlayerId === ctx.playerId) {
    return '无法向自己发起切磋。';
  }
  const defender = Object.hasOwn(ctx.state.players, targetPlayerId)
    ? ctx.state.players[targetPlayerId]
    : undefined;
  if (!defender) {
    return '对方当前不在线。';
  }
  if (
    challenger.room !== defender.room ||
    !isSameVisibleInstance(challenger, defender)
  ) {
    return '对方不在当前地点，无法邀战。';
  }
  if (challenger.combat?.outcome === 'ongoing' || challenger.activePvpBattleId) {
    return '你当前正处于战斗之中，无法另行邀战。';
  }
  if (defender.combat?.outcome === 'ongoing' || defender.activePvpBattleId) {
    return `「${defender.name}」正在他人交手中，请稍后再试。`;
  }
  if (defender.afterlife?.active) {
    return `「${defender.name}」尚在往生境中，无法应战。`;
  }

  const blocked = checkActionBlockedByStatus(
    ctx.bundle,
    challenger,
    mode === 'real' ? 'combat_real' : 'combat_spar',
  );
  if (blocked) {
    return blocked;
  }

  const room = requireRoom(ctx.bundle, challenger.room);
  if (mode === 'real' && room.behaviors?.includes('safe_zone')) {
    return '此处乃安全清修之地，仅可点到为止切磋，禁止生死搏杀。';
  }

  const duplicatePending = Object.values(ctx.state.pvpBattles ?? {}).find(
    (b) =>
      b.status === 'pending' &&
      b.challengerId === ctx.playerId &&
      b.defenderId === targetPlayerId,
  );
  if (duplicatePending) {
    return `你已向「${defender.name}」发出过邀战，请耐心等待回应。`;
  }

  const battleId = `pvp_${ctx.playerId}_${targetPlayerId}_${ctx.state.world.tick}`;
  const modeLabel = mode === 'real' ? '生死对决' : '比武切磋';
  const battle: PvpBattleState = {
    battleId,
    roomId: challenger.room,
    mode,
    status: 'pending',
    challengerId: challenger.id,
    defenderId: defender.id,
    createdAtTick: ctx.state.world.tick,
    turn: 0,
    fighters: {
      [challenger.id]: buildFighterSnapshot(ctx.bundle, ctx.state, challenger.id),
      [defender.id]: buildFighterSnapshot(ctx.bundle, ctx.state, defender.id),
    },
    pendingActions: {},
    lastExchange: [],
    log: [{ turn: 0, text: `${challenger.name}向${defender.name}发起了${modeLabel}邀请！`, style: 'important' }],
    replay: [],
  };

  ctx.emit({ type: 'pvpBattleCreated', battle });
  ctx.emit({
    type: 'log',
    playerId: challenger.id,
    text: `你向「${defender.name}」发出了${modeLabel}邀请，等待对方应战。`,
    style: 'important',
  });
  ctx.emit({
    type: 'log',
    playerId: defender.id,
    text: `「${challenger.name}」向你发起了${modeLabel}邀请！`,
    style: 'important',
  });
  return undefined;
}

export function acceptPvpChallenge(
  ctx: EffectContext,
  battleId: Id,
): string | undefined {
  const defender = requirePlayer(ctx.state, ctx.playerId);
  const battle = ctx.state.pvpBattles?.[battleId];
  if (!battle || battle.status !== 'pending') {
    return '该切磋邀请已失效。';
  }
  if (battle.defenderId !== ctx.playerId) {
    return '只有受邀方才能应战。';
  }
  const challenger = Object.hasOwn(ctx.state.players, battle.challengerId)
    ? ctx.state.players[battle.challengerId]
    : undefined;
  if (
    !challenger ||
    challenger.room !== defender.room ||
    !isSameVisibleInstance(challenger, defender)
  ) {
    ctx.emit({ type: 'pvpBattleClosed', battleId });
    return '邀战方已离开当前地点，切磋取消。';
  }
  if (defender.combat?.outcome === 'ongoing' || defender.activePvpBattleId) {
    return '你此刻正在交战之中，无法另接新战。';
  }
  if (challenger.combat?.outcome === 'ongoing' || challenger.activePvpBattleId) {
    return '对方此刻正在交战中，无法开局。';
  }

  if (defender.activeIdle) {
    stopIdleActivity(ctx, 'combat');
  }
  if (challenger.activeIdle) {
    ctx.emit({
      type: 'idleStopped',
      playerId: challenger.id,
      activityId: challenger.activeIdle.activityId,
    });
  }

  const nextBattle: PvpBattleState = {
    ...structuredClone(battle),
    status: 'active',
    turn: 0,
    fighters: {
      [challenger.id]: buildFighterSnapshot(ctx.bundle, ctx.state, challenger.id),
      [defender.id]: buildFighterSnapshot(ctx.bundle, ctx.state, defender.id),
    },
    pendingActions: {},
    lastExchange: [],
  };
  const openMsg = `比试开始！${challenger.name}与${defender.name}抱拳对峙！`;
  appendPvpLog(nextBattle, 0, openMsg, 'important');

  ctx.emit({ type: 'pvpBattleUpdated', battle: nextBattle });
  ctx.emit({ type: 'log', playerId: challenger.id, text: openMsg, style: 'important' });
  ctx.emit({ type: 'log', playerId: defender.id, text: openMsg, style: 'important' });
  return undefined;
}

export function declinePvpChallenge(
  ctx: EffectContext,
  battleId: Id,
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const battle = ctx.state.pvpBattles?.[battleId];
  if (!battle || battle.status !== 'pending') {
    return '该切磋邀请已失效。';
  }
  if (battle.defenderId !== ctx.playerId && battle.challengerId !== ctx.playerId) {
    return '无权操作该切磋邀请。';
  }
  ctx.emit({ type: 'pvpBattleClosed', battleId });
  ctx.emit({
    type: 'log',
    playerId: battle.challengerId,
    text: `「${player.name}」婉拒了此次切磋邀请。`,
    style: 'system',
  });
  ctx.emit({
    type: 'log',
    playerId: player.id,
    text: '你婉拒了切磋邀请。',
    style: 'system',
  });
  return undefined;
}

export function submitPvpAction(
  ctx: EffectContext,
  input: PvpActionInput,
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const cfg = ctx.bundle.manifest.combat;
  if (!cfg) {
    return '当前世界未启用较量系统。';
  }
  const battleId = player.activePvpBattleId;
  const prevBattle = battleId ? ctx.state.pvpBattles?.[battleId] : undefined;
  if (!prevBattle || prevBattle.status !== 'active') {
    return '当前没有正在进行的双人较量。';
  }

  const opponentId =
    prevBattle.challengerId === ctx.playerId
      ? prevBattle.defenderId
      : prevBattle.challengerId;
  const battle = structuredClone(prevBattle);
  const myFighter = battle.fighters[ctx.playerId];
  if (!myFighter) {
    return '战局数据异常。';
  }

  if (input.action === 'flee') {
    const fleeTurn = battle.turn + 1;
    battle.turn = fleeTurn;
    battle.status = 'finished';
    battle.winnerId = opponentId;
    const oppName = battle.fighters[opponentId]?.name ?? opponentId;
    battle.outcomeText = `${myFighter.name}抱拳认负退让，${oppName}赢得本场较量！`;
    appendPvpLog(battle, fleeTurn, battle.outcomeText, 'important');
    ctx.emit({ type: 'pvpBattleUpdated', battle });
    ctx.emit({ type: 'log', playerId: ctx.playerId, text: battle.outcomeText, style: 'system' });
    if (Object.hasOwn(ctx.state.players, opponentId)) {
      ctx.emit({ type: 'log', playerId: opponentId, text: battle.outcomeText, style: 'important' });
    }
    return undefined;
  }

  if (prevBattle.pendingActions[ctx.playerId]) {
    return '你本回合已递出招式，请静候对手出招。';
  }

  if (input.action === 'skill') {
    const activeSkill = resolveActiveCombatSkill(ctx.bundle, player);
    const move = activeSkill.skill?.moves.find(
      (m) => m.id === input.moveId && m.type === 'active',
    );
    if (!activeSkill.skill || !move) {
      return '当前没有可用的主动绝招。';
    }
    if (activeSkill.level < move.minLevel) {
      return `需将该门技艺修习至第 ${move.minLevel} 重方能施展。`;
    }
    if ((myFighter.cooldowns[move.id] ?? 0) > 0) {
      return `「${move.name}」尚需调息 ${myFighter.cooldowns[move.id]} 回合。`;
    }
    const cost = move.cost ?? 0;
    if (cfg.energyStat && cost > 0 && myFighter.energy < cost) {
      return '当前资源不足，无法施展此招。';
    }
  }

  battle.pendingActions[ctx.playerId] = {
    action: input.action,
    ...(input.moveId ? { moveId: input.moveId } : {}),
  };

  if (!battle.pendingActions[opponentId]) {
    ctx.emit({ type: 'pvpBattleUpdated', battle });
    return undefined;
  }

  // 双方均已出招，权威同步结算本回合
  const nextTurn = battle.turn + 1;
  battle.turn = nextTurn;
  battle.lastExchange = [];
  const turnActions = structuredClone(battle.pendingActions);
  battle.pendingActions = {};

  for (const fid of [battle.challengerId, battle.defenderId]) {
    const f = battle.fighters[fid]!;
    f.defending = false;
    const nextCd: Record<Id, number> = {};
    for (const [mId, cd] of Object.entries(f.cooldowns)) {
      if (cd > 1) nextCd[mId] = cd - 1;
    }
    f.cooldowns = nextCd;
    if (turnActions[fid]?.action === 'defend') {
      f.defending = true;
    }
  }

  const fA = battle.fighters[battle.challengerId]!;
  const fB = battle.fighters[battle.defenderId]!;
  const order =
    fB.dodge > fA.dodge
      ? [battle.defenderId, battle.challengerId]
      : [battle.challengerId, battle.defenderId];

  const minHp = battle.mode === 'spar' ? 1 : 0;

  for (const actorId of order) {
    if (battle.status !== 'active') {
      break;
    }
    const defenderId =
      actorId === battle.challengerId ? battle.defenderId : battle.challengerId;
    const actor = battle.fighters[actorId]!;
    const target = battle.fighters[defenderId]!;
    const act = turnActions[actorId]!;
    const actorPlayer = Object.hasOwn(ctx.state.players, actorId)
      ? ctx.state.players[actorId]!
      : undefined;
    const targetPlayer = Object.hasOwn(ctx.state.players, defenderId)
      ? ctx.state.players[defenderId]!
      : undefined;
    const actorSkill = actorPlayer
      ? resolveActiveCombatSkill(ctx.bundle, actorPlayer)
      : { skill: undefined, level: 1, weaponType: actor.weaponType, weaponName: actor.weaponName };

    if (act.action === 'defend') {
      const regen = cfg.energyStat && actor.maxEnergy > 0
        ? Math.max(1, Math.round(actor.maxEnergy * 0.1))
        : 0;
      actor.energy = Math.min(actor.maxEnergy, actor.energy + regen);
      if (cfg.energyStat && actorPlayer) {
        ctx.emit({
          type: 'statSet',
          playerId: actorId,
          stat: cfg.energyStat,
          value: actor.energy,
        });
      }
      const defText = `${actor.name}沉肩守御，屏息蓄势（恢复 ${regen} 点精力）。`;
      const step: CombatExchangeStep = {
        side: actorId === battle.challengerId ? 'player' : 'enemy',
        actorName: actor.name,
        moveName: '沉身守御',
        weaponType: actor.weaponType,
        weaponName: actor.weaponName,
        anim: 'guard',
        hit: false,
        crit: false,
        dodged: false,
        damage: 0,
        healed: 0,
        text: defText,
      };
      battle.lastExchange.push(step);
      appendPvpLog(battle, nextTurn, defText, 'system');
      continue;
    }

    let chosenMove: SkillMoveDef | undefined;
    if (act.action === 'skill' && actorSkill.skill && act.moveId) {
      chosenMove = actorSkill.skill.moves.find(
        (m) => m.id === act.moveId && m.type === 'active',
      );
      if (chosenMove) {
        const cost = chosenMove.cost ?? 0;
        if (cost > 0) {
          actor.energy = Math.max(0, actor.energy - cost);
          if (cfg.energyStat && actorPlayer) {
            ctx.emit({
              type: 'statSet',
              playerId: actorId,
              stat: cfg.energyStat,
              value: actor.energy,
            });
          }
        }
        if ((chosenMove.cooldown ?? 0) > 0) {
          actor.cooldowns[chosenMove.id] = chosenMove.cooldown!;
        }
      }
    }
    if (!chosenMove) {
      chosenMove = pickRandomMove(
        actorSkill.skill?.moves ?? [FALLBACK_MOVE],
        actorSkill.level,
        ctx,
      );
    }

    let healed = 0;
    if (chosenMove.healRatio && chosenMove.healRatio > 0) {
      healed = Math.max(1, Math.round(actor.maxHp * chosenMove.healRatio));
      actor.hp = Math.min(actor.maxHp, actor.hp + healed);
      if (actorPlayer) {
        ctx.emit({
          type: 'statSet',
          playerId: actorId,
          stat: cfg.hpStat,
          value: actor.hp,
        });
      }
    }

    const tierBonus =
      resolveSkillTier(ctx.bundle, actorSkill.level).current.powerBonus ?? 0;
    const lvlBonus =
      Math.min(0.8, (actorSkill.level - 1) * 0.015) + tierBonus;

    let dmg = 0;
    let strike = { hit: false, dodged: false, crit: false, damage: 0 };
    if (chosenMove.power > 0) {
      strike = resolveStrike(
        actor.attack,
        target.defense,
        actor.dodge,
        target.dodge,
        chosenMove,
        target.defending,
        lvlBonus,
        actor.critChance,
        ctx,
      );
      dmg = strike.hit ? strike.damage : 0;
      if (dmg > 0) {
        if (actorPlayer) {
          dmg = Math.max(
            0,
            Math.round(dmg * computeStatusDamageMultiplier(ctx.bundle, actorPlayer, 'attacker')),
          );
        }
        if (targetPlayer) {
          dmg = Math.max(
            0,
            Math.round(dmg * computeStatusDamageMultiplier(ctx.bundle, targetPlayer, 'defender')),
          );
        }
        if (ctx.modifyDamage) {
          dmg = ctx.modifyDamage({
            attackerSide: actorId === battle.challengerId ? 'player' : 'enemy',
            attackerId: actorId,
            defenderId,
            moveId: chosenMove.id,
            moveName: chosenMove.name,
            baseDamage: strike.damage,
            damage: dmg,
            isCrit: strike.crit,
            isDefending: target.defending,
          });
        }
      }
    }

    const rawTargetNext = target.hp - dmg;
    const sparFinished = battle.mode === 'spar' && rawTargetNext <= 1;
    target.hp = sparFinished ? 1 : Math.max(minHp, rawTargetNext);
    if (targetPlayer && dmg > 0) {
      ctx.emit({
        type: 'statSet',
        playerId: defenderId,
        stat: cfg.hpStat,
        value: target.hp,
      });
    }

    const moveDesc = formatMoveText(chosenMove.text, {
      attacker: actor.name,
      defender: target.name,
      weapon: actor.weaponName,
      move: chosenMove.name,
      damage: dmg,
    });
    const stepText = strike.dodged
      ? `${moveDesc} 然而${target.name}身法一晃闪过此招！`
      : chosenMove.power > 0
        ? `${moveDesc}${strike.crit ? '（会心一击！）' : ''}造成 ${dmg} 点伤害。`
        : moveDesc;

    battle.lastExchange.push({
      side: actorId === battle.challengerId ? 'player' : 'enemy',
      actorName: actor.name,
      moveName: chosenMove.name,
      weaponType: actor.weaponType,
      weaponName: actor.weaponName,
      anim: chosenMove.anim,
      hit: strike.hit,
      crit: strike.crit,
      dodged: strike.dodged,
      damage: dmg,
      healed,
      text: stepText,
    });
    appendPvpLog(battle, nextTurn, stepText, strike.crit ? 'important' : 'normal');

    // 受击护体反震
    if (dmg > 0 && targetPlayer) {
      const reflectRatio = computeStatusReflectRatio(ctx.bundle, targetPlayer);
      if (reflectRatio > 0) {
        const reflectDmg = Math.max(1, Math.round(dmg * reflectRatio));
        const rawRefNext = actor.hp - reflectDmg;
        const refSparLost = battle.mode === 'spar' && rawRefNext <= 1;
        actor.hp = refSparLost ? 1 : Math.max(minHp, rawRefNext);
        if (actorPlayer) {
          ctx.emit({
            type: 'statSet',
            playerId: actorId,
            stat: cfg.hpStat,
            value: actor.hp,
          });
        }
        appendPvpLog(
          battle,
          nextTurn,
          `${target.name}护体反震生效，${actor.name}受到 ${reflectDmg} 点反震伤害！`,
          'important',
        );
        if (actor.hp <= minHp && (battle.mode === 'real' || refSparLost)) {
          battle.status = 'finished';
          battle.winnerId = defenderId;
        }
      }
    }

    if (battle.status === 'active' && (target.hp <= 0 || sparFinished)) {
      battle.status = 'finished';
      battle.winnerId = actorId;
    }
  }

  battle.replay.push({
    turn: nextTurn,
    actions: turnActions,
    steps: structuredClone(battle.lastExchange),
    hpAfter: {
      [battle.challengerId]: fA.hp,
      [battle.defenderId]: fB.hp,
    },
  });

  if (battle.status === 'finished' && battle.winnerId) {
    const loserId =
      battle.winnerId === battle.challengerId ? battle.defenderId : battle.challengerId;
    const winnerName = battle.fighters[battle.winnerId]?.name ?? battle.winnerId;
    const loserName = battle.fighters[loserId]?.name ?? loserId;
    battle.outcomeText =
      battle.mode === 'spar'
        ? `切磋分出高下！「${winnerName}」技高一筹，击败了「${loserName}」！`
        : `生死较量落幕！「${winnerName}」胜出！`;
    appendPvpLog(battle, nextTurn, battle.outcomeText, 'important');

    const winnerPlayer = Object.hasOwn(ctx.state.players, battle.winnerId)
      ? ctx.state.players[battle.winnerId]
      : undefined;
    if (winnerPlayer) {
      const wSkill = resolveActiveCombatSkill(ctx.bundle, winnerPlayer);
      if (wSkill.skill) {
        grantSkillXp(ctx.bundle, winnerPlayer, wSkill.skill.id, 15, ctx.emit);
      }
    }
    for (const pid of [battle.challengerId, battle.defenderId]) {
      if (Object.hasOwn(ctx.state.players, pid)) {
        ctx.emit({ type: 'log', playerId: pid, text: battle.outcomeText, style: 'important' });
      }
    }

    if (
      battle.mode === 'real' &&
      ctx.bundle.manifest.lifecycle?.afterlife &&
      Object.hasOwn(ctx.state.players, loserId)
    ) {
      const loserCtx: EffectContext = { ...ctx, playerId: loserId };
      enterAfterlife(loserCtx, `在与「${winnerName}」对决中力竭陨落`, winnerName);
    }
  }

  ctx.emit({ type: 'pvpBattleUpdated', battle });
  return undefined;
}

export function closePvpBattle(ctx: EffectContext): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const battleId = player.activePvpBattleId;
  if (!battleId) {
    return '当前没有可退场的比斗记录。';
  }
  const battle = ctx.state.pvpBattles?.[battleId];
  if (battle && battle.status === 'active') {
    return '比斗尚未结束，可选择「认负退让」结束本场。';
  }
  ctx.emit({ type: 'pvpBattleClosed', battleId, playerId: ctx.playerId });
  return undefined;
}

/**
 * 玩家下线/卸载时自动清理其未完成的 PVP 邀战与活跃战局，避免卡死对手。
 */
export function cleanupPlayerPvpOnDetach(
  state: GameState,
  bundle: WorldBundle,
  leavingPlayerId: Id,
): GameEvent[] {
  const events: GameEvent[] = [];
  const battles = Object.values(state.pvpBattles ?? {});
  for (const battle of battles) {
    if (battle.challengerId !== leavingPlayerId && battle.defenderId !== leavingPlayerId) {
      continue;
    }
    const peerId =
      battle.challengerId === leavingPlayerId ? battle.defenderId : battle.challengerId;
    if (battle.status === 'pending') {
      const ev: GameEvent = { type: 'pvpBattleClosed', battleId: battle.battleId };
      applyEvent(state, bundle, ev);
      events.push(ev);
    } else if (battle.status === 'active') {
      const nextBattle = structuredClone(battle);
      nextBattle.status = 'finished';
      nextBattle.winnerId = peerId;
      const leavingName = battle.fighters[leavingPlayerId]?.name ?? leavingPlayerId;
      nextBattle.outcomeText = `「${leavingName}」暂别江湖，本场切磋提前结束。`;
      appendPvpLog(nextBattle, nextBattle.turn, nextBattle.outcomeText, 'system');
      const updEv: GameEvent = { type: 'pvpBattleUpdated', battle: nextBattle };
      applyEvent(state, bundle, updEv);
      events.push(updEv);

      if (Object.hasOwn(state.players, peerId)) {
        const logEv: GameEvent = {
          type: 'log',
          playerId: peerId,
          text: nextBattle.outcomeText,
          style: 'system',
        };
        applyEvent(state, bundle, logEv);
        events.push(logEv);
      }
      const closeSelfEv: GameEvent = {
        type: 'pvpBattleClosed',
        battleId: battle.battleId,
        playerId: leavingPlayerId,
      };
      applyEvent(state, bundle, closeSelfEv);
      events.push(closeSelfEv);
    } else {
      const closeSelfEv: GameEvent = {
        type: 'pvpBattleClosed',
        battleId: battle.battleId,
        playerId: leavingPlayerId,
      };
      applyEvent(state, bundle, closeSelfEv);
      events.push(closeSelfEv);
    }
  }
  return events;
}
