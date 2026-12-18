import {
  type AreaMapView,
  type Command,
  type DispatchResult,
  type GameState,
  type Id,
  type OnboardingView,
  type ParseTextResult,
  type PathfindResult,
  type WorldBundle,
  createInitialWorldState,
  createPlayerState,
  parseTextCommand,
} from '@mud/engine-core';
import type {
  ChatChannel,
  ConnectionState,
  GameSessionLike,
  GameSnapshot,
  OnlineStatusInfo,
} from './sessionTypes';

export interface RemoteWelcomePayload {
  playerId: Id;
  playerName: string;
  worldId: Id;
  worldVersion: string;
  seedBase: number;
  onlineCount: number;
  snapshot: GameSnapshot;
  onboarding: OnboardingView;
}

type ServerMessage =
  | ({ type: 'welcome' } & RemoteWelcomePayload)
  | {
      type: 'stateSync';
      snapshot: GameSnapshot;
      onboarding: OnboardingView;
      onlineCount: number;
    }
  | {
      type: 'statePatch';
      patch: Partial<GameSnapshot>;
      onboarding?: OnboardingView;
      onlineCount: number;
    }
  | {
      type: 'areaMap';
      areaId: Id;
      map: AreaMapView;
    }
  | {
      type: 'commandError';
      error: string;
    }
  | {
      type: 'kicked';
      reason: string;
    }
  | {
      type: 'worldReloaded';
      worldId: Id;
      worldVersion: string;
      bundle: WorldBundle;
      notice: string;
    }
  | {
      type: 'pong';
      serverTime: number;
    };

export interface RemoteGameSessionOptions {
  bundle: WorldBundle;
  serverUrl: string;
  token: string;
  username: string;
  welcome: RemoteWelcomePayload;
  socket?: WebSocket;
  createSocket?: (wsUrl: string) => WebSocket;
}

