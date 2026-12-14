import { useCallback, useEffect, useRef, useState } from 'react';

export interface ActiveChannelState {
  label: string;
  totalMs: number;
  elapsedMs: number;
  progress: number;
}

export interface UseActionChannelResult {
  channel: ActiveChannelState | null;
  startChannel(label: string, durationMs: number, onComplete: () => void): void;
  cancelChannel(): void;
}

/**
 * 全局动作读条调度器：支持耗时动作读条进度展示、完成回调与中途安全取消。
 */
export function useActionChannel(enabled: boolean): UseActionChannelResult {
  const [channel, setChannel] = useState<ActiveChannelState | null>(null);
  const timerRef = useRef<number | null>(null);
  const callbackRef = useRef<(() => void) | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cancelChannel = useCallback(() => {
    clearTimer();
    callbackRef.current = null;
    setChannel(null);
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  const startChannel = useCallback(
    (label: string, durationMs: number, onComplete: () => void) => {
      if (!enabled || durationMs <= 0) {
        clearTimer();
        callbackRef.current = null;
        setChannel(null);
        onComplete();
        return;
      }

      clearTimer();
      const totalMs = Math.max(200, durationMs);
      let elapsed = 0;
      callbackRef.current = onComplete;
      setChannel({ label, totalMs, elapsedMs: 0, progress: 0 });

      const stepMs = 40;
      timerRef.current = window.setInterval(() => {
        elapsed += stepMs;
        if (elapsed >= totalMs) {
          clearTimer();
          const cb = callbackRef.current;
          callbackRef.current = null;
          setChannel(null);
          cb?.();
          return;
        }
        setChannel({
          label,
          totalMs,
          elapsedMs: elapsed,
          progress: Math.min(100, Math.round((elapsed / totalMs) * 100)),
        });
      }, stepMs);
    },
    [clearTimer, enabled],
  );

  return { channel, startChannel, cancelChannel };
}
