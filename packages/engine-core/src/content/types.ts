export type Id = string;

export type FlagValue = boolean | number | string;

export type WeaponType = string;

export type MoveAnimKind =
  | 'slash'
  | 'thrust'
  | 'heavy'
  | 'palm'
  | 'kick'
  | 'sweep'
  | 'flurry'
  | 'dodge'
  | 'guard'
  | 'heal'
  | 'charge';

export interface CombatConfigDef {
  hpStat: Id;
  energyStat?: Id;
  attackStat: Id;
  dodgeStat?: Id;
  defenseStat?: Id;
  critStat?: Id;
  weaponSlot?: Id;
  defaultWeaponType?: WeaponType;
}

export interface SkillSlotDef {
  id: Id;
  name: string;
  kind: 'weapon' | 'unarmed' | 'dodge' | 'passive';
}

export interface SkillModifierDef {
  stat: Id;
  addPerTier?: number;
  mulPerTier?: number;
  tierLevels?: number;
}

export interface SkillMoveDef {
  id: Id;
  name: string;
  minLevel: number;
  type: 'attack' | 'active';
  power: number;
  hitBonus?: number;
  cost?: number;
  cooldown?: number;
  chargeTurns?: number;
  interruptThreshold?: number;
  interruptBonus?: number;
  castMs?: number;
  anim: MoveAnimKind;
  text: string;
  healRatio?: number;
  effects?: Effect[];
}

export interface SkillTierDef {
  minLevel: number;
  name: string;
  color?: string;
  powerBonus?: number;
}

export interface SkillSystemConfig {
  tiers?: SkillTierDef[];
  realmLevelCaps?: Record<Id, number>;
  practiceXp?: number;
  comprehendStat?: Id;
  comprehendCost?: number;
  comprehendXp?: number;
  comprehendLabel?: string;
}

export type ItemCategory = 'equipment' | 'consumable' | 'misc';

export interface InventoryConfig {
  baseSlots: number;
  maxSlots: number;
  slotLabel?: string;
}

export interface SkillDef {
  id: Id;
  name: string;
  slot: Id;
  weaponTypes?: WeaponType[];
  description: string;
  rarity?: string;
  maxLevel: number;
  modifiers?: SkillModifierDef[];
  moves: SkillMoveDef[];
}

export interface NpcCombatDef {
  hp: number;
  energy?: number;
  attack: number;
  defense?: number;
  dodge?: number;
  weaponType?: WeaponType;
  weaponName?: string;
  skillName?: string;
  sparAllowed?: boolean;
  hostile?: boolean;
  moves: SkillMoveDef[];
  onVictory?: Effect[];
  onDefeat?: Effect[];
}

export interface Condition {
  type: string;
  [k: string]: unknown;
}

export interface Effect {
  type: string;
  [k: string]: unknown;
}

export interface ModifierDef {
  stat: Id;
  add?: number;
  /** 百分比加成，例如 0.1 表示 +10%。 */
  mul?: number;
}

export type StatGroupId =
  | 'primary'
  | 'vital'
  | 'combat'
  | 'progression'
  | 'economy'
  | 'social'
  | 'custom';

export type StatFormat = 'integer' | 'percent' | 'decimal';

export interface StatDef {
  id: Id;
  name: string;
  kind: 'base' | 'derived' | 'resource';
  default?: number;
  formula?: string;
  max?: string;
  hidden?: boolean;
  group?: StatGroupId;
  groupLabel?: string;
  description?: string;
  format?: StatFormat;
  min?: number;
  maxValue?: number;
  order?: number;
}

export interface SlotDef {
  id: Id;
  name: string;
}

export interface RarityDef {
  name: string;
  color?: string;
}

export interface ThemeDef {
  colors?: Partial<
    Record<
      'paper' | 'paperDeep' | 'ink' | 'inkLight' | 'accent' | 'gold' | 'line',
      string
    >
  >;
  fonts?: {
    body?: string;
    title?: string;
  };
}

export interface ItemStack {
  item: Id;
  count: number;
}

export interface ConditionalText {
  when?: Condition;
  text: string;
}

export interface PropActionDef {
  id: Id;
  label: string;
  visibleIf?: Condition;
  requires?: Condition;
  blockedText?: string;
  effects: Effect[];
}

export interface UseItemReactionDef {
  item: Id;
  consume?: boolean;
  requires?: Condition;
  blockedText?: string;
  effects: Effect[];
}

