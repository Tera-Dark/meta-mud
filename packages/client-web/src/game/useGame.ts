import { useCallback, useRef, useSyncExternalStore } from 'react';
import {
  type AreaMapView,
  type LogEntry,
  type PlayerView,
  type RoomView,
  getAreaMapView,
  getPlayerView,
  getRoomView,
} from '@mud/engine-core';
import type { GameSession } from './GameSession';

export interface GameSnapshot {
  room: RoomView;
  player: PlayerView;
  map: AreaMapView;
  log: LogEntry[];
}

function buildGameSnapshot(session: GameSession): GameSnapshot {
  const playerState = session.engine.state.players[session.playerId];
  return {
    room: getRoomView(session.engine, session.playerId),
    player: getPlayerView(session.engine, session.playerId),
    map: getAreaMapView(session.engine, session.playerId),
    log: playerState ? playerState.log.slice() : [],
  };
}

/**
 * 订阅指定会话的引擎状态变化并返回缓存稳定的画面快照。
 */
export function useGame(session: GameSession): GameSnapshot {
  const cacheRef = useRef<{
    session: GameSession;
    version: number;
    snapshot: GameSnapshot;
  } | null>(null);

  const subscribe = useCallback(
    (onStoreChange: () => void) => session.engine.subscribe(onStoreChange),
    [session],
  );

  const getSnapshot = useCallback((): GameSnapshot => {
    const currentVersion = session.version;
    const cached = cacheRef.current;
    if (
      cached &&
      cached.session === session &&
      cached.version === currentVersion
    ) {
      return cached.snapshot;
    }

    const snapshot = buildGameSnapshot(session);
    cacheRef.current = {
      session,
      version: currentVersion,
      snapshot,
    };
    return snapshot;
  }, [session]);

  return useSyncExternalStore(subscribe, getSnapshot);
}
