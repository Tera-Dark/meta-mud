export type Id = string;

export type FlagValue = boolean | number | string;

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

export interface StatDef {
  id: Id;
  name: string;
  kind: 'base' | 'derived' | 'resource';
  default?: number;
  formula?: string;
  max?: string;
  hidden?: boolean;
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
  | 'inventory';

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
  };
  stats: StatDef[];
  equipmentSlots: SlotDef[];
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
}

export interface AreaDef {
  id: Id;
  name: string;
  description?: string;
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
}

export interface WorldBundle {
  manifest: WorldManifest;
  areas: Record<Id, AreaDef>;
  rooms: Record<Id, RoomDef>;
  items: Record<Id, ItemDef>;
  npcs: Record<Id, NpcDef>;
  dialogues?: Record<Id, DialogueDef>;
  events?: Record<Id, WorldEventDef>;
  quests?: Record<Id, QuestDef>;
  clues?: Record<Id, ClueDef>;
}
