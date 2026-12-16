import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DIR_OFFSETS, isCompassDir } from '@mud/engine-core';

export interface RoomTransitionInfo {
  seq: number;
  roomId: string;
  dir: string | null;
  dx: number;
  dy: number;
  kind: 'compass' | 'vertical' | 'teleport';
  label: string;
}

export interface BlockedMoveInfo {
  seq: number;
  dir: string;
}

const DIR_ARROWS: Record<string, string> = {
  北: '↑',
  南: '↓',
  西: '←',
  东: '→',
  西北: '↖',
  东北: '↗',
  西南: '↙',
  东南: '↘',
  上: '⇑',
  下: '⇓',
  入: '⇥',
  出: '⇤',
};

function resolveDirMeta(
  dir: string | null,
  roomName: string,
): Omit<RoomTransitionInfo, 'seq' | 'roomId'> {
  if (dir && isCompassDir(dir)) {
    const [dx, dy] = DIR_OFFSETS[dir];
    const arrow = DIR_ARROWS[dir] ?? '•';
    return {
      dir,
      dx,
      dy,
      kind: 'compass',
      label: `${arrow} 向${dir} · 抵「${roomName}」`,
    };
  }
  if (dir === '上' || dir === '下' || dir === '入' || dir === '出') {
    const arrow = DIR_ARROWS[dir] ?? '⇅';
    return {
      dir,
      dx: 0,
      dy: dir === '上' ? -1 : dir === '下' ? 1 : 0,
      kind: 'vertical',
      label: `${arrow} ${dir}行 · 抵「${roomName}」`,
    };
  }
  if (dir) {
    return {
      dir,
      dx: 0,
      dy: 0,
      kind: 'teleport',
      label: `✦ ${dir} · 抵「${roomName}」`,
    };
  }
  return {
    dir: null,
    dx: 0,
    dy: 0,
    kind: 'teleport',
    label: `✦ 抵「${roomName}」`,
  };
}

/**
 * 跟踪房间空间位移方向与受阻反馈，驱动场景卡片与八方微图的顺滑空间过渡。
 */
export function useRoomTransition(roomId: string, roomName: string) {
  const prevRoomIdRef = useRef(roomId);
  const intentDirRef = useRef<string | null>(null);
  const seqRef = useRef(0);
  const blockedSeqRef = useRef(0);
  const blockedTimerRef = useRef<number | null>(null);

  const [transition, setTransition] = useState<RoomTransitionInfo | null>(null);
  const [blockedMove, setBlockedMove] = useState<BlockedMoveInfo | null>(null);

  const recordIntentDir = useCallback((dir: string) => {
    intentDirRef.current = dir;
  }, []);

  const triggerBlockedMove = useCallback((dir: string) => {
    intentDirRef.current = null;
    blockedSeqRef.current += 1;
    setBlockedMove({ seq: blockedSeqRef.current, dir });
    if (blockedTimerRef.current !== null) {
      window.clearTimeout(blockedTimerRef.current);
    }
    blockedTimerRef.current = window.setTimeout(() => {
      setBlockedMove(null);
      blockedTimerRef.current = null;
    }, 320);
  }, []);

  useEffect(() => {
    return () => {
      if (blockedTimerRef.current !== null) {
        window.clearTimeout(blockedTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (roomId === prevRoomIdRef.current) {
      return;
    }
    prevRoomIdRef.current = roomId;
    const dir = intentDirRef.current;
    intentDirRef.current = null;
    seqRef.current += 1;
    const meta = resolveDirMeta(dir, roomName);
    setTransition({
      seq: seqRef.current,
      roomId,
      ...meta,
    });
  }, [roomId, roomName]);

  return {
    roomTransition: transition,
    blockedMove,
    recordIntentDir,
    triggerBlockedMove,
  };
}
