import { useEffect, useRef } from 'react';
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

export function MessageLog({ entries }: MessageLogProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries]);

  return (
    <section
      ref={containerRef}
      className="message-log"
      aria-label="消息日志"
      aria-live="polite"
    >
      {entries.length === 0 ? (
        <p className="log-empty">风止林静，尚无动静。</p>
      ) : (
        entries.map((entry) => (
          <p key={getEntryKey(entry)} className={`log-entry log-${entry.style}`}>
            {entry.text}
          </p>
        ))
      )}
    </section>
  );
}
