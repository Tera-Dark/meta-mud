import type {
  ActiveDialogueView,
  AreaMapView,
  ClueView,
  CombatView,
  Command,
  DispatchResult,
  DungeonView,
  Id,
  IdleView,
  LogEntry,
  OnboardingView,
  ParseTextResult,
  PathfindResult,
  PlayerView,
  PvpView,
  QuestView,
  RoomView,
  SkillView,
  WorldBundle,
} from '@mud/engine-core';

export interface GameSnapshot {
  room: RoomView;
  player: PlayerView;
  map: AreaMapView;
  quests: QuestView;
  clues: ClueView;
  skills: SkillView;
  combat: CombatView | null;
  pvp?: PvpView | null;
  dialogue: ActiveDialogueView | null;
  dungeon: DungeonView;
  idle: IdleView;
  log: LogEntry[];
}

export type ChatChannel = 'room' | 'world';

export type ConnectionState =
  | 'local'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'kicked'
  | 'disconnected';

export interface OnlineStatusInfo {
  connectionState: ConnectionState;
  onlineCount: number;
  serverUrl: string;
  username: string;
  lastError?: string;
  kickedReason?: string;
}

export interface GameSessionLike {
  readonly mode: 'local' | 'remote';
  readonly bundle: WorldBundle;
  readonly slot: number;
  readonly playerId: Id;
  readonly version: number;
  readonly debug: boolean;
  readonly onlineStatus?: OnlineStatusInfo;

  setDebug(enabled: boolean): void;
  start(): void;
  stop(): void;
  onVisibility(visible: boolean): void;
  dispatch(cmd: Command): DispatchResult;
  subscribe(listener: () => void): () => void;
  getSnapshot(): GameSnapshot;
  getAreaMapView(areaId?: Id): AreaMapView;
  getOnboardingView(manualDone?: ReadonlySet<Id>): OnboardingView;
  findPathToRoom(targetRoomId: Id): PathfindResult;
  parseTextCommand(input: string, debug?: boolean): ParseTextResult;
  getSeedBase(): number;
  exportSave(): string;
  saveNow(): Promise<void>;
  sendChat?(channel: ChatChannel, text: string): { ok: boolean; error?: string };
  syncManualOnboarding?(doneIds: readonly Id[]): void;
}
