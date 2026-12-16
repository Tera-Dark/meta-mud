import type { Id, MoveAnimKind, WeaponType, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type {
  CombatChargeState,
  CombatExchangeStep,
  CombatLogEntry,
  CombatState,
  GameState,
} from '../state/types';
import { groupStacksByItem } from '../systems/inventory';
import { resolveActiveCombatSkill, resolvePlayerWeapon } from '../systems/skills';
import { getStat, getStatMax } from '../systems/stats';

export interface CombatActiveMoveView {
  id: Id;
  name: string;
  cost: number;
  cooldownLeft: number;
  unlocked: boolean;
  minLevel: number;
  affordable: boolean;
  anim: MoveAnimKind;
  chargeTurns?: number;
  interruptThreshold?: number;
  interruptBonus?: number;
}

export interface CombatConsumableView {
  item: Id;
  name: string;
  count: number;
}

export interface CombatFighterView {
  name: string;
  title?: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  energyLabel?: string;
  hpLabel: string;
  weaponType: WeaponType;
  weaponName: string;
  skillName?: string;
}

export interface CombatView {
  active: boolean;
  mode: CombatState['mode'];
  turn: number;
  outcome: CombatState['outcome'];
  playerDefending: boolean;
  playerCharge: CombatChargeState | null;
  enemyCharge: CombatChargeState | null;
  player: CombatFighterView;
  enemy: CombatFighterView;
  activeMoves: CombatActiveMoveView[];
  usableItems: CombatConsumableView[];
  lastExchange: CombatExchangeStep[];
  log: CombatLogEntry[];
}

/**
 * 构建指定玩家当前活跃回合制战斗只读视图（无战斗返回 null）。
 */
export function getCombatView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): CombatView | null {
  const player = requirePlayer(src.state, playerId);
  const combat = player.combat;
  const cfg = src.bundle.manifest.combat;
  if (!combat || !cfg) {
    return null;
  }

  const hpStatDef = src.bundle.manifest.stats.find((s) => s.id === cfg.hpStat);
  const energyStatDef = cfg.energyStat
    ? src.bundle.manifest.stats.find((s) => s.id === cfg.energyStat)
    : undefined;

  const pHp = Math.floor(Math.max(0, getStat(src.bundle, player, cfg.hpStat)));
  const pMaxHp = Math.floor(Math.max(1, getStatMax(src.bundle, player, cfg.hpStat)));
  const pEnergy = cfg.energyStat
    ? Math.floor(Math.max(0, getStat(src.bundle, player, cfg.energyStat)))
    : 0;
  const pMaxEnergy = cfg.energyStat
    ? Math.floor(Math.max(0, getStatMax(src.bundle, player, cfg.energyStat)))
    : 0;

  const weapon = resolvePlayerWeapon(src.bundle, player);
  const activeSkill = resolveActiveCombatSkill(src.bundle, player);
  const activeMoves: CombatActiveMoveView[] = [];
  if (activeSkill.skill) {
    for (const move of activeSkill.skill.moves) {
      if (move.type !== 'active') {
        continue;
      }
      const cost = move.cost ?? 0;
      activeMoves.push({
        id: move.id,
        name: move.name,
        cost,
        cooldownLeft: combat.cooldowns[move.id] ?? 0,
        unlocked: activeSkill.level >= move.minLevel,
        minLevel: move.minLevel,
        affordable: !cfg.energyStat || pEnergy >= cost,
        anim: move.anim,
        ...(move.chargeTurns !== undefined ? { chargeTurns: move.chargeTurns } : {}),
        ...(move.interruptThreshold !== undefined
          ? { interruptThreshold: move.interruptThreshold }
          : {}),
        ...(move.interruptBonus !== undefined
          ? { interruptBonus: move.interruptBonus }
          : {}),
      });
    }
  }

  const usableItems: CombatConsumableView[] = [];
  for (const stack of groupStacksByItem(player.inventory)) {
    const def = src.bundle.items[stack.item];
    if (def && def.consumable && def.use && def.use.length > 0) {
      usableItems.push({ item: def.id, name: def.name, count: stack.count });
    }
  }

  return {
    active: true,
    mode: combat.mode,
    turn: combat.turn,
    outcome: combat.outcome,
    playerDefending: combat.playerDefending,
    playerCharge: combat.playerCharge,
    enemyCharge: combat.enemyCharge,
    player: {
      name: player.name,
      hp: pHp,
      maxHp: pMaxHp,
      energy: pEnergy,
      maxEnergy: pMaxEnergy,
      hpLabel: hpStatDef?.name ?? cfg.hpStat,
      ...(energyStatDef ? { energyLabel: energyStatDef.name } : {}),
      weaponType: weapon.weaponType,
      weaponName: weapon.weaponName,
      ...(activeSkill.skill ? { skillName: activeSkill.skill.name } : {}),
    },
    enemy: {
      name: combat.enemyName,
      ...(combat.enemyTitle !== undefined ? { title: combat.enemyTitle } : {}),
      hp: combat.enemyHp,
      maxHp: combat.enemyMaxHp,
      energy: combat.enemyEnergy,
      maxEnergy: combat.enemyMaxEnergy,
      hpLabel: hpStatDef?.name ?? cfg.hpStat,
      ...(energyStatDef ? { energyLabel: energyStatDef.name } : {}),
      weaponType: combat.enemyWeaponType,
      weaponName: combat.enemyWeaponName,
      ...(combat.enemySkillName !== undefined
        ? { skillName: combat.enemySkillName }
        : {}),
    },
    activeMoves,
    usableItems,
    lastExchange: combat.lastExchange,
    log: combat.log,
  };
}
