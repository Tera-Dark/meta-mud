import type {
  Id,
  MoveAnimKind,
  SkillSlotDef,
  WeaponType,
  WorldBundle,
} from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import {
  resolveActiveCombatSkill,
  resolveEffectiveSkillMaxLevel,
  resolvePlayerWeapon,
  resolveSkillTier,
  skillMatchesWeapon,
  xpForNextSkillLevel,
} from '../systems/skills';
import { getStat } from '../systems/stats';
import { type StatModifierView, resolveRarityView } from './helpers';

export interface SkillMoveView {
  id: Id;
  name: string;
  minLevel: number;
  unlocked: boolean;
  type: 'attack' | 'active';
  power: number;
  cost: number;
  cooldown: number;
  anim: MoveAnimKind;
}

export interface SkillComprehendView {
  label: string;
  statName: string;
  cost: number;
  currentStat: number;
  xpGain: number;
  affordable: boolean;
}

export interface LearnedSkillView {
  id: Id;
  name: string;
  slot: Id;
  slotName: string;
  description: string;
  level: number;
  maxLevel: number;
  effectiveMaxLevel: number;
  cappedByRealm: boolean;
  nextRealmName?: string;
  xp: number;
  nextXp: number;
  tierName: string;
  tierColor?: string;
  tierPowerBonus: number;
  nextTierName?: string;
  nextTierLevel?: number;
  equipped: boolean;
  weaponTypes: WeaponType[];
  matchesCurrentWeapon: boolean;
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
  activeModifiers: StatModifierView[];
  moves: SkillMoveView[];
  comprehend?: SkillComprehendView;
}

export interface EquippedSkillSlotView {
  slot: Id;
  slotName: string;
  kind: SkillSlotDef['kind'];
  skill?: {
    id: Id;
    name: string;
    level: number;
    tierName?: string;
    tierColor?: string;
  };
}

export interface SkillView {
  enabled: boolean;
  currentWeaponType: WeaponType;
  currentWeaponName: string;
  activeCombatSkillName?: string;
  comprehendResource?: {
    statId: Id;
    statName: string;
    value: number;
  };
  slots: EquippedSkillSlotView[];
  learned: LearnedSkillView[];
}

/**
 * 构建指定玩家当前技能槽位、武器模板适配与已习得技能的只读视图。
 */
