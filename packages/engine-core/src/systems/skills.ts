import type {
  Id,
  SkillDef,
  SkillTierDef,
  WeaponType,
  WorldBundle,
} from '../content/types';
import { requireSkillDef } from '../engine/events';
import type { GameEvent } from '../engine/events';
import type { PlayerState } from '../state/types';
import { getCurrentRealmDef } from './progression';

const DEFAULT_SKILL_TIER: SkillTierDef = {
  minLevel: 1,
  name: '初习',
  powerBonus: 0,
};

/**
 * 解析技能当前等级所属评价阶级与下一阶级信息。
 */
export function resolveSkillTier(
  bundle: WorldBundle,
  level: number,
): { current: SkillTierDef; next?: SkillTierDef } {
  const rawTiers = bundle.manifest.skillSystem?.tiers;
  if (!rawTiers || rawTiers.length === 0) {
    return { current: DEFAULT_SKILL_TIER };
  }
  const sorted = [...rawTiers].sort((a, b) => a.minLevel - b.minLevel);
  let currentIdx = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (level >= sorted[i]!.minLevel) {
      currentIdx = i;
    } else {
      break;
    }
  }
  const current = sorted[currentIdx] ?? DEFAULT_SKILL_TIER;
  const next = sorted[currentIdx + 1];
  return next ? { current, next } : { current };
}

/**
 * 解析受角色境界约束后的有效技能等级上限。
 */
export function resolveEffectiveSkillMaxLevel(
  bundle: WorldBundle,
  player: PlayerState,
  def: SkillDef,
): { effectiveMax: number; cappedByRealm: boolean; nextRealmName?: string } {
  const caps = bundle.manifest.skillSystem?.realmLevelCaps;
  const realms = bundle.manifest.progression?.realms;
  if (!caps || !realms || realms.length === 0) {
    return { effectiveMax: def.maxLevel, cappedByRealm: false };
  }
  const currentRealm = getCurrentRealmDef(bundle, player);
  if (!currentRealm || !Object.hasOwn(caps, currentRealm.id)) {
    return { effectiveMax: def.maxLevel, cappedByRealm: false };
  }
  const realmCap = Math.max(1, Math.floor(caps[currentRealm.id]!));
  if (realmCap >= def.maxLevel) {
    return { effectiveMax: def.maxLevel, cappedByRealm: false };
  }
  const currentIdx = realms.findIndex((r) => r.id === currentRealm.id);
  let nextRealmName: string | undefined;
  if (currentIdx >= 0) {
    for (let i = currentIdx + 1; i < realms.length; i++) {
      const candidate = realms[i]!;
      const nextCap = Object.hasOwn(caps, candidate.id)
        ? caps[candidate.id]!
        : def.maxLevel;
      if (nextCap > realmCap) {
        nextRealmName = candidate.name;
        break;
      }
    }
  }
  return {
    effectiveMax: realmCap,
    cappedByRealm: true,
    ...(nextRealmName !== undefined ? { nextRealmName } : {}),
  };
}

export function xpForNextSkillLevel(level: number): number {
  return Math.max(10, level * 20);
}

export function grantSkillXp(
  bundle: WorldBundle,
  player: PlayerState,
  skillId: Id,
  amount: number,
  emit: (event: GameEvent) => void,
): { level: number; xp: number; leveledUp: boolean; hitCap: boolean } {
  const def = requireSkillDef(bundle, skillId);
  const current = Object.hasOwn(player.skills, skillId)
    ? player.skills[skillId]!
    : { level: 1, xp: 0 };

  const capInfo = resolveEffectiveSkillMaxLevel(bundle, player, def);
  const effectiveMax = Math.max(current.level, Math.min(def.maxLevel, capInfo.effectiveMax));
  const beforeTier = resolveSkillTier(bundle, current.level).current;

  let level = Math.max(1, Math.min(def.maxLevel, current.level));
  let xp = Math.max(0, current.xp + Math.max(0, Math.floor(amount)));
  let leveledUp = false;

  while (level < effectiveMax) {
    const need = xpForNextSkillLevel(level);
    if (xp < need) {
      break;
    }
    xp -= need;
    level += 1;
    leveledUp = true;
  }

  const hitCap = level >= effectiveMax;
  if (hitCap) {
    xp = 0;
  }

  emit({
    type: 'skillXpAdded',
    playerId: player.id,
    skill: def.id,
    level,
    xp,
  });

  if (leveledUp) {
    emit({
      type: 'log',
      playerId: player.id,
      text: `「${def.name}」精进至第 ${level} 重！`,
      style: 'important',
    });
    const afterTier = resolveSkillTier(bundle, level).current;
    if (afterTier.name !== beforeTier.name) {
      emit({
        type: 'log',
        playerId: player.id,
        text: `「${def.name}」造诣突破，踏入【${afterTier.name}】之境！`,
        style: 'important',
      });
    }
  }

  return { level, xp, leveledUp, hitCap };
}