export function buildWsUrl(
  serverUrl: string,
  token: string,
  worldId: Id,
): string {
  const normalized = serverUrl.trim().replace(/\/+$/, '');
  const wsBase = normalized.replace(/^http(s?):\/\//i, 'ws$1://');
  const params = new URLSearchParams({ token, worldId });
  return `${wsBase}/ws?${params.toString()}`;
}

/**
 * 联机模式下的远程会话代理：通过 WebSocket 连接权威服务器，接收状态快照同步并转发玩家指令。
 */
export class RemoteGameSession implements GameSessionLike {
  readonly mode = 'remote' as const;
  private _bundle: WorldBundle;
  readonly slot = 0;
  readonly playerId: Id;

  private readonly serverUrl: string;
  private readonly token: string;
  private readonly username: string;
  private readonly createSocket: (wsUrl: string) => WebSocket;
  private readonly listeners = new Set<() => void>();
  private readonly areaMapCache = new Map<Id, AreaMapView>();
  private manualOnboardingIds: Id[] = [];

  private ws: WebSocket | null = null;
  private started = false;
  private manuallyStopped = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  private pingTimer: ReturnType<typeof globalThis.setInterval> | undefined;

  private _version = 0;
  private _debug = false;
  private seedBase: number;
  private snapshot: GameSnapshot;
  private onboarding: OnboardingView;
  private _onlineStatus: OnlineStatusInfo;

  constructor(opts: RemoteGameSessionOptions) {
    this._bundle = opts.bundle;
    this.serverUrl = opts.serverUrl;
    this.token = opts.token;
    this.username = opts.username;
    this.playerId = opts.welcome.playerId;
    this.seedBase = opts.welcome.seedBase || 7;
    this.snapshot = opts.welcome.snapshot;
    this.onboarding = opts.welcome.onboarding;
    this.areaMapCache.set(opts.welcome.snapshot.map.areaId, opts.welcome.snapshot.map);

    this.createSocket =
      opts.createSocket ?? ((url: string) => new WebSocket(url));

    this._onlineStatus = {
      connectionState: opts.socket?.readyState === WebSocket.OPEN ? 'connected' : 'connecting',
      onlineCount: opts.welcome.onlineCount,
      serverUrl: opts.serverUrl,
      username: opts.username,
    };

    if (opts.socket) {
      this.attachSocket(opts.socket);
    }
  }

  get bundle(): WorldBundle {
    return this._bundle;
  }

  get version(): number {
    return this._version;
  }

  get debug(): boolean {
    return this._debug;
  }

  get onlineStatus(): OnlineStatusInfo {
    return this._onlineStatus;
  }

  setDebug(enabled: boolean): void {
    this._debug = enabled;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): GameSnapshot {
    return this.snapshot;
  }

  getAreaMapView(areaId?: Id): AreaMapView {
    const targetAreaId = areaId ?? this.snapshot.map.areaId;
    if (targetAreaId === this.snapshot.map.areaId) {
      return this.snapshot.map;
    }
    const cached = this.areaMapCache.get(targetAreaId);
    if (!cached) {
      this.sendRaw({ type: 'requestAreaMap', areaId: targetAreaId });
      return this.snapshot.map;
    }
    return cached;
  }

  getOnboardingView(manualDone?: ReadonlySet<Id>): OnboardingView {
    if (!manualDone || manualDone.size === 0 || !this.onboarding.enabled) {
      return this.onboarding;
    }
    const steps = this.onboarding.steps.map((step) => ({
      ...step,
      done: step.done || manualDone.has(step.id),
    }));
    const completedCount = steps.filter((s) => s.done).length;
    const currentStep = steps.find((s) => !s.done);
    return {
      ...this.onboarding,
      steps,
      completedCount,
      allDone: completedCount >= steps.length,
      ...(currentStep ? { currentStep } : {}),
    };
  }

  syncManualOnboarding(doneIds: readonly Id[]): void {
    this.manualOnboardingIds = [...doneIds];
  }

  findPathToRoom(targetRoomId: Id): PathfindResult {
    const currentRoomId = this.snapshot.room.id;
    if (!Object.hasOwn(this.bundle.rooms, targetRoomId)) {
      return { ok: false, reason: `未知地点：${targetRoomId}` };
    }
    if (currentRoomId === targetRoomId) {
      return { ok: true, dirs: [], roomIds: [targetRoomId] };
    }

    const revealAll = this.bundle.manifest.mapReveal !== 'fog';
    const currentMap = this.snapshot.map;
    const visitedNodes = new Set(
      currentMap.nodes.filter((n) => n.visited).map((n) => n.id),
    );
    const lockedExits = new Set<string>();
    for (const node of currentMap.nodes) {
      for (const exit of node.exits) {
        if (exit.locked) {
          lockedExits.add(`${node.id}->${exit.dir}`);
        }
      }
    }

    const visited = new Set<Id>([currentRoomId]);
    const parent = new Map<Id, { prevRoom: Id; dir: string }>();
    const queue: Id[] = [currentRoomId];

    while (queue.length > 0) {
      const curId = queue.shift()!;
      const room = this.bundle.rooms[curId];
      if (!room) {
        continue;
      }
      for (const exit of room.exits) {
        if (lockedExits.has(`${curId}->${exit.dir}`)) {
          continue;
        }
        if (!revealAll && !visitedNodes.has(exit.to)) {
          continue;
        }
        if (visited.has(exit.to)) {
          continue;
        }
        visited.add(exit.to);
        parent.set(exit.to, { prevRoom: curId, dir: exit.dir });
        if (exit.to === targetRoomId) {
          const dirs: string[] = [];
          const roomIds: Id[] = [];
          let cursor: Id | undefined = targetRoomId;
          while (cursor !== undefined) {
            roomIds.unshift(cursor);
            const step = parent.get(cursor);
            if (!step) {
              break;
            }
            dirs.unshift(step.dir);
            cursor = step.prevRoom;
          }
          return { ok: true, dirs, roomIds };
        }
        queue.push(exit.to);
      }
    }

    return { ok: false, reason: '当前没有已探明且畅通的路线可直达该地点。' };
  }

  parseTextCommand(input: string, debug = this._debug): ParseTextResult {
    const trimmed = input.trim();
    if (trimmed.startsWith('say ') || trimmed.startsWith('说 ')) {
      const text = trimmed.replace(/^(say|说)\s+/, '').trim();
      return text
        ? { ok: true, command: { type: 'say', playerId: this.playerId, text } }
        : { ok: false, error: '发言内容不能为空。' };
    }
    if (trimmed.startsWith('chat ') || trimmed.startsWith('传音 ')) {
      const text = trimmed.replace(/^(chat|传音)\s+/, '').trim();
      return text
        ? { ok: true, command: { type: 'worldChat', playerId: this.playerId, text } }
        : { ok: false, error: '传音内容不能为空。' };
    }

    const proxyState = this.buildProxyStateForParser();
    return parseTextCommand(input, {
      bundle: this.bundle,
      state: proxyState,
      playerId: this.playerId,
      debug,
    });
  }

  private buildProxyStateForParser(): GameState {
    const world = createInitialWorldState(this.bundle);
    world.roomItems[this.snapshot.room.id] = this.snapshot.room.items.map((item) => ({
      item: item.item,
      count: item.count,
    }));
    const player = createPlayerState(this.bundle, {
      playerId: this.playerId,
      playerName: this.snapshot.player.name,
    });
    player.room = this.snapshot.room.id;
    player.inventory = this.snapshot.player.inventory.map((entry) => ({
      item: entry.item,
      count: entry.count,
    }));
    return {
      schemaVersion: 1,
      worldId: this.bundle.manifest.id,
      worldVersion: this.bundle.manifest.version,
      rng: this.seedBase,
      world,
      players: { [this.playerId]: player },
      legacy: {},
    };
  }

  getSeedBase(): number {
    return this.seedBase;
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.manuallyStopped = false;
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      this.connect();
    }
    if (!this.pingTimer) {
      this.pingTimer = globalThis.setInterval(() => {
        this.sendRaw({ type: 'ping' });
      }, 25_000);
    }
  }

  stop(): void {
    this.manuallyStopped = true;
    this.started = false;
    if (this.reconnectTimer !== undefined) {
      globalThis.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    if (this.pingTimer !== undefined) {
      globalThis.clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.ws.close(1000, 'Client exited');
    }
    this.ws = null;
  }

  onVisibility(visible: boolean): void {
    if (
      visible &&
      this.started &&
      !this.manuallyStopped &&
      this._onlineStatus.connectionState !== 'kicked' &&
      (!this.ws || this.ws.readyState === WebSocket.CLOSED)
    ) {
      this.connect();
    }
  }

  dispatch(cmd: Command): DispatchResult {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return { ok: false, error: '当前尚未连上联机服务器，请稍候。', events: [] };
    }
    this.sendRaw({
      type: 'command',
      command: cmd,
      ...(this.manualOnboardingIds.length > 0
        ? { manualOnboardingDone: this.manualOnboardingIds }
        : {}),
    });
    return { ok: true, events: [] };
  }

  sendChat(channel: ChatChannel, text: string): { ok: boolean; error?: string } {
    const clean = text.trim();
    if (!clean) {
      return { ok: false, error: '发言内容不能为空。' };
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return { ok: false, error: '当前尚未连上联机服务器。' };
    }
    this.sendRaw({ type: 'chat', channel, text: clean });
    return { ok: true };
  }

  exportSave(): string {
    return JSON.stringify(
      {
        mode: 'remote-snapshot',
        worldId: this.bundle.manifest.id,
        playerId: this.playerId,
        playerName: this.snapshot.player.name,
        snapshot: this.snapshot,
      },
      null,
      2,
    );
  }

  saveNow(): Promise<void> {
    // 联机角色与世界状态由权威服务器即时持久化
    return Promise.resolve();
  }

  private connect(): void {
    if (this._onlineStatus.connectionState === 'kicked') {
      return;
    }
    const url = buildWsUrl(this.serverUrl, this.token, this.bundle.manifest.id);
    this.setConnectionState(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');
    const socket = this.createSocket(url);
    this.attachSocket(socket);
  }

  private attachSocket(socket: WebSocket): void {
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempts = 0;
      this._onlineStatus = {
        ...this._onlineStatus,
        connectionState: 'connected',
        lastError: undefined,
      };
      this.notify();
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      if (this.manuallyStopped || this._onlineStatus.connectionState === 'kicked') {
        return;
      }
      this.scheduleReconnect();
    };
  }

  private handleServerMessage(msg: ServerMessage): void {
    if (msg.type === 'welcome') {
      this.reconnectAttempts = 0;
      this.seedBase = msg.seedBase || 7;
      this.snapshot = msg.snapshot;
      this.onboarding = msg.onboarding;
      this.areaMapCache.set(msg.snapshot.map.areaId, msg.snapshot.map);
      this._onlineStatus = {
        ...this._onlineStatus,
        connectionState: 'connected',
        onlineCount: msg.onlineCount,
        lastError: undefined,
      };
      this.notify();
      return;
    }

    if (msg.type === 'stateSync') {
      this.snapshot = msg.snapshot;
      this.onboarding = msg.onboarding;
      this.areaMapCache.set(msg.snapshot.map.areaId, msg.snapshot.map);
      this._onlineStatus = {
        ...this._onlineStatus,
        connectionState: 'connected',
        onlineCount: msg.onlineCount,
      };
      this.notify();
      return;
    }

    if (msg.type === 'statePatch') {
      this.snapshot = {
        ...this.snapshot,
        ...msg.patch,
      };
      if (msg.onboarding !== undefined) {
        this.onboarding = msg.onboarding;
      }
      if (msg.patch.map) {
        this.areaMapCache.set(msg.patch.map.areaId, msg.patch.map);
      }
      this._onlineStatus = {
        ...this._onlineStatus,
        connectionState: 'connected',
        onlineCount: msg.onlineCount,
      };
      this.notify();
      return;
    }

    if (msg.type === 'areaMap') {
      this.areaMapCache.set(msg.areaId, msg.map);
      this.notify();
      return;
    }

    if (msg.type === 'worldReloaded') {
      this._bundle = msg.bundle;
      this.areaMapCache.clear();
      this.notify();
      return;
    }

    if (msg.type === 'commandError') {
      this._onlineStatus = {
        ...this._onlineStatus,
        lastError: msg.error,
      };
      this.notify();
      return;
    }

    if (msg.type === 'kicked') {
      this._onlineStatus = {
        ...this._onlineStatus,
        connectionState: 'kicked',
        kickedReason: msg.reason,
        lastError: msg.reason,
      };
      this.notify();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== undefined) {
      return;
    }
    this.reconnectAttempts += 1;
    const delay = Math.min(8000, 1500 * this.reconnectAttempts);
    this.setConnectionState('reconnecting');
    this.reconnectTimer = globalThis.setTimeout(() => {
      this.reconnectTimer = undefined;
      if (!this.manuallyStopped && this.started) {
        this.connect();
      }
    }, delay);
  }

  private setConnectionState(next: ConnectionState): void {
    this._onlineStatus = {
      ...this._onlineStatus,
      connectionState: next,
    };
    this.notify();
  }

  private sendRaw(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private notify(): void {
    this._version += 1;
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}