export function getSkillView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): SkillView {
  const player = requirePlayer(src.state, playerId);
  const slotDefs = src.bundle.manifest.skillSlots ?? [];
  const skillDefs = src.bundle.skills ?? {};
  const defaultType = src.bundle.manifest.combat?.defaultWeaponType ?? 'unarmed';
  const weapon = resolvePlayerWeapon(src.bundle, player);
  const activeCombat = resolveActiveCombatSkill(src.bundle, player);

  const slotMap = new Map<Id, SkillSlotDef>();
  for (const s of slotDefs) {
    slotMap.set(s.id, s);
  }

  const skillCfg = src.bundle.manifest.skillSystem;
  const compStatDef = skillCfg?.comprehendStat
    ? src.bundle.manifest.stats.find((s) => s.id === skillCfg.comprehendStat)
    : undefined;
  const compStatVal = skillCfg?.comprehendStat
    ? Math.floor(getStat(src.bundle, player, skillCfg.comprehendStat))
    : 0;
  const compCost = Math.max(1, Math.floor(skillCfg?.comprehendCost ?? 10));
  const compXpGain = Math.max(1, Math.floor(skillCfg?.comprehendXp ?? 48));

  const slots: EquippedSkillSlotView[] = slotDefs.map((slotDef) => {
    const eqId = Object.hasOwn(player.equippedSkills, slotDef.id)
      ? player.equippedSkills[slotDef.id]
      : null;
    const def =
      eqId && Object.hasOwn(skillDefs, eqId) ? skillDefs[eqId] : undefined;
    const rec =
      eqId && Object.hasOwn(player.skills, eqId)
        ? player.skills[eqId]
        : undefined;
    const out: EquippedSkillSlotView = {
      slot: slotDef.id,
      slotName: slotDef.name,
      kind: slotDef.kind,
    };
    if (def && rec) {
      const tier = resolveSkillTier(src.bundle, rec.level).current;
      out.skill = {
        id: def.id,
        name: def.name,
        level: rec.level,
        tierName: tier.name,
        ...(tier.color !== undefined ? { tierColor: tier.color } : {}),
      };
    }
    return out;
  });

  const learned: LearnedSkillView[] = [];
  for (const [skillId, rec] of Object.entries(player.skills)) {
    const def = Object.hasOwn(skillDefs, skillId)
      ? skillDefs[skillId]
      : undefined;
    if (!def) {
      continue;
    }
    const slotDef = slotMap.get(def.slot);
    const equipped = player.equippedSkills[def.slot] === def.id;

    const activeModifiers: StatModifierView[] = [];
    for (const mod of def.modifiers ?? []) {
      const tierLevels = Math.max(1, mod.tierLevels ?? 10);
      const tiers = Math.floor(rec.level / tierLevels);
      if (tiers <= 0) {
        continue;
      }
      const statDef = src.bundle.manifest.stats.find((s) => s.id === mod.stat);
      const entry: StatModifierView = {
        stat: mod.stat,
        statName: statDef?.name ?? mod.stat,
      };
      if (mod.addPerTier !== undefined) {
        entry.add = mod.addPerTier * tiers;
      }
      if (mod.mulPerTier !== undefined) {
        entry.mul = mod.mulPerTier * tiers;
      }
      activeModifiers.push(entry);
    }

    const moves: SkillMoveView[] = def.moves.map((m) => ({
      id: m.id,
      name: m.name,
      minLevel: m.minLevel,
      unlocked: rec.level >= m.minLevel,
      type: m.type,
      power: m.power,
      cost: m.cost ?? 0,
      cooldown: m.cooldown ?? 0,
      anim: m.anim,
    }));

    const tierInfo = resolveSkillTier(src.bundle, rec.level);
    const capInfo = resolveEffectiveSkillMaxLevel(src.bundle, player, def);

    learned.push({
      id: def.id,
      name: def.name,
      slot: def.slot,
      slotName: slotDef?.name ?? def.slot,
      description: def.description,
      level: rec.level,
      maxLevel: def.maxLevel,
      effectiveMaxLevel: capInfo.effectiveMax,
      cappedByRealm: capInfo.cappedByRealm,
      ...(capInfo.nextRealmName !== undefined
        ? { nextRealmName: capInfo.nextRealmName }
        : {}),
      xp: rec.xp,
      nextXp: rec.level >= capInfo.effectiveMax ? 0 : xpForNextSkillLevel(rec.level),
      tierName: tierInfo.current.name,
      ...(tierInfo.current.color !== undefined
        ? { tierColor: tierInfo.current.color }
        : {}),
      tierPowerBonus: tierInfo.current.powerBonus ?? 0,
      ...(tierInfo.next
        ? {
            nextTierName: tierInfo.next.name,
            nextTierLevel: tierInfo.next.minLevel,
          }
        : {}),
      equipped,
      weaponTypes: def.weaponTypes ? [...def.weaponTypes] : [defaultType],
      matchesCurrentWeapon:
        slotDef?.kind === 'dodge' || slotDef?.kind === 'passive'
          ? true
          : skillMatchesWeapon(def, weapon.weaponType, defaultType),
      ...resolveRarityView(src.bundle, def.rarity),
      activeModifiers,
      moves,
      ...(skillCfg?.comprehendStat
        ? {
            comprehend: {
              label: skillCfg.comprehendLabel ?? '参悟突破',
              statName: compStatDef?.name ?? skillCfg.comprehendStat,
              cost: compCost,
              currentStat: compStatVal,
              xpGain: compXpGain,
              affordable: compStatVal >= compCost,
            },
          }
        : {}),
    });
  }

  return {
    enabled: slotDefs.length > 0 || learned.length > 0,
    currentWeaponType: weapon.weaponType,
    currentWeaponName: weapon.weaponName,
    ...(activeCombat.skill
      ? { activeCombatSkillName: activeCombat.skill.name }
      : {}),
    ...(skillCfg?.comprehendStat
      ? {
          comprehendResource: {
            statId: skillCfg.comprehendStat,
            statName: compStatDef?.name ?? skillCfg.comprehendStat,
            value: compStatVal,
          },
        }
      : {}),
    slots,
    learned,
  };
}