export type PropPuzzleDef =
  | {
      kind: 'sequence';
      steps: string[];
      options: string[];
      prompt?: string;
      resetOnWrong?: boolean;
      wrongEffects?: Effect[];
      solvedFlag?: Id;
      solvedEffects: Effect[];
    }
  | {
      kind: 'code';
      answers: string[];
      prompt?: string;
      caseSensitive?: boolean;
      wrongEffects?: Effect[];
      solvedFlag?: Id;
      solvedEffects: Effect[];
    };

export interface PropDef {
  id: Id;
  name: string;
  description: string;
  visibleIf?: Condition;
  actions: PropActionDef[];
  useItem?: UseItemReactionDef[];
  puzzle?: PropPuzzleDef;
  initialState?: Record<string, FlagValue>;
}

export interface NpcScheduleDef {
  hours: number[];
  room: Id;
}

export type NpcActionDef = PropActionDef;

export interface NpcShopItemDef {
  item: Id;
  price: number;
  requires?: Condition;
  blockedText?: string;
}

export interface NpcShopDef {
  sellRate?: number;
  items: NpcShopItemDef[];
}

export interface NpcGiftPrefDef {
  item: Id;
  delta: number;
  response?: string;
  effects?: Effect[];
}

export interface DialogueChoiceDef {
  id: Id;
  text: string;
  visibleIf?: Condition;
  requires?: Condition;
  blockedText?: string;
  effects?: Effect[];
  next?: Id;
}

export interface DialogueNodeDef {
  id: Id;
  speaker?: string;
  text: string;
  effects?: Effect[];
  choices: DialogueChoiceDef[];
}

export interface DialogueDef {
  id: Id;
  start: Id;
  nodes: Record<Id, DialogueNodeDef>;
}

export type EventTrigger =
  | { type: 'enterRoom'; room?: Id }
  | { type: 'takeItem'; item?: Id }
  | { type: 'flagChanged'; flag: Id }
  | { type: 'talk'; npc?: Id }
  | { type: 'search'; room?: Id }
  | { type: 'timeHour'; hours: number[] };

export interface WorldEventDef {
  id: Id;
  trigger: EventTrigger;
  once?: boolean;
  cond?: Condition;
  effects: Effect[];
}

export interface QuestObjectiveDef {
  id: Id;
  text: string;
  doneIf: Condition;
}

export interface QuestStageDef {
  id: Id;
  title: string;
  description: string;
  objectives?: QuestObjectiveDef[];
  next?: Id;
  onComplete?: Effect[];
}

export interface QuestDef {
  id: Id;
  title: string;
  description: string;
  stages: QuestStageDef[];
  onComplete?: Effect[];
}

export interface ClueDef {
  id: Id;
  title: string;
  content: string;
  category?: string;
}

export type OnboardingHighlight =
  | 'search'
  | 'map'
  | 'entities'
  | 'compass'
  | 'scripts'
  | 'quickbar'
  | 'quests'
  | 'clues'
  | 'inventory'
  | 'skills'
  | 'character';

export type StatusBlockedAction =
  | 'combat_real'
  | 'combat_spar'
  | 'breakthrough'
  | 'practice'
  | 'comprehend'
  | 'dungeon'
  | 'idle_train';

export interface StatusEffectDef {
  id: Id;
  name: string;
  description: string;
  severity: 'debuff' | 'buff';
  durationTicks: number;
  modifiers?: ModifierDef[];
  blockedActions?: StatusBlockedAction[];
  blockedMessage?: string;
  cureHint?: string;
  badgeColor?: string;
  tickInterval?: number;
  tickStats?: Record<Id, number>;
  tickMessage?: string;
  damageOutMul?: number;
  damageInMul?: number;
  reflectRatio?: number;
}

export interface OnboardingStepDef {
  id: Id;
  title: string;
  hint: string;
  highlight?: OnboardingHighlight;
  doneIf?: Condition;
}

export interface OnboardingDef {
  introText?: string;
  steps: OnboardingStepDef[];
  completionText?: string;
}

export interface BirthStatRollDef {
  stat: Id;
  min: number;
  max: number;
}

export interface BirthOriginDef {
  id: Id;
  name: string;
  summary?: string;
  description: string;
  statBonuses?: Record<Id, number>;
  items?: ItemStack[];
  flags?: Record<Id, FlagValue>;
  startRoom?: Id;
}

