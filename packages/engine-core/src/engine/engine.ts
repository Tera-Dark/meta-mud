import type { Command } from '../commands/types';
import type { Condition, Effect, Id, WorldBundle } from '../content/types';
import { builtinConditions } from '../rules/conditions';
import { builtinEffects } from '../rules/effects';
import type { GameState } from '../state/types';
import type {
  CommandContext,
  CommandHandler,
  ConditionHandler,
  EffectContext,
  EffectHandler,
  EvalContext,
} from './context';
import { type GameEvent, applyEvent, requirePlayer } from './events';
import type { EnginePlugin } from './plugin';

export type DispatchResult =
  | { ok: true; events: GameEvent[] }
  | { ok: false; error: string; events: [] };

export interface EngineOptions {
  plugins?: EnginePlugin[];
  debug?: boolean;
}

type StateListener = (events: GameEvent[], state: GameState) => void;

interface ListenerEntry {
  fn: StateListener;
}

function registerEntries<T>(
  target: Map<string, T>,
  source: Record<string, T> | undefined,
): void {
  if (!source) {
    return;
  }
  for (const [key, handler] of Object.entries(source)) {
    target.set(key, handler);
  }
}

/**
 * 游戏核心调度器：校验指令、执行条件与效果、原子发射事件并通知订阅者。
 */
export class Engine {
  readonly bundle: WorldBundle;
  private readonly _state: GameState;
  private readonly debug: boolean;
  private readonly conditions = new Map<string, ConditionHandler>();
  private readonly effects = new Map<string, EffectHandler>();
  private readonly commands = new Map<string, CommandHandler>();
  private readonly listeners = new Set<ListenerEntry>();

  constructor(
    bundle: WorldBundle,
    state: GameState,
    opts?: EngineOptions,
    builtinCommands: Record<string, CommandHandler> = {},
  ) {
    this.bundle = bundle;
    this._state = state;
    this.debug = opts?.debug ?? false;

    registerEntries(this.conditions, builtinConditions);
    registerEntries(this.effects, builtinEffects);
    registerEntries(this.commands, builtinCommands);

    if (opts?.plugins) {
      for (const plugin of opts.plugins) {
        registerEntries(this.conditions, plugin.conditions);
        registerEntries(this.effects, plugin.effects);
        registerEntries(this.commands, plugin.commands);
      }
    }
  }

  get state(): GameState {
    return this._state;
  }

  private createEvalContext(playerId: Id): EvalContext {
    return {
      bundle: this.bundle,
      state: this._state,
      playerId,
      rng: this._state,
    };
  }

  private createCheck(
    evalCtx: EvalContext,
  ): (c: Condition) => boolean {
    const condCtx: EvalContext & { check(c: Condition): boolean } = {
      ...evalCtx,
      check: (c) => check(c),
    };
    const check = (c: Condition): boolean => {
      const handler = this.conditions.get(c.type);
      if (!handler) {
        throw new Error(`未知条件类型：${c.type}`);
      }
      return handler(c, condCtx);
    };
    return check;
  }

  dispatch(cmd: Command): DispatchResult {
    const handler = this.commands.get(cmd.type);
    if (!handler) {
      return { ok: false, error: `未知指令：${cmd.type}`, events: [] };
    }

    const rawPlayerId = 'playerId' in cmd ? cmd.playerId : undefined;
    if (rawPlayerId !== undefined) {
      if (
        typeof rawPlayerId !== 'string' ||
        !Object.hasOwn(this._state.players, rawPlayerId)
      ) {
        return {
          ok: false,
          error: `玩家不存在：${String(rawPlayerId)}`,
          events: [],
        };
      }
    }

    const playerId = rawPlayerId ?? '';
    const evalCtx = this.createEvalContext(playerId);
    const check = this.createCheck(evalCtx);
    const events: GameEvent[] = [];

    const emit = (ev: GameEvent): void => {
      applyEvent(this._state, this.bundle, ev);
      events.push(ev);
    };

    const run = (effects: Effect[]): void => {
      for (const eff of effects) {
        const effHandler = this.effects.get(eff.type);
        if (!effHandler) {
          throw new Error(`未知效果类型：${eff.type}`);
        }
        effHandler(eff, effectCtx);
      }
    };

    const effectCtx: EffectContext = {
      ...evalCtx,
      emit,
      check,
      run,
    };

    const commandCtx: CommandContext = {
      ...effectCtx,
      debug: this.debug,
    };

    const rejection = handler(cmd, commandCtx);
    if (typeof rejection === 'string') {
      if (events.length > 0) {
        throw new Error(
          `开发错误：指令 "${cmd.type}" 在已发射 ${events.length} 个事件后返回了拒绝信息 "${rejection}"`,
        );
      }
      return { ok: false, error: rejection, events: [] };
    }

    for (const entry of [...this.listeners]) {
      entry.fn(events, this._state);
    }

    return { ok: true, events };
  }

  subscribe(listener: StateListener): () => void {
    const entry: ListenerEntry = { fn: listener };
    this.listeners.add(entry);
    return () => {
      this.listeners.delete(entry);
    };
  }

  checkCondition(c: Condition, playerId: Id): boolean {
    requirePlayer(this._state, playerId);
    const check = this.createCheck(this.createEvalContext(playerId));
    return check(c);
  }
}
