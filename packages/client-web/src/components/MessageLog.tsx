import { useEffect, useRef, useState } from 'react';
import type { LogEntry } from '@mud/engine-core';

export interface MessageLogProps {
  entries: readonly LogEntry[];
}

const entryKeyMap = new WeakMap<LogEntry, number>();
let nextEntryId = 1;

function getEntryKey(entry: LogEntry): number {
  let key = entryKeyMap.get(entry);
  if (key === undefined) {
    key = nextEntryId++;
    entryKeyMap.set(entry, key);
  }
  return key;
}

/**
 * M6 三段式下段：独立滚动卡片包裹江湖见闻日志流。
 */
export function MessageLog({ entries }: MessageLogProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [initialHistory] = useState<WeakSet<LogEntry>>(
    () => new WeakSet(entries),
  );

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries]);

  return (
    <div className="scene-tier-log">
      <div className="scene-tier-log-head">
        <span className="scene-tier-kicker">江湖见闻</span>
        <span className="scene-log-count">{entries.length} 条</span>
      </div>
      <section
        ref={containerRef}
        className="message-log"
        aria-label="消息日志"
        aria-live="polite"
      >
        {entries.length === 0 ? (
          <p className="log-empty">风止林静，尚无动静。</p>
        ) : (
          entries.map((entry) => {
            const isNew = !initialHistory.has(entry);
            return (
              <p
                key={getEntryKey(entry)}
                className={
                  isNew
                    ? `log-entry log-${entry.style} log-entry-new`
                    : `log-entry log-${entry.style}`
                }
              >
                {entry.text}
              </p>
            );
          })
        )}
      </section>
    </div>
  );
}