export interface BirthTalentDef {
  id: Id;
  name: string;
  rarity?: string;
  description: string;
  statBonuses?: Record<Id, number>;
  flags?: Record<Id, FlagValue>;
}

export interface WorldBirthDef {
  realmName: string;
  realmIntro: string;
  guideName?: string;
  guideLine?: string;
  confirmLabel?: string;
  rerollLabel?: string;
  defaultName?: string;
  identities?: string[];
  rollStats?: BirthStatRollDef[];
  rollPool?: {
    minTotal?: number;
    maxTotal?: number;
  };
  maxTalents?: number;
  origins?: BirthOriginDef[];
  talents?: BirthTalentDef[];
}

export interface AfterlifeOptionDef {
  id: Id;
  label: string;
  description: string;
  mode: 'revive' | 'reincarnate';
  room?: Id;
  hpRatio?: number;
  energyRatio?: number;
  statPenalties?: Record<Id, number>;
  keepInventory?: boolean;
  keepSkills?: boolean;
  applyStatus?: {
    status: Id;
    durationTicks?: number;
  };
  message?: string;
}

export interface WorldAfterlifeDef {
  realmName: string;
  realmIntro: string;
  guideName?: string;
  guideLine?: string;
  reviveOptions: AfterlifeOptionDef[];
}

export type BackdropKind =
  | 'town_square'
  | 'inn_lantern'
  | 'forge_ember'
  | 'bamboo_mist'
  | 'well_courtyard'
  | 'cellar_vault'
  | 'city_gate'
  | 'medicine_hall'
  | 'tea_pavilion'
  | 'street_market'
  | 'mountain_arena'
  | 'cyber_skyline'
  | 'mystic_realm'
  | 'ancient_temple'
  | 'sword_tomb'
  | 'mine_cavern';

export interface BackdropDef {
  kind: BackdropKind;
  tint?: string;
  intensity?: number;
  image?: string;
}

export interface RealmTierDef {
  id: Id;
  name: string;
  badge?: string;
  title?: string;
  description: string;
  requirements?: Condition[];
  requirementHints?: string[];
  costStats?: Record<Id, number>;
  modifiers?: ModifierDef[];
  onBreakthrough?: Effect[];
  breakthroughCastMs?: number;
}

export interface WorldProgressionDef {
  label?: string;
  actionLabel?: string;
  realms: RealmTierDef[];
}

export type PortraitPresetId =
  | 'wanderer_m'
  | 'wanderer_f'
  | 'scholar'
  | 'blade_rogue'
  | 'songfeng_heir'
  | 'grandmaster'
  | 'underworld_walker'
  | 'cyber_runner'
  | 'arcane_sage'
  | 'male_01'
  | 'male_02'
  | 'male_03'
  | 'male_04'
  | 'male_05'
  | 'male_06'
  | 'male_07'
  | 'male_08'
  | 'male_09'
  | 'male_10'
  | 'female_01'
  | 'female_02'
  | 'female_03'
  | 'female_04'
  | 'female_05'
  | 'female_06'
  | 'female_07'
  | 'female_08'
  | 'female_09'
  | 'female_10'
  | 'special_songfeng_heir'
  | 'special_grandmaster'
  | 'special_underworld'
  | 'special_temple_zen'
  | 'special_frost_sword'
  | 'special_event_star';

export interface AppearanceDef {
  id: Id;
  name: string;
  preset: PortraitPresetId;
  category: 'default' | 'special';
  description: string;
  gender?: 'male' | 'female' | 'neutral';
  beautyTier?: number;
  beautyLabel?: string;
  image?: string;
  sourceTag?: string;
  unlockHint?: string;
  unlockIf?: Condition;
  accentColor?: string;
  badge?: string;
}

export interface DungeonDef {
  id: Id;
  name: string;
  description: string;
  areaId: Id;
  entryRoom: Id;
  difficulty: 'normal' | 'hard' | 'nightmare' | 'event';
  recommendedRealm?: Id;
  bossNpcId?: Id;
  clearFlag?: Id;
  resetFlags?: Id[];
  requires?: Condition[];
  requirementHints?: string[];
  cooldownTicks?: number;
  dailyLimit?: number;
  firstClearRewards?: Effect[];
  firstClearSummary?: string;
  repeatRewards?: Effect[];
  repeatSummary?: string;
  coverBackdrop?: BackdropKind;
  comingSoon?: boolean;
  unlockAppearanceId?: Id;
}

