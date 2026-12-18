import type { Id, SkillMoveDef, WorldBundle } from '../content/types';
import type { CommandContext, EffectContext } from '../engine/context';
import { requireItemDef, requirePlayer, requireRoom } from '../engine/events';
import { nextRandom } from '../rng';
import type {
  CombatExchangeStep,
  CombatLogEntry,
  CombatState,
} from '../state/types';
import { countItem } from './inventory';
import { checkAndCompleteActiveDungeon } from './dungeon';
import { stopIdleActivity } from './idle';
import { enterAfterlife } from './lifecycle';
import { getRoomVisibleNpcs } from './npcs';
import {
  grantSkillXp,
  resolveActiveCombatSkill,
  resolveSkillTier,
} from './skills';
import { getStat, getStatMax } from './stats';
import {
  checkActionBlockedByStatus,
  computeStatusDamageMultiplier,
  computeStatusReflectRatio,
} from './status';

export const FALLBACK_MOVE: SkillMoveDef = {
  id: 'basic_strike',
  name: '顺势一击',
  minLevel: 1,
  type: 'attack',
  power: 1,
  anim: 'palm',
  text: '{attacker}纵身上步，一招「{move}」攻向{defender}！',
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function formatMoveText(
  template: string,
  vars: {
    attacker: string;
    defender: string;
    weapon: string;
    move: string;
    damage: number;
  },
): string {
  return template
    .replaceAll('{attacker}', vars.attacker)
    .replaceAll('{defender}', vars.defender)
    .replaceAll('{weapon}', vars.weapon)
    .replaceAll('{move}', vars.move)
    .replaceAll('{damage}', String(vars.damage));
}

export function pickRandomMove(
  moves: readonly SkillMoveDef[],
  level: number,
  ctx: EffectContext,
): SkillMoveDef {
  const candidates = moves.filter(
    (m) => m.type === 'attack' && level >= m.minLevel,
  );
  const pool = candidates.length > 0 ? candidates : moves;
  if (pool.length === 0) {
    return FALLBACK_MOVE;
  }
  const idx = Math.floor(nextRandom(ctx.rng) * pool.length);
  return pool[Math.min(pool.length - 1, idx)] ?? FALLBACK_MOVE;
}

function pickEnemyMove(
  moves: readonly SkillMoveDef[],
  ctx: EffectContext,
): SkillMoveDef {
  const candidates = moves.filter((m) => 99 >= m.minLevel);
  const pool = candidates.length > 0 ? candidates : moves;
  if (pool.length === 0) {
    return FALLBACK_MOVE;
  }
  const idx = Math.floor(nextRandom(ctx.rng) * pool.length);
  return pool[Math.min(pool.length - 1, idx)] ?? FALLBACK_MOVE;
}

export function readCombatResource(
  bundle: WorldBundle,
  playerId: Id,
  ctx: { state: EffectContext['state'] },
): {
  hpStat: Id;
  hp: number;
  maxHp: number;
  energyStat?: Id;
  energy: number;
  maxEnergy: number;
  attack: number;
  defense: number;
  dodge: number;
  critChance: number;
} {
  const cfg = bundle.manifest.combat!;
  const player = requirePlayer(ctx.state, playerId);
  const hp = Math.floor(Math.max(0, getStat(bundle, player, cfg.hpStat)));
  const maxHp = Math.floor(Math.max(1, getStatMax(bundle, player, cfg.hpStat)));
  const energy = cfg.energyStat
    ? Math.floor(Math.max(0, getStat(bundle, player, cfg.energyStat)))
    : 0;
  const maxEnergy = cfg.energyStat
    ? Math.floor(Math.max(0, getStatMax(bundle, player, cfg.energyStat)))
    : 0;
  const attack = getStat(bundle, player, cfg.attackStat);
  const defense = cfg.defenseStat ? getStat(bundle, player, cfg.defenseStat) : 0;
  const dodge = cfg.dodgeStat ? getStat(bundle, player, cfg.dodgeStat) : 0;
  const critChance = cfg.critStat
    ? clamp(getStat(bundle, player, cfg.critStat) / 100, 0.04, 0.95)
    : 0.14;
  return {
    hpStat: cfg.hpStat,
    hp,
    maxHp,
    ...(cfg.energyStat !== undefined ? { energyStat: cfg.energyStat } : {}),
    energy,
    maxEnergy,
    attack,
    defense,
    dodge,
    critChance,
  };
}

export function resolveStrike(
  attackerAtk: number,
  defenderDef: number,
  attackerDodge: number,
  defenderDodge: number,
  move: SkillMoveDef,
  defending: boolean,
  levelBonus: number,
  critChance: number,
  ctx: EffectContext,
): { hit: boolean; dodged: boolean; crit: boolean; damage: number } {
  const dodgeChance = clamp(
    (defenderDodge - attackerDodge) * 0.015 + 0.08 - (move.hitBonus ?? 0),
    0.04,
    defending ? 0.52 : 0.4,
  );
  if (nextRandom(ctx.rng) < dodgeChance) {
    return { hit: false, dodged: true, crit: false, damage: 0 };
  }

  const crit = nextRandom(ctx.rng) < critChance;
  const variance = 0.9 + nextRandom(ctx.rng) * 0.2;
  const effectiveDef = defending ? defenderDef * 1.6 + 6 : defenderDef;
  const raw =
    Math.max(3, attackerAtk * (1 + levelBonus) * move.power - effectiveDef * 0.45) *
    (crit ? 1.45 : 1) *
    variance;
  const damage = Math.max(1, Math.round(raw * (defending ? 0.55 : 1)));
  return { hit: true, dodged: false, crit, damage };
}

function appendCombatLog(
  combat: CombatState,
  turn: number,
  text: string,
  style: CombatLogEntry['style'] = 'normal',
): void {
  combat.log.push({ turn, text, style });
  if (combat.log.length > 60) {
    combat.log.splice(0, combat.log.length - 60);
  }
}

export function beginCombatSession(
  ctx: EffectContext,
  npcId: Id,
  mode: 'spar' | 'real',
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const cfg = ctx.bundle.manifest.combat;
  if (!cfg) {
    return '当前世界未启用战斗系统。';
  }
  if (player.combat && player.combat.outcome === 'ongoing') {
    return '你正在另一场较量中。';
  }

  const statusBlock = checkActionBlockedByStatus(
    ctx.bundle,
    player,
    mode === 'real' ? 'combat_real' : 'combat_spar',
  );
  if (statusBlock) {
    return statusBlock;
  }

  const room = requireRoom(ctx.bundle, player.room);
  if (mode === 'real' && room.behaviors?.includes('safe_zone')) {
    return '此处乃安全清修之地，仅可点到为止切磋，禁止生死搏杀。';
  }

  const npc = getRoomVisibleNpcs(
    ctx.bundle,
    ctx.state,
    player.room,
    ctx.check,
  ).find((n) => n.id === npcId);
  if (!npc) {
    return '这里没有这个对手。';
  }
  if (!npc.combat) {
    return `${npc.name}并不愿与人动手较量。`;
  }
  if (mode === 'spar' && npc.combat.sparAllowed === false) {
    return `${npc.name}不接受点到为止的切磋。`;
  }

  if (player.activeIdle) {
    stopIdleActivity(ctx, 'combat');
  }

  const enemyWeaponType =
    npc.combat.weaponType ?? cfg.defaultWeaponType ?? 'unarmed';
  const enemyWeaponName = npc.combat.weaponName ?? '空手';
  const enemyMaxEnergy = npc.combat.energy ?? 80;
  const titleText = mode === 'spar' ? '抱拳切磋' : '拔招相向';
  const initText = `你与${npc.name}${titleText}！`;

  const combat: CombatState = {
    npcId: npc.id,
    enemyName: npc.name,
    ...(npc.title !== undefined ? { enemyTitle: npc.title } : {}),
    enemyWeaponType,
    enemyWeaponName,
    ...(npc.combat.skillName !== undefined
      ? { enemySkillName: npc.combat.skillName }
      : {}),
    enemyHp: npc.combat.hp,
    enemyMaxHp: npc.combat.hp,
    enemyEnergy: enemyMaxEnergy,
    enemyMaxEnergy,
    enemyAttack: npc.combat.attack,
    enemyDefense: npc.combat.defense ?? 0,
    enemyDodge: npc.combat.dodge ?? 2,
    mode,
    turn: 0,
    cooldowns: {},
    playerDefending: false,
    playerCharge: null,
    enemyCharge: null,
    outcome: 'ongoing',
    lastExchange: [],
    log: [{ turn: 0, text: initText, style: 'important' }],
  };

  ctx.emit({ type: 'combatStarted', playerId: ctx.playerId, combat });
  ctx.emit({
    type: 'log',
    playerId: ctx.playerId,
    text: initText,
    style: 'important',
  });
  return undefined;
}

export function executeCombatTurn(
  ctx: CommandContext,
  action: 'attack' | 'skill' | 'defend' | 'item' | 'flee',
  opt?: { moveId?: Id; itemId?: Id },
): string | undefined {
  const player = requirePlayer(ctx.state, ctx.playerId);
  const cfg = ctx.bundle.manifest.combat;
  if (!cfg) {
    return '当前世界未启用战斗系统。';
  }
  const prevCombat = player.combat;
  if (!prevCombat || prevCombat.outcome !== 'ongoing') {
    return '当前没有正在进行的比斗。';
  }

  const npc = ctx.bundle.npcs[prevCombat.npcId];
  const npcCombat = npc?.combat;
  if (!npc || !npcCombat) {
    return '对手已离开，战局无法继续。';
  }

  const combat = structuredClone(prevCombat);
  const nextTurn = combat.turn + 1;
  combat.turn = nextTurn;
  combat.lastExchange = [];
  combat.playerDefending = false;

  const res = readCombatResource(ctx.bundle, ctx.playerId, ctx);
  const activeSkill = resolveActiveCombatSkill(ctx.bundle, player);
  const skillTierBonus = resolveSkillTier(ctx.bundle, activeSkill.level).current
    .powerBonus ?? 0;
  const levelBonus =
    Math.min(0.8, (activeSkill.level - 1) * 0.015) + skillTierBonus;

  // 回合冷却衰减
  const nextCooldowns: Record<Id, number> = {};
  for (const [mId, cd] of Object.entries(combat.cooldowns)) {
    if (cd > 1) {
      nextCooldowns[mId] = cd - 1;
    }
  }
  combat.cooldowns = nextCooldowns;

  // 1. 玩家行动
  let playerHpAfter = res.hp;
  let playerEnergyAfter = res.energy;
  let enemyStaggered = false;

  if (action === 'flee') {
    const fleeRoll = combat.mode === 'spar' ? 0 : nextRandom(ctx.rng);
    const fleeChance = clamp(0.65 + (res.dodge - combat.enemyDodge) * 0.02, 0.35, 0.95);
    if (fleeRoll < fleeChance) {
      const msg =
        combat.mode === 'spar'
          ? `你拱手收招，与${combat.enemyName}罢手言和。`
          : `你虚晃一招，纵身跃出${combat.enemyName}的攻势范围。`;
      combat.outcome = 'fled';
      appendCombatLog(combat, nextTurn, msg, 'system');
      ctx.emit({ type: 'combatUpdated', playerId: ctx.playerId, combat });
      ctx.emit({ type: 'log', playerId: ctx.playerId, text: msg, style: 'system' });
      return undefined;
    }
    const failMsg = `你试图撤步抽身，却被${combat.enemyName}抢攻封住退路！`;
    combat.lastExchange.push({
      side: 'player',
      actorName: player.name,
      moveName: '抽身撤退',
      weaponType: activeSkill.weaponType,
      weaponName: activeSkill.weaponName,
      anim: 'dodge',
      hit: false,
      crit: false,
      dodged: false,
      damage: 0,
      healed: 0,
      text: failMsg,
    });
    appendCombatLog(combat, nextTurn, failMsg, 'normal');
  } else if (action === 'defend') {
    combat.playerDefending = true;
    let canceledChargeName = '';
    if (combat.playerCharge) {
      canceledChargeName = combat.playerCharge.moveName;
      combat.playerCharge = null;
    }
    const recover = res.energyStat
      ? Math.max(6, Math.round(res.maxEnergy * 0.12))
      : 0;
    if (res.energyStat && recover > 0) {
      playerEnergyAfter = Math.min(res.maxEnergy, res.energy + recover);
      ctx.emit({
        type: 'statSet',
        playerId: ctx.playerId,
        stat: res.energyStat,
        value: playerEnergyAfter,
      });
    }
    const energyStatName = res.energyStat
      ? (ctx.bundle.manifest.stats.find((s) => s.id === res.energyStat)?.name ??
        res.energyStat)
      : '能量';
    const cancelPrefix = canceledChargeName
      ? `散去「${canceledChargeName}」蓄力，`
      : '';
    const defendText =
      recover > 0
        ? `${player.name}${cancelPrefix}收势立桩凝神调息（格挡减伤，回复${energyStatName} +${recover}）。`
        : `${player.name}${cancelPrefix}稳住下盘架招守御！`;
    combat.lastExchange.push({
      side: 'player',
      actorName: player.name,
      moveName: '守御调息',
      weaponType: activeSkill.weaponType,
      weaponName: activeSkill.weaponName,
      anim: 'guard',
      hit: false,
      crit: false,
      dodged: false,
      damage: 0,
      healed: recover,
      text: defendText,
    });
    appendCombatLog(combat, nextTurn, defendText, 'system');
  } else if (action === 'item') {
    const itemId = opt?.itemId;
    if (!itemId || countItem(player.inventory, itemId) < 1) {
      return '行囊里没有足够的该物品。';
    }
    const itemDef = requireItemDef(ctx.bundle, itemId);
    if (!itemDef.use || itemDef.use.length === 0) {
      return `${itemDef.name}无法在战斗中使用。`;
    }
    if (itemDef.consumable) {
      ctx.emit({
        type: 'itemRemoved',
        playerId: ctx.playerId,
        item: itemDef.id,
        count: 1,
      });
    }
    ctx.run(itemDef.use);
    const refreshed = readCombatResource(ctx.bundle, ctx.playerId, ctx);
    const healed = Math.max(0, refreshed.hp - res.hp);
    playerHpAfter = refreshed.hp;
    playerEnergyAfter = refreshed.energy;
    const itemText = `${player.name}趁隙服下「${itemDef.name}」${healed > 0 ? `（恢复 ${healed}）` : ''}。`;
    combat.lastExchange.push({
      side: 'player',
      actorName: player.name,
      moveName: `使用 ${itemDef.name}`,
      weaponType: activeSkill.weaponType,
      weaponName: activeSkill.weaponName,
      anim: 'heal',
      hit: false,
      crit: false,
      dodged: false,
      damage: 0,
      healed,
      text: itemText,
    });
    appendCombatLog(combat, nextTurn, itemText, 'important');
  } else {
    let chosenMove: SkillMoveDef | undefined;
    let isChargingWait = false;

    if (combat.playerCharge) {
      combat.playerCharge.turnsLeft -= 1;
      const chargedDef = activeSkill.skill?.moves.find(
        (m) => m.id === combat.playerCharge!.moveId,
      );
      if (combat.playerCharge.turnsLeft <= 0) {
        chosenMove = chargedDef ?? FALLBACK_MOVE;
        if ((chosenMove.cooldown ?? 0) > 0) {
          combat.cooldowns[chosenMove.id] = chosenMove.cooldown!;
        }
        combat.playerCharge = null;
      } else {
        isChargingWait = true;
        const chargeStepText = `${player.name}屏气凝神，继续为「${combat.playerCharge.moveName}」蓄势！`;
        combat.lastExchange.push({
          side: 'player',
          actorName: player.name,
          moveName: combat.playerCharge.moveName,
          weaponType: activeSkill.weaponType,
          weaponName: activeSkill.weaponName,
          anim: 'charge',
          hit: false,
          crit: false,
          dodged: false,
          damage: 0,
          healed: 0,
          text: chargeStepText,
          charging: true,
        });
        appendCombatLog(combat, nextTurn, chargeStepText, 'system');
      }
    } else if (action === 'skill') {
      const moveId = opt?.moveId;
      if (!activeSkill.skill || !moveId) {
        return '当前没有可用的主动绝招。';
      }
      const found = activeSkill.skill.moves.find(
        (m) => m.id === moveId && m.type === 'active',
      );
      if (!found) {
        return '未找到对应招式。';
      }
      if (activeSkill.level < found.minLevel) {
        return `需要将「${activeSkill.skill.name}」修习至第 ${found.minLevel} 重方能施展。`;
      }
      if ((combat.cooldowns[found.id] ?? 0) > 0) {
        return `「${found.name}」尚需调息 ${combat.cooldowns[found.id]} 回合。`;
      }
      const cost = found.cost ?? 0;
      if (res.energyStat && cost > 0 && res.energy < cost) {
        return '当前资源不足，无法施展此招。';
      }
      if (res.energyStat && cost > 0) {
        playerEnergyAfter = res.energy - cost;
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: res.energyStat,
          value: playerEnergyAfter,
        });
      }

      if ((found.chargeTurns ?? 0) > 0) {
        isChargingWait = true;
        const threshold =
          found.interruptThreshold ?? Math.max(12, Math.round(res.maxHp * 0.2));
        combat.playerCharge = {
          moveId: found.id,
          moveName: found.name,
          anim: found.anim,
          turnsLeft: found.chargeTurns!,
          totalTurns: found.chargeTurns!,
          interruptThreshold: threshold,
          damageTaken: 0,
        };
        const beginChargeText = `${player.name}沉肩聚势，开始蓄力绝招「${found.name}」（需顶住 ${threshold} 点破招伤害）！`;
        combat.lastExchange.push({
          side: 'player',
          actorName: player.name,
          moveName: found.name,
          weaponType: activeSkill.weaponType,
          weaponName: activeSkill.weaponName,
          anim: 'charge',
          hit: false,
          crit: false,
          dodged: false,
          damage: 0,
          healed: 0,
          text: beginChargeText,
          charging: true,
        });
        appendCombatLog(combat, nextTurn, beginChargeText, 'important');
      } else {
        if ((found.cooldown ?? 0) > 0) {
          combat.cooldowns[found.id] = found.cooldown!;
        }
        chosenMove = found;
      }
    } else {
      const skillMoves = activeSkill.skill?.moves ?? [FALLBACK_MOVE];
      chosenMove = pickRandomMove(skillMoves, activeSkill.level, ctx);
    }

    if (!isChargingWait && chosenMove) {
      let healed = 0;
      if (chosenMove.healRatio && chosenMove.healRatio > 0) {
        healed = Math.max(1, Math.round(res.maxHp * chosenMove.healRatio));
        playerHpAfter = Math.min(res.maxHp, res.hp + healed);
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: res.hpStat,
          value: playerHpAfter,
        });
      }
      if (chosenMove.effects && chosenMove.effects.length > 0) {
        ctx.run(chosenMove.effects);
      }

      if (chosenMove.power > 0) {
        const strike = resolveStrike(
          res.attack,
          combat.enemyDefense,
          res.dodge,
          combat.enemyDodge,
          chosenMove,
          false,
          levelBonus,
          res.critChance,
          ctx,
        );
        const minEnemyHp = combat.mode === 'spar' ? 1 : 0;
        let baseDmg = strike.hit ? strike.damage : 0;
        if (baseDmg > 0) {
          const outMul = computeStatusDamageMultiplier(
            ctx.bundle,
            player,
            'attacker',
          );
          if (outMul !== 1) {
            baseDmg = Math.max(0, Math.round(baseDmg * outMul));
          }
          if (ctx.modifyDamage) {
            baseDmg = ctx.modifyDamage({
              attackerSide: 'player',
              attackerId: player.id,
              defenderId: combat.npcId,
              moveId: chosenMove.id,
              moveName: chosenMove.name,
              baseDamage: strike.damage,
              damage: baseDmg,
              isCrit: strike.crit,
              isDefending: false,
            });
          }
        }
        let dmg = baseDmg;
        let brokeEnemyCharge = false;
        let brokenEnemyMoveName = '';
        let interruptBonusDmg = 0;

        if (baseDmg > 0 && combat.enemyCharge) {
          const breakPower = Math.max(
            1,
            Math.round(baseDmg * (chosenMove.interruptBonus ?? 1)),
          );
          combat.enemyCharge.damageTaken += breakPower;
          if (
            combat.enemyCharge.damageTaken >=
            combat.enemyCharge.interruptThreshold
          ) {
            brokeEnemyCharge = true;
            enemyStaggered = true;
            brokenEnemyMoveName = combat.enemyCharge.moveName;
            combat.enemyCharge = null;
            interruptBonusDmg = Math.max(3, Math.round(baseDmg * 0.25));
            dmg += interruptBonusDmg;
          }
        }

        const rawNext = combat.enemyHp - dmg;
        const sparBeat = combat.mode === 'spar' && rawNext <= 1;
        combat.enemyHp = sparBeat ? 1 : Math.max(minEnemyHp, rawNext);

        const moveDesc = formatMoveText(chosenMove.text, {
          attacker: player.name,
          defender: combat.enemyName,
          weapon: activeSkill.weaponName,
          move: chosenMove.name,
          damage: dmg,
        });
        const stepText = strike.dodged
          ? `${moveDesc} 然而${combat.enemyName}身法一晃闪过此招！`
          : `${moveDesc}${strike.crit ? '（会心一击！）' : ''}造成 ${dmg} 点伤害${
              brokeEnemyCharge ? `（含破招震慑 +${interruptBonusDmg}）` : ''
            }。`;

        combat.lastExchange.push({
          side: 'player',
          actorName: player.name,
          moveName: chosenMove.name,
          weaponType: activeSkill.weaponType,
          weaponName: activeSkill.weaponName,
          anim: chosenMove.anim,
          hit: strike.hit,
          crit: strike.crit,
          dodged: strike.dodged,
          damage: dmg,
          healed,
          text: stepText,
          ...(brokeEnemyCharge ? { interrupted: true, staggered: true } : {}),
        });
        appendCombatLog(
          combat,
          nextTurn,
          stepText,
          strike.crit || brokeEnemyCharge ? 'important' : 'normal',
        );
        if (brokeEnemyCharge) {
          appendCombatLog(
            combat,
            nextTurn,
            `破招成功！你的「${chosenMove.name}」直击空门，震碎并打断了${combat.enemyName}蓄力中的「${brokenEnemyMoveName}」（追加 ${interruptBonusDmg} 点震慑伤害，对手失衡无法还击）！`,
            'important',
          );
        }

        if (combat.enemyHp <= 0 || sparBeat) {
          combat.outcome = 'victory';
        }
      } else {
        const stepText = formatMoveText(chosenMove.text, {
          attacker: player.name,
          defender: combat.enemyName,
          weapon: activeSkill.weaponName,
          move: chosenMove.name,
          damage: 0,
        });
        combat.lastExchange.push({
          side: 'player',
          actorName: player.name,
          moveName: chosenMove.name,
          weaponType: activeSkill.weaponType,
          weaponName: activeSkill.weaponName,
          anim: chosenMove.anim,
          hit: false,
          crit: false,
          dodged: false,
          damage: 0,
          healed,
          text: stepText,
        });
        appendCombatLog(combat, nextTurn, stepText, 'important');
      }
    }
  }

  // 2. 若未分胜负且敌方未被破招硬直，敌方还招
  if (combat.outcome === 'ongoing' && !enemyStaggered) {
    let enemyMove: SkillMoveDef | undefined;
    let enemyCharging = false;

    if (combat.enemyCharge) {
      combat.enemyCharge.turnsLeft -= 1;
      if (combat.enemyCharge.turnsLeft <= 0) {
        const moveId = combat.enemyCharge.moveId;
        enemyMove =
          npcCombat.moves.find((m) => m.id === moveId) ?? FALLBACK_MOVE;
        combat.enemyCharge = null;
      } else {
        enemyCharging = true;
        const waitText = `${combat.enemyName}身周真势涌动，继续蓄力「${combat.enemyCharge.moveName}」！`;
        combat.lastExchange.push({
          side: 'enemy',
          actorName: combat.enemyName,
          moveName: combat.enemyCharge.moveName,
          weaponType: combat.enemyWeaponType,
          weaponName: combat.enemyWeaponName,
          anim: 'charge',
          hit: false,
          crit: false,
          dodged: false,
          damage: 0,
          healed: 0,
          text: waitText,
          charging: true,
        });
        appendCombatLog(combat, nextTurn, waitText, 'important');
      }
    } else {
      const picked = pickEnemyMove(npcCombat.moves, ctx);
      if ((picked.chargeTurns ?? 0) > 0) {
        enemyCharging = true;
        const threshold = picked.interruptThreshold ?? 18;
        combat.enemyCharge = {
          moveId: picked.id,
          moveName: picked.name,
          anim: picked.anim,
          turnsLeft: picked.chargeTurns!,
          totalTurns: picked.chargeTurns!,
          interruptThreshold: threshold,
          damageTaken: 0,
        };
        const warnText = `${combat.enemyName}沉腰蓄势，准备发动大招「${picked.name}」（累计打出 ${threshold} 点伤害可破招打断）！`;
        combat.lastExchange.push({
          side: 'enemy',
          actorName: combat.enemyName,
          moveName: picked.name,
          weaponType: combat.enemyWeaponType,
          weaponName: combat.enemyWeaponName,
          anim: 'charge',
          hit: false,
          crit: false,
          dodged: false,
          damage: 0,
          healed: 0,
          text: warnText,
          charging: true,
        });
        appendCombatLog(combat, nextTurn, warnText, 'important');
      } else {
        enemyMove = picked;
      }
    }

    if (!enemyCharging && enemyMove) {
      const strike = resolveStrike(
        combat.enemyAttack,
        res.defense,
        combat.enemyDodge,
        res.dodge,
        enemyMove,
        combat.playerDefending,
        0,
        0.14,
        ctx,
      );
      let dmg = strike.hit ? strike.damage : 0;
      if (dmg > 0) {
        const inMul = computeStatusDamageMultiplier(
          ctx.bundle,
          player,
          'defender',
        );
        if (inMul !== 1) {
          dmg = Math.max(0, Math.round(dmg * inMul));
        }
        if (ctx.modifyDamage) {
          dmg = ctx.modifyDamage({
            attackerSide: 'enemy',
            attackerId: combat.npcId,
            defenderId: player.id,
            moveId: enemyMove.id,
            moveName: enemyMove.name,
            baseDamage: strike.damage,
            damage: dmg,
            isCrit: strike.crit,
            isDefending: combat.playerDefending,
          });
        }
      }
      const rawPlayerNext = playerHpAfter - dmg;
      const sparLost = combat.mode === 'spar' && rawPlayerNext <= 1;
      const nextHp =
        combat.mode === 'spar'
          ? Math.max(1, rawPlayerNext)
          : Math.max(0, rawPlayerNext);

      if (dmg > 0) {
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: res.hpStat,
          value: nextHp,
        });
      }

      const reflectRatio =
        dmg > 0 ? computeStatusReflectRatio(ctx.bundle, player) : 0;
      const reflectDmg =
        reflectRatio > 0 ? Math.max(1, Math.round(dmg * reflectRatio)) : 0;
      if (reflectDmg > 0) {
        const minEnemyHp = combat.mode === 'spar' ? 1 : 0;
        const nextEnemyHp = Math.max(minEnemyHp, combat.enemyHp - reflectDmg);
        combat.enemyHp = nextEnemyHp;
        appendCombatLog(
          combat,
          nextTurn,
          `护体反震生效！${combat.enemyName}受到 ${reflectDmg} 点反震伤害！`,
          'important',
        );
        if (combat.enemyHp <= minEnemyHp && (combat.mode === 'real' || nextEnemyHp <= 1)) {
          combat.outcome = 'victory';
        }
      }

      let brokePlayerCharge = false;
      let brokenPlayerMoveName = '';
      if (dmg > 0 && combat.playerCharge) {
        const breakPower = Math.max(
          1,
          Math.round(dmg * (enemyMove.interruptBonus ?? 1)),
        );
        combat.playerCharge.damageTaken += breakPower;
        if (
          combat.playerCharge.damageTaken >=
          combat.playerCharge.interruptThreshold
        ) {
          brokePlayerCharge = true;
          brokenPlayerMoveName = combat.playerCharge.moveName;
          const brokenDef = activeSkill.skill?.moves.find(
            (m) => m.id === combat.playerCharge!.moveId,
          );
          if (brokenDef && (brokenDef.cooldown ?? 0) > 0) {
            combat.cooldowns[brokenDef.id] = brokenDef.cooldown!;
          }
          combat.playerCharge = null;
        }
      }

      const moveDesc = formatMoveText(enemyMove.text, {
        attacker: combat.enemyName,
        defender: player.name,
        weapon: combat.enemyWeaponName,
        move: enemyMove.name,
        damage: dmg,
      });
      const enemyStepText = strike.dodged
        ? `${moveDesc} 你侧身闪过这一击！`
        : `${moveDesc}${strike.crit ? '（重击！）' : ''}对你造成 ${dmg} 点伤害${
            combat.playerDefending ? '（格挡减半）' : ''
          }。`;

      combat.lastExchange.push({
        side: 'enemy',
        actorName: combat.enemyName,
        moveName: enemyMove.name,
        weaponType: combat.enemyWeaponType,
        weaponName: combat.enemyWeaponName,
        anim: enemyMove.anim,
        hit: strike.hit,
        crit: strike.crit,
        dodged: strike.dodged,
        damage: dmg,
        healed: 0,
        text: enemyStepText,
        ...(brokePlayerCharge ? { interrupted: true, staggered: true } : {}),
      });
      appendCombatLog(combat, nextTurn, enemyStepText, 'normal');

      if (brokePlayerCharge) {
        appendCombatLog(
          combat,
          nextTurn,
          `守势被破！${combat.enemyName}的一击正中空门，打断了你蓄力中的「${brokenPlayerMoveName}」！`,
          'error',
        );
      }

      if (combat.outcome === 'ongoing' && (nextHp <= 0 || sparLost)) {
        combat.outcome = 'defeat';
      }
    }
  }

  // 3. 胜负结算
  if (combat.outcome === 'victory') {
    const winMsg =
      combat.mode === 'spar'
        ? `切磋结束！${combat.enemyName}抱拳退后一步：“好身手，承让了！”`
        : `你击败了${combat.enemyName}！`;
    appendCombatLog(combat, nextTurn, winMsg, 'important');
    ctx.emit({ type: 'log', playerId: ctx.playerId, text: winMsg, style: 'important' });

    if (activeSkill.skill) {
      const xpGain = combat.mode === 'spar' ? 12 : 25;
      grantSkillXp(ctx.bundle, player, activeSkill.skill.id, xpGain, ctx.emit);
    }
    if (npcCombat.onDefeat && npcCombat.onDefeat.length > 0) {
      ctx.run(npcCombat.onDefeat);
    }
    checkAndCompleteActiveDungeon(ctx, combat.npcId);
  } else if (combat.outcome === 'defeat') {
    const hasAfterlife = Boolean(ctx.bundle.manifest.lifecycle?.afterlife);
    const loseMsg =
      combat.mode === 'spar'
        ? `你呼吸一滞，拱手认负。${combat.enemyName}收势笑道：“点到为止，少侠日后可再精进。”`
        : hasAfterlife
          ? `你在与${combat.enemyName}的生死搏杀中力竭陨落，魂魄渐离躯壳，飘向往生境……`
          : `你力竭落败，伤重之余被好心人送回起点疗养。`;
    appendCombatLog(combat, nextTurn, loseMsg, 'error');
    ctx.emit({ type: 'log', playerId: ctx.playerId, text: loseMsg, style: 'error' });

    if (combat.mode === 'real') {
      if (hasAfterlife) {
        enterAfterlife(
          ctx,
          `与「${combat.enemyName}」较量中力竭陨落`,
          combat.enemyName,
        );
      } else {
        ctx.emit({
          type: 'statSet',
          playerId: ctx.playerId,
          stat: res.hpStat,
          value: Math.max(1, Math.round(res.maxHp * 0.3)),
        });
        const startRoom = ctx.bundle.manifest.start.room;
        if (player.activeDungeon) {
          ctx.emit({
            type: 'dungeonLeft',
            playerId: ctx.playerId,
            dungeonId: player.activeDungeon.dungeonId,
            returnRoomId: startRoom,
          });
        }
        if (player.room !== startRoom) {
          ctx.emit({
            type: 'playerMoved',
            playerId: ctx.playerId,
            from: player.room,
            to: startRoom,
          });
        }
      }
    }
    if (npcCombat.onVictory && npcCombat.onVictory.length > 0) {
      ctx.run(npcCombat.onVictory);
    }
  }

  ctx.emit({ type: 'combatUpdated', playerId: ctx.playerId, combat });
  return undefined;
}
