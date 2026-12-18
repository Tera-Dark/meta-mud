import type { Command } from '../commands/types';
import type { Id } from '../content/types';
import type {
  CommandContext,
  CommandHandler,
  ConditionHandler,
  EffectContext,
  EffectHandler,
} from './context';
import type { GameEvent } from './events';

export interface DamageHookPayload {
  attackerSide: 'player' | 'enemy';
  attackerId: Id;
  defenderId: Id;
  moveId: Id;
  moveName: string;
  baseDamage: number;
  damage: number;
  isCrit: boolean;
  isDefending: boolean;
}

export interface EngineHooks {
  beforeCommand?(cmd: Command, ctx: CommandContext): string | void;
  afterEvents?(events: readonly GameEvent[], ctx: EffectContext): void;
  onTick?(ticks: number, ctx: EffectContext): void;
  modifyDamage?(info: DamageHookPayload, ctx: EffectContext): number;
}

export interface EnginePlugin {
  name: string;
  conditions?: Record<string, ConditionHandler>;
  effects?: Record<string, EffectHandler>;
  commands?: Record<string, CommandHandler>;
  hooks?: EngineHooks;
}
