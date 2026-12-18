import { useCallback, useRef, useSyncExternalStore } from 'react';
import type { GameSessionLike, GameSnapshot } from './sessionTypes';

export type { GameSnapshot } from './sessionTypes';

/**
 * 订阅单机或联机会话的状态变化并返回缓存稳定的画面快照。
 */
export function useGame(session: GameSessionLike): GameSnapshot {
  const cacheRef = useRef<{
    session: GameSessionLike;
    version: number;
    snapshot: GameSnapshot;
  } | null>(null);

  const subscribe = useCallback(
    (onStoreChange: () => void) => session.subscribe(onStoreChange),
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

    const snapshot = session.getSnapshot();
    cacheRef.current = {
      session,
      version: currentVersion,
      snapshot,
    };
    return snapshot;
  }, [session]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