export function resolvePlayerWeapon(
  bundle: WorldBundle,
  player: PlayerState,
): { weaponType: WeaponType; weaponName: string; isArmed: boolean } {
  const defaultType = bundle.manifest.combat?.defaultWeaponType ?? 'unarmed';
  const weaponSlot = bundle.manifest.combat?.weaponSlot;
  if (!weaponSlot) {
    return { weaponType: defaultType, weaponName: '空手', isArmed: false };
  }
  const equippedItemId = Object.hasOwn(player.equipment, weaponSlot)
    ? player.equipment[weaponSlot]
    : null;
  if (!equippedItemId || !Object.hasOwn(bundle.items, equippedItemId)) {
    return { weaponType: defaultType, weaponName: '空手', isArmed: false };
  }
  const itemDef = bundle.items[equippedItemId]!;
  return {
    weaponType: itemDef.weaponType ?? defaultType,
    weaponName: itemDef.name,
    isArmed: itemDef.weaponType !== undefined && itemDef.weaponType !== defaultType,
  };
}

export function skillMatchesWeapon(
  skill: SkillDef,
  weaponType: WeaponType,
  defaultType: WeaponType,
): boolean {
  if (skill.weaponTypes && skill.weaponTypes.length > 0) {
    return skill.weaponTypes.includes(weaponType);
  }
  return weaponType === defaultType;
}

export function resolveActiveCombatSkill(
  bundle: WorldBundle,
  player: PlayerState,
): {
  skill?: SkillDef;
  level: number;
  weaponType: WeaponType;
  weaponName: string;
} {
  const defaultType = bundle.manifest.combat?.defaultWeaponType ?? 'unarmed';
  const weapon = resolvePlayerWeapon(bundle, player);
  const slots = bundle.manifest.skillSlots ?? [];
  const skillDefs = bundle.skills ?? {};

  if (weapon.isArmed) {
    for (const slot of slots) {
      if (slot.kind !== 'weapon') {
        continue;
      }
      const equippedId = player.equippedSkills[slot.id];
      const def =
        equippedId && Object.hasOwn(skillDefs, equippedId)
          ? skillDefs[equippedId]
          : undefined;
      if (def && skillMatchesWeapon(def, weapon.weaponType, defaultType)) {
        const level = player.skills[def.id]?.level ?? 1;
        return {
          skill: def,
          level,
          weaponType: weapon.weaponType,
          weaponName: weapon.weaponName,
        };
      }
    }
  }

  for (const slot of slots) {
    if (slot.kind !== 'unarmed') {
      continue;
    }
    const equippedId = player.equippedSkills[slot.id];
    const def =
      equippedId && Object.hasOwn(skillDefs, equippedId)
        ? skillDefs[equippedId]
        : undefined;
    if (def) {
      const level = player.skills[def.id]?.level ?? 1;
      return {
        skill: def,
        level,
        weaponType: weapon.isArmed ? defaultType : weapon.weaponType,
        weaponName: weapon.isArmed ? `${weapon.weaponName}（兼拳脚）` : weapon.weaponName,
      };
    }
  }

  return {
    level: 1,
    weaponType: weapon.weaponType,
    weaponName: weapon.weaponName,
  };
}
