import { z } from 'zod';
import '../errors';

export const backdropKindSchema = z.enum([
  'town_square',
  'inn_lantern',
  'forge_ember',
  'bamboo_mist',
  'well_courtyard',
  'cellar_vault',
  'city_gate',
  'medicine_hall',
  'tea_pavilion',
  'street_market',
  'mountain_arena',
  'cyber_skyline',
  'mystic_realm',
  'ancient_temple',
  'sword_tomb',
  'mine_cavern',
]);

export const backdropSchema = z.object({
  kind: backdropKindSchema,
  tint: z.string().min(1).optional(),
  intensity: z.number().min(0.05).max(1).optional(),
  image: z.string().min(1).optional(),
});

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
  'skills',
  'character',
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
  applyStatus: z
    .object({
      status: z.string().min(1),
      durationTicks: z.number().int().min(1).optional(),
    })
    .optional(),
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

const realmModifierSchema = z.object({
  stat: z.string().min(1),
  add: z.number().optional(),
  mul: z.number().optional(),
});

export const realmTierSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  badge: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  description: z.string(),
  requirements: z.array(z.unknown()).optional(),
  requirementHints: z.array(z.string().min(1)).optional(),
  costStats: z.record(z.string().min(1), z.number().positive()).optional(),
  modifiers: z.array(realmModifierSchema).optional(),
  onBreakthrough: z.array(z.unknown()).optional(),
  breakthroughCastMs: z.number().int().min(100).max(10000).optional(),
});

export const worldProgressionSchema = z.object({
  label: z.string().min(1).optional(),
  actionLabel: z.string().min(1).optional(),
  realms: z.array(realmTierSchema).min(1),
});

export const portraitPresetSchema = z.enum([
  'wanderer_m',
  'wanderer_f',
  'scholar',
  'blade_rogue',
  'songfeng_heir',
  'grandmaster',
  'underworld_walker',
  'cyber_runner',
  'arcane_sage',
  'male_01',
  'male_02',
  'male_03',
  'male_04',
  'male_05',
  'male_06',
  'male_07',
  'male_08',
  'male_09',
  'male_10',
  'female_01',
  'female_02',
  'female_03',
  'female_04',
  'female_05',
  'female_06',
  'female_07',
  'female_08',
  'female_09',
  'female_10',
  'special_songfeng_heir',
  'special_grandmaster',
  'special_underworld',
  'special_temple_zen',
  'special_frost_sword',
  'special_event_star',
]);

export const appearanceDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  preset: portraitPresetSchema,
  category: z.enum(['default', 'special']),
  description: z.string(),
  gender: z.enum(['male', 'female', 'neutral']).optional(),
  beautyTier: z.number().int().min(1).max(10).optional(),
  beautyLabel: z.string().min(1).optional(),
  image: z.string().min(1).optional(),
  sourceTag: z.string().min(1).optional(),
  unlockHint: z.string().min(1).optional(),
  unlockIf: z.unknown().optional(),
  accentColor: z.string().min(1).optional(),
  badge: z.string().min(1).optional(),
});

export const inventoryConfigSchema = z
  .object({
    baseSlots: z.number().int().min(1),
    maxSlots: z.number().int().min(1),
    slotLabel: z.string().min(1).optional(),
  })
  .refine((v) => v.maxSlots >= v.baseSlots, {
    message: 'maxSlots 不得小于 baseSlots',
  });

export const skillTierSchema = z.object({
  minLevel: z.number().int().min(1),
  name: z.string().min(1),
  color: z.string().min(1).optional(),
  powerBonus: z.number().finite().min(0).optional(),
});

export const skillSystemSchema = z.object({
  tiers: z.array(skillTierSchema).min(1).optional(),
  realmLevelCaps: z.record(z.string().min(1), z.number().int().min(1)).optional(),
  practiceXp: z.number().int().min(1).optional(),
  comprehendStat: z.string().min(1).optional(),
  comprehendCost: z.number().positive().optional(),
  comprehendXp: z.number().int().min(1).optional(),
  comprehendLabel: z.string().min(1).optional(),
});

export const statusBlockedActionSchema = z.enum([
  'combat_real',
  'combat_spar',
  'breakthrough',
  'practice',
  'comprehend',
  'dungeon',
  'idle_train',
]);

export const dungeonDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  areaId: z.string().min(1),
  entryRoom: z.string().min(1),
  difficulty: z.enum(['normal', 'hard', 'nightmare', 'event']),
  recommendedRealm: z.string().min(1).optional(),
  bossNpcId: z.string().min(1).optional(),
  clearFlag: z.string().min(1).optional(),
  resetFlags: z.array(z.string().min(1)).optional(),
  requires: z.array(z.unknown()).optional(),
  requirementHints: z.array(z.string().min(1)).optional(),
  cooldownTicks: z.number().int().min(0).optional(),
  dailyLimit: z.number().int().min(1).optional(),
  firstClearRewards: z.array(z.unknown()).optional(),
  firstClearSummary: z.string().min(1).optional(),
  repeatRewards: z.array(z.unknown()).optional(),
  repeatSummary: z.string().min(1).optional(),
  coverBackdrop: backdropKindSchema.optional(),
  comingSoon: z.boolean().optional(),
  unlockAppearanceId: z.string().min(1).optional(),
});

export const idleDropEntrySchema = z.object({
  item: z.string().min(1),
  chance: z.number().min(0).max(1),
  count: z.number().int().min(1).optional(),
});

export const idleSkillXpRewardSchema = z.object({
  slot: z.string().min(1).optional(),
  skillId: z.string().min(1).optional(),
  amount: z.number().int().min(1),
});

export const idleActivityDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['meditate', 'gather', 'train', 'craft']),
  description: z.string(),
  cycleTicks: z.number().int().min(1),
  allowedRooms: z.array(z.string().min(1)).optional(),
  recommendedRoom: z.string().min(1).optional(),
  allowWhileWeakened: z.boolean().optional(),
  requires: z.array(z.unknown()).optional(),
  requirementHint: z.string().min(1).optional(),
  rewards: z.object({
    stats: z.record(z.string().min(1), z.number().finite()).optional(),
    skillXp: idleSkillXpRewardSchema.optional(),
    dropTable: z.array(idleDropEntrySchema).optional(),
  }),
  rewardSummary: z.string().min(1),
});

export const statusEffectDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  severity: z.enum(['debuff', 'buff']),
  durationTicks: z.number().int().min(1),
  modifiers: z.array(realmModifierSchema).optional(),
  blockedActions: z.array(statusBlockedActionSchema).optional(),
  blockedMessage: z.string().min(1).optional(),
  cureHint: z.string().min(1).optional(),
  badgeColor: z.string().min(1).optional(),
  tickInterval: z.number().int().min(1).optional(),
  tickStats: z.record(z.string(), z.number().finite()).optional(),
  tickMessage: z.string().min(1).optional(),
  damageOutMul: z.number().finite().min(0).optional(),
  damageInMul: z.number().finite().min(0).optional(),
  reflectRatio: z.number().finite().min(0).optional(),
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
  progression: worldProgressionSchema.optional(),
  appearances: z.array(appearanceDefSchema).optional(),
  inventory: inventoryConfigSchema.optional(),
  skillSystem: skillSystemSchema.optional(),
  statusEffects: z.array(statusEffectDefSchema).optional(),
  dungeons: z.array(dungeonDefSchema).optional(),
  idleActivities: z.array(idleActivityDefSchema).optional(),
});

export type AuthorManifest = z.infer<typeof manifestSchema>;
