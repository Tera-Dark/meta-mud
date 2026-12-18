import {
  type AreaMapView,
  type Command,
  type DispatchResult,
  Engine,
  type GameState,
  type Id,
  type OnboardingView,
  type ParseTextResult,
  type PathfindResult,
  type WorldBundle,
  findPathToRoom,
  getAreaMapView,
  getClueView,
  getCombatView,
  getDialogueView,
  getDungeonView,
  getIdleView,
  getOnboardingView,
  getPlayerView,
  getPvpView,
  getQuestView,
  getRoomView,
  getSkillView,
  parseTextCommand,
  serializeSave,
} from '@mud/engine-core';
import { writeSlot } from '../persistence/saveStore';
import type { GameSessionLike, GameSnapshot } from './sessionTypes';

export const TICK_INTERVAL_MS = 1000;
export const AUTOSAVE_INTERVAL_MS = 30_000;
export const DEBOUNCE_SAVE_MS = 2000;
export const MAX_OFFLINE_TICKS = 43200;

export type TimerHandle = ReturnType<typeof globalThis.setTimeout>;

export interface SessionDeps {
  now(): number;
  write(json: string): Promise<void>;
  setInterval(fn: () => void, ms: number): TimerHandle;
  clearInterval(id: TimerHandle): void;
  setTimeout(fn: () => void, ms: number): TimerHandle;
  clearTimeout(id: TimerHandle): void;
}

function createDefaultDeps(worldId: string, slot: number): SessionDeps {
  return {
    now: () => Date.now(),
    write: (json: string) => writeSlot(worldId, slot, json),
    setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
    clearInterval: (id) => globalThis.clearInterval(id),
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id) => globalThis.clearTimeout(id),
  };
}

/**
 * 管理单机单局游戏的引擎实例、每秒时间循环、切后台补算与本地自动存档。
 */
export class GameSession implements GameSessionLike {
  readonly mode = 'local' as const;
  readonly bundle: WorldBundle;
  readonly slot: number;
  readonly engine: Engine;
  readonly playerId: Id;

  private readonly deps: SessionDeps;
  private tickTimer: TimerHandle | undefined;
  private autoSaveTimer: TimerHandle | undefined;
  private debounceTimer: TimerHandle | undefined;
  private lastTickAt: number;
  private lastHiddenAt: number | undefined;
  private hidden = false;
  private started = false;
  private _version = 0;

  constructor(
    bundle: WorldBundle,
    state: GameState,
    slot: number,
    deps?: Partial<SessionDeps>,
  ) {
    this.bundle = bundle;
    this.slot = slot;
    this.deps = {
      ...createDefaultDeps(bundle.manifest.id, slot),
      ...deps,
    };

    const playerIds = Object.keys(state.players);
    const primaryId = playerIds[0];
    if (!primaryId) {
      throw new Error('游戏状态中缺少玩家数据');
    }
    this.playerId = primaryId;

    this.engine = new Engine(bundle, state);
    this.engine.subscribe(() => {
      this._version += 1;
    });
    this.lastTickAt = this.deps.now();
  }

  get version(): number {
    return this._version;
  }

  get debug(): boolean {
    return this.engine.debug;
  }

  setDebug(enabled: boolean): void {
    this.engine.setDebug(enabled);
  }

  subscribe(listener: () => void): () => void {
    return this.engine.subscribe(listener);
  }

  getSnapshot(): GameSnapshot {
    const playerState = this.engine.state.players[this.playerId];
    return {
      room: getRoomView(this.engine, this.playerId),
      player: getPlayerView(this.engine, this.playerId),
      map: getAreaMapView(this.engine, this.playerId),
      quests: getQuestView(this.engine, this.playerId),
      clues: getClueView(this.engine, this.playerId),
      skills: getSkillView(this.engine, this.playerId),
      combat: getCombatView(this.engine, this.playerId),
      pvp: getPvpView(this.engine, this.playerId),
      dialogue: getDialogueView(this.engine, this.playerId),
      dungeon: getDungeonView(this.engine, this.playerId),
      idle: getIdleView(this.engine, this.playerId),
      log: playerState ? playerState.log.slice() : [],
    };
  }

  getAreaMapView(areaId?: Id): AreaMapView {
    return getAreaMapView(this.engine, this.playerId, areaId);
  }

  getOnboardingView(manualDone?: ReadonlySet<Id>): OnboardingView {
    return getOnboardingView(this.engine, this.playerId, manualDone);
  }

  findPathToRoom(targetRoomId: Id): PathfindResult {
    return findPathToRoom(this.engine, this.playerId, targetRoomId);
  }

  parseTextCommand(input: string, debug = this.debug): ParseTextResult {
    return parseTextCommand(input, {
      bundle: this.bundle,
      state: this.engine.state,
      playerId: this.playerId,
      debug,
    });
  }

  getSeedBase(): number {
    return this.engine.state.rng || 7;
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.hidden = false;
    this.lastTickAt = this.deps.now();

    this.tickTimer = this.deps.setInterval(() => {
      if (this.hidden) {
        return;
      }
      this.lastTickAt = this.deps.now();
      this.engine.dispatch({ type: 'tick', ticks: 1 });
    }, TICK_INTERVAL_MS);

    this.autoSaveTimer = this.deps.setInterval(() => {
      void this.saveNow().catch(() => {});
    }, AUTOSAVE_INTERVAL_MS);
  }

  stop(): void {
    if (this.tickTimer !== undefined) {
      this.deps.clearInterval(this.tickTimer);
      this.tickTimer = undefined;
    }
    if (this.autoSaveTimer !== undefined) {
      this.deps.clearInterval(this.autoSaveTimer);
      this.autoSaveTimer = undefined;
    }
    this.clearDebounce();
    this.started = false;
    this.hidden = false;
  }

  dispatch(cmd: Command): DispatchResult {
    const res = this.engine.dispatch(cmd);
    if (cmd.type !== 'tick' && res.ok) {
      this.scheduleDebouncedSave();
    }
    return res;
  }

  onVisibility(visible: boolean): void {
    if (!visible) {
      this.clearDebounce();
      this.hidden = true;
      this.lastHiddenAt = this.deps.now();
      void this.saveNow().catch(() => {});
      return;
    }

    this.hidden = false;
    const now = this.deps.now();
    const since = this.lastHiddenAt ?? this.lastTickAt;
    this.lastHiddenAt = undefined;
    this.lastTickAt = now;

    const elapsedMs = Math.max(0, now - since);
    const ticks = Math.min(MAX_OFFLINE_TICKS, Math.floor(elapsedMs / 1000));
    if (ticks > 0) {
      this.engine.dispatch({ type: 'tick', ticks });
    }
  }

  exportSave(): string {
    return serializeSave(this.engine.state, { savedAt: this.deps.now() });
  }

  saveNow(): Promise<void> {
    return Promise.resolve(this.deps.write(this.exportSave()));
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== undefined) {
      this.deps.clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
  }

  private scheduleDebouncedSave(): void {
    this.clearDebounce();
    this.debounceTimer = this.deps.setTimeout(() => {
      this.debounceTimer = undefined;
      void this.saveNow().catch(() => {});
    }, DEBOUNCE_SAVE_MS);
  }
}
