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
  resolvePlayerWeapon,
  skillMatchesWeapon,
  xpForNextSkillLevel,
} from '../systems/skills';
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

export interface LearnedSkillView {
  id: Id;
  name: string;
  slot: Id;
  slotName: string;
  description: string;
  level: number;
  maxLevel: number;
  xp: number;
  nextXp: number;
  equipped: boolean;
  weaponTypes: WeaponType[];
  matchesCurrentWeapon: boolean;
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
  activeModifiers: StatModifierView[];
  moves: SkillMoveView[];
}

export interface EquippedSkillSlotView {
  slot: Id;
  slotName: string;
  kind: SkillSlotDef['kind'];
  skill?: {
    id: Id;
    name: string;
    level: number;
  };
}

export interface SkillView {
  enabled: boolean;
  currentWeaponType: WeaponType;
  currentWeaponName: string;
  activeCombatSkillName?: string;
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
      out.skill = { id: def.id, name: def.name, level: rec.level };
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

    learned.push({
      id: def.id,
      name: def.name,
      slot: def.slot,
      slotName: slotDef?.name ?? def.slot,
      description: def.description,
      level: rec.level,
      maxLevel: def.maxLevel,
      xp: rec.xp,
      nextXp: rec.level >= def.maxLevel ? 0 : xpForNextSkillLevel(rec.level),
      equipped,
      weaponTypes: def.weaponTypes ? [...def.weaponTypes] : [defaultType],
      matchesCurrentWeapon:
        slotDef?.kind === 'dodge' || slotDef?.kind === 'passive'
          ? true
          : skillMatchesWeapon(def, weapon.weaponType, defaultType),
      ...resolveRarityView(src.bundle, def.rarity),
      activeModifiers,
      moves,
    });
  }

  return {
    enabled: slotDefs.length > 0 || learned.length > 0,
    currentWeaponType: weapon.weaponType,
    currentWeaponName: weapon.weaponName,
    ...(activeCombat.skill
      ? { activeCombatSkillName: activeCombat.skill.name }
      : {}),
    slots,
    learned,
  };
}
