import type { Id, SkillDef, WeaponType, WorldBundle } from '../content/types';
import { requireSkillDef } from '../engine/events';
import type { GameEvent } from '../engine/events';
import type { PlayerState } from '../state/types';

export function xpForNextSkillLevel(level: number): number {
  return Math.max(10, level * 20);
}

export function grantSkillXp(
  bundle: WorldBundle,
  player: PlayerState,
  skillId: Id,
  amount: number,
  emit: (event: GameEvent) => void,
): { level: number; xp: number; leveledUp: boolean } {
  const def = requireSkillDef(bundle, skillId);
  const current = Object.hasOwn(player.skills, skillId)
    ? player.skills[skillId]!
    : { level: 1, xp: 0 };

  let level = Math.max(1, Math.min(def.maxLevel, current.level));
  let xp = Math.max(0, current.xp + Math.max(0, Math.floor(amount)));
  let leveledUp = false;

  while (level < def.maxLevel) {
    const need = xpForNextSkillLevel(level);
    if (xp < need) {
      break;
    }
    xp -= need;
    level += 1;
    leveledUp = true;
  }

  if (level >= def.maxLevel) {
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
  }

  return { level, xp, leveledUp };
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
