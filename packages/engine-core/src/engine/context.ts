import type { Command } from '../commands/types';
import type { Condition, Effect, Id, WorldBundle } from '../content/types';
import type { RngHolder } from '../rng';
import type { GameState } from '../state/types';
import type { GameEvent } from './events';
import type { DamageHookPayload } from './plugin';

export interface EvalContext {
  bundle: WorldBundle;
  state: GameState;
  playerId: Id;
  rng: RngHolder;
}

export interface EffectContext extends EvalContext {
  emit(ev: GameEvent): void;
  check(c: Condition): boolean;
  run(effects: Effect[]): void;
  modifyDamage?(info: DamageHookPayload): number;
}

export interface CommandContext extends EffectContext {
  debug: boolean;
}

export type ConditionHandler = (
  params: Condition,
  ctx: EvalContext & { check(c: Condition): boolean },
) => boolean;

export type EffectHandler = (params: Effect, ctx: EffectContext) => void;

export type CommandHandler = (cmd: Command, ctx: CommandContext) => string | void;
