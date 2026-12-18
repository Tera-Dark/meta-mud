import { builtinCommands as defaultBuiltinCommands } from '../commands';
import type { Command } from '../commands/types';
import type { Condition, Effect, Id, WorldBundle } from '../content/types';
import type { RngHolder } from '../rng';
import { builtinConditions, createConditionChecker } from '../rules/conditions';
import { builtinEffects } from '../rules/effects';
import type { GameState, LogStyle, PlayerState } from '../state/types';
import { isSameVisibleInstance } from '../systems/dungeon';
import { settleIdleCycles } from '../systems/idle';
import { cleanupPlayerPvpOnDetach } from '../systems/pvp';
import { processPostDispatchTriggers } from '../systems/triggers';
import type {
  CommandContext,
  CommandHandler,
  ConditionHandler,
  EffectContext,
  EffectHandler,
  EvalContext,
} from './context';
import { checkCommandStateGuard } from './cmdGuard';
import type { GameEvent } from './events';
import { type GameEvent as EventAlias, applyEvent, requirePlayer } from './events';
import type { DamageHookPayload, EngineHooks, EnginePlugin } from './plugin';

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
  private _debug: boolean;
  private readonly conditions = new Map<string, ConditionHandler>();
  private readonly effects = new Map<string, EffectHandler>();
  private readonly commands = new Map<string, CommandHandler>();
  private readonly listeners = new Set<ListenerEntry>();
  private readonly hooksList: EngineHooks[] = [];

  constructor(
    bundle: WorldBundle,
    state: GameState,
    opts?: EngineOptions,
    builtinCommands: Record<string, CommandHandler> = defaultBuiltinCommands,
  ) {
    this.bundle = bundle;
    this._state = state;
    this._debug = opts?.debug ?? false;

    registerEntries(this.conditions, builtinConditions);
    registerEntries(this.effects, builtinEffects);
    registerEntries(this.commands, builtinCommands);

    if (opts?.plugins) {
      for (const plugin of opts.plugins) {
        registerEntries(this.conditions, plugin.conditions);
        registerEntries(this.effects, plugin.effects);
        registerEntries(this.commands, plugin.commands);
        if (plugin.hooks) {
          this.hooksList.push(plugin.hooks);
        }
      }
    }
  }

  get state(): GameState {
    return this._state;
  }

  get debug(): boolean {
    return this._debug;
  }

  setDebug(enabled: boolean): void {
    this._debug = enabled;
  }

  private createEvalContext(
    playerId: Id,
    rng: RngHolder = this._state,
  ): EvalContext {
    return {
      bundle: this.bundle,
      state: this._state,
      playerId,
      rng,
    };
  }

  private createCheck(
    evalCtx: EvalContext,
  ): (c: Condition) => boolean {
    return createConditionChecker(this.conditions, evalCtx);
  }

  private buildEffectContext(
    playerId: Id,
    events: GameEvent[],
  ): EffectContext {
    const evalCtx = this.createEvalContext(playerId);
    const check = this.createCheck(evalCtx);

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

    const modifyDamage = (info: DamageHookPayload): number => {
      let currentDamage = info.damage;
      for (const hook of this.hooksList) {
        if (hook.modifyDamage) {
          currentDamage = hook.modifyDamage(
            { ...info, damage: currentDamage },
            effectCtx,
          );
        }
      }
      return Math.max(0, Math.round(currentDamage));
    };

    const effectCtx: EffectContext = {
      ...evalCtx,
      emit,
      check,
      run,
      modifyDamage,
    };

    return effectCtx;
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
    const tickBefore = this._state.world.tick;
    const events: GameEvent[] = [];
    const effectCtx = this.buildEffectContext(playerId, events);

    const commandCtx: CommandContext = {
      ...effectCtx,
      debug: this._debug,
    };

    for (const hook of this.hooksList) {
      if (hook.beforeCommand) {
        const blocked = hook.beforeCommand(cmd, commandCtx);
        if (typeof blocked === 'string') {
          if (events.length > 0) {
            throw new Error(
              `开发错误：beforeCommand 钩子在已发射 ${events.length} 个事件后拦截指令 "${cmd.type}"`,
            );
          }
          return { ok: false, error: blocked, events: [] };
        }
      }
    }

    const guardBlocked = checkCommandStateGuard(cmd, this._state, playerId);
    if (typeof guardBlocked === 'string') {
      return { ok: false, error: guardBlocked, events: [] };
    }

    const rejection = handler(cmd, commandCtx);
    if (typeof rejection === 'string') {
      if (events.length > 0) {
        throw new Error(
          `开发错误：指令 "${cmd.type}" 在已发射 ${events.length} 个事件后返回了拒绝信息 "${rejection}"`,
        );
      }
      return { ok: false, error: rejection, events: [] };
    }

    // 跳过离线大段补算的时间触发器，避免离线期间触发剧情
    const isLargeCatchUpTick =
      cmd.type === 'tick' &&
      typeof cmd.ticks === 'number' &&
      cmd.ticks > this.bundle.manifest.time.ticksPerHour;

    if (!isLargeCatchUpTick && events.length > 0) {
      processPostDispatchTriggers({
        initialPlayerId: playerId,
        events,
        tickBeforeCommand: tickBefore,
        createEffectContext: (pid) => this.buildEffectContext(pid, events),
      });
    }

    if (
      cmd.type === 'tick' &&
      'ticks' in cmd &&
      typeof cmd.ticks === 'number' &&
      !isLargeCatchUpTick
    ) {
      for (const hook of this.hooksList) {
        hook.onTick?.(cmd.ticks, effectCtx);
      }
    }

    if (events.length > 0) {
      for (const hook of this.hooksList) {
        hook.afterEvents?.(events as readonly EventAlias[], effectCtx);
      }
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

  /**
   * 将在线玩家状态动态挂载到当前权威世界实例，并向同房其他在线玩家广播抵达消息。
   */
  attachPlayer(player: PlayerState): void {
    this._state.players[player.id] = player;
    const events: GameEvent[] = [];
    for (const other of Object.values(this._state.players)) {
      if (
        other.id !== player.id &&
        other.room === player.room &&
        isSameVisibleInstance(player, other)
      ) {
        const ev: GameEvent = {
          type: 'log',
          playerId: other.id,
          text: `「${player.name}」踏入了此地。`,
          style: 'system',
        };
        applyEvent(this._state, this.bundle, ev);
        events.push(ev);
      }
    }
    for (const entry of [...this.listeners]) {
      entry.fn(events, this._state);
    }
  }

  /**
   * 从权威世界实例安全卸载玩家并返回其最终状态（保留挂机等持久状态以便离线续算）。
   */
  detachPlayer(playerId: Id): PlayerState | undefined {
    if (!Object.hasOwn(this._state.players, playerId)) {
      return undefined;
    }
    const player = this._state.players[playerId]!;
    const events: GameEvent[] = [
      ...cleanupPlayerPvpOnDetach(this._state, this.bundle, playerId),
    ];
    for (const other of Object.values(this._state.players)) {
      if (
        other.id !== player.id &&
        other.room === player.room &&
        isSameVisibleInstance(player, other)
      ) {
        const ev: GameEvent = {
          type: 'log',
          playerId: other.id,
          text: `「${player.name}」暂别此地。`,
          style: 'system',
        };
        applyEvent(this._state, this.bundle, ev);
        events.push(ev);
      }
    }
    delete this._state.players[playerId];
    for (const entry of [...this.listeners]) {
      entry.fn(events, this._state);
    }
    return player;
  }

  /**
   * 向指定在线玩家直接追加一条系统或通知日志并触发订阅刷新。
   */
  emitLog(playerId: Id, text: string, style: LogStyle = 'system'): void {
    if (!Object.hasOwn(this._state.players, playerId)) {
      return;
    }
    const ev: GameEvent = {
      type: 'log',
      playerId,
      text,
      style,
    };
    applyEvent(this._state, this.bundle, ev);
    for (const entry of [...this.listeners]) {
      entry.fn([ev], this._state);
    }
  }

  /**
   * 仅针对指定玩家按当前世界时钟补算离线/未结算挂机周期收益（不推进全服时钟）。
   */
  settlePlayerIdle(playerId: Id, maxElapsedTicks = 28800): number {
    const player = Object.hasOwn(this._state.players, playerId)
      ? this._state.players[playerId]
      : undefined;
    if (!player?.activeIdle) {
      return 0;
    }
    const maxStartTick = Math.max(0, this._state.world.tick - maxElapsedTicks);
    if (player.activeIdle.lastSettledTick < maxStartTick) {
      player.activeIdle.lastSettledTick = maxStartTick;
    }
    const events: GameEvent[] = [];
    const effectCtx = this.buildEffectContext(playerId, events);
    const { settledCycles } = settleIdleCycles(effectCtx);
    if (events.length > 0) {
      for (const entry of [...this.listeners]) {
        entry.fn(events, this._state);
      }
    }
    return settledCycles;
  }

  checkCondition(
    c: Condition,
    playerId: Id,
    rng: RngHolder = this._state,
  ): boolean {
    requirePlayer(this._state, playerId);
    const check = this.createCheck(this.createEvalContext(playerId, rng));
    return check(c);
  }
}
