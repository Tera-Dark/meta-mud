import {
  type Command,
  Engine,
  type GameEvent,
  type Id,
  type PlayerState,
  type WorldBundle,
  createInitialWorldState,
  createPlayerState,
  getAreaMapView,
  getGameTime,
  loadPlayerSave,
  loadWorldSave,
  serializePlayerSave,
  serializeWorldSave,
} from '@mud/engine-core';
import type { WebSocket } from 'ws';
import type {
  ChatChannel,
  ClientToServerMessage,
  CreateCharacterPayload,
  ServerToClientMessage,
  ServerWorldSummary,
} from '../protocol';
import type { SqliteStore } from '../storage/sqliteStore';
import { buildPlayerSnapshot, type ServerGameSnapshot } from './snapshot';

const MAX_OFFLINE_TICKS = 28800;
const DEFAULT_TICK_INTERVAL_MS = 1000;
const AUTO_SAVE_INTERVAL_MS = 30_000;
const SNAPSHOT_KEYS: Array<keyof ServerGameSnapshot> = [
  'room',
  'player',
  'map',
  'quests',
  'clues',
  'skills',
  'combat',
  'pvp',
  'dialogue',
  'dungeon',
  'idle',
  'log',
];

interface ActiveClient {
  ws: WebSocket;
  username: string;
  playerId: Id;
  manualOnboardingDone: Set<Id>;
  lastSnapshotJson?: Record<string, string>;
  lastOnboardingJson?: string;
  lastOnlineCount?: number;
}

export interface WorldRuntimeOptions {
  allowDebug?: boolean;
  tickIntervalMs?: number;
  autoSaveIntervalMs?: number;
  now?: () => number;
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

/**
 * 单个联机世界的权威运行时：托管唯一 Engine、统一推进世界时钟、鉴权路由客户端指令并同步快照。
 */
export class WorldRuntime {
  private _bundle: WorldBundle;
  private _engine: Engine;
  private readonly store: SqliteStore;
  private readonly allowDebug: boolean;
  private readonly tickIntervalMs: number;
  private readonly autoSaveIntervalMs: number;
  private readonly now: () => number;

  private readonly clients = new Map<Id, ActiveClient>();
  private readonly userToPlayer = new Map<string, Id>();
  private readonly pendingCreate = new Map<WebSocket, string>();
  private readonly dirtyPlayers = new Set<Id>();
  private worldDirty = false;

  private tickTimer: ReturnType<typeof setInterval> | undefined;
  private autoSaveTimer: ReturnType<typeof setInterval> | undefined;

  constructor(
    bundle: WorldBundle,
    store: SqliteStore,
    opts: WorldRuntimeOptions = {},
  ) {
    this._bundle = bundle;
    this.store = store;
    this.allowDebug = opts.allowDebug ?? false;
    this.tickIntervalMs = opts.tickIntervalMs ?? DEFAULT_TICK_INTERVAL_MS;
    this.autoSaveIntervalMs = opts.autoSaveIntervalMs ?? AUTO_SAVE_INTERVAL_MS;
    this.now = opts.now ?? (() => Date.now());

    const savedWorld = store.loadWorldRecord(bundle.manifest.id);
    if (savedWorld) {
      const loaded = loadWorldSave(savedWorld.worldJson, bundle);
      const offlineTicks = Math.min(
        MAX_OFFLINE_TICKS,
        Math.max(0, Math.floor((this.now() - savedWorld.updatedAt) / 1000)),
      );
      loaded.world.tick += offlineTicks;
      this._engine = new Engine(
        bundle,
        {
          schemaVersion: 1,
          worldId: bundle.manifest.id,
          worldVersion: bundle.manifest.version,
          rng: loaded.rng,
          world: loaded.world,
          players: {},
          legacy: {},
        },
        { debug: this.allowDebug },
      );
    } else {
      const world = createInitialWorldState(bundle);
      this._engine = new Engine(
        bundle,
        {
          schemaVersion: 1,
          worldId: bundle.manifest.id,
          worldVersion: bundle.manifest.version,
          rng: 1,
          world,
          players: {},
          legacy: {},
        },
        { debug: this.allowDebug },
      );
      this.persistWorld();
    }
  }

  get bundle(): WorldBundle {
    return this._bundle;
  }

  get engine(): Engine {
    return this._engine;
  }

