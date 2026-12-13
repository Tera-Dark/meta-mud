import { useEffect, useRef } from 'react';
import type { LogEntry } from '@mud/engine-core';

export interface MessageLogProps {
  entries: readonly LogEntry[];
}

export function MessageLog({ entries }: MessageLogProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastEntry = entries[entries.length - 1];

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries.length, lastEntry?.text, lastEntry?.tick]);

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
        entries.map((entry, index) => (
          <p key={index} className={`log-entry log-${entry.style}`}>
            {entry.text}
          </p>
        ))
      )}
    </section>
  );
}