export interface IdleDropEntry {
  item: Id;
  chance: number;
  count?: number;
}

export interface IdleSkillXpReward {
  slot?: Id;
  skillId?: Id;
  amount: number;
}

export interface IdleActivityDef {
  id: Id;
  name: string;
  category: 'meditate' | 'gather' | 'train' | 'craft';
  description: string;
  cycleTicks: number;
  allowedRooms?: Id[];
  recommendedRoom?: Id;
  allowWhileWeakened?: boolean;
  requires?: Condition[];
  requirementHint?: string;
  rewards: {
    stats?: Record<Id, number>;
    skillXp?: IdleSkillXpReward;
    dropTable?: IdleDropEntry[];
  };
  rewardSummary: string;
}

export interface WorldLifecycleDef {
  birth?: WorldBirthDef;
  afterlife?: WorldAfterlifeDef;
}

export interface WorldManifest {
  id: Id;
  name: string;
  version: string;
  description?: string;
  /** M1 固定为 "1"。 */
  engineVersion: string;
  start: {
    room: Id;
    stats?: Record<Id, number>;
    items?: ItemStack[];
    skills?: Array<{ skill: Id; level?: number; equip?: boolean }>;
  };
  stats: StatDef[];
  equipmentSlots: SlotDef[];
  combat?: CombatConfigDef;
  skillSlots?: SkillSlotDef[];
  currencyStat?: Id;
  time: {
    ticksPerHour: number;
    hourNames: string[];
    startHour: number;
  };
  globalFlags: Id[];
  idRenames: Record<Id, Id>;
  plugins: string[];
  theme?: ThemeDef;
  terms?: Record<string, string>;
  rarities?: Record<string, RarityDef>;
  onboarding?: OnboardingDef;
  mapReveal?: 'all' | 'fog';
  lifecycle?: WorldLifecycleDef;
  progression?: WorldProgressionDef;
  appearances?: AppearanceDef[];
  inventory?: InventoryConfig;
  skillSystem?: SkillSystemConfig;
  statusEffects?: StatusEffectDef[];
  dungeons?: DungeonDef[];
  idleActivities?: IdleActivityDef[];
}

export interface AreaDef {
  id: Id;
  name: string;
  description?: string;
  backdrop?: BackdropDef;
  isDungeon?: boolean;
}

export interface ExitDef {
  dir: string;
  to: Id;
  visibleIf?: Condition;
  requires?: Condition;
  blockedText?: string;
}

export interface RoomDef {
  id: Id;
  area: Id;
  name: string;
  description: string;
  descriptions?: ConditionalText[];
  pos?: { x: number; y: number };
  exits: ExitDef[];
  items: ItemStack[];
  npcs: Id[];
  props?: PropDef[];
  searchEffects?: Effect[];
  backdrop?: BackdropDef;
  behaviors?: string[];
}

export interface ItemDef {
  id: Id;
  name: string;
  description: string;
  stackable: boolean;
  maxStack: number;
  slot?: Id;
  modifiers: ModifierDef[];
  use?: Effect[];
  consumable: boolean;
  value: number;
  tags: string[];
  rarity?: string;
  category?: ItemCategory;
  weaponType?: WeaponType;
  castMs?: number;
}

export interface NpcDef {
  id: Id;
  name: string;
  description: string;
  title?: string;
  role?: string;
  greetings?: ConditionalText[];
  dialogue?: Id;
  visibleIf?: Condition;
  schedule?: NpcScheduleDef[];
  useItem?: UseItemReactionDef[];
  actions?: NpcActionDef[];
  shop?: NpcShopDef;
  gifts?: NpcGiftPrefDef[];
  defaultGiftDelta?: number;
  combat?: NpcCombatDef;
}

export interface WorldBundle {
  manifest: WorldManifest;
  areas: Record<Id, AreaDef>;
  rooms: Record<Id, RoomDef>;
  items: Record<Id, ItemDef>;
  npcs: Record<Id, NpcDef>;
  skills?: Record<Id, SkillDef>;
  dialogues?: Record<Id, DialogueDef>;
  events?: Record<Id, WorldEventDef>;
  quests?: Record<Id, QuestDef>;
  clues?: Record<Id, ClueDef>;
}
