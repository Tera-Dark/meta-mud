import {
  type ActiveDialogueView,
  type AreaMapView,
  type ClueView,
  type CombatView,
  type DungeonView,
  type Engine,
  type Id,
  type IdleView,
  type LogEntry,
  type OnboardingView,
  type PlayerView,
  type PvpView,
  type QuestView,
  type RoomView,
  type SkillView,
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
} from '@mud/engine-core';

export interface ServerGameSnapshot {
  room: RoomView;
  player: PlayerView;
  map: AreaMapView;
  quests: QuestView;
  clues: ClueView;
  skills: SkillView;
  combat: CombatView | null;
  pvp: PvpView | null;
  dialogue: ActiveDialogueView | null;
  dungeon: DungeonView;
  idle: IdleView;
  log: LogEntry[];
}

export function buildPlayerSnapshot(
  engine: Engine,
  playerId: Id,
  manualOnboardingDone?: ReadonlySet<Id>,
): { snapshot: ServerGameSnapshot; onboarding: OnboardingView } {
  const playerState = engine.state.players[playerId];
  const snapshot: ServerGameSnapshot = {
    room: getRoomView(engine, playerId),
    player: getPlayerView(engine, playerId),
    map: getAreaMapView(engine, playerId),
    quests: getQuestView(engine, playerId),
    clues: getClueView(engine, playerId),
    skills: getSkillView(engine, playerId),
    combat: getCombatView(engine, playerId),
    pvp: getPvpView(engine, playerId),
    dialogue: getDialogueView(engine, playerId),
    dungeon: getDungeonView(engine, playerId),
    idle: getIdleView(engine, playerId),
    log: playerState ? playerState.log.slice() : [],
  };
  const onboarding = getOnboardingView(engine, playerId, manualOnboardingDone);
  return { snapshot, onboarding };
}