  /**
   * 零停机热重载世界包：无损迁移世界状态与所有在线侠客进度，并向在线端同步新世界数据包。
   */
  reloadBundle(nextBundle: WorldBundle): {
    onlinePlayersMigrated: number;
    warnings: string[];
  } {
    if (nextBundle.manifest.id !== this._bundle.manifest.id) {
      throw new Error(
        `热重载世界 ID 不匹配：期望 ${this._bundle.manifest.id}，收到 ${nextBundle.manifest.id}`,
      );
    }

    const nowTs = this.now();
    const worldJson = serializeWorldSave(
      this._engine.state.world,
      this._engine.state.rng,
      {
        savedAt: nowTs,
        worldId: this._bundle.manifest.id,
        worldVersion: this._bundle.manifest.version,
      },
    );
    const migratedWorld = loadWorldSave(worldJson, nextBundle);
    const warnings = [...migratedWorld.warnings];

    const nextEngine = new Engine(
      nextBundle,
      {
        schemaVersion: 1,
        worldId: nextBundle.manifest.id,
        worldVersion: nextBundle.manifest.version,
        rng: migratedWorld.rng,
        world: migratedWorld.world,
        players: {},
        legacy: structuredClone(this._engine.state.legacy),
      },
      { debug: this.allowDebug },
    );

    const notice = `世界已热更新至 v${nextBundle.manifest.version}，您的角色与江湖进度已无缝保留。`;
    let migratedCount = 0;

    for (const client of this.clients.values()) {
      const oldPlayer = this._engine.state.players[client.playerId];
      if (!oldPlayer) {
        continue;
      }
      const playerJson = serializePlayerSave(oldPlayer, {
        savedAt: nowTs,
        worldId: this._bundle.manifest.id,
        worldVersion: this._bundle.manifest.version,
      });
      const migratedPlayer = loadPlayerSave(
        playerJson,
        nextBundle,
        migratedWorld.world.tick,
      );
      warnings.push(...migratedPlayer.warnings);
      migratedPlayer.player.log.push({
        tick: migratedWorld.world.tick,
        text: notice,
        style: 'system',
      });
      if (migratedPlayer.player.log.length > 200) {
        migratedPlayer.player.log.splice(0, migratedPlayer.player.log.length - 200);
      }
      nextEngine.attachPlayer(migratedPlayer.player);
      this.dirtyPlayers.add(client.playerId);
      migratedCount += 1;
    }

    this._bundle = nextBundle;
    this._engine = nextEngine;
    this.worldDirty = true;
    this.flushPersistence();

    for (const client of this.clients.values()) {
      sendJson(client.ws, {
        type: 'worldReloaded',
        worldId: nextBundle.manifest.id,
        worldVersion: nextBundle.manifest.version,
        bundle: nextBundle,
        notice,
      });
      client.lastSnapshotJson = undefined;
      this.pushStateSync(client);
    }

    return {
      onlinePlayersMigrated: migratedCount,
      warnings,
    };
  }

  get onlineCount(): number {
    return this.clients.size;
  }

  getSummary(): ServerWorldSummary {
    return {
      id: this.bundle.manifest.id,
      name: this.bundle.manifest.name,
      version: this.bundle.manifest.version,
      description: this.bundle.manifest.description ?? '',
      onlineCount: this.clients.size,
    };
  }

  start(): void {
    if (!this.tickTimer && this.tickIntervalMs > 0) {
      this.tickTimer = setInterval(() => {
        this.stepTick();
      }, this.tickIntervalMs);
    }
    if (!this.autoSaveTimer && this.autoSaveIntervalMs > 0) {
      this.autoSaveTimer = setInterval(() => {
        this.flushPersistence();
      }, this.autoSaveIntervalMs);
    }
  }

