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

const flagValueSchema = z.union([z.boolean(), z.number(), z.string()]);

export const birthStatRollSchema = z.object({
  stat: z.string().min(1),
  min: z.number().int(),
  max: z.number().int(),
});

export const birthOriginSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  summary: z.string().optional(),
  description: z.string().min(1),
  statBonuses: z.record(z.string().min(1), z.number()).optional(),
  items: z.array(itemStackSchema).optional(),
  flags: z.record(z.string().min(1), flagValueSchema).optional(),
  startRoom: z.string().min(1).optional(),
});

export const birthTalentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: z.string().min(1).optional(),
  description: z.string().min(1),
  statBonuses: z.record(z.string().min(1), z.number()).optional(),
  flags: z.record(z.string().min(1), flagValueSchema).optional(),
});

export const worldBirthSchema = z.object({
  realmName: z.string().min(1),
  realmIntro: z.string().min(1),
  guideName: z.string().min(1).optional(),
  guideLine: z.string().optional(),
  confirmLabel: z.string().min(1).optional(),
  rerollLabel: z.string().min(1).optional(),
  defaultName: z.string().min(1).optional(),
  identities: z.array(z.string().min(1)).optional(),
  rollStats: z.array(birthStatRollSchema).optional(),
  rollPool: z
    .object({
      minTotal: z.number().int().optional(),
      maxTotal: z.number().int().optional(),
    })
    .optional(),
  maxTalents: z.number().int().min(1).max(6).optional(),
  origins: z.array(birthOriginSchema).optional(),
  talents: z.array(birthTalentSchema).optional(),
});

export const afterlifeOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  mode: z.enum(['revive', 'reincarnate']),
  room: z.string().min(1).optional(),
  hpRatio: z.number().min(0.05).max(1).optional(),
  energyRatio: z.number().min(0).max(1).optional(),
  statPenalties: z.record(z.string().min(1), z.number().min(0)).optional(),
  keepInventory: z.boolean().optional(),
  keepSkills: z.boolean().optional(),
  message: z.string().optional(),
});

export const worldAfterlifeSchema = z.object({
  realmName: z.string().min(1),
  realmIntro: z.string().min(1),
  guideName: z.string().min(1).optional(),
  guideLine: z.string().optional(),
  reviveOptions: z.array(afterlifeOptionSchema).min(1),
});

export const lifecycleSchema = z.object({
  birth: worldBirthSchema.optional(),
  afterlife: worldAfterlifeSchema.optional(),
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
  lifecycle: lifecycleSchema.optional(),
});

export type AuthorManifest = z.infer<typeof manifestSchema>;
