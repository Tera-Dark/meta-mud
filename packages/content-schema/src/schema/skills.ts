import { z } from 'zod';
import '../errors';

export const moveAnimSchema = z.enum([
  'slash',
  'thrust',
  'heavy',
  'palm',
  'kick',
  'sweep',
  'flurry',
  'dodge',
  'guard',
  'heal',
  'charge',
]);

export const skillMoveSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  minLevel: z.number().int().min(1).default(1),
  type: z.enum(['attack', 'active']).default('attack'),
  power: z.number().finite().min(0).default(1),
  hitBonus: z.number().finite().optional(),
  cost: z.number().finite().min(0).optional(),
  cooldown: z.number().int().min(0).optional(),
  chargeTurns: z.number().int().min(1).optional(),
  interruptThreshold: z.number().finite().min(1).optional(),
  interruptBonus: z.number().finite().min(0.5).max(5).optional(),
  castMs: z.number().int().min(0).optional(),
  anim: moveAnimSchema.default('palm'),
  text: z.string(),
  healRatio: z.number().finite().min(0).max(1).optional(),
  effects: z.array(z.unknown()).optional(),
});

export const skillModifierSchema = z.object({
  stat: z.string().min(1),
  addPerTier: z.number().finite().optional(),
  mulPerTier: z.number().finite().optional(),
  tierLevels: z.number().int().min(1).optional(),
});

export const skillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slot: z.string().min(1),
  weaponTypes: z.array(z.string().min(1)).optional(),
  description: z.string(),
  rarity: z.string().min(1).optional(),
  maxLevel: z.number().int().min(1).default(100),
  modifiers: z.array(skillModifierSchema).optional(),
  moves: z.array(skillMoveSchema).default([]),
});

export const skillsFileSchema = z.object({
  skills: z.array(skillSchema),
});

export type AuthorSkillMove = z.infer<typeof skillMoveSchema>;
export type AuthorSkillModifier = z.infer<typeof skillModifierSchema>;
export type AuthorSkill = z.infer<typeof skillSchema>;
export type AuthorSkillsFile = z.infer<typeof skillsFileSchema>;
