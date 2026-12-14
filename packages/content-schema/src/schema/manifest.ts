import { z } from 'zod';
import '../errors';

export const itemStackSchema = z.object({
  item: z.string().min(1),
  count: z.number().int().min(1).default(1),
});

export const statGroupSchema = z.enum([
  'primary',
  'vital',
  'combat',
  'progression',
  'economy',
  'social',
  'custom',
]);

export const statFormatSchema = z.enum(['integer', 'percent', 'decimal']);

export const statDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['base', 'derived', 'resource']),
  default: z.number().optional(),
  formula: z.string().optional(),
  max: z.string().optional(),
  hidden: z.boolean().optional(),
  group: statGroupSchema.optional(),
  groupLabel: z.string().min(1).optional(),
  description: z.string().optional(),
  format: statFormatSchema.optional(),
  min: z.number().finite().optional(),
  maxValue: z.number().finite().optional(),
  order: z.number().int().optional(),
});

export const slotDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

export const rarityDefSchema = z.object({
  name: z.string().min(1),
  color: z.string().min(1).optional(),
});

export const themeDefSchema = z.object({
  colors: z
    .object({
      paper: z.string().optional(),
      paperDeep: z.string().optional(),
      ink: z.string().optional(),
      inkLight: z.string().optional(),
      accent: z.string().optional(),
      gold: z.string().optional(),
      line: z.string().optional(),
    })
    .optional(),
  fonts: z
    .object({
      body: z.string().optional(),
      title: z.string().optional(),
    })
    .optional(),
});

export const onboardingHighlightSchema = z.enum([
  'search',
  'map',
  'entities',
  'compass',
  'scripts',
  'quickbar',
  'quests',
  'clues',
  'inventory',
]);

export const startSkillSchema = z.object({
  skill: z.string().min(1),
  level: z.number().int().min(1).optional(),
  equip: z.boolean().optional(),
});

export const skillSlotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['weapon', 'unarmed', 'dodge', 'passive']),
});

export const combatConfigSchema = z.object({
  hpStat: z.string().min(1),
  energyStat: z.string().min(1).optional(),
  attackStat: z.string().min(1),
  dodgeStat: z.string().min(1).optional(),
  defenseStat: z.string().min(1).optional(),
  critStat: z.string().min(1).optional(),
  weaponSlot: z.string().min(1).optional(),
  defaultWeaponType: z.string().min(1).optional(),
});

export const authorOnboardingStepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  hint: z.string().min(1),
  highlight: onboardingHighlightSchema.optional(),
  doneIf: z.unknown().optional(),
});

export const authorOnboardingSchema = z.object({
  introText: z.string().optional(),
  steps: z.array(authorOnboardingStepSchema).min(1),
  completionText: z.string().optional(),
});

export const manifestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().optional(),
  engineVersion: z.string().min(1).default('1'),
  start: z.object({
    room: z.string().min(1),
    stats: z.record(z.string().min(1), z.number()).optional(),
    items: z.array(itemStackSchema).optional(),
    skills: z.array(startSkillSchema).optional(),
  }),
  stats: z.array(statDefSchema),
  equipmentSlots: z.array(slotDefSchema).default([]),
  combat: combatConfigSchema.optional(),
  skillSlots: z.array(skillSlotSchema).optional(),
  currencyStat: z.string().min(1).optional(),
  time: z.object({
    ticksPerHour: z.number().int().min(1),
    hourNames: z.array(z.string().min(1)),
    startHour: z.number().int().min(0),
  }),
  globalFlags: z.array(z.string().min(1)).default([]),
  idRenames: z.record(z.string().min(1), z.string().min(1)).default({}),
  plugins: z.array(z.string().min(1)).default([]),
  theme: themeDefSchema.optional(),
  terms: z.record(z.string().min(1), z.string()).optional(),
  rarities: z.record(z.string().min(1), rarityDefSchema).optional(),
  onboarding: authorOnboardingSchema.optional(),
  mapReveal: z.enum(['all', 'fog']).optional(),
});

export type AuthorManifest = z.infer<typeof manifestSchema>;