  stop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = undefined;
    }
    if (this.autoSaveTimer) {
      clearInterval(this.autoSaveTimer);
      this.autoSaveTimer = undefined;
    }
    this.flushAllBeforeShutdown();
  }

  private stepTick(): void {
    if (this.clients.size === 0) {
      return;
    }
    const prevTime = getGameTime(this.bundle, this.engine.state.world.tick);
    const res = this.engine.dispatch({ type: 'tick', ticks: 1 });
    if (!res.ok) {
      return;
    }
    this.worldDirty = true;
    const nextTime = getGameTime(this.bundle, this.engine.state.world.tick);
    const timeChanged =
      prevTime.day !== nextTime.day || prevTime.hourIndex !== nextTime.hourIndex;

    const affectedPlayers = new Set<Id>();
    for (const ev of res.events) {
      if ('playerId' in ev && typeof ev.playerId === 'string') {
        affectedPlayers.add(ev.playerId);
      }
    }

    for (const client of this.clients.values()) {
      const player = this.engine.state.players[client.playerId];
      if (!player) {
        continue;
      }
      const hasTimedState =
        Boolean(player.activeIdle) ||
        Boolean(player.statuses && Object.keys(player.statuses).length > 0);
      if (
        timeChanged ||
        affectedPlayers.has(client.playerId) ||
        hasTimedState
      ) {
        if (hasTimedState || affectedPlayers.has(client.playerId)) {
          this.dirtyPlayers.add(client.playerId);
        }
        this.pushStateSync(client);
      }
    }
  }

  handleConnection(ws: WebSocket, username: string): void {
    const existing = this.store.loadCharacterRecord(
      username,
      this.bundle.manifest.id,
    );

    if (!existing) {
      this.pendingCreate.set(ws, username);
      sendJson(ws, {
        type: 'needCharacter',
        worldId: this.bundle.manifest.id,
        worldName: this.bundle.manifest.name,
        onlineCount: this.clients.size,
      });
    } else {
      const loaded = loadPlayerSave(
        existing.playerJson,
        this.bundle,
        this.engine.state.world.tick,
      );
      this.enterWorld(ws, username, loaded.player, false, existing.lastSavedAt);
    }

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        msg = JSON.parse(text) as ClientToServerMessage;
      } catch {
        sendJson(ws, { type: 'commandError', error: '无效的消息格式。' });
        return;
      }
      this.handleClientMessage(ws, username, msg);
    });

    ws.on('close', () => {
      this.pendingCreate.delete(ws);
      const client = this.findClientBySocket(ws);
      if (client) {
        this.disconnectClient(client);
      }
    });
  }

  private findClientBySocket(ws: WebSocket): ActiveClient | undefined {
    for (const client of this.clients.values()) {
      if (client.ws === ws) {
        return client;
      }
    }
    return undefined;
  }

  private handleClientMessage(
    ws: WebSocket,
    username: string,
    msg: ClientToServerMessage,
  ): void {
    if (!msg || typeof msg !== 'object') {
      return;
    }

    if (msg.type === 'ping') {
      sendJson(ws, { type: 'pong', serverTime: this.now() });
      return;
    }

    if (msg.type === 'createCharacter') {
      this.handleCreateCharacter(ws, username, msg.payload);
      return;
    }

    const client = this.findClientBySocket(ws);
    if (!client) {
      sendJson(ws, { type: 'commandError', error: '尚未进入世界，请先创建角色。' });
      return;
    }

    if (msg.type === 'requestAreaMap') {
      const areaId = typeof msg.areaId === 'string' ? msg.areaId : '';
      if (!Object.hasOwn(this.bundle.areas, areaId)) {
        sendJson(ws, { type: 'commandError', error: `未知区域：${areaId}` });
        return;
      }
      const map = getAreaMapView(this.engine, client.playerId, areaId);
      sendJson(ws, { type: 'areaMap', areaId, map });
      return;
    }

    if (msg.type === 'chat') {
      this.handleChat(client, msg.channel, msg.text);
      return;
    }

    if (msg.type === 'command') {
      this.handleCommand(client, msg.command, msg.manualOnboardingDone);
    }
  }

  private handleCreateCharacter(
    ws: WebSocket,
    username: string,
    payload: CreateCharacterPayload,
  ): void {
    const existing = this.store.loadCharacterRecord(
      username,
      this.bundle.manifest.id,
    );
    if (existing) {
      this.pendingCreate.delete(ws);
      const loaded = loadPlayerSave(
        existing.playerJson,
        this.bundle,
        this.engine.state.world.tick,
      );
      this.enterWorld(ws, username, loaded.player, false, existing.lastSavedAt);
      return;
    }

    const playerName = (payload?.playerName ?? '').trim() || '无名侠客';
    if (playerName.length > 20) {
      sendJson(ws, { type: 'commandError', error: '侠客名号不可超过 20 个字符。' });
      return;
    }

    const playerId = `u_${username}`;
    const player = createPlayerState(this.bundle, {
      playerId,
      playerName,
      tick: this.engine.state.world.tick,
      ...(payload.identity !== undefined ? { identity: payload.identity } : {}),
      ...(payload.originId !== undefined ? { originId: payload.originId } : {}),
      ...(payload.talentIds !== undefined ? { talentIds: payload.talentIds } : {}),
      ...(payload.rolledStats !== undefined ? { rolledStats: payload.rolledStats } : {}),
      ...(payload.appearanceId !== undefined ? { appearanceId: payload.appearanceId } : {}),
    });

    this.pendingCreate.delete(ws);
    this.persistPlayer(username, player);
    this.enterWorld(ws, username, player, true);
  }

  private enterWorld(
    ws: WebSocket,
    username: string,
    player: PlayerState,
    isNewCharacter: boolean,
    lastSavedAt?: number,
  ): void {
    // 顶号处理：若同一账号此前在线，先移除映射再通知旧端下线并保存其最新状态
    const prevPlayerId = this.userToPlayer.get(username);
    if (prevPlayerId) {
      const prevClient = this.clients.get(prevPlayerId);
      if (prevClient) {
        this.clients.delete(prevPlayerId);
        this.userToPlayer.delete(username);
        const detached = this.engine.detachPlayer(prevPlayerId);
        if (detached) {
          this.persistPlayer(username, detached);
        }
        sendJson(prevClient.ws, {
          type: 'kicked',
          reason: '你的账号已在另一处登录本界，当前会话已安全离线存档。',
        });
        prevClient.ws.close(4002, 'Replaced by new login');
      }
    }

    const roomBeforeEnter = player.room;
    this.engine.attachPlayer(player);

    if (!isNewCharacter && lastSavedAt !== undefined) {
      const offlineTicks = Math.min(
        MAX_OFFLINE_TICKS,
        Math.max(0, Math.floor((this.now() - lastSavedAt) / 1000)),
      );
      if (player.activeIdle && offlineTicks > 0) {
        const cycles = this.engine.settlePlayerIdle(player.id, offlineTicks);
        if (cycles > 0) {
          this.engine.emitLog(
            player.id,
            `重返江湖，已结算离线期间累积挂机收益（共 ${cycles} 轮）。`,
            'important',
          );
        }
      }
    }

    const client: ActiveClient = {
      ws,
      username,
      playerId: player.id,
      manualOnboardingDone: new Set<Id>(),
    };
    this.clients.set(player.id, client);
    this.userToPlayer.set(username, player.id);
    this.dirtyPlayers.add(player.id);

    const { snapshot, onboarding } = buildPlayerSnapshot(
      this.engine,
      player.id,
      client.manualOnboardingDone,
    );
    this.recordSnapshotBaseline(client, snapshot, onboarding, this.clients.size);
    sendJson(ws, {
      type: 'welcome',
      playerId: player.id,
      playerName: player.name,
      worldId: this.bundle.manifest.id,
      worldVersion: this.bundle.manifest.version,
      seedBase: this.engine.state.rng || 7,
      onlineCount: this.clients.size,
      snapshot,
      onboarding,
    });

    // 同步给其余在线玩家（尤其同房侠客与在线人数变化）
    for (const other of this.clients.values()) {
      if (other.playerId === player.id) {
        continue;
      }
      const otherState = this.engine.state.players[other.playerId];
      if (otherState && (otherState.room === roomBeforeEnter || prevPlayerId === undefined)) {
        this.pushStateSync(other);
      }
    }
  }

  private handleCommand(
    client: ActiveClient,
    rawCmd: Command,
    manualOnboardingDone?: Id[],
  ): void {
    if (!rawCmd || typeof rawCmd.type !== 'string') {
      sendJson(client.ws, { type: 'commandError', error: '无效的指令格式。' });
      return;
    }

    if (rawCmd.type === 'tick') {
      sendJson(client.ws, { type: 'commandError', error: '联机模式下时间由服务器统一推进。' });
      return;
    }

    if (rawCmd.type.startsWith('debug.') && !this.allowDebug) {
      sendJson(client.ws, { type: 'commandError', error: '服务器未启用调试指令。' });
      return;
    }

    if (Array.isArray(manualOnboardingDone)) {
      for (const id of manualOnboardingDone) {
        if (typeof id === 'string') {
          client.manualOnboardingDone.add(id);
        }
      }
    }

    const prevRoom = this.engine.state.players[client.playerId]?.room;
    const prevBattleId = this.engine.state.players[client.playerId]?.activePvpBattleId;
    const prevBattlePeers = prevBattleId
      ? [
          this.engine.state.pvpBattles?.[prevBattleId]?.challengerId,
          this.engine.state.pvpBattles?.[prevBattleId]?.defenderId,
        ].filter((id): id is Id => typeof id === 'string')
      : [];
    // 强制以连接绑定的权威 playerId 覆写，杜绝客户端伪造身份
    const authoritativeCmd = {
      ...rawCmd,
      playerId: client.playerId,
    } as Command;

    const res = this.engine.dispatch(authoritativeCmd);
    if (!res.ok) {
      sendJson(client.ws, { type: 'commandError', error: res.error });
      return;
    }

    this.dirtyPlayers.add(client.playerId);
    this.worldDirty = true;

    const nextRoom = this.engine.state.players[client.playerId]?.room;
    const targets = this.collectAffectedClients(
      client.playerId,
      prevRoom,
      nextRoom,
      res.events,
      prevBattlePeers,
    );
    for (const target of targets) {
      this.pushStateSync(target);
    }

    // 关键操作后及时落库避免意外回档
    if (
      rawCmd.type === 'breakthrough' ||
      rawCmd.type === 'resolveAfterlife' ||
      rawCmd.type === 'enterDungeon' ||
      rawCmd.type === 'leaveDungeon' ||
      rawCmd.type === 'stopIdle' ||
      rawCmd.type === 'buy' ||
      rawCmd.type === 'sell'
    ) {
      this.flushPersistence();
    }
  }

  private handleChat(
    client: ActiveClient,
    channel: ChatChannel,
    rawText: string,
  ): void {
    const cmdType = channel === 'world' ? 'worldChat' : 'say';
    const player = this.engine.state.players[client.playerId];
    if (!player) {
      return;
    }
    const res = this.engine.dispatch({
      type: cmdType,
      playerId: client.playerId,
      text: rawText,
    });
    if (!res.ok) {
      sendJson(client.ws, { type: 'commandError', error: res.error });
      return;
    }

    this.dirtyPlayers.add(client.playerId);
    const cleanText = String(rawText).trim().replaceAll(/\r?\n/g, ' ').slice(0, 200);
    const payload = {
      channel,
      senderId: client.playerId,
      senderName: player.name,
      text: cleanText,
      tick: this.engine.state.world.tick,
      timestamp: this.now(),
    };

    for (const other of this.clients.values()) {
      const otherPlayer = this.engine.state.players[other.playerId];
      if (!otherPlayer) {
        continue;
      }
      if (channel === 'world' || otherPlayer.room === player.room) {
        sendJson(other.ws, { type: 'chat', message: payload });
        this.pushStateSync(other);
      }
    }
  }

  private collectAffectedClients(
    actorId: Id,
    prevRoom: Id | undefined,
    nextRoom: Id | undefined,
    events: GameEvent[],
    extraIds: Id[] = [],
  ): ActiveClient[] {
    const affectedIds = new Set<Id>([actorId, ...extraIds]);
    for (const ev of events) {
      if ('playerId' in ev && typeof ev.playerId === 'string') {
        affectedIds.add(ev.playerId);
      }
      if (
        (ev.type === 'pvpBattleCreated' || ev.type === 'pvpBattleUpdated') &&
        ev.battle
      ) {
        affectedIds.add(ev.battle.challengerId);
        affectedIds.add(ev.battle.defenderId);
      }
    }
    for (const other of this.clients.values()) {
      const otherPlayer = this.engine.state.players[other.playerId];
      if (!otherPlayer) {
        continue;
      }
      if (
        (prevRoom && otherPlayer.room === prevRoom) ||
        (nextRoom && otherPlayer.room === nextRoom)
      ) {
        affectedIds.add(other.playerId);
      }
    }

    const result: ActiveClient[] = [];
    for (const pid of affectedIds) {
      const c = this.clients.get(pid);
      if (c) {
        result.push(c);
      }
    }
    return result;
  }

  private recordSnapshotBaseline(
    client: ActiveClient,
    snapshot: ServerGameSnapshot,
    onboarding: ReturnType<typeof buildPlayerSnapshot>['onboarding'],
    onlineCount: number,
  ): void {
    const cache: Record<string, string> = {};
    for (const key of SNAPSHOT_KEYS) {
      cache[key] = JSON.stringify(snapshot[key]);
    }
    client.lastSnapshotJson = cache;
    client.lastOnboardingJson = JSON.stringify(onboarding);
    client.lastOnlineCount = onlineCount;
  }

  private pushStateSync(client: ActiveClient): void {
    if (!Object.hasOwn(this.engine.state.players, client.playerId)) {
      return;
    }
    const { snapshot, onboarding } = buildPlayerSnapshot(
      this.engine,
      client.playerId,
      client.manualOnboardingDone,
    );
    const onlineCount = this.clients.size;
    if (!client.lastSnapshotJson) {
      this.recordSnapshotBaseline(client, snapshot, onboarding, onlineCount);
      sendJson(client.ws, {
        type: 'stateSync',
        snapshot,
        onboarding,
        onlineCount,
      });
      return;
    }

    const patch: Partial<ServerGameSnapshot> = {};
    let hasPatchField = false;
    for (const key of SNAPSHOT_KEYS) {
      const nextJson = JSON.stringify(snapshot[key]);
      if (client.lastSnapshotJson[key] !== nextJson) {
        client.lastSnapshotJson[key] = nextJson;
        (patch as Record<string, unknown>)[key] = snapshot[key];
        hasPatchField = true;
      }
    }

    const nextOnboardingJson = JSON.stringify(onboarding);
    const onboardingChanged = client.lastOnboardingJson !== nextOnboardingJson;
    if (onboardingChanged) {
      client.lastOnboardingJson = nextOnboardingJson;
    }

    const countChanged = client.lastOnlineCount !== onlineCount;
    if (countChanged) {
      client.lastOnlineCount = onlineCount;
    }

    if (!hasPatchField && !onboardingChanged && !countChanged) {
      return;
    }

    sendJson(client.ws, {
      type: 'statePatch',
      patch,
      ...(onboardingChanged ? { onboarding } : {}),
      onlineCount,
    });
  }

  private disconnectClient(client: ActiveClient): void {
    if (this.clients.get(client.playerId) !== client) {
      return;
    }
    const prevRoom = this.engine.state.players[client.playerId]?.room;
    this.clients.delete(client.playerId);
    if (this.userToPlayer.get(client.username) === client.playerId) {
      this.userToPlayer.delete(client.username);
    }
    this.dirtyPlayers.delete(client.playerId);

    const detached = this.engine.detachPlayer(client.playerId);
    if (detached) {
      this.persistPlayer(client.username, detached);
    }
    this.persistWorld();

    for (const other of this.clients.values()) {
      const otherState = this.engine.state.players[other.playerId];
      if (otherState && (!prevRoom || otherState.room === prevRoom || true)) {
        this.pushStateSync(other);
      }
    }
  }

  private persistPlayer(username: string, player: PlayerState): void {
    const savedAt = this.now();
    const playerJson = serializePlayerSave(player, {
      savedAt,
      worldId: this.bundle.manifest.id,
      worldVersion: this.bundle.manifest.version,
    });
    this.store.saveCharacterRecord({
      playerId: player.id,
      username,
      worldId: this.bundle.manifest.id,
      playerName: player.name,
      playerJson,
      lastSavedAt: savedAt,
    });
  }

  private persistWorld(): void {
    const savedAt = this.now();
    const worldJson = serializeWorldSave(
      this.engine.state.world,
      this.engine.state.rng,
      {
        savedAt,
        worldId: this.bundle.manifest.id,
        worldVersion: this.bundle.manifest.version,
      },
    );
    this.store.saveWorldRecord({
      worldId: this.bundle.manifest.id,
      worldJson,
      updatedAt: savedAt,
    });
    this.worldDirty = false;
  }

  flushPersistence(): void {
    for (const playerId of [...this.dirtyPlayers]) {
      const client = this.clients.get(playerId);
      const player = this.engine.state.players[playerId];
      if (client && player) {
        this.persistPlayer(client.username, player);
      }
      this.dirtyPlayers.delete(playerId);
    }
    if (this.worldDirty) {
      this.persistWorld();
    }
  }

  private flushAllBeforeShutdown(): void {
    for (const client of [...this.clients.values()]) {
      this.clients.delete(client.playerId);
      this.userToPlayer.delete(client.username);
      const detached = this.engine.detachPlayer(client.playerId);
      if (detached) {
        this.persistPlayer(client.username, detached);
      }
      if (client.ws.readyState === client.ws.OPEN) {
        client.ws.close(1001, 'Server shutting down');
      }
    }
    this.dirtyPlayers.clear();
    this.persistWorld();
  }
}
