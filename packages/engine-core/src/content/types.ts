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
  pos?: { x: number; y: number };
  exits: ExitDef[];
  items: ItemStack[];
  npcs: Id[];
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
}

export interface WorldBundle {
  manifest: WorldManifest;
  areas: Record<Id, AreaDef>;
  rooms: Record<Id, RoomDef>;
  items: Record<Id, ItemDef>;
  npcs: Record<Id, NpcDef>;
}
